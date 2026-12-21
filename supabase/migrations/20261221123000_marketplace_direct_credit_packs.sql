begin;

alter table public.profiles add column direct_contact_consent_at timestamptz;
revoke select(direct_contact_consent_at), insert(direct_contact_consent_at), update(direct_contact_consent_at) on public.profiles from anon, authenticated;

alter table public.marketplace_purchases
  drop constraint marketplace_purchases_product_check,
  add constraint marketplace_purchases_product_check check (product in (
    'boost','cv_blast','contact','unlimited','credits_10','credits_35','credits_100',
    'featured_job','talent_boost','project_lead'
  ));
-- Locate the original anonymous target check by its definition.
do $$
declare constraint_name text;
begin
  select conname into strict constraint_name from pg_constraint
  where conrelid='public.marketplace_purchases'::regclass and contype='c'
    and pg_get_constraintdef(oid) like '%target_id IS NOT NULL%';
  execute format('alter table public.marketplace_purchases drop constraint %I', constraint_name);
end $$;
alter table public.marketplace_purchases
  add constraint marketplace_purchase_target_required check (
    (product in ('boost','contact','featured_job','project_lead')) = (target_id is not null)
  ),
  alter column amount_paise drop expression;

create function public.marketplace_price_purchase()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
declare lead public.projects; consent timestamptz;
begin
  if new.product='project_lead' then
    select * into lead from public.projects where id=new.target_id and status='open' for update;
    if not found or lead.client_id is null or lead.client_id=new.owner_id or lead.budget is null then
      raise exception using errcode='22023',message='This project lead is unavailable.';
    end if;
    select direct_contact_consent_at into consent from public.profiles
      where id=lead.client_id and allow_recruiter_unlock and is_banned is false and mobile_number ~ '^[0-9]{10}$' for share;
    if consent is null then raise exception using errcode='22023',message='This client has not opted into contact sharing.'; end if;
    if new.mode='live' and (select count(*) from public.marketplace_purchases
      where product='project_lead' and target_id=lead.id and mode='live' and status in ('pending','paid')) >= 5 then
      raise exception using errcode='22023',message='All five lead slots are reserved.';
    end if;
    new.consent_at := consent;
    new.amount_paise := case when lead.budget < 10000 then 4900 else 9900 end;
    return new;
  end if;
  new.amount_paise := case new.product
    when 'boost' then 14900 when 'cv_blast' then 9900 when 'contact' then 2000 when 'unlimited' then 49900
    when 'credits_10' then 19900 when 'credits_35' then 49900 when 'credits_100' then 99900
    when 'featured_job' then 29900 when 'talent_boost' then 9900
  end;
  return new;
end $$;
create trigger marketplace_purchase_price before insert on public.marketplace_purchases
  for each row execute function public.marketplace_price_purchase();

create unique index marketplace_unique_active_project_lead
  on public.marketplace_purchases(owner_id,target_id,mode)
  where product='project_lead' and status in ('pending','paid');

create function public.marketplace_read_project_lead(p_owner uuid,p_project uuid)
returns text language sql security invoker set search_path=pg_catalog,public as $$
  select client.mobile_number from public.marketplace_purchases purchase
  join public.projects lead on lead.id=purchase.target_id
  join public.profiles client on client.id=lead.client_id
  join public.profiles viewer on viewer.id=purchase.owner_id
  where purchase.owner_id=p_owner and lead.id=p_project and purchase.product='project_lead'
    and purchase.mode='live' and purchase.status='paid'
    and client.allow_recruiter_unlock and client.is_banned is false and viewer.is_banned is false
    and client.direct_contact_consent_at=purchase.consent_at and client.mobile_number ~ '^[0-9]{10}$'
$$;
revoke all on function public.marketplace_read_project_lead(uuid,uuid) from public,anon,authenticated;
grant execute on function public.marketplace_read_project_lead(uuid,uuid) to service_role;

