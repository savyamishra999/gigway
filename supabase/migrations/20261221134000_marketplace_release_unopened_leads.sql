begin;
alter table public.marketplace_purchases drop constraint marketplace_purchases_status_check;
alter table public.marketplace_purchases add constraint marketplace_purchases_status_check
  check (status in ('pending', 'paid', 'refunded', 'expired'));

create function public.marketplace_release_unopened_leads() returns integer
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare released integer;
begin
  update public.marketplace_purchases set status = 'expired'
  where product = 'project_lead' and status = 'pending'
    and checkout_order is null and checkout_payment is null
    and created_at < now() - interval '30 minutes';
  get diagnostics released = row_count;
  return released;
end;
$$;
revoke all on function public.marketplace_release_unopened_leads() from public, anon, authenticated;
grant execute on function public.marketplace_release_unopened_leads() to service_role;
notify pgrst, 'reload schema';
commit;
