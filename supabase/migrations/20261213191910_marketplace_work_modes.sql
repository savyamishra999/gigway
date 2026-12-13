begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

alter table public.jobs
  add column work_mode text not null default 'online' check (work_mode in ('online','local')),
  add column target_city text,
  add column target_area text,
  add column hiring_commission numeric(12,2) not null default 0 check (hiring_commission >= 0),
  add column is_boosted boolean not null default false,
  add column boost_expires_at timestamptz,
  add constraint jobs_marketplace_city_required check (work_mode <> 'local' or nullif(btrim(target_city),'') is not null);

alter table public.gigs
  add column work_mode text not null default 'online' check (work_mode in ('online','local')),
  add column target_city text,
  add column is_boosted boolean not null default false,
  add column boost_expires_at timestamptz,
  add constraint gigs_marketplace_city_required check (work_mode <> 'local' or nullif(btrim(target_city),'') is not null);

create index jobs_marketplace_mode_city_idx on public.jobs(work_mode,target_city) where status='active';
create index gigs_marketplace_mode_city_idx on public.gigs(work_mode,target_city) where status='active';

create function public.marketplace_protect_boost()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  if current_user in ('anon','authenticated') then
    if tg_op='INSERT' then
      if new.is_boosted or new.boost_expires_at is not null then raise insufficient_privilege; end if;
    elsif (new.is_boosted,new.boost_expires_at) is distinct from (old.is_boosted,old.boost_expires_at) then
      raise insufficient_privilege;
    end if;
  end if;
  return new;
end $$;
create trigger jobs_marketplace_protect_boost before insert or update on public.jobs for each row execute function public.marketplace_protect_boost();
create trigger gigs_marketplace_protect_boost before insert or update on public.gigs for each row execute function public.marketplace_protect_boost();

update public.job_applications set status='applied' where status='pending';
alter table public.job_applications
  alter column status set default 'applied',
  add column audio_intro_url text,
  add column referred_by_partner_id uuid references public.profiles(id) on delete set null,
  add column consultant_id uuid references public.profiles(id) on delete set null,
  add constraint job_applications_marketplace_status check (
    status in ('applied','viewed','shortlisted','interview','joined','rejected')
  );
create index job_applications_partner_idx on public.job_applications(referred_by_partner_id) where referred_by_partner_id is not null;
create index job_applications_consultant_idx on public.job_applications(consultant_id) where consultant_id is not null;

create function public.marketplace_protect_application()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  if current_user in ('anon','authenticated') then
    if tg_op='INSERT' then
      if new.status is distinct from 'applied' or new.audio_intro_url is not null or
         new.referred_by_partner_id is not null or new.consultant_id is not null then
        raise insufficient_privilege;
      end if;
    elsif (new.status,new.audio_intro_url,new.referred_by_partner_id,new.consultant_id,new.job_id,new.applicant_id)
      is distinct from (old.status,old.audio_intro_url,old.referred_by_partner_id,old.consultant_id,old.job_id,old.applicant_id) then
      raise insufficient_privilege;
    end if;
  end if;
  return new;
end $$;
create trigger job_applications_marketplace_protect before insert or update on public.job_applications
  for each row execute function public.marketplace_protect_application();

create table public.gig_partner_links (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.profiles(id) on delete cascade,
  item_type text not null check (item_type in ('service','job')),
  item_id uuid not null,
  base_price numeric(12,2) not null check (base_price >= 0),
  custom_margin numeric(12,2) not null default 0 check (custom_margin >= 0),
  final_price numeric(13,2) generated always as (base_price + custom_margin) stored,
  slug text not null unique check (slug ~ '^[a-z0-9-]{12,64}$'),
  clicks integer not null default 0 check (clicks >= 0),
  created_at timestamptz not null default now()
);
create index gig_partner_links_owner_idx on public.gig_partner_links(partner_id,created_at desc);
alter table public.gig_partner_links enable row level security;
revoke all on public.gig_partner_links from public,anon,authenticated;
grant select,insert,update on public.gig_partner_links to service_role;

create function public.marketplace_record_partner_click(p_slug text)
returns void language sql security invoker set search_path=pg_catalog,public as $$
  update public.gig_partner_links set clicks=clicks+1 where slug=p_slug and clicks<2147483647
$$;
revoke all on function public.marketplace_record_partner_click(text) from public,anon,authenticated;
grant execute on function public.marketplace_record_partner_click(text) to service_role;

create table public.marketplace_application_files (
  application_id uuid primary key references public.job_applications(id) on delete cascade,
  resume_path text not null,
  audio_path text
);
alter table public.marketplace_application_files enable row level security;
revoke all on public.marketplace_application_files from public,anon,authenticated;
grant select,insert on public.marketplace_application_files to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('marketplace-application-audio','marketplace-application-audio',false,2000000,array['audio/webm','audio/mpeg']);
create policy marketplace_application_audio_private on storage.objects
  as restrictive for all to anon,authenticated
  using (bucket_id <> 'marketplace-application-audio') with check (bucket_id <> 'marketplace-application-audio');