create function public.marketplace_purchase_term()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  if new.product='featured_job' and old.status='pending' and new.status='paid' then
    new.expires_at := now()+interval '15 days';
  end if;
  return new;
end $$;
create trigger marketplace_purchase_set_term before update on public.marketplace_purchases
  for each row execute function public.marketplace_purchase_term();

create table public.marketplace_credit_uses (
  purchase_id uuid not null references public.marketplace_purchases(id),
  candidate_id uuid not null references public.profiles(id),
  consent_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key(purchase_id,candidate_id,consent_at)
);
alter table public.marketplace_credit_uses enable row level security;
revoke all on public.marketplace_credit_uses from public,anon,authenticated;
grant select,insert on public.marketplace_credit_uses to service_role;

create function public.marketplace_credit_balance(p_owner uuid)
returns integer language sql security invoker set search_path=pg_catalog,public as $$
  select coalesce(sum(
    case p.product when 'credits_10' then 10 when 'credits_35' then 35 else 100 end -
    (select count(*) from public.marketplace_credit_uses u where u.purchase_id=p.id)
  ),0)::integer
  from public.marketplace_purchases p
  where p.owner_id=p_owner and p.status='paid' and p.mode='live' and p.expires_at>now()
    and p.product in ('credits_10','credits_35','credits_100')
$$;

create function public.marketplace_unlock_direct_contact(p_owner uuid,p_candidate uuid)
returns text language plpgsql security invoker set search_path=pg_catalog,public as $$
declare candidate public.profiles; pack uuid;
begin
  if p_owner=p_candidate then return null; end if;
  perform 1 from public.profiles where id=p_owner and is_banned is false and 'employer'=any(unlocked_roles)
    and mobile_number is not null and home_state is not null and home_district is not null;
  if not found then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text,81));
  select * into candidate from public.profiles
    where id=p_candidate and is_banned is false and allow_recruiter_unlock
      and direct_contact_consent_at is not null and mobile_number ~ '^[0-9]{10}$'
      and unlocked_roles && array['job_seeker','intern','freelancer']::text[] for share;
  if not found then return null; end if;

  select p.id into pack from public.marketplace_purchases p join public.marketplace_credit_uses u on u.purchase_id=p.id
    where p.owner_id=p_owner and p.status='paid' and p.mode='live'
      and u.candidate_id=p_candidate and u.consent_at=candidate.direct_contact_consent_at for share of p;
  if found then return candidate.mobile_number; end if;

  select p.id into pack from public.marketplace_purchases p
    where p.owner_id=p_owner and p.status='paid' and p.mode='live' and p.expires_at>now()
      and p.product in ('credits_10','credits_35','credits_100')
      and (select count(*) from public.marketplace_credit_uses u where u.purchase_id=p.id) <
        case p.product when 'credits_10' then 10 when 'credits_35' then 35 else 100 end
    order by p.expires_at,p.id limit 1 for update;
  if not found then return null; end if;
  insert into public.marketplace_credit_uses(purchase_id,candidate_id,consent_at)
    values(pack,p_candidate,candidate.direct_contact_consent_at);
  return candidate.mobile_number;
end $$;

create view public.marketplace_active_boosts with (security_invoker=true) as
  select owner_id,product,target_id,max(expires_at) as expires_at
  from public.marketplace_purchases
  where status='paid' and mode='live' and expires_at>now()
    and product in ('featured_job','talent_boost')
  group by owner_id,product,target_id;
revoke all on public.marketplace_active_boosts from public,anon,authenticated;
grant select on public.marketplace_active_boosts to service_role;

revoke all on function public.marketplace_credit_balance(uuid),
  public.marketplace_unlock_direct_contact(uuid,uuid) from public,anon,authenticated;
grant execute on function public.marketplace_credit_balance(uuid),
  public.marketplace_unlock_direct_contact(uuid,uuid) to service_role;
notify pgrst,'reload schema';
commit;
