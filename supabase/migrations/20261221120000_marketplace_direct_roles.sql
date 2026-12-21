begin;

alter table public.profiles
  drop constraint profiles_active_role_check,
  add constraint profiles_active_role_check check (
    active_role in ('employer', 'freelancer', 'job_seeker', 'intern', 'gig_partner', 'consultant')
  ),
  drop constraint profiles_unlocked_roles_check,
  add constraint profiles_unlocked_roles_check check (
    unlocked_roles <@ array['employer', 'freelancer', 'job_seeker', 'intern', 'gig_partner', 'consultant']::text[]
    and array_position(unlocked_roles, null) is null
  );

create table public.marketplace_smart_applications (
  application_id uuid primary key references public.job_applications(id) on delete cascade,
  card jsonb not null check (jsonb_typeof(card) = 'object')
);
alter table public.marketplace_smart_applications enable row level security;
revoke all on public.marketplace_smart_applications from public, anon, authenticated;
grant select, insert on public.marketplace_smart_applications to service_role;

alter table public.marketplace_application_files alter column resume_path drop not null;

create function public.marketplace_apply_with_smart_card(p_owner uuid, p_job uuid, p_audio text default null)
returns uuid language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  application uuid;
  candidate public.profiles;
  listing public.jobs;
  details jsonb;
begin
  if p_audio is not null and split_part(p_audio, '/', 1) <> p_owner::text then return null; end if;
  select * into candidate from public.profiles
   where id = p_owner and is_banned is false and mobile_number is not null
     and home_state is not null and home_district is not null for share;
  if not found then return null; end if;

  select * into listing from public.jobs
   where id = p_job and status = 'active'
     and client_id is distinct from p_owner and poster_id is distinct from p_owner for share;
  if not found then return null; end if;

  if listing.listing_type = 'internship' and 'intern' = any(candidate.unlocked_roles) then
    details := candidate.role_metadata #> '{intern,smart_card}';
  end if;
  if details is null and 'job_seeker' = any(candidate.unlocked_roles) then
    details := candidate.role_metadata #> '{job_seeker,smart_card}';
  end if;
  if details is null or jsonb_typeof(details) <> 'object' then return null; end if;

  insert into public.job_applications(job_id, applicant_id, status)
    values (p_job, p_owner, 'applied') returning id into application;
  insert into public.marketplace_smart_applications(application_id, card)
    values (application, jsonb_build_object(
      'qualification', details->>'qualification', 'experience', details->>'experience',
      'skills', details->'skills', 'amount', details->'amount', 'college', details->>'college'
    ));
  if p_audio is not null then
    insert into public.marketplace_application_files(application_id, audio_path) values (application, p_audio);
    update public.job_applications set audio_intro_url = '/api/marketplace/application-file/' || application || '?kind=audio'
      where id = application;
  end if;
  return application;
end $$;
revoke all on function public.marketplace_apply_with_smart_card(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.marketplace_apply_with_smart_card(uuid,uuid,text) to service_role;

notify pgrst, 'reload schema';
commit;
