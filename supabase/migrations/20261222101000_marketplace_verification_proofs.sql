begin;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('badge-proofs','badge-proofs',false,3145728,array['application/pdf','image/jpeg','image/png']);
create policy badge_proofs_server_only on storage.objects as restrictive for all to anon, authenticated
  using (bucket_id <> 'badge-proofs') with check (bucket_id <> 'badge-proofs');

alter table public.utility_verifications
  add column badge_kind text not null default 'legacy' check (badge_kind in ('legacy','talent','company')),
  add column organization_id uuid references public.organizations(id),
  add column proof_path text,
  add column document_deleted_at timestamptz,
  add constraint utility_badge_company_target check (badge_kind <> 'company' or organization_id is not null);

do $$
declare price_constraint text;
begin
  select conname into strict price_constraint from pg_constraint
  where conrelid='public.utility_orders'::regclass and contype='c'
    and pg_get_constraintdef(oid) like '%29900%';
  execute format('alter table public.utility_orders drop constraint %I',price_constraint);
end $$;
alter table public.utility_orders add constraint utility_order_product_price check (
  (product='resume_report' and document_id is not null and amount_paise=4900)
  or (product='pitch_pro' and document_id is null and amount_paise=14900)
  or (product='professional_verified' and document_id is null and amount_paise in (19900,29900,49900))
);
alter table public.utility_orders add column verification_reviewed_at timestamptz;

create or replace function public.utility_reserve_order(p_owner uuid,p_product text,p_document uuid,p_mode text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.utility_orders; price integer; approved_at timestamptz;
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
    case when badge_kind = 'legacy' then null else reviewed_at end
    into price, approved_at from public.utility_verifications where owner_id=p_owner and status='approved';
  if not found then raise exception 'Review must be approved before payment'; end if;
 end if;
 select * into o from public.utility_orders where owner_id=p_owner and product=p_product and mode=p_mode
  and (p_product <> 'professional_verified' or verification_reviewed_at is not distinct from approved_at)
  and (case when p_product='resume_report' then document_id=p_document else status in ('creating','created') or (status='paid' and expires_at>now()) end)
  order by created_at desc limit 1;
 if found then return to_jsonb(o)||'{"new_order":false}'::jsonb; end if;
 insert into public.utility_orders(owner_id,product,document_id,mode,amount_paise,verification_reviewed_at)
 values(p_owner,p_product,p_document,p_mode,price,approved_at) returning * into o;
 return to_jsonb(o)||'{"new_order":true}'::jsonb;
end $$;
notify pgrst,'reload schema';
commit;
