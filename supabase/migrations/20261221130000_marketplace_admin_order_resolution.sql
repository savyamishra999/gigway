begin;
alter table public.orders add column refund_requested_at timestamptz, add column refund_requested_by uuid references public.profiles(id);

create function public.marketplace_admin_resolve_order(p_order uuid,p_admin uuid,p_action text)
returns public.orders language plpgsql security invoker set search_path=pg_catalog,public as $$
declare booking public.orders;
begin
  if p_admin is null then return null; end if;
  select * into booking from public.orders where id=p_order and mode='live' and payment_status='paid'
    and work_status in ('delivered','disputed') for update;
  if not found then return null; end if;

  if p_action='approve' and booking.refund_requested_at is null then
    update public.orders set work_status='approved',approved_at=now(),auto_approve_at=null
      where id=p_order returning * into booking;
    update public.wallet_ledger set state='available' where order_id=p_order and state='hold';
  elsif p_action='refund' and booking.razorpay_order_id is not null and booking.razorpay_payment_id is not null then
    update public.orders set work_status='disputed',auto_approve_at=null,
      refund_requested_at=coalesce(refund_requested_at,now()),refund_requested_by=coalesce(refund_requested_by,p_admin)
      where id=p_order returning * into booking;
  else return null;
  end if;
  return booking;
end $$;
revoke all on function public.marketplace_admin_resolve_order(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.marketplace_admin_resolve_order(uuid,uuid,text) to service_role;

create function public.marketplace_hold_refunding_order()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  if old.refund_requested_at is not null and new.payment_status='paid' and new.work_status is distinct from 'disputed' then
    raise exception 'Refund reconciliation is pending.';
  end if;
  return new;
end $$;
create trigger marketplace_hold_refunding_order before update on public.orders
  for each row execute function public.marketplace_hold_refunding_order();
notify pgrst,'reload schema';
commit;
