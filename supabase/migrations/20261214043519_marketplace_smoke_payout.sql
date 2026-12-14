begin;
alter table public.payout_requests add column smoke_order_id uuid references public.orders(id);
alter table public.payout_requests drop constraint payout_requests_amount_paise_check;
alter table public.payout_requests add constraint payout_requests_amount_paise_check
 check (amount_paise >= 20000 or (smoke_order_id is not null and amount_paise between 500 and 900));
create unique index marketplace_one_smoke_withdrawal on public.payout_requests(smoke_order_id) where smoke_order_id is not null and status <> 'rejected';

create function public.marketplace_withdraw_smoke(p_owner uuid,p_service uuid,p_amount bigint)
returns uuid language plpgsql security invoker set search_path=pg_catalog,public as $$
declare o public.orders; available bigint; destination text; qr text; request_id uuid;
begin
 if p_amount is null or p_amount not between 500 and 900 then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,34));
 select ord.* into o from public.orders ord
  join public.gigs g on g.id=ord.service_id
  where ord.service_id=p_service and ord.freelancer_id=p_owner and ord.mode='live'
  and ord.payment_status='paid' and ord.work_status='approved' and ord.total_paise=1000
  and ord.base_paise=1000 and ord.margin_paise=0 and g.status='smoke_test'
  and exists (select 1 from public.wallet_ledger l where l.order_id=ord.id
   and l.owner_id=p_owner and l.type='credit' and l.state='available' and l.amount_paise>=p_amount)
  and not exists (select 1 from public.payout_requests p where p.smoke_order_id=ord.id and p.status<>'rejected')
  order by ord.created_at limit 1;
 if not found then return null; end if;
 available:=(public.marketplace_wallet_balance(p_owner)->>'available')::bigint;
 if available<p_amount then return null; end if;
 select upi_id,qr_code_url into destination,qr from public.profiles where id=p_owner and is_banned is false;
 if destination is null and qr is null then return null; end if;
 insert into public.payout_requests(user_id,amount_paise,upi_id,qr_code_url,smoke_order_id)
  values(p_owner,p_amount,destination,qr,o.id) returning id into request_id;
 insert into public.wallet_ledger(owner_id,source_key,state,amount_paise,type,payout_id,description)
  values(p_owner,'withdrawal:'||request_id,'hold',p_amount,'withdrawal',request_id,'Marketplace smoke withdrawal');
 return request_id;
end $$;
revoke all on function public.marketplace_withdraw_smoke(uuid,uuid,bigint) from public,anon,authenticated;
grant execute on function public.marketplace_withdraw_smoke(uuid,uuid,bigint) to service_role;
notify pgrst,'reload schema';
commit;
