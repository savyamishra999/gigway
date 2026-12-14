begin;
set local lock_timeout='5s';
create table public.marketplace_hiring_orders (
 id uuid primary key default gen_random_uuid(),
 application_id uuid not null references public.job_applications(id),
 employer_id uuid not null references public.profiles(id),
 recipient_id uuid not null references public.profiles(id),
 amount_paise bigint not null check(amount_paise between 100 and 1000000000),
 platform_fee_paise bigint generated always as ((amount_paise+2)/4) stored,
 mode text not null check(mode in ('test','live')),
 provider_order text unique,
 provider_payment text unique,
 status text not null default 'pending' check(status in ('pending','paid','refunded')),
 created_at timestamptz not null default now(),
 unique(application_id,mode)
);
alter table public.marketplace_hiring_orders enable row level security;
revoke all on public.marketplace_hiring_orders from public,anon,authenticated;
grant select,insert,update on public.marketplace_hiring_orders to service_role;

create function public.marketplace_apply_with_referral(p_owner uuid,p_job uuid,p_audio text,p_slug text,p_cover_letter text default null)
returns uuid language plpgsql security invoker set search_path=pg_catalog,public as $$
declare result uuid; referrer uuid; recruiter boolean;
begin
 if p_slug is not null then
  select l.partner_id,'consultant'=any(p.unlocked_roles) and not ('gig_partner'=any(p.unlocked_roles))
   into referrer,recruiter from public.gig_partner_links l join public.profiles p on p.id=l.partner_id
   join public.jobs j on j.id=l.item_id
   where l.slug=p_slug and l.item_type='job' and l.item_id=p_job and p.is_banned is false
   and j.status='active' and p_owner is distinct from j.client_id and p_owner is distinct from j.poster_id
   and p.unlocked_roles && array['gig_partner','consultant']::text[]
   and l.partner_id<>p_owner and l.partner_id is distinct from j.client_id and l.partner_id is distinct from j.poster_id;
  if referrer is null then return null; end if;
 end if;
 if p_cover_letter is not null then
  if referrer is null or length(p_cover_letter)>5000 then return null; end if;
  insert into public.job_applications(job_id,applicant_id,cover_letter,status)
   values(p_job,p_owner,p_cover_letter,'applied') returning id into result;
 else
  result:=public.marketplace_apply_with_resume(p_owner,p_job,p_audio);
 end if;
 if result is not null and referrer is not null then
  update public.job_applications set referred_by_partner_id=case when not recruiter then referrer end,
   consultant_id=case when recruiter then referrer end where id=result;
 end if;
 return result;
end $$;

create function public.marketplace_reserve_hiring(p_owner uuid,p_application uuid,p_mode text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare a public.job_applications; j public.jobs; h public.marketplace_hiring_orders; recipient uuid;
begin
 select * into a from public.job_applications where id=p_application for update;
 if not found or a.status is distinct from 'joined' or a.joined_at is null then return null; end if;
 select * into j from public.jobs where id=a.job_id for share;
 if not found or p_owner is null or (j.client_id is distinct from p_owner and j.poster_id is distinct from p_owner) then return null; end if;
 select * into h from public.marketplace_hiring_orders where application_id=a.id and mode=p_mode;
 if found then
  if h.employer_id is distinct from p_owner then return null; end if;
  return to_jsonb(h)||jsonb_build_object('fresh',false);
 end if;
 recipient:=coalesce(a.consultant_id,a.referred_by_partner_id);
 if recipient is null or recipient=p_owner or recipient=a.applicant_id or recipient in (j.client_id,j.poster_id)
  or not exists(select 1 from public.profiles where id=recipient and is_banned is false and unlocked_roles && array['gig_partner','consultant']::text[])
  or j.hiring_commission is null or j.hiring_commission<1 then return null; end if;
 insert into public.marketplace_hiring_orders(application_id,employer_id,recipient_id,amount_paise,mode)
 values(a.id,p_owner,recipient,round(j.hiring_commission*100)::bigint,p_mode) returning * into h;
 return to_jsonb(h)||jsonb_build_object('fresh',true);
end $$;

create function public.marketplace_settle_hiring(p_id uuid,p_order text,p_payment text,p_amount bigint,p_refund boolean)
returns text language plpgsql security invoker set search_path=pg_catalog,public as $$
declare h public.marketplace_hiring_orders;
begin
 select * into h from public.marketplace_hiring_orders where id=p_id for update;
 if not found or p_order is null or p_payment is null or p_refund is null or h.provider_order is distinct from p_order
  or h.amount_paise is distinct from p_amount or (h.provider_payment is not null and h.provider_payment<>p_payment) then
  raise exception 'Hiring payment mismatch';
 end if;
 if h.status='refunded' then return 'refunded'; end if;
 if p_refund then
  perform pg_advisory_xact_lock(hashtextextended(h.recipient_id::text,34));
  update public.marketplace_hiring_orders set status='refunded',provider_payment=p_payment where id=h.id;
  update public.wallet_ledger set state='reversed' where owner_id=h.recipient_id and source_key='hiring:'||h.id;
  return 'refunded';
 end if;
 if h.status='paid' then return 'paid'; end if;
 update public.marketplace_hiring_orders set status='paid',provider_payment=p_payment where id=h.id;
 if h.mode='live' then
  insert into public.wallet_ledger(owner_id,source_key,state,amount_paise,hiring_application_id,description)
   values(h.recipient_id,'hiring:'||h.id,'hold',h.amount_paise-h.platform_fee_paise,h.application_id,'Hiring referral commission');
 end if;
 return 'paid';
end $$;
revoke all on function public.marketplace_apply_with_referral(uuid,uuid,text,text,text),public.marketplace_reserve_hiring(uuid,uuid,text),
 public.marketplace_settle_hiring(uuid,text,text,bigint,boolean) from public,anon,authenticated;
grant execute on function public.marketplace_apply_with_referral(uuid,uuid,text,text,text),public.marketplace_reserve_hiring(uuid,uuid,text),
 public.marketplace_settle_hiring(uuid,text,text,bigint,boolean) to service_role;
notify pgrst,'reload schema';
commit;