create function public.marketplace_apply_with_resume(p_owner uuid,p_job uuid,p_audio text default null)
returns uuid language plpgsql security invoker set search_path=pg_catalog,public as $$
declare result uuid; resume text;
begin
  select role_metadata #>> '{job_seeker,resumePath}' into resume
  from public.profiles where id=p_owner and is_banned is false and 'job_seeker'=any(unlocked_roles);
  if resume is null or split_part(resume,'/',1) <> p_owner::text then return null; end if;
  if p_audio is not null and split_part(p_audio,'/',1) <> p_owner::text then return null; end if;
  perform 1 from public.jobs where id=p_job and status='active'
   and client_id is distinct from p_owner and poster_id is distinct from p_owner for share;
  if not found then return null; end if;
  insert into public.job_applications(job_id,applicant_id,status) values (p_job,p_owner,'applied') returning id into result;
  insert into public.marketplace_application_files(application_id,resume_path,audio_path) values(result,resume,p_audio);
  if p_audio is not null then
    update public.job_applications set audio_intro_url='/api/marketplace/application-file/' || result || '?kind=audio' where id=result;
  end if;
  return result;
end $$;

create function public.marketplace_update_application(p_owner uuid,p_id uuid,p_status text)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  if p_status is null or p_status not in ('applied','viewed','shortlisted','interview','joined','rejected') then return false; end if;
  update public.job_applications a set status=p_status,updated_at=now()
  from public.jobs j where a.id=p_id and a.job_id=j.id and p_owner in (j.client_id,j.poster_id);
  return found;
end $$;
revoke all on function public.marketplace_apply_with_resume(uuid,uuid,text),public.marketplace_update_application(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.marketplace_apply_with_resume(uuid,uuid,text),public.marketplace_update_application(uuid,uuid,text) to service_role;

create table public.marketplace_service_orders (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.gigs(id),
  buyer_id uuid not null references public.profiles(id),
  seller_id uuid not null references public.profiles(id),
  partner_link_id uuid references public.gig_partner_links(id),
  quoted_price numeric(13,2) not null check(quoted_price >= 0),
  status text not null default 'requested' check(status in ('requested','active','delivered','approved','declined')),
  deliverable text check(char_length(deliverable) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(buyer_id <> seller_id)
);
create unique index marketplace_one_open_service_order on public.marketplace_service_orders(buyer_id,service_id) where status in ('requested','active','delivered');
create index marketplace_service_orders_seller on public.marketplace_service_orders(seller_id,created_at desc);
alter table public.marketplace_service_orders enable row level security;
revoke all on public.marketplace_service_orders from public,anon,authenticated;
grant select,insert,update on public.marketplace_service_orders to service_role;

create function public.marketplace_order_transition(p_owner uuid,p_id uuid,p_action text,p_deliverable text)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  update public.marketplace_service_orders
  set status=p_action,updated_at=now(),deliverable=case when p_action='delivered' then btrim(p_deliverable) else deliverable end
  where id=p_id and (
    (seller_id=p_owner and status='requested' and p_action in ('active','declined')) or
    (seller_id=p_owner and status='active' and p_action='delivered' and char_length(btrim(p_deliverable)) between 1 and 4000) or
    (buyer_id=p_owner and status='delivered' and p_action='approved')
  );
  return found;
end $$;
revoke all on function public.marketplace_order_transition(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.marketplace_order_transition(uuid,uuid,text,text) to service_role;

create table public.wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id),
  source_key text not null,
  state text not null check (state in ('hold','confirmed','reversed')),
  amount_paise bigint not null check (amount_paise >= 0),
  created_at timestamptz not null default now(),
  unique(owner_id,source_key,state)
);
alter table public.wallet_ledger enable row level security;
revoke all on public.wallet_ledger from public,anon,authenticated;
grant select on public.wallet_ledger to service_role;

create table public.marketplace_candidate_cv (
  id uuid primary key default gen_random_uuid(),
  consultant_id uuid not null references public.profiles(id),
  job_id uuid not null references public.jobs(id),
  candidate_name text not null check (char_length(candidate_name) between 1 and 100),
  phone text not null check (phone ~ '^[0-9]{10}$'),
  city text not null check (char_length(city) between 1 and 100),
  file_path text not null,
  created_at timestamptz not null default now()
);
create index marketplace_candidate_cv_owner_job on public.marketplace_candidate_cv(consultant_id,job_id);
alter table public.marketplace_candidate_cv enable row level security;
revoke all on public.marketplace_candidate_cv from public,anon,authenticated;
grant select,insert on public.marketplace_candidate_cv to service_role;

notify pgrst, 'reload schema';
commit;
