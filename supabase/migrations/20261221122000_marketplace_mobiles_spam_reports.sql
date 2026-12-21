begin;

-- Preserve existing contact data. One row per legacy duplicate group anchors the
-- unique index, while the trigger rejects new claims against every legacy row.
alter table public.profiles add column legacy_duplicate_mobile boolean not null default false;
with ranked as (
  select id, row_number() over (partition by mobile_number order by created_at nulls last, id) as position
  from public.profiles where mobile_number is not null
)
update public.profiles p set legacy_duplicate_mobile = true
from ranked r where r.id = p.id and r.position > 1;

create unique index profiles_mobile_number_unique on public.profiles(mobile_number)
  where mobile_number is not null and not legacy_duplicate_mobile;

create schema if not exists marketplace_private;
revoke all on schema marketplace_private from public, anon;
create function marketplace_private.guard_new_mobile_claim()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  if tg_op = 'UPDATE' and new.mobile_number is not distinct from old.mobile_number then
    new.legacy_duplicate_mobile := old.legacy_duplicate_mobile;
    return new;
  end if;
  new.legacy_duplicate_mobile := false;
  if new.mobile_number is not null and exists (
    select 1 from public.profiles where mobile_number = new.mobile_number and id <> new.id
  ) then
    raise unique_violation using message = 'This mobile number is already in use.', constraint = 'profiles_mobile_number_unique';
  end if;
  return new;
end;
$$;
revoke all on function marketplace_private.guard_new_mobile_claim() from public, anon, authenticated;
create trigger guard_new_mobile_claim before insert or update of mobile_number, legacy_duplicate_mobile
on public.profiles for each row execute function marketplace_private.guard_new_mobile_claim();

create table public.marketplace_job_spam_reports (
  job_id uuid not null references public.jobs(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(job_id, reporter_id)
);
alter table public.marketplace_job_spam_reports enable row level security;
revoke all on public.marketplace_job_spam_reports from public, anon, authenticated;
grant select, insert on public.marketplace_job_spam_reports to service_role;

create function public.marketplace_report_job(p_reporter uuid, p_job uuid)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  perform 1 from public.profiles where id=p_reporter and is_banned is false
    and mobile_number is not null and home_state is not null and home_district is not null;
  if not found then return false; end if;
  perform 1 from public.jobs where id=p_job and status='active'
    and client_id is distinct from p_reporter and poster_id is distinct from p_reporter for update;
  if not found then return false; end if;

  insert into public.marketplace_job_spam_reports(job_id,reporter_id)
    values(p_job,p_reporter) on conflict do nothing;
  if (select count(*) from public.marketplace_job_spam_reports where job_id=p_job) >= 3 then
    update public.jobs set status='closed' where id=p_job;
  end if;
  return true;
end $$;
revoke all on function public.marketplace_report_job(uuid,uuid) from public, anon, authenticated;
grant execute on function public.marketplace_report_job(uuid,uuid) to service_role;

create view public.marketplace_flagged_jobs with (security_invoker = true) as
  select job_id, count(*) as reports, max(created_at) as latest_report
  from public.marketplace_job_spam_reports group by job_id;
revoke all on public.marketplace_flagged_jobs from public, anon, authenticated;
grant select on public.marketplace_flagged_jobs to service_role;

notify pgrst, 'reload schema';
commit;
