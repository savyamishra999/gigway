begin;
create table public.marketplace_activation_events (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  journey text not null check (journey in ('browse','apply_job','apply_project','apply_internship','post_job','post_project','offer_service','edit_profile')),
  stage text not null check (stage in ('signed_in','action_opened','form_started','save_failed','save_succeeded')),
  created_at timestamptz not null default now(),
  primary key(owner_id,journey,stage)
);
create index marketplace_activation_recent on public.marketplace_activation_events(created_at,journey,stage);
alter table public.marketplace_activation_events enable row level security;
revoke all on public.marketplace_activation_events from public,anon,authenticated;
grant select,insert on public.marketplace_activation_events to service_role;
create function public.marketplace_activation_overview()
returns table(journey text,stage text,accounts bigint)
language sql stable security invoker set search_path=pg_catalog,public as $$
  select e.journey,e.stage,count(*)
  from public.marketplace_activation_events e
  where e.created_at >= current_timestamp - interval '30 days'
  group by e.journey,e.stage
$$;
revoke all on function public.marketplace_activation_overview() from public,anon,authenticated;
grant execute on function public.marketplace_activation_overview() to service_role;
notify pgrst,'reload schema';
commit;
