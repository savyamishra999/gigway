begin;

alter table public.jobs
  add column openings integer not null default 1 check (openings between 1 and 10000),
  add column is_claimed boolean not null default true,
  add column owner_id uuid references public.profiles(id) on delete set null,
  add column source_note text;

alter table public.job_applications add column viewed_at timestamptz, add column contact_share boolean not null default false;
alter table public.proposals add column viewed_at timestamptz;
alter table public.projects add column target_state text, add column target_district text,
  add column work_mode text not null default 'online' check (work_mode in ('online','local'));

create table public.marketplace_job_claims (
  job_id uuid not null references public.jobs(id) on delete cascade,
  requester_id uuid not null references public.profiles(id) on delete cascade,
  proof text not null check (length(proof) between 10 and 1000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default current_timestamp,
  primary key(job_id,requester_id)
);
alter table public.marketplace_job_claims enable row level security;
revoke all on public.marketplace_job_claims from public,anon,authenticated;
grant select,insert,update on public.marketplace_job_claims to service_role;

create function public.marketplace_approve_job_claim(p_job uuid,p_requester uuid)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  perform 1 from public.jobs where id=p_job and is_claimed=false and status='active' for update;
  if not found then return false; end if;
  perform 1 from public.marketplace_job_claims c join public.profiles p on p.id=c.requester_id
    where c.job_id=p_job and c.requester_id=p_requester and c.status='pending' and p.is_banned=false;
  if not found then return false; end if;
  update public.jobs set is_claimed=true, owner_id=p_requester,client_id=p_requester,poster_id=p_requester where id=p_job;
  update public.marketplace_job_claims set status=case when requester_id=p_requester then 'approved' else 'rejected' end
    where job_id=p_job and status='pending';
  return true;
end $$;
revoke all on function public.marketplace_approve_job_claim(uuid,uuid) from public,anon,authenticated;
grant execute on function public.marketplace_approve_job_claim(uuid,uuid) to service_role;

create table marketplace_private.applicant_contact_unlocks (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  application_id uuid not null references public.job_applications(id) on delete cascade,
  pack_id uuid references public.marketplace_purchases(id),
  primary key(owner_id,application_id)
);
grant select,insert,update on marketplace_private.applicant_contact_unlocks to service_role;

create function public.marketplace_unlock_applicant(p_owner uuid,p_application uuid)
returns text language plpgsql security invoker set search_path=pg_catalog,public as $$
declare candidate public.profiles; application public.job_applications; pack uuid;
begin
  select a.* into application from public.job_applications a join public.jobs j on j.id=a.job_id
    where a.id=p_application and j.is_claimed and j.client_id=p_owner and a.contact_share for share of a,j;
  if not found then return null; end if;
  select * into candidate from public.profiles where id=application.applicant_id and is_banned=false and mobile_number ~ '^[0-9]{10}$' for share;
  if not found then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text,81));
  if exists(select 1 from marketplace_private.applicant_contact_unlocks u
    left join public.marketplace_purchases p on p.id=u.pack_id
    where u.owner_id=p_owner and u.application_id=p_application and (u.pack_id is null or p.status='paid'))
  then return candidate.mobile_number; end if;
  if (select count(*) from marketplace_private.applicant_contact_unlocks where owner_id=p_owner and pack_id is null) >= 3 then
    select p.id into pack from public.marketplace_purchases p where p.owner_id=p_owner and p.status='paid'
      and p.mode='live' and p.expires_at>current_timestamp and p.product in ('credits_10','credits_35','credits_100')
      and (select count(*) from public.marketplace_credit_uses u where u.purchase_id=p.id) <
        case p.product when 'credits_10' then 10 when 'credits_35' then 35 else 100 end
    order by p.expires_at,p.id limit 1 for update;
    if not found then return null; end if;
    insert into public.marketplace_credit_uses(purchase_id,candidate_id,consent_at)
      values(pack,candidate.id,application.created_at) on conflict do nothing;
  end if;
  insert into marketplace_private.applicant_contact_unlocks(owner_id,application_id,pack_id) values(p_owner,p_application,pack)
    on conflict(owner_id,application_id) do update set pack_id=excluded.pack_id;
  return candidate.mobile_number;
end $$;
revoke all on function public.marketplace_unlock_applicant(uuid,uuid) from public,anon,authenticated;
grant execute on function public.marketplace_unlock_applicant(uuid,uuid) to service_role;

create function marketplace_private.protect_public_job_claim()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
  if current_user in ('anon','authenticated') and (
    (tg_op='INSERT' and (not new.is_claimed or new.owner_id is not null or new.source_note is not null)) or
    (tg_op='UPDATE' and (new.is_claimed,new.owner_id,new.source_note) is distinct from (old.is_claimed,old.owner_id,old.source_note))
  ) then raise insufficient_privilege; end if;
  return new;
