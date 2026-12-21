begin;

alter table public.orders
  add column delivered_at timestamptz,
  add column auto_approve_at timestamptz,
  add column approved_at timestamptz,
  add column revisions_requested smallint not null default 0 check (revisions_requested between 0 and 2),
  add column dispute_reason text;
create index orders_due_for_auto_approval
  on public.orders(auto_approve_at, id)
  where mode = 'live' and payment_status = 'paid' and work_status = 'delivered';

create or replace function public.marketplace_order_work(p_owner uuid,p_id uuid,p_guest_hash text,p_action text,p_delivery text)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
declare o public.orders;
begin
  select * into o from public.orders where id=p_id and payment_status='paid' for update;
  if not found then return false; end if;

  if p_action='delivered' and o.work_status='in_progress' and p_owner=o.freelancer_id
    and char_length(btrim(p_delivery)) between 1 and 4000 then
    update public.orders set work_status='delivered', delivery_notes=btrim(p_delivery),
      delivered_at=now(), auto_approve_at=now()+interval '72 hours' where id=p_id;
    return true;
  end if;

  if o.work_status is distinct from 'delivered'
    or not coalesce(p_owner=o.buyer_user_id or p_guest_hash=o.guest_token_hash, false) then
    return false;
  end if;

  if p_action='approved' then
    update public.orders set work_status='approved', approved_at=now(), auto_approve_at=null where id=p_id;
    update public.wallet_ledger set state='available' where order_id=p_id and state='hold';
    return true;
  end if;

  if p_action='revision' and o.revisions_requested < 2 then
    update public.orders set work_status='in_progress', auto_approve_at=null,
      revisions_requested=revisions_requested+1 where id=p_id;
    return true;
  end if;

  if p_action='disputed' and char_length(btrim(p_delivery)) between 1 and 4000 then
    update public.orders set work_status='disputed', auto_approve_at=null,
      dispute_reason=btrim(p_delivery) where id=p_id;
    return true;
  end if;
  return false;
end $$;

create function public.marketplace_auto_approve_orders()
returns integer language plpgsql security invoker set search_path=pg_catalog,public as $$
declare approvals integer;
begin
  with due as (
    select id from public.orders
    where mode='live' and payment_status='paid' and work_status='delivered' and auto_approve_at <= now()
    order by auto_approve_at, id limit 200 for update skip locked
  ), approved as (
    update public.orders set work_status='approved', approved_at=now(), auto_approve_at=null
    from due where orders.id=due.id returning orders.id
  ), released as (
    update public.wallet_ledger set state='available'
    from approved where wallet_ledger.order_id=approved.id and wallet_ledger.state='hold'
    returning wallet_ledger.id
  )
  select count(*) into approvals from approved;
  return approvals;
end $$;
revoke all on function public.marketplace_auto_approve_orders() from public, anon, authenticated;
grant execute on function public.marketplace_auto_approve_orders() to service_role;
notify pgrst, 'reload schema';
commit;
