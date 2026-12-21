begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('company-proofs', 'company-proofs', false, 3145728, array['application/pdf', 'image/jpeg', 'image/png']);

create table public.marketplace_company_verifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id),
  business_name text not null,
  proof_type text not null check (proof_type in ('GST', 'Udyam', 'Visiting card', 'Shop photo')),
  storage_path text not null unique,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id)
);
create unique index marketplace_company_one_pending on public.marketplace_company_verifications(owner_id)
where status = 'pending';
alter table public.marketplace_company_verifications enable row level security;
revoke all on public.marketplace_company_verifications from public, anon, authenticated;
grant select, insert, update on public.marketplace_company_verifications to service_role;
notify pgrst, 'reload schema';
commit;
