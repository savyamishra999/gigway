begin;
set local lock_timeout = '5s';

alter table public.profiles add column whatsapp_outreach_opt_in_at timestamptz;
revoke select (whatsapp_outreach_opt_in_at), update (whatsapp_outreach_opt_in_at)
  on public.profiles from public, anon, authenticated;

create function public.clear_whatsapp_outreach_for_new_number()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  new.whatsapp_outreach_opt_in_at := null;
  return new;
end;
$$;
revoke all on function public.clear_whatsapp_outreach_for_new_number() from public, anon, authenticated;

create trigger clear_whatsapp_outreach_for_new_number before update of mobile_number on public.profiles
for each row when (old.mobile_number is distinct from new.mobile_number)
execute function public.clear_whatsapp_outreach_for_new_number();

create function public.marketplace_admin_overview()
returns jsonb
language sql stable security invoker set search_path = pg_catalog, public
as $$
  with services as (
    select coalesce(sum(total_paise), 0) as gross, coalesce(sum(platform_fee_paise), 0) as commission
    from public.orders where mode = 'live' and payment_status = 'paid'
  ), hiring as (
    select coalesce(sum(amount_paise), 0) as gross, coalesce(sum(platform_fee_paise), 0) as commission
    from public.marketplace_hiring_orders where mode = 'live' and status = 'paid'
  ), utilities as (
    select coalesce(sum(amount_paise), 0) as gross
    from public.marketplace_purchases where mode = 'live' and status = 'paid'
  ), badges as (
    select coalesce(sum(amount_paise), 0) as gross
    from public.utility_orders where mode = 'live' and status = 'paid' and product = 'professional_verified'
  )
  select jsonb_build_object(
    'gross_paise', s.gross + h.gross + u.gross + b.gross,
    'commission_paise', s.commission + h.commission,
    'pending_paise', (select coalesce(sum(amount_paise), 0) from public.payout_requests where status = 'pending'),
    'hold_paise', (select coalesce(sum(amount_paise), 0) from public.wallet_ledger where type = 'credit' and state = 'hold')
  )
  from services s cross join hiring h cross join utilities u cross join badges b
$$;

revoke all on function public.marketplace_admin_overview() from public, anon, authenticated;
grant execute on function public.marketplace_admin_overview() to service_role;
notify pgrst, 'reload schema';
commit;
