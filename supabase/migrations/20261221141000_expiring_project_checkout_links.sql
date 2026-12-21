begin;
alter table public.marketplace_purchases
  add column provider_link_id text unique,
  add column provider_link_url text,
  add column provider_link_expires_at timestamptz,
  add constraint marketplace_project_provider_link_fields check (
    (provider_link_id is null and provider_link_url is null and provider_link_expires_at is null)
    or (product = 'project_lead' and provider_link_id is not null and provider_link_url is not null and provider_link_expires_at is not null)
  );
create index marketplace_pending_project_links on public.marketplace_purchases(provider_link_expires_at)
where status = 'pending' and provider_link_id is not null;

create or replace function public.marketplace_release_unopened_leads() returns integer
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare released integer;
begin
  update public.marketplace_purchases set status = 'expired'
  where product = 'project_lead' and status = 'pending' and provider_link_id is null
    and checkout_order is null and checkout_payment is null
    and created_at < now() - interval '30 minutes';
  get diagnostics released = row_count;
  return released;
end;
$$;
notify pgrst, 'reload schema';
commit;
