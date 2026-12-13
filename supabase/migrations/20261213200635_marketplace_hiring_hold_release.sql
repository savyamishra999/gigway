begin;
set local lock_timeout='5s';
alter table public.job_applications add column joined_at timestamptz;
alter table public.wallet_ledger
 add column hiring_application_id uuid references public.job_applications(id),
 add column release_at timestamptz,
 add column disputed_at timestamptz,
 add constraint wallet_hiring_release_only check (release_at is null or (hiring_application_id is not null and type='credit' and order_id is null));
create index wallet_hiring_holds_due on public.wallet_ledger(release_at)
 where type='credit' and state='hold' and disputed_at is null and release_at is not null;
create index wallet_hiring_application on public.wallet_ledger(hiring_application_id) where hiring_application_id is not null;

create function public.marketplace_stamp_join()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 if old.status is distinct from 'joined' and new.status='joined' then new.joined_at=now();
 elsif new.status is distinct from 'joined' then new.joined_at=null;
 else new.joined_at=old.joined_at;
 end if;
 return new;
end $$;
create trigger marketplace_stamp_join before update of status,joined_at on public.job_applications
 for each row execute function public.marketplace_stamp_join();

create function public.marketplace_sync_hiring_hold()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 update public.wallet_ledger
 set release_at=case when new.status='joined' then new.joined_at+interval '7 days' else null end
 where hiring_application_id=new.id and type='credit' and state='hold' and order_id is null;
 return null;
end $$;
create trigger marketplace_sync_hiring_hold after update of status on public.job_applications
 for each row when(old.status is distinct from new.status) execute function public.marketplace_sync_hiring_hold();

create function public.marketplace_schedule_hiring_credit()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 if new.hiring_application_id is not null and new.type='credit' and new.state='hold' then
  select joined_at+interval '7 days' into new.release_at
  from public.job_applications where id=new.hiring_application_id and status='joined' for share;
 end if;
 return new;
end $$;
create trigger marketplace_schedule_hiring_credit before insert on public.wallet_ledger
 for each row execute function public.marketplace_schedule_hiring_credit();

create function public.marketplace_release_hiring_holds()
returns integer language plpgsql security invoker set search_path=pg_catalog,public as $$
declare released integer;
begin
 update public.wallet_ledger l set state='available'
 where l.type='credit' and l.state='hold' and l.order_id is null and l.disputed_at is null
   and l.release_at<=now() and exists (
     select 1 from public.job_applications a where a.id=l.hiring_application_id and a.status='joined'
     and a.joined_at+interval '7 days'<=now()
   );
 get diagnostics released=row_count;
 return released;
end $$;
revoke all on function public.marketplace_release_hiring_holds() from public,anon,authenticated;
grant execute on function public.marketplace_release_hiring_holds() to service_role;
notify pgrst,'reload schema';
commit;
