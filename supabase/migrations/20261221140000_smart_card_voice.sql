begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('smart-card-voice', 'smart-card-voice', false, 960044, array['audio/wav']);

create table public.marketplace_smart_card_voice (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  storage_path text not null unique,
  share_with_employers boolean not null default false,
  duration_seconds numeric not null check (duration_seconds > 0 and duration_seconds <= 30)
);
alter table public.marketplace_smart_card_voice enable row level security;
revoke all on public.marketplace_smart_card_voice from public, anon, authenticated;
grant select, insert, update, delete on public.marketplace_smart_card_voice to service_role;
notify pgrst, 'reload schema';
commit;
