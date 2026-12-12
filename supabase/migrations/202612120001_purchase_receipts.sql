create schema astra_orders;
revoke all on schema astra_orders from public,anon,authenticated;
create table astra_orders.receipts(
 id uuid primary key default gen_random_uuid(),
 buyer uuid not null references auth.users on delete cascade,
 game text not null references public.games,
 provider text not null check(length(provider)>0),
 merchant text not null check(length(merchant)>0),
 amount bigint not null check(amount>0),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 payment text check(length(payment)>0),
 state text not null default 'pending' check(state in ('pending','paid','redeemed','revoked')),
 secret bytea unique,
 check((state='paid')=(secret is not null)),
 unique(provider,merchant,payment)
);
alter table astra_orders.receipts enable row level security;
revoke all on astra_orders.receipts from public,anon,authenticated;
create unique index one_active_license on astra_orders.receipts(buyer,game) where state in ('paid','redeemed');
-- Trusted server creates pending orders from a configured offer. No client order creation.
-- Only a verified provider adapter may settle a pending order or reverse a charge.
create function public.astra_settle(p_order uuid,p_provider text,p_merchant text,p_payment text,p_amount bigint,p_currency text,p_revoke boolean default false)
returns text language plpgsql security definer set search_path='' as $$
declare r astra_orders.receipts;
begin
 select * into strict r from astra_orders.receipts where id=p_order for update;
 if (r.provider,r.merchant,r.amount,r.currency) is distinct from (p_provider,p_merchant,p_amount,p_currency)
 or nullif(trim(p_payment),'') is null or (r.payment is not null and r.payment<>p_payment) or p_revoke is null then
 raise exception 'Payment mismatch'; end if;
 if r.state='revoked' then return 'revoked'; end if;
 if p_revoke then
   if r.state='redeemed' then
    delete from public.library where user_id=r.buyer and game_id=r.game and source='Astra purchase';
   end if;
   update astra_orders.receipts set payment=p_payment,state='revoked',secret=null where id=r.id;
   return 'revoked';
 end if;
 if r.state='pending' then
  update astra_orders.receipts set payment=p_payment,state='paid',secret=extensions.gen_random_bytes(16) where id=r.id;
  return 'paid';
 end if;
 return r.state;
end $$;
revoke all on function public.astra_settle from public,anon,authenticated;
grant execute on function public.astra_settle to service_role;
create function public.astra_receipts() returns table(receipt uuid,title text)
language sql stable security definer set search_path='' as $$
 select r.id,g.title from astra_orders.receipts r join public.games g on g.id=r.game
 where r.state='paid' and r.buyer=auth.uid() and auth.jwt()->>'is_anonymous'='false'
$$;
create function public.astra_reveal(receipt uuid) returns text
language sql stable security definer set search_path='' as $$
 select upper(encode(secret,'hex')) from astra_orders.receipts
 where id=receipt and buyer=auth.uid() and state='paid' and auth.jwt()->>'is_anonymous'='false'
$$;
create function public.astra_redeem(code text) returns boolean
language plpgsql security definer set search_path='' as $$
declare r astra_orders.receipts;
begin
 if code is null or code !~ '^[a-fA-F0-9]{32}$' or (auth.jwt()->>'is_anonymous') is distinct from 'false' then return false; end if;
 update astra_orders.receipts set secret=null,state='redeemed'
 where buyer=auth.uid() and state='paid' and secret=decode(code,'hex') returning * into r;
 if not found then return false; end if;
 insert into public.library(user_id,game_id,source) values(r.buyer,r.game,'Astra purchase');
 return true;
end $$;
revoke all on function public.astra_receipts, public.astra_reveal, public.astra_redeem from public,anon,authenticated;
grant execute on function public.astra_receipts, public.astra_reveal, public.astra_redeem to authenticated;
