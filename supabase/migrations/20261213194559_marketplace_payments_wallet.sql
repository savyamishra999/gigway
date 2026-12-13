begin;
set local lock_timeout='5s';
alter table public.profiles
 add column allow_recruiter_unlock boolean not null default false,
 add column recruiter_consent_at timestamptz,
 add column receive_cv_blasts boolean not null default false,
 add column cv_blast_active boolean not null default false,
 add column cv_blast_expires_at timestamptz,
 add column consultant_unlock_credits integer not null default 0 check (consultant_unlock_credits >= 0),
 add column consultant_unlimited_until timestamptz,
 add column upi_id text,
 add column qr_code_url text;

create table public.orders (
 id uuid primary key default gen_random_uuid(),
 buyer_name text not null,
 buyer_phone text not null check (buyer_phone ~ '^[0-9]{10}$'),
 buyer_email text not null,
 buyer_user_id uuid references public.profiles(id),
 guest_token_hash text not null,
 service_id uuid not null references public.gigs(id),
 freelancer_id uuid not null references public.profiles(id),
 partner_id uuid references public.profiles(id),
 base_paise bigint not null check (base_paise > 0),
 margin_paise bigint not null check (margin_paise >= 0),
 platform_fee_paise bigint generated always as ((base_paise + 5) / 10) stored,
 total_paise bigint generated always as (base_paise + margin_paise) stored,
 razorpay_order_id text unique,
 razorpay_payment_id text unique,
 mode text not null check (mode in ('test','live')),
 payment_status text not null default 'pending' check (payment_status in ('pending','paid','refunded')),
 work_status text check (work_status in ('in_progress','delivered','approved','disputed')),
 delivery_notes text,
 created_at timestamptz not null default now()
);
create index orders_marketplace_buyer on public.orders(buyer_user_id,created_at desc);
create index orders_marketplace_seller on public.orders(freelancer_id,created_at desc);

create table public.unlocked_contacts (
 id uuid primary key default gen_random_uuid(),
 consultant_id uuid not null references public.profiles(id),
 candidate_id uuid not null references public.profiles(id),
 unlocked_at timestamptz not null default now(),
 unique(consultant_id,candidate_id),
 check (consultant_id <> candidate_id)
);

create table public.payout_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id),
 amount_paise bigint not null check (amount_paise >= 20000),
 upi_id text,
 qr_code_url text,
 status text not null default 'pending' check(status in ('pending','completed','rejected')),
 utr_number text unique,
 paid_at timestamptz,
 created_at timestamptz not null default now(),
 check (upi_id is not null or qr_code_url is not null),
 check (status <> 'completed' or (utr_number is not null and paid_at is not null))
);
create index payout_requests_pending on public.payout_requests(created_at) where status='pending';

alter table public.wallet_ledger
 add column order_id uuid references public.orders(id),
 add column payout_id uuid references public.payout_requests(id),
 add column type text not null default 'credit' check(type in ('credit','withdrawal')),
 add column description text not null default '';
alter table public.wallet_ledger drop constraint wallet_ledger_state_check;
alter table public.wallet_ledger add constraint wallet_ledger_state_check
 check (state in ('hold','available','paid','reversed'));
create unique index wallet_single_source on public.wallet_ledger(owner_id,source_key);

do $$
declare name text;
begin
 foreach name in array array['orders','unlocked_contacts','payout_requests'] loop
  execute format('alter table public.%I enable row level security',name);
  execute format('revoke all on public.%I from public,anon,authenticated',name);
  execute format('grant select,insert,update on public.%I to service_role',name);
 end loop;
end $$;
grant insert,update on public.wallet_ledger to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('marketplace-payout-qr','marketplace-payout-qr',false,1000000,array['image/png']);
create policy marketplace_payout_qr_private on storage.objects
 as restrictive for all to anon,authenticated
 using(bucket_id <> 'marketplace-payout-qr') with check(bucket_id <> 'marketplace-payout-qr');

create function public.marketplace_wallet_balance(p_owner uuid)
returns jsonb language sql security invoker set search_path=pg_catalog,public as $$
 select jsonb_build_object(
   'hold',coalesce(sum(amount_paise) filter(where type='credit' and state='hold'),0),
   'available',coalesce(sum(amount_paise) filter(where type='credit' and state='available'),0)
     -coalesce(sum(amount_paise) filter(where type='withdrawal' and state in ('hold','paid')),0)
 ) from public.wallet_ledger where owner_id=p_owner
$$;
revoke all on function public.marketplace_wallet_balance(uuid) from public,anon,authenticated;
grant execute on function public.marketplace_wallet_balance(uuid) to service_role;

