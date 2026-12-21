begin;
create table public.marketplace_order_messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  side text not null check(side in ('buyer','freelancer')),
  body text not null check(char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index marketplace_order_messages_timeline on public.marketplace_order_messages(order_id,created_at desc,id desc);
alter table public.marketplace_order_messages enable row level security;
revoke all on public.marketplace_order_messages from public,anon,authenticated;
grant select,insert on public.marketplace_order_messages to service_role;

create function public.marketplace_send_order_message(p_id uuid,p_user uuid,p_guest_hash text,p_body text)
returns public.marketplace_order_messages language plpgsql security invoker set search_path=pg_catalog,public as $$
declare booking public.orders; sender text; message public.marketplace_order_messages;
begin
  select * into booking from public.orders where id=p_id and payment_status='paid' for share;
  if not found or p_body is null or char_length(btrim(p_body)) not between 1 and 2000 then return null; end if;
  if p_user=booking.freelancer_id then sender:='freelancer';
  elsif p_user=booking.buyer_user_id or p_guest_hash=booking.guest_token_hash then sender:='buyer';
  else return null;
  end if;
  if booking.work_status is distinct from 'approved' and (
    p_body ~* '[[:alnum:]._%+-]+[[:space:]]*@[[:space:]]*[[:alnum:].-]+[.][[:alpha:]]{2,}'
    or p_body ~* 'wa[[:space:]]*[.][[:space:]]*me'
    or p_body ~ '([0-9][[:space:]().+-]*){9}[0-9]'
  ) then
    raise exception using errcode='22023',message='Contact details are hidden until delivery approval.';
  end if;
  insert into public.marketplace_order_messages(order_id,side,body) values(p_id,sender,btrim(p_body))
    returning * into message;
  return message;
end $$;
revoke all on function public.marketplace_send_order_message(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.marketplace_send_order_message(uuid,uuid,text,text) to service_role;
notify pgrst,'reload schema';
commit;
