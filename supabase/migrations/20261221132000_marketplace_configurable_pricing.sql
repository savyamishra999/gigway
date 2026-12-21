begin;
create table public.marketplace_pricing (
  singleton boolean primary key default true check(singleton),
  commission_bps integer not null default 1000 check(commission_bps between 0 and 5000),
  withdrawal_min_paise integer not null default 20000 check(withdrawal_min_paise between 20000 and 10000000),
  credits_10_paise integer not null default 19900 check(credits_10_paise between 100 and 1000000),
  credits_35_paise integer not null default 49900 check(credits_35_paise between 100 and 1000000),
  credits_100_paise integer not null default 99900 check(credits_100_paise between 100 and 1000000)
);
insert into public.marketplace_pricing default values;
alter table public.marketplace_pricing enable row level security;
revoke all on public.marketplace_pricing from public,anon,authenticated;
grant select,update on public.marketplace_pricing to service_role;

alter table public.orders alter column platform_fee_paise drop expression;
create function public.marketplace_snapshot_order_fee()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  new.platform_fee_paise := (
    select round(new.base_paise::numeric * commission_bps / 10000)::bigint
    from public.marketplace_pricing where singleton
  );
  return new;
end $$;
create trigger marketplace_snapshot_order_fee before insert on public.orders
  for each row execute function public.marketplace_snapshot_order_fee();

create function public.marketplace_snapshot_pack_price()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  if new.product in ('credits_10','credits_35','credits_100') then
    select case new.product when 'credits_10' then credits_10_paise when 'credits_35' then credits_35_paise else credits_100_paise end
      into new.amount_paise from public.marketplace_pricing where singleton;
  end if;
  return new;
end $$;
-- PostgreSQL runs triggers in name order, after marketplace_purchase_price.
create trigger marketplace_snapshot_pack_price before insert on public.marketplace_purchases
  for each row execute function public.marketplace_snapshot_pack_price();

create or replace function public.marketplace_withdraw(p_owner uuid,p_amount bigint)
returns uuid language plpgsql security invoker set search_path=pg_catalog,public as $$
declare balance bigint; request_id uuid; destination text; qr text; threshold integer;
begin
  select withdrawal_min_paise into strict threshold from public.marketplace_pricing where singleton;
  if p_amount is null or p_amount<threshold then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text,34));
  select upi_id,qr_code_url into destination,qr from public.profiles where id=p_owner and is_banned is false;
  if destination is null and qr is null then return null; end if;
  select coalesce(sum(case when type='credit' and state='available' then amount_paise
                           when type='withdrawal' and state in ('hold','paid') then -amount_paise else 0 end),0)
  into balance from public.wallet_ledger where owner_id=p_owner;
  if balance < p_amount then return null; end if;
  insert into public.payout_requests(user_id,amount_paise,upi_id,qr_code_url) values(p_owner,p_amount,destination,qr)
    returning id into request_id;
  insert into public.wallet_ledger(owner_id,source_key,state,amount_paise,type,payout_id,description)
    values(p_owner,'withdrawal:'||request_id,'hold',p_amount,'withdrawal',request_id,'Withdrawal requested');
  return request_id;
end $$;
notify pgrst,'reload schema';
commit;
