begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Preserve existing effective column privileges without extending table grants
-- to the newly collected contact and role fields.
do $$
declare actor text; verb text; cols text;
begin
  foreach actor in array array['public','anon','authenticated'] loop
    foreach verb in array array['SELECT','INSERT','UPDATE','REFERENCES'] loop
      if exists (
        select 1 from pg_class c cross join lateral aclexplode(coalesce(c.relacl, acldefault('r',c.relowner))) a
        where c.oid='public.profiles'::regclass and a.privilege_type=verb
          and a.grantee=case when actor='public' then 0 else to_regrole(actor)::oid end
      ) then
        select string_agg(quote_ident(attname), ', ') into cols from pg_attribute
          where attrelid='public.profiles'::regclass and attnum>0 and not attisdropped;
        execute format('revoke %s on public.profiles from %s',verb,actor);
        execute format('grant %s (%s) on public.profiles to %s',verb,cols,actor);
      end if;
    end loop;
  end loop;
end $$;

alter table public.profiles
  add column mobile_number text check (mobile_number ~ '^[0-9]{10}$'),
  add column if not exists city text,
  add column contact_email text,
  add column active_role text check (active_role in ('employer','freelancer','job_seeker','gig_partner','consultant')),
  add column unlocked_roles text[] not null default '{}' check (
    unlocked_roles <@ array['employer','freelancer','job_seeker','gig_partner','consultant']::text[]
    and array_position(unlocked_roles,null) is null
  ),
  add column role_metadata jsonb not null default '{}' check (jsonb_typeof(role_metadata)='object'),
  add column if not exists onboarding_completed boolean default false;
create index profiles_marketplace_city_idx on public.profiles(city);
update public.profiles set active_role='freelancer', onboarding_completed=false where active_role is null;
grant select, update on public.profiles to service_role;

do $$
declare actor text; field text; verb text;
begin
  foreach actor in array array['anon','authenticated'] loop
    foreach field in array array['mobile_number','contact_email','active_role','unlocked_roles','role_metadata'] loop
      foreach verb in array array['SELECT','INSERT','UPDATE'] loop
        if has_column_privilege(actor,'public.profiles',field,verb) then
          raise exception 'Unexpected inherited profile privilege: % % %',actor,field,verb;
        end if;
      end loop;
    end loop;
  end loop;
end $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('marketplace-onboarding','marketplace-onboarding',false,3000000,array['application/pdf','audio/wav']);
create policy marketplace_onboarding_storage_private on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'marketplace-onboarding') with check (bucket_id <> 'marketplace-onboarding');

create function public.marketplace_set_role(p_owner uuid,p_role text,p_data jsonb)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  update public.profiles
  set active_role=p_role,
      unlocked_roles=case when p_role=any(unlocked_roles) then unlocked_roles else array_append(unlocked_roles,p_role) end,
      role_metadata=case when p_data is null then role_metadata else role_metadata || jsonb_build_object(p_role,p_data) end,
      onboarding_completed=true,
      profile_completed=true
  where id=p_owner and is_banned is not true and mobile_number is not null and city is not null and username is not null
    and ((p_data is null and p_role=any(unlocked_roles)) or (p_data is not null and not p_role=any(unlocked_roles)));
  return found;
end $$;
revoke all on function public.marketplace_set_role(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.marketplace_set_role(uuid,text,jsonb) to service_role;
notify pgrst, 'reload schema';
commit;
