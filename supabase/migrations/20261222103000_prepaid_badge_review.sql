begin;
alter table public.utility_verifications add column verification_request_key uuid unique;
alter table public.utility_orders add column verification_request_key uuid;
update public.utility_verifications set verification_request_key=gen_random_uuid()
where badge_kind <> 'legacy' and status='pending' and proof_path is not null;

create or replace function public.utility_reserve_order(p_owner uuid,p_product text,p_document uuid,p_mode text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.utility_orders; price integer; approved_at timestamptz; request_key uuid;
begin
 if p_mode not in ('test','live') then raise exception 'Invalid mode'; end if;
 if p_product not in ('resume_report','pitch_pro','professional_verified') then raise exception 'Invalid product'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,702));
 if p_product='resume_report' then
  if not exists(select 1 from public.utility_documents where id=p_document and owner_id=p_owner and kind='resume' and status='ready') then raise exception 'Report not found'; end if;
  price:=4900;
 else
  if p_document is not null then raise exception 'Invalid document'; end if;
  price:=14900;
 end if;
 if p_product='professional_verified' then
  select case badge_kind when 'company' then 49900 when 'talent' then 19900 else 29900 end,
    case when badge_kind = 'legacy' then null else reviewed_at end,
    verification_request_key into price, approved_at, request_key from public.utility_verifications where owner_id=p_owner and (status='approved' or (status='pending' and verification_request_key is not null and proof_path is not null));
  if not found then raise exception 'Submit your verification proof before payment'; end if;
 end if;
 select * into o from public.utility_orders where owner_id=p_owner and product=p_product and mode=p_mode
  and (p_product <> 'professional_verified' or (request_key is not null and verification_request_key=request_key) or (request_key is null and verification_request_key is null and verification_reviewed_at is not distinct from approved_at))
  and (case when p_product='resume_report' then document_id=p_document else status in ('creating','created') or (status='paid' and (expires_at>now() or (request_key is not null and expires_at is null))) end)
  order by created_at desc limit 1;
 if found then return to_jsonb(o)||'{"new_order":false}'::jsonb; end if;
 insert into public.utility_orders(owner_id,product,document_id,mode,amount_paise,verification_reviewed_at,verification_request_key)
 values(p_owner,p_product,p_document,p_mode,price,approved_at,request_key) returning * into o;
 return to_jsonb(o)||'{"new_order":true}'::jsonb;
end $$;

create function marketplace_private.defer_new_badge_expiry() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 if new.verification_request_key is not null and new.verification_reviewed_at is null and new.status='paid' and old.status <> 'paid' then
  new.expires_at := null;
 end if;
 return new;
end $$;
create trigger defer_new_badge_expiry before update of status on public.utility_orders
for each row execute function marketplace_private.defer_new_badge_expiry();

create function marketplace_private.activate_paid_badge_after_review() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 if new.verification_request_key is null or old.status=new.status then return new; end if;
 if old.status='pending' and new.status in ('approved','rejected') then
  if new.reviewed_at is null or not exists (
   select 1 from public.utility_orders where owner_id=new.owner_id and product='professional_verified'
     and verification_request_key=new.verification_request_key and status='paid'
     and mode=coalesce(nullif(current_setting('app.badge_review_mode',true),''),'live')
  ) then raise exception using errcode='22023',message='Confirm payment before reviewing this proof.'; end if;
  if new.status='approved' then
   update public.utility_orders set verification_reviewed_at=new.reviewed_at, expires_at=now()+interval '365 days'
   where owner_id=new.owner_id and product='professional_verified'
     and verification_request_key=new.verification_request_key and status='paid' and expires_at is null
     and mode=coalesce(nullif(current_setting('app.badge_review_mode',true),''),'live');
  end if;
 end if;
 return new;
end $$;
create trigger activate_paid_badge_after_review after update of status on public.utility_verifications
for each row execute function marketplace_private.activate_paid_badge_after_review();

create function public.utility_review_verification(p_owner uuid,p_admin uuid,p_status text,p_reason text,p_mode text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare reviewed public.utility_verifications;
begin
 if p_mode not in ('live','test') or p_status not in ('approved','rejected') then return null; end if;
 perform set_config('app.badge_review_mode',p_mode,true);
 update public.utility_verifications set status=p_status,reason=p_reason,reviewed_by=p_admin,reviewed_at=now(),updated_at=now(),
  verification_request_key=case when status='approved' and p_status='rejected' then null else verification_request_key end
 where owner_id=p_owner and (badge_kind='legacy' or status='pending' or (status='approved' and p_status='rejected'))
 returning * into reviewed;
 return to_jsonb(reviewed);
end $$;
revoke all on function public.utility_review_verification(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.utility_review_verification(uuid,uuid,text,text,text) to service_role;
notify pgrst,'reload schema';
commit;