create function public.marketplace_capture_order(p_id uuid,p_order text,p_payment text,p_amount bigint,p_refunded boolean)
returns text language plpgsql security invoker set search_path=pg_catalog,public as $$
declare o public.orders;
begin
 select * into o from public.orders where id=p_id for update;
 if not found or o.razorpay_order_id is distinct from p_order or o.total_paise is distinct from p_amount
  or p_order is null or p_payment is null or p_refunded is null
  or (o.razorpay_payment_id is not null and o.razorpay_payment_id <> p_payment) then
  raise exception 'Order or payment mismatch';
 end if;
 if o.payment_status='refunded' then return 'refunded'; end if;
 if p_refunded then
  perform pg_advisory_xact_lock(hashtextextended(id::text,34)) from
   (select distinct unnest(array[o.freelancer_id,o.partner_id]) id order by 1) owners where id is not null;
  update public.orders set payment_status='refunded',razorpay_payment_id=p_payment where id=p_id;
  update public.wallet_ledger set state='reversed' where order_id=p_id and type='credit';
  return 'refunded';
 end if;
 if o.payment_status='paid' then return 'paid'; end if;
 update public.orders set payment_status='paid',work_status='in_progress',razorpay_payment_id=p_payment where id=p_id;
 if o.mode='live' then
  insert into public.wallet_ledger(owner_id,source_key,state,amount_paise,order_id,description)
  values(o.freelancer_id,'seller:'||p_id,'hold',o.base_paise-o.platform_fee_paise,p_id,'Service earnings');
  if o.partner_id is not null and o.margin_paise > 0 then
   insert into public.wallet_ledger(owner_id,source_key,state,amount_paise,order_id,description)
   values(o.partner_id,'partner:'||p_id,'hold',o.margin_paise,p_id,'Partner margin');
  end if;
 end if;
 return 'paid';
end $$;

create function public.marketplace_order_work(p_owner uuid,p_id uuid,p_guest_hash text,p_action text,p_delivery text)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
declare o public.orders;
begin
 select * into o from public.orders where id=p_id and payment_status='paid' for update;
 if not found then return false; end if;
 if p_action='delivered' and o.work_status='in_progress' and p_owner=o.freelancer_id
   and char_length(btrim(p_delivery)) between 1 and 4000 then
  update public.orders set work_status='delivered',delivery_notes=btrim(p_delivery) where id=p_id;
  return true;
 end if;
 if p_action='approved' and o.work_status='delivered'
  and (p_owner=o.buyer_user_id or p_guest_hash=o.guest_token_hash) then
  update public.orders set work_status='approved' where id=p_id;
  update public.wallet_ledger set state='available' where order_id=p_id and state='hold';
  return true;
 end if;
 return false;
end $$;

create function public.marketplace_withdraw(p_owner uuid,p_amount bigint)
returns uuid language plpgsql security invoker set search_path=pg_catalog,public as $$
declare balance bigint; request_id uuid; destination text; qr text;
begin
 if p_amount is null or p_amount<20000 then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,34));
 select upi_id,qr_code_url into destination,qr from public.profiles where id=p_owner and is_banned is false;
 if destination is null and qr is null then return null; end if;
 select coalesce(sum(case when type='credit' and state='available' then amount_paise
                          when type='withdrawal' and state in ('hold','paid') then -amount_paise else 0 end),0)
 into balance from public.wallet_ledger where owner_id=p_owner;
 if balance < p_amount then return null; end if;
 insert into public.payout_requests(user_id,amount_paise,upi_id,qr_code_url) values(p_owner,p_amount,destination,qr)
 returning id into request_id;
 insert into public.wallet_ledger(owner_id,source_key,state,amount_paise,type,payout_id,description)
 values(p_owner,'withdrawal:'||request_id,'hold',p_amount,'withdrawal',request_id,'Withdrawal requested');
 return request_id;
end $$;

create function public.marketplace_finish_payout(p_id uuid,p_utr text,p_reject boolean)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
declare p public.payout_requests;
begin
 select * into p from public.payout_requests where id=p_id and status='pending' for update;
 if not found or p_reject is null then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(p.user_id::text,34));
 if not p_reject and (p_utr is null or p_utr !~ '^[A-Za-z0-9-]{6,64}$') then return false; end if;
 if not p_reject and (public.marketplace_wallet_balance(p.user_id)->>'available')::bigint < 0 then return false; end if;
 update public.payout_requests set status=case when p_reject then 'rejected' else 'completed' end,
  utr_number=case when p_reject then null else upper(p_utr) end,paid_at=case when p_reject then null else now() end where id=p_id;
 update public.wallet_ledger set state=case when p_reject then 'reversed' else 'paid' end where payout_id=p_id and type='withdrawal';
 return true;
end $$;