end $$;
create trigger marketplace_protect_public_job_claim before insert or update on public.jobs
for each row execute function marketplace_private.protect_public_job_claim();

alter table public.marketplace_purchases
  drop constraint marketplace_purchases_product_check,
  add constraint marketplace_purchases_product_check check (product in (
    'boost','cv_blast','contact','unlimited','credits_10','credits_35','credits_100',
    'featured_job','talent_boost','project_lead','extra_apply_5'
  ));

-- Run after the existing price triggers.
create function marketplace_private.price_extra_applies()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
  new.amount_paise := 14900;
  return new;
end $$;
create trigger zz_marketplace_price_extra_applies before insert on public.marketplace_purchases
for each row when (new.product='extra_apply_5') execute function marketplace_private.price_extra_applies();

create function marketplace_private.extra_applies_no_expiry()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
  new.expires_at := null;
  return new;
end $$;
create trigger zz_marketplace_extra_applies_no_expiry before update on public.marketplace_purchases
for each row when (new.product='extra_apply_5') execute function marketplace_private.extra_applies_no_expiry();

create table marketplace_private.apply_usage (
  kind text not null check (kind in ('job','project')),
  application_id uuid not null,
  listing_id uuid not null,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  month_start date not null,
  submitted_at timestamptz not null,
  pack_id uuid references public.marketplace_purchases(id),
  returned_at timestamptz,
  primary key (kind,application_id)
);
create index apply_usage_month on marketplace_private.apply_usage(owner_id,month_start) where pack_id is null;
create index apply_usage_pack on marketplace_private.apply_usage(pack_id) where pack_id is not null and returned_at is null;
grant select,insert,update on marketplace_private.apply_usage to service_role;
grant usage on schema marketplace_private to service_role;

