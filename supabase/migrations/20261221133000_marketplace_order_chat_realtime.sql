begin;
create schema if not exists marketplace_private;
revoke all on schema marketplace_private from public, anon;
grant usage on schema marketplace_private to authenticated;

create function marketplace_private.can_read_order_chat(p_order_id uuid)
returns boolean language sql stable security definer set search_path = pg_catalog
as $$
  select exists (
    select 1 from public.orders
    where id = p_order_id and payment_status = 'paid'
      and (select auth.uid()) in (buyer_user_id, freelancer_id)
  );
$$;
revoke all on function marketplace_private.can_read_order_chat(uuid) from public, anon;
grant execute on function marketplace_private.can_read_order_chat(uuid) to authenticated;

grant select on public.marketplace_order_messages to authenticated;
create policy order_participants_read_messages on public.marketplace_order_messages
  for select to authenticated using (marketplace_private.can_read_order_chat(order_id));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                     and schemaname = 'public' and tablename = 'marketplace_order_messages') then
    alter publication supabase_realtime add table public.marketplace_order_messages;
  end if;
end;
$$;
commit;
