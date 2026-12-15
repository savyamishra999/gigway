begin;
set local lock_timeout = '5s';

alter table public.profiles add column candidate_pitch_consent_at timestamptz;
alter table public.profiles add column candidate_pitch_voice boolean not null default false;
revoke select (candidate_pitch_consent_at, candidate_pitch_voice),
  insert (candidate_pitch_consent_at, candidate_pitch_voice),
  update (candidate_pitch_consent_at, candidate_pitch_voice) on public.profiles from public, anon, authenticated;

create table public.marketplace_candidate_pitches (
  slug text primary key default replace(gen_random_uuid()::text, '-', ''),
  partner_id uuid not null references public.profiles(id) on delete cascade,
  candidate_id uuid not null references public.profiles(id) on delete cascade,
  consent_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (partner_id,candidate_id,consent_at),
  check (partner_id <> candidate_id)
);
create table public.marketplace_pitch_invites (
  id uuid primary key default gen_random_uuid(),
  pitch_slug text references public.marketplace_candidate_pitches(slug) on delete set null,
  job_id uuid not null references public.jobs(id) on delete cascade,
  candidate_id uuid not null references public.profiles(id) on delete cascade,
  employer_id uuid not null references public.profiles(id) on delete cascade,
  interview_at timestamptz not null,
  instructions text not null check (length(instructions) between 1 and 600),
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  application_id uuid references public.job_applications(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (job_id,candidate_id)
);
create index marketplace_pitch_invites_inbox on public.marketplace_pitch_invites(candidate_id,created_at desc);
create index marketplace_pitch_invites_sender on public.marketplace_pitch_invites(employer_id,created_at desc);
alter table public.marketplace_candidate_pitches enable row level security;
alter table public.marketplace_pitch_invites enable row level security;
revoke all on public.marketplace_candidate_pitches, public.marketplace_pitch_invites from public, anon, authenticated;
grant select, insert, update on public.marketplace_candidate_pitches, public.marketplace_pitch_invites to service_role;

create view public.marketplace_pitch_directory with (security_invoker = true) as
select id,
  case when split_part(btrim(full_name), ' ', 1) ~ '^[[:alpha:]''-]{1,60}$'
    then split_part(btrim(full_name), ' ', 1) else 'Candidate' end as first_name,
  role_metadata #>> '{job_seeker,highest_qualification}' as highest_qualification,
  role_metadata #>> '{job_seeker,candidate_type}' as candidate_type,
  safe.skills,
  array_to_string(safe.skills, ' ') as skills_search,
  home_state, home_district,
  candidate_pitch_voice and coalesce(role_metadata #>> '{job_seeker,audioPath}', '') like id::text || '/%.wav' as has_voice
from public.profiles
cross join lateral (
  select array(select skill from unnest(coalesce(profiles.skills,'{}'::text[])) as items(skill)
    where skill ~ '^[[:alnum:] ./&+#-]{1,60}$'
      and length(regexp_replace(skill,'[^0-9]','','g')) < 5 and skill !~* '(https?://|www\.)'
    limit 20) as skills
) safe
where allow_recruiter_unlock and candidate_pitch_consent_at is not null and not is_banned
  and 'job_seeker' = any(unlocked_roles)
  and nullif(role_metadata #>> '{job_seeker,highest_qualification}', '') is not null
  and role_metadata #>> '{job_seeker,candidate_type}' in ('job','internship','both');
revoke all on public.marketplace_pitch_directory from public, anon, authenticated;
grant select on public.marketplace_pitch_directory to service_role;

create function public.marketplace_save_candidate_pitch_profile(
  p_candidate uuid, p_qualification text, p_type text, p_recruiter boolean, p_share boolean, p_voice boolean
) returns boolean language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  update public.profiles
  set role_metadata = jsonb_set(role_metadata, '{job_seeker}', coalesce(role_metadata->'job_seeker','{}'::jsonb)
       || jsonb_build_object('highest_qualification',p_qualification,'candidate_type',p_type)),
      allow_recruiter_unlock = p_recruiter,
      recruiter_consent_at = case when p_recruiter then coalesce(recruiter_consent_at, now()) end,
      cv_blast_active = p_recruiter and cv_blast_active,
      cv_blast_expires_at = case when p_recruiter then cv_blast_expires_at end,
      candidate_pitch_consent_at = case when p_share then coalesce(candidate_pitch_consent_at, now()) end,
      candidate_pitch_voice = p_share and p_voice
  where id=p_candidate and not is_banned and 'job_seeker'=any(unlocked_roles)
    and length(p_qualification) between 1 and 100 and p_type in ('job','internship','both')
    and p_recruiter is not null and p_share is not null and p_voice is not null and (p_recruiter or not p_share);
  return found;
end;
$$;

create function public.marketplace_create_candidate_pitch(p_partner uuid,p_candidate uuid)
returns text language plpgsql security invoker set search_path = pg_catalog, public as $$
declare consent timestamptz; result text;
begin
  if p_partner=p_candidate or not exists(select 1 from public.profiles where id=p_partner and not is_banned and 'gig_partner'=any(unlocked_roles)) then return null; end if;
  select p.candidate_pitch_consent_at into consent from public.profiles p
    join public.marketplace_pitch_directory d on d.id=p.id where p.id=p_candidate for share of p;
  if not found then return null; end if;
  insert into public.marketplace_candidate_pitches(partner_id,candidate_id,consent_at)
    values(p_partner,p_candidate,consent)
    on conflict(partner_id,candidate_id,consent_at) do update set consent_at=excluded.consent_at
    returning slug into result;
  return result;
end;
$$;

create function public.marketplace_invite_pitch_candidate(p_employer uuid,p_slug text,p_candidate uuid,p_job uuid,p_at timestamptz,p_instructions text)
returns uuid language plpgsql security invoker set search_path = pg_catalog, public as $$
declare result uuid;
begin
  if p_at is null or p_at<=now() or p_at>now()+interval '90 days' or p_instructions is null
    or length(p_instructions) not between 1 and 600 then return null; end if;
  perform 1 from public.marketplace_candidate_pitches l
    join public.profiles c on c.id=l.candidate_id and c.candidate_pitch_consent_at=l.consent_at
    join public.marketplace_pitch_directory d on d.id=c.id
    join public.profiles p on p.id=l.partner_id and not p.is_banned and 'gig_partner'=any(p.unlocked_roles)
    join public.profiles e on e.id=p_employer and not e.is_banned and 'employer'=any(e.unlocked_roles)
    join public.jobs j on j.id=p_job and (j.client_id=e.id or j.poster_id=e.id)
    where l.slug=p_slug and c.id=p_candidate and e.id not in (c.id,p.id)
      and p.id is distinct from j.client_id and p.id is distinct from j.poster_id
      and c.id is distinct from j.client_id and c.id is distinct from j.poster_id
      and j.status='active' and j.hiring_commission>=1 and d.candidate_type in (j.listing_type,'both')
    for share of c,j;
  if not found or exists(select 1 from public.job_applications where job_id=p_job and applicant_id=p_candidate) then return null; end if;
  insert into public.marketplace_pitch_invites(pitch_slug,job_id,candidate_id,employer_id,interview_at,instructions)
    values(p_slug,p_job,p_candidate,p_employer,p_at,p_instructions)
    on conflict(job_id,candidate_id) do update
      set pitch_slug=excluded.pitch_slug, employer_id=excluded.employer_id, interview_at=excluded.interview_at,
          instructions=excluded.instructions, status='pending', created_at=now()
      where marketplace_pitch_invites.status='declined'
        or (marketplace_pitch_invites.status='pending' and marketplace_pitch_invites.interview_at<=now())
    returning id into result;
  if result is null then
    select id into result from public.marketplace_pitch_invites
      where job_id=p_job and candidate_id=p_candidate and employer_id=p_employer and pitch_slug=p_slug and status='pending';
  end if;
  return result;
end;
$$;

create function public.marketplace_respond_pitch_invite(p_candidate uuid,p_invite uuid,p_accept boolean)
returns boolean language plpgsql security invoker set search_path = pg_catalog, public as $$
declare invite public.marketplace_pitch_invites; application uuid; partner uuid;
begin
  select * into invite from public.marketplace_pitch_invites where id=p_invite and candidate_id=p_candidate for update;
  if not found or p_accept is null then return false; end if;
  if invite.status<>'pending' then return invite.status=case when p_accept then 'accepted' else 'declined' end; end if;
  if p_accept then
    select p.id into partner from public.marketplace_candidate_pitches l
      join public.profiles c on c.id=l.candidate_id and c.candidate_pitch_consent_at=l.consent_at
      join public.marketplace_pitch_directory d on d.id=c.id
      join public.profiles p on p.id=l.partner_id and not p.is_banned and 'gig_partner'=any(p.unlocked_roles)
      join public.jobs j on j.id=invite.job_id and (j.client_id=invite.employer_id or j.poster_id=invite.employer_id)
      join public.profiles e on e.id=invite.employer_id and not e.is_banned and 'employer'=any(e.unlocked_roles)
      where l.slug=invite.pitch_slug and c.id=p_candidate and j.status='active' and j.hiring_commission>=1
        and d.candidate_type in (j.listing_type,'both') and invite.interview_at>now()
        and p.id is distinct from j.client_id and p.id is distinct from j.poster_id
        and c.id is distinct from j.client_id and c.id is distinct from j.poster_id
      for share of c,j;
    if partner is null then return false; end if;
    -- Accepting an interview creates an attributed application without attaching personal files.
    insert into public.job_applications(job_id,applicant_id,status,referred_by_partner_id)
      values(invite.job_id,p_candidate,'interview',partner)
      on conflict(job_id,applicant_id) do nothing returning id into application;
    if application is null then return false; end if;
  end if;
  update public.marketplace_pitch_invites set status=case when p_accept then 'accepted' else 'declined' end,
    application_id=application where id=p_invite;
  return true;
end;
$$;

revoke all on function public.marketplace_save_candidate_pitch_profile(uuid,text,text,boolean,boolean,boolean),
  public.marketplace_create_candidate_pitch(uuid,uuid),
  public.marketplace_invite_pitch_candidate(uuid,text,uuid,uuid,timestamptz,text),
  public.marketplace_respond_pitch_invite(uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.marketplace_save_candidate_pitch_profile(uuid,text,text,boolean,boolean,boolean),
  public.marketplace_create_candidate_pitch(uuid,uuid),
  public.marketplace_invite_pitch_candidate(uuid,text,uuid,uuid,timestamptz,text),
  public.marketplace_respond_pitch_invite(uuid,uuid,boolean) to service_role;
notify pgrst,'reload schema';
commit;
