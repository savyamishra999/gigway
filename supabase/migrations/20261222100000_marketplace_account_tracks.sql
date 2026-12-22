begin;
alter table public.profiles add column account_track text not null default 'legacy';
alter table public.profiles alter column account_track set default 'unassigned';
alter table public.profiles add constraint marketplace_account_track_check check (
  account_track = 'legacy'
  or (account_track = 'unassigned' and cardinality(unlocked_roles) = 0 and active_role is null)
  or (account_track = 'employer' and unlocked_roles = array['employer']::text[] and active_role is not null and active_role = 'employer')
  or (account_track = 'talent' and unlocked_roles <@ array['freelancer','job_seeker','intern']::text[]
      and active_role is not null and active_role = any(unlocked_roles))
);

create function marketplace_private.protect_account_track() returns trigger
language plpgsql security invoker set search_path = pg_catalog as $$
begin
  if current_user in ('anon','authenticated') and
     ((tg_op = 'INSERT' and new.account_track <> 'unassigned')
       or (tg_op = 'UPDATE' and new.account_track is distinct from old.account_track)) then
    raise insufficient_privilege using message = 'Account track is managed by onboarding.';
  end if;
  return new;
end;
$$;
revoke all on function marketplace_private.protect_account_track() from public, anon, authenticated;
create trigger protect_account_track before insert or update of account_track on public.profiles
for each row execute function marketplace_private.protect_account_track();

create or replace function public.marketplace_set_role(p_owner uuid,p_role text,p_data jsonb)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
declare requested_track text;
begin
  if p_role not in ('employer','freelancer','job_seeker','intern') then return false; end if;
  requested_track := case when p_role='employer' then 'employer' else 'talent' end;
  update public.profiles set
    account_track = case when account_track = 'unassigned' then requested_track else account_track end,
    active_role=p_role,
    unlocked_roles=case when p_role=any(unlocked_roles) then unlocked_roles else array_append(unlocked_roles,p_role) end,
    role_metadata=case when p_data is null then role_metadata else role_metadata || jsonb_build_object(p_role,p_data) end,
    onboarding_completed=true,
    profile_completed=true
  where id=p_owner and is_banned is not true and mobile_number is not null and city is not null and username is not null
    and account_track in ('legacy','unassigned',requested_track)
    and ((p_data is null and p_role=any(unlocked_roles)) or (p_data is not null and not p_role=any(unlocked_roles)));
  return found;
end $$;
revoke all on function public.marketplace_set_role(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.marketplace_set_role(uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