revoke all on function public.marketplace_capture_order(uuid,text,text,bigint,boolean), public.marketplace_order_work(uuid,uuid,text,text,text),
 public.marketplace_withdraw(uuid,bigint), public.marketplace_finish_payout(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.marketplace_capture_order(uuid,text,text,bigint,boolean), public.marketplace_order_work(uuid,uuid,text,text,text),
 public.marketplace_withdraw(uuid,bigint), public.marketplace_finish_payout(uuid,text,boolean) to service_role;

create table public.marketplace_purchases (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.profiles(id),
 product text not null check(product in ('boost','cv_blast','contact','unlimited')),
 target_id uuid,
 consent_at timestamptz,
 amount_paise bigint generated always as (case product when 'boost' then 14900 when 'cv_blast' then 9900 when 'contact' then 2000 when 'unlimited' then 49900 end) stored,
 mode text not null check(mode in ('test','live')),
 status text not null default 'pending' check(status in ('pending','paid','refunded')),
 checkout_order text unique,
 checkout_payment text unique,
 expires_at timestamptz,
 created_at timestamptz not null default now(),
 check((product in ('boost','contact')) = (target_id is not null)),
 check(product <> 'cv_blast' or consent_at is not null)
);
alter table public.marketplace_purchases enable row level security;
revoke all on public.marketplace_purchases from public,anon,authenticated;
grant select,insert,update on public.marketplace_purchases to service_role;
create index marketplace_purchases_access on public.marketplace_purchases(owner_id,product,target_id,expires_at) where status='paid' and mode='live';

create function public.marketplace_set_purchase(p_id uuid,p_order text,p_payment text,p_amount bigint,p_refunded boolean)
returns text language plpgsql security invoker set search_path=pg_catalog,public as $$
declare p public.marketplace_purchases; cutoff timestamptz;
begin
 select * into p from public.marketplace_purchases where id=p_id for update;
 if not found or p_order is null or p_payment is null or p_refunded is null or
  p.checkout_order is distinct from p_order or p_amount is distinct from p.amount_paise or
  (p.checkout_payment is not null and p.checkout_payment <> p_payment) then raise exception 'Purchase mismatch'; end if;
 if p.status='refunded' then return 'refunded'; end if;
 if p.status='paid' and not p_refunded then return 'paid'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p.owner_id::text || ':' || p.product || ':' || coalesce(p.target_id::text,''),52));
 update public.marketplace_purchases set status=case when p_refunded then 'refunded' else 'paid' end,checkout_payment=p_payment,
  expires_at=case when p_refunded then null when p.product='contact' then null else now()+interval '30 days' end where id=p_id;
 if p.mode='test' then return case when p_refunded then 'refunded' else 'paid' end; end if;
 select max(expires_at) into cutoff from public.marketplace_purchases
  where owner_id=p.owner_id and product=p.product and target_id is not distinct from p.target_id and mode='live' and status='paid';
 if p.product='boost' then
  update public.gigs set is_boosted=coalesce(cutoff>now(),false),boost_expires_at=cutoff where id=p.target_id and freelancer_id=p.owner_id;
 elsif p.product='cv_blast' then
  update public.profiles set allow_recruiter_unlock=case when not p_refunded then true else allow_recruiter_unlock end,
   cv_blast_active=coalesce(cutoff>now(),false),cv_blast_expires_at=cutoff
   where id=p.owner_id and recruiter_consent_at=p.consent_at;
 elsif p.product='unlimited' then
  update public.profiles set consultant_unlimited_until=cutoff where id=p.owner_id;
 elsif p.product='contact' then
  if not p_refunded and exists(select 1 from public.profiles where id=p.target_id and allow_recruiter_unlock and recruiter_consent_at=p.consent_at) then
   insert into public.unlocked_contacts(consultant_id,candidate_id) values(p.owner_id,p.target_id) on conflict do nothing;
  elsif p_refunded and not exists(select 1 from public.marketplace_purchases
   where owner_id=p.owner_id and product='contact' and target_id=p.target_id and status='paid' and mode='live') then
   delete from public.unlocked_contacts where consultant_id=p.owner_id and candidate_id=p.target_id;
  end if;
 end if;
 return case when p_refunded then 'refunded' else 'paid' end;
end $$;
revoke all on function public.marketplace_set_purchase(uuid,text,text,bigint,boolean) from public,anon,authenticated;
grant execute on function public.marketplace_set_purchase(uuid,text,text,bigint,boolean) to service_role;

do $$
declare actor text; field text;
begin
 foreach actor in array array['anon','authenticated'] loop
  foreach field in array array['allow_recruiter_unlock','recruiter_consent_at','receive_cv_blasts','cv_blast_active','cv_blast_expires_at','consultant_unlock_credits','consultant_unlimited_until','upi_id','qr_code_url'] loop
   if has_column_privilege(actor,'public.profiles',field,'SELECT') or has_column_privilege(actor,'public.profiles',field,'INSERT') or
      has_column_privilege(actor,'public.profiles',field,'UPDATE') then raise exception 'Unexpected browser grant on %',field; end if;
  end loop;
 end loop;
end $$;

notify pgrst,'reload schema';
commit;