-- Count earlier applications in the current India calendar month without creating paid debits.
insert into marketplace_private.apply_usage(kind,application_id,listing_id,owner_id,month_start,submitted_at)
select 'job',a.id,a.job_id,a.applicant_id,date_trunc('month',a.created_at at time zone 'Asia/Kolkata')::date,a.created_at
from public.job_applications a join public.profiles p on p.id=a.applicant_id
where a.job_id is not null and a.created_at >= (date_trunc('month',current_timestamp at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')
union all
select 'project',a.id,a.project_id,a.freelancer_id,date_trunc('month',a.created_at at time zone 'Asia/Kolkata')::date,a.created_at
from public.proposals a join public.profiles p on p.id=a.freelancer_id
where a.project_id is not null and a.created_at >= (date_trunc('month',current_timestamp at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata');

create function marketplace_private.consume_apply()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
declare payload jsonb := to_jsonb(new); owner uuid; listing uuid; pack uuid;
  period date := date_trunc('month',current_timestamp at time zone 'Asia/Kolkata')::date;
begin
  owner := (payload->>tg_argv[1])::uuid;
  listing := (payload->>tg_argv[2])::uuid;
  perform pg_advisory_xact_lock(hashtextextended(owner::text,14905));
  if (select count(*) from marketplace_private.apply_usage where owner_id=owner and month_start=period and pack_id is null) >= 2 then
    select p.id into pack from public.marketplace_purchases p
    where p.owner_id=owner and p.product='extra_apply_5' and p.mode='live' and p.status='paid'
      and (select count(*) from marketplace_private.apply_usage u where u.pack_id=p.id and u.returned_at is null) < 5
    order by p.created_at,p.id limit 1 for update of p;
    if pack is null then raise exception using errcode='PT402',message='Extra apply credits required.'; end if;
  end if;
  insert into marketplace_private.apply_usage(kind,application_id,listing_id,owner_id,month_start,submitted_at,pack_id)
  values(tg_argv[0],new.id,listing,owner,period,current_timestamp,pack);
  return new;
end $$;
create trigger marketplace_job_apply_quota after insert on public.job_applications
for each row execute function marketplace_private.consume_apply('job','applicant_id','job_id');
create trigger marketplace_project_apply_quota after insert on public.proposals
for each row execute function marketplace_private.consume_apply('project','freelancer_id','project_id');

create function marketplace_private.track_apply_view()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
  if old.viewed_at is not null then new.viewed_at := old.viewed_at;
  elsif new.status is distinct from old.status then new.viewed_at := current_timestamp;
  end if;
  return new;
end $$;
create trigger marketplace_job_apply_view before update of status,viewed_at on public.job_applications
for each row execute function marketplace_private.track_apply_view();
create trigger marketplace_project_apply_view before update of status,viewed_at on public.proposals
for each row execute function marketplace_private.track_apply_view();

create function public.marketplace_return_unused_applies()
returns integer language plpgsql security invoker set search_path=pg_catalog,public as $$
declare changed integer;
begin
  update marketplace_private.apply_usage u set returned_at=current_timestamp
  where u.pack_id is not null and u.returned_at is null and (
    (u.kind='job' and (
      not exists(select 1 from public.jobs j where j.id=u.listing_id and j.status='active')
      or (u.submitted_at <= current_timestamp-interval '7 days' and exists(
        select 1 from public.job_applications a where a.id=u.application_id
          and (a.viewed_at is null or a.viewed_at > u.submitted_at+interval '7 days')))
    )) or
    (u.kind='project' and (
      not exists(select 1 from public.projects p where p.id=u.listing_id and p.status='open')
      or (u.submitted_at <= current_timestamp-interval '7 days' and exists(
        select 1 from public.proposals a where a.id=u.application_id
          and (a.viewed_at is null or a.viewed_at > u.submitted_at+interval '7 days')))
    ))
  );
  get diagnostics changed = row_count;
  return changed;
end $$;

create function public.marketplace_apply_quick(p_owner uuid,p_job uuid,p_audio text default null)
returns uuid language plpgsql security invoker set search_path=pg_catalog,public as $$
declare application uuid; candidate public.profiles;
begin
  if p_audio is not null and split_part(p_audio,'/',1)<>p_owner::text then return null; end if;
  select * into candidate from public.profiles where id=p_owner and is_banned=false
    and mobile_number ~ '^[0-9]{10}$' and home_state is not null and home_district is not null for share;
  if not found then return null; end if;
  perform 1 from public.jobs where id=p_job and status='active'
    and poster_id is distinct from p_owner and client_id is distinct from p_owner for share;
  if not found then return null; end if;
  insert into public.job_applications(job_id,applicant_id,status) values(p_job,p_owner,'applied') returning id into application;
  insert into public.marketplace_smart_applications(application_id,card)
    values(application,jsonb_build_object('experience',candidate.experience_years,'skills',candidate.skills));
  if p_audio is not null then
    insert into public.marketplace_application_files(application_id,audio_path) values(application,p_audio);
    update public.job_applications set audio_intro_url='/api/marketplace/application-file/'||application||'?kind=audio' where id=application;
  end if;
  return application;
end $$;

revoke all on function public.marketplace_apply_quick(uuid,uuid,text),public.marketplace_return_unused_applies() from public,anon,authenticated;
grant execute on function public.marketplace_apply_quick(uuid,uuid,text),public.marketplace_return_unused_applies() to service_role;

create table public.marketplace_project_application_audio (
  application_id uuid primary key references public.proposals(id) on delete cascade,
  storage_path text not null
);
alter table public.marketplace_project_application_audio enable row level security;
revoke all on public.marketplace_project_application_audio from public,anon,authenticated;
grant select,insert on public.marketplace_project_application_audio to service_role;
create function public.marketplace_apply_to_project(p_owner uuid,p_project uuid,p_audio text default null)
returns uuid language plpgsql security invoker set search_path=pg_catalog,public as $$
declare application uuid; listing public.projects;
begin
  if p_audio is not null and split_part(p_audio,'/',1)<>p_owner::text then return null; end if;
  perform 1 from public.profiles where id=p_owner and is_banned=false
    and mobile_number ~ '^[0-9]{10}$' and home_state is not null and home_district is not null for share;
  if not found then return null; end if;
  select * into listing from public.projects where id=p_project and status='open' and client_id is distinct from p_owner for share;
  if not found then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text || p_project::text,14906));
  if exists(select 1 from public.proposals where project_id=p_project and freelancer_id=p_owner) then
    raise unique_violation using message='Already applied';
  end if;
  insert into public.proposals(project_id,freelancer_id,bid_amount,estimated_days,cover_letter,status)
    values(p_project,p_owner,coalesce(listing.budget,0),null,'','pending') returning id into application;
  if p_audio is not null then
    insert into public.marketplace_project_application_audio(application_id,storage_path) values(application,p_audio);
  end if;
  return application;
end $$;
revoke all on function public.marketplace_apply_to_project(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.marketplace_apply_to_project(uuid,uuid,text) to service_role;
revoke all on function marketplace_private.consume_apply(),marketplace_private.price_extra_applies(),marketplace_private.extra_applies_no_expiry(),marketplace_private.track_apply_view() from public,anon,authenticated;

notify pgrst,'reload schema';
commit;
