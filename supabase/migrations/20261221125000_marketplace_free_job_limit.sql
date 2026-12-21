begin;
alter table public.jobs add column requires_featured_payment boolean not null default false;
create table public.marketplace_free_job_posts (
  job_id uuid primary key,
  owner_id uuid not null,
  posted_at timestamptz not null default now()
);
create index marketplace_free_job_posts_month on public.marketplace_free_job_posts(owner_id,posted_at);
alter table public.marketplace_free_job_posts enable row level security;
revoke all on public.marketplace_free_job_posts from public,anon,authenticated;
grant select,insert on public.marketplace_free_job_posts to service_role;
insert into public.marketplace_free_job_posts(job_id,owner_id,posted_at)
  select id,coalesce(poster_id,client_id),created_at from public.jobs
  where coalesce(poster_id,client_id) is not null and created_at is not null;

create function public.marketplace_limit_free_job()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare owner uuid := coalesce(new.poster_id,new.client_id);
        month_start timestamptz := date_trunc('month',now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
  if tg_op='INSERT' then
    new.requires_featured_payment := false;
    if owner is null then return new; end if;
    perform pg_advisory_xact_lock(hashtextextended(owner::text,82));
    if (select count(*) from public.marketplace_free_job_posts where owner_id=owner and posted_at>=month_start) >= 2 then
      new.requires_featured_payment := true;
      new.status := 'draft';
    else
      insert into public.marketplace_free_job_posts(job_id,owner_id) values(new.id,owner);
    end if;
  elsif old.requires_featured_payment then
    new.requires_featured_payment := true;
    if new.status='active' and old.status is distinct from 'active' and not exists(
      select 1 from public.marketplace_purchases p where p.target_id=old.id
        and p.owner_id=coalesce(old.poster_id,old.client_id) and p.product='featured_job'
        and p.status='paid' and p.mode='live'
    ) then
      raise exception using errcode='42501',message='A featured listing payment is required to publish.';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.marketplace_limit_free_job() from public,anon,authenticated;
create trigger marketplace_limit_free_job before insert or update of status,requires_featured_payment on public.jobs
  for each row execute function public.marketplace_limit_free_job();

create function public.marketplace_publish_featured_job()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  if new.product <> 'featured_job' or new.mode <> 'live' or new.status is not distinct from old.status then return new; end if;
  if new.status='paid' then
    update public.jobs set status='active'
      where id=new.target_id and coalesce(poster_id,client_id)=new.owner_id and requires_featured_payment and status='draft';
  elsif new.status='refunded' and not exists (
    select 1 from public.marketplace_purchases p where p.target_id=new.target_id and p.owner_id=new.owner_id
      and p.product='featured_job' and p.status='paid' and p.mode='live'
  ) then
    update public.jobs set status='draft'
      where id=new.target_id and coalesce(poster_id,client_id)=new.owner_id and requires_featured_payment and status='active';
  end if;
  return new;
end $$;
create trigger marketplace_publish_featured_job after update on public.marketplace_purchases
  for each row execute function public.marketplace_publish_featured_job();
notify pgrst,'reload schema';
commit;
