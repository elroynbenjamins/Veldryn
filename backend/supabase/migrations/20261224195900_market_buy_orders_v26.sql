-- Player Market V26: buy orders and the order book, for resources.
--
-- 1. BUY ORDER. A player says how many they want and what they pay for one. What is on sale at that price or less is
--    bought at once, at the listed price; for the rest the Gold is set aside and the order waits up to seven days. When
--    more is on sale than one purchase can take (ten listings), nothing is ordered: the player buys again first.
-- 2. SELL. A player says how many and the least they take for one. Waiting orders at that price or more are served first,
--    best price first and at the price of the order; the rest becomes a listing. One sale serves ten orders; when more of
--    them wait, the rest stays with the seller, who sells again.
-- 3. The Gold of an order is unit price times what is still wanted. It leaves the wallet when the order is placed and
--    comes back when the order is cancelled or expires. A sale to an order settles exactly like any other purchase: the
--    Gold goes back to the buyer's wallet and market_purchase_stack_offer_v3 takes it in the same transaction, with
--    every check it has (tester list, daily limits, fee, level, price range, history).
--
-- This file opens nothing. Orders stay off until private.market_order_guard_v26 is switched on, and then only work where
-- the Market itself is open. Off, nobody can place or fill one; cancelling and expiry go on.
begin;
set local lock_timeout='5s';

create table if not exists private.market_order_guard_v26(
  singleton boolean primary key default true check(singleton),orders_enabled boolean not null default false,updated_at timestamptz not null default now());
insert into private.market_order_guard_v26(singleton) values(true) on conflict do nothing;

create table if not exists private.market_buy_orders_v26(
  order_id uuid primary key default gen_random_uuid(),
  buyer_account_id uuid not null,
  item_id text not null check(length(item_id) between 1 and 180),
  unit_price bigint not null check(unit_price between 1 and 1000000000000),
  quantity bigint not null check(quantity between 1 and 2147483647),
  remaining bigint not null check(remaining between 0 and quantity),
  status text not null default 'open' check(status in ('open','filled','cancelled','expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '7 days',
  closed_at timestamptz,
  -- Expiry that could not be settled is tried again later, so it cannot hold up the others.
  last_error text,next_try_at timestamptz,
  -- The Gold set aside is in the ledger of a refundable test, so giving it back is a gain of that test.
  test_deposit boolean not null default false,
  check((status='filled')=(remaining=0)),check((status='open')=(closed_at is null)));
create index if not exists market_buy_orders_v26_book on private.market_buy_orders_v26(item_id,unit_price desc,created_at) where status='open';
create index if not exists market_buy_orders_v26_buyer on private.market_buy_orders_v26(buyer_account_id,created_at desc);
create index if not exists market_buy_orders_v26_expiry on private.market_buy_orders_v26(expires_at) where status='open';

create table if not exists private.market_order_receipts_v26(
  account_id uuid not null,request_key text not null,request_hash text not null,result jsonb,created_at timestamptz not null default now(),
  primary key(account_id,request_key));
alter table private.market_order_guard_v26 enable row level security;
alter table private.market_buy_orders_v26 enable row level security;
alter table private.market_order_receipts_v26 enable row level security;

-- ---------------------------------------------------------------- the book
create or replace view private.market_eligible_orders_v26 as
 select o.order_id,o.buyer_account_id,o.item_id,o.unit_price,o.remaining,o.created_at,o.expires_at
 from private.market_buy_orders_v26 o
 join private.market_item_policy_v1 policy on policy.item_id=o.item_id and policy.asset_kind='resource' and policy.tradable and policy.binding_policy='unbound'
 where o.status='open' and o.expires_at>now() and private.market_offer_price_valid_v10(o.item_id,'resource','{}'::jsonb,o.unit_price)
  and (select orders_enabled from private.market_order_guard_v26 where singleton)
  and ((select private.live_mode_gate_v1('player_market'))->>'mode'='all'
    or (select private.live_mode_gate_v1('player_market'))->'accounts' ? o.buyer_account_id::text);

-- What two accounts may still trade today, by the limits market_assert_purchase_within_limits_v17 checks at every
-- settlement. NULL: no limits (both are listed testers). A limit that is missing or not approved leaves nothing.
create or replace function private.market_trade_room_v26(p_buyer uuid,p_seller uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $market_room_26$
declare v_usage jsonb;
begin
  if private.live_mode_testing_v1('player_market',p_buyer)->'unlimitedAttempts'='true'::jsonb
    and private.live_mode_testing_v1('player_market',p_seller)->'unlimitedAttempts'='true'::jsonb then return null;end if;
  v_usage:=private.market_abuse_usage_v17(p_buyer,p_seller);
  return (select pg_catalog.jsonb_object_agg(f.room,greatest(0,coalesce((select l.max_value from private.market_abuse_limit_policy_v17 l
      where l.limit_id=f.limit_id and l.owner_approved and l.review_status='owner_approved')-(v_usage->>f.used)::numeric,0)))
    from (values('buyerTrades','buyerPurchaseCount','buyer_purchase_velocity'),('buyerGold','buyerGoldSpent','buyer_gold_outflow'),
      ('sellerTrades','sellerSaleCount','seller_sale_velocity'),('sellerGold','sellerGoldReceived','seller_gold_inflow'),
      ('pairTrades','counterpartyPairTrades','counterparty_pair_trades')) f(room,used,limit_id));
end;
$market_room_26$;

-- The listings one player can buy, cheapest first, and how much of each. What cannot be sold to them today (six trades a
-- day between the same two, or the seller or the player reached a limit) has no units and holds up nobody. The trades
-- before it on the list are counted as done, so a purchase that follows the list never meets a limit half way. The own
-- listings of the player are left out. Closed listings do not count towards the 200, so they cannot hide open ones; the
-- 4000 only bounds the work.
create or replace function private.market_offers_for_v26(p_item_id text,p_actor uuid,p_most bigint default null)
returns table(place bigint,offer_id uuid,seller_account_id uuid,units bigint,quantity bigint,unit_price bigint)
language plpgsql stable security invoker set search_path='' as $market_offers_26$
declare v_row record;v_room jsonb;v_rooms jsonb:='{}'::jsonb;v_pair numeric;v_gold numeric;v_trades numeric;v_purse numeric;v_open integer:=0;
begin
  place:=0;
  for v_row in select e.offer_id,e.seller_account_id,e.quantity,e.unit_price from private.market_eligible_resource_offers_v19 e
      where e.item_id=p_item_id and (p_actor is null or e.seller_account_id<>p_actor) and (p_most is null or e.unit_price<=p_most)
      order by e.unit_price,e.created_at,e.offer_id limit 4000 loop
    exit when v_open>=200;
    place:=place+1;offer_id:=v_row.offer_id;seller_account_id:=v_row.seller_account_id;quantity:=v_row.quantity;unit_price:=v_row.unit_price;units:=v_row.quantity;
    if p_actor is not null then
      if not v_rooms ? v_row.seller_account_id::text then
        v_rooms:=v_rooms||pg_catalog.jsonb_build_object(v_row.seller_account_id::text,private.market_trade_room_v26(p_actor,v_row.seller_account_id));end if;
      v_room:=nullif(v_rooms->v_row.seller_account_id::text,'null'::jsonb);
      if v_room is not null then
        -- The first seller with limits brings those of the player along; they count over all sellers.
        v_trades:=coalesce(v_trades,(v_room->>'buyerTrades')::numeric);v_purse:=coalesce(v_purse,(v_room->>'buyerGold')::numeric);
        v_pair:=least((v_room->>'pairTrades')::numeric,(v_room->>'sellerTrades')::numeric,v_trades);v_gold:=(v_room->>'sellerGold')::numeric;
        units:=case when v_pair<1 then 0 else least(v_row.quantity,pg_catalog.floor(least(v_gold,v_purse)/v_row.unit_price)) end;
        if units>0 then
          v_trades:=v_trades-1;v_purse:=v_purse-units*v_row.unit_price;
          v_rooms:=pg_catalog.jsonb_set(v_rooms,array[v_row.seller_account_id::text],v_room||pg_catalog.jsonb_build_object(
            'pairTrades',(v_room->>'pairTrades')::numeric-1,'sellerTrades',(v_room->>'sellerTrades')::numeric-1,'sellerGold',v_gold-units*v_row.unit_price));end if;
      end if;
    end if;
    if units>0 then v_open:=v_open+1;end if;
    return next;
  end loop;
end;
$market_offers_26$;

-- The plan of every purchase, now made from that list. Same answer as before; `capped` is exact: more is on sale, but one
-- purchase takes from ten listings at most.
create or replace function private.market_purchase_plan_v26(p_item_id text,p_quantity bigint,p_max_unit_price bigint,p_exclude_account uuid,p_max_offers integer)
returns jsonb language sql stable security invoker set search_path='' as $market_fill_26$
  with ordered as (
    select f.offer_id,f.units,f.quantity,f.unit_price,sum(f.units) over(order by f.place) as cumulative,row_number() over(order by f.place) as rank
    from private.market_offers_for_v26(p_item_id,p_exclude_account,p_max_unit_price) f where f.units>0
  ), taken as (
    select o.offer_id,o.unit_price,o.rank,o.quantity,least(o.units,p_quantity-(o.cumulative-o.units))::bigint as take
    from ordered o where o.cumulative-o.units<p_quantity and o.rank<=p_max_offers)
  select pg_catalog.jsonb_build_object('itemId',p_item_id,'requested',p_quantity,'units',coalesce(sum(t.take),0),'listings',count(*),
    'totalGold',coalesce(sum(t.unit_price::numeric*t.take),0)::bigint,'short',coalesce(sum(t.take),0)<p_quantity,
    'capped',coalesce(sum(t.take),0)<p_quantity and exists(select 1 from ordered where rank>p_max_offers),
    'offers',coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('offerId',t.offer_id::text,'unitGold',t.unit_price,'quantity',t.take,'partial',t.take<t.quantity) order by t.rank),'[]'::jsonb))
    ||case when count(*)>0 then pg_catalog.jsonb_build_object('unitGoldHigh',max(t.unit_price)) else '{}'::jsonb end
  from taken t;
$market_fill_26$;
-- A purchase that comes short only because of a limit of the day says so.
create or replace function private.market_resource_fill_plan_v21(
  p_item_id text,p_quantity bigint,p_max_unit_price bigint default null,p_exclude_account uuid default null,p_max_offers integer default 10
) returns jsonb language plpgsql stable security invoker set search_path='' as $market_fill21_26$
declare v_plan jsonb:=private.market_purchase_plan_v26(p_item_id,p_quantity,p_max_unit_price,p_exclude_account,p_max_offers);
begin
  if (v_plan->>'short')::boolean and not (v_plan->>'capped')::boolean and p_exclude_account is not null
    and exists(select 1 from private.market_offers_for_v26(p_item_id,p_exclude_account,p_max_unit_price) f where f.units<f.quantity) then raise exception 'market_limit_reached';end if;
  return v_plan;
end;
$market_fill21_26$;

-- The orders one player can sell to, best price first, and how much of each. Left out: orders that could not be settled
-- with this player now (the buyer plays a character below the level of the item, or a daily limit is reached). A large
-- order is served up to the limit of the day and goes on the next. The orders before one count as served.
-- It walks the book from the top, reads one save per buyer and stops as soon as it has enough. Orders that are left out
-- do not count, so a row of them cannot hide the others; the 4000 only bounds the work.
create or replace function private.market_orders_for_v26(p_item_id text,p_actor uuid,p_least bigint,p_limit integer)
returns table(place bigint,order_id uuid,buyer_account_id uuid,units bigint,unit_price bigint)
language plpgsql stable security invoker set search_path='' as $market_orders_26$
declare v_row record;v_need integer:=private.market_acquisition_requirement_v16(p_item_id,'resource',null);v_state jsonb;v_character uuid;v_room jsonb;v_rooms jsonb:='{}'::jsonb;
  v_sales numeric;v_income numeric;v_gold numeric;
begin
  place:=0;
  for v_row in select e.order_id,e.buyer_account_id,e.remaining,e.unit_price from private.market_eligible_orders_v26 e
      where e.item_id=p_item_id and e.buyer_account_id<>p_actor and e.unit_price>=p_least order by e.unit_price desc,e.created_at,e.order_id limit 4000 loop
    if not v_rooms ? v_row.buyer_account_id::text then
      select g.state,g.character_id into v_state,v_character from public.online_game_states g
        join public.character_wallets w on w.character_id=g.character_id
        join public.characters c on c.id=g.character_id and c.account_id=g.account_id
        where g.account_id=v_row.buyer_account_id and g.state#>>'{character,id}'=g.character_id::text;
      v_rooms:=v_rooms||pg_catalog.jsonb_build_object(v_row.buyer_account_id::text,
        case when coalesce(private.market_character_level_from_xp_v16(private.market_character_total_xp_v16(v_state,v_character::text))>=v_need,false)
          then private.market_trade_room_v26(v_row.buyer_account_id,p_actor) else '{"buyerTrades":0,"pairTrades":0,"buyerGold":0}'::jsonb end);
    end if;
    v_room:=nullif(v_rooms->v_row.buyer_account_id::text,'null'::jsonb);
    units:=v_row.remaining;
    if v_room is not null then
      -- The first buyer with limits brings those of the seller along; they count over all buyers.
      v_sales:=coalesce(v_sales,(v_room->>'sellerTrades')::numeric);v_income:=coalesce(v_income,(v_room->>'sellerGold')::numeric);
      v_gold:=least((v_room->>'buyerGold')::numeric,v_income);
      if least((v_room->>'buyerTrades')::numeric,(v_room->>'pairTrades')::numeric,v_sales)<1 then continue;end if;
      units:=least(v_row.remaining,pg_catalog.floor(v_gold/v_row.unit_price));
      if units<1 then continue;end if;
      v_sales:=v_sales-1;v_income:=v_income-units*v_row.unit_price;
      v_rooms:=pg_catalog.jsonb_set(v_rooms,array[v_row.buyer_account_id::text],v_room||pg_catalog.jsonb_build_object(
        'buyerTrades',(v_room->>'buyerTrades')::numeric-1,'pairTrades',(v_room->>'pairTrades')::numeric-1,'buyerGold',(v_room->>'buyerGold')::numeric-units*v_row.unit_price));
    end if;
    place:=place+1;order_id:=v_row.order_id;buyer_account_id:=v_row.buyer_account_id;unit_price:=v_row.unit_price;
    return next;
    if place>=p_limit then return;end if;
  end loop;
end;
$market_orders_26$;

create or replace function private.market_my_orders_v26(p_account_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $market_my_orders_26$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',o.order_id,'itemId',o.item_id,'unitGold',o.unit_price,'quantity',o.quantity,
      'remaining',o.remaining,'status',case when o.status='open' and o.expires_at<=now() then 'expired' else o.status end,
      'createdAt',o.created_at,'expiresAt',o.expires_at) order by o.status<>'open',o.created_at desc),'[]'::jsonb)
  from (select * from private.market_buy_orders_v26 where buyer_account_id=p_account_id
    and (status='open' or status in ('filled','expired') and closed_at>now()-interval '3 days') order by status<>'open',created_at desc limit 40) o;
$market_my_orders_26$;

-- ---------------------------------------------------------------- Gold in and out of an order
-- Wallet, save and character row together, as a settlement does it. The caller holds the account's lock.
create or replace function private.market_order_gold_v26(p_account_id uuid,p_change bigint)
returns void language plpgsql security invoker set search_path='' as $market_order_gold_26$
declare v_game public.online_game_states%rowtype;v_gold bigint;
begin
  select * into v_game from public.online_game_states where account_id=p_account_id for update;
  if v_game.state is null or v_game.character_id is null then raise exception 'market_state_missing';end if;
  if v_game.state#>>'{character,id}' is distinct from v_game.character_id::text or pg_catalog.jsonb_typeof(v_game.state#>'{character,gold}') is distinct from 'number'
  then raise exception 'market_wallet_identity_unverified';end if;
  select gold into v_gold from public.character_wallets where character_id=v_game.character_id for update;
  perform 1 from public.characters where id=v_game.character_id and account_id=p_account_id for update;
  if not found or v_gold is null or v_gold<0 then raise exception 'market_wallet_identity_unverified';end if;
  if v_gold+p_change<0 then raise exception 'market_insufficient_gold';end if;
  if v_gold+p_change>9007199254740991 then raise exception 'market_wallet_not_reconciled';end if;
  v_gold:=v_gold+p_change;
  perform private.market_settlement_role_v24(true);
  update public.character_wallets set gold=v_gold,updated_at=now() where character_id=v_game.character_id;
  update public.characters set gold=v_gold,updated_at=now() where id=v_game.character_id;
  update public.online_game_states set state=pg_catalog.jsonb_set(v_game.state,'{character,gold}',pg_catalog.to_jsonb(v_gold),false),revision=revision+1,updated_at=now()
    where account_id=p_account_id;
  perform private.market_settlement_role_v24(false);
end;
$market_order_gold_26$;

-- Ends an open order and gives back what is set aside. The caller holds the account's lock and the save.
create or replace function private.market_close_order_v26(p_order_id uuid,p_status text)
returns bigint language plpgsql security invoker set search_path='' as $market_close_order_26$
declare v_order private.market_buy_orders_v26%rowtype;v_before jsonb;v_gold bigint;
begin
  select * into v_order from private.market_buy_orders_v26 where order_id=p_order_id for update;
  if v_order.status is distinct from 'open' then return 0;end if;
  v_before:=private.market_test_before_v24(v_order.buyer_account_id);
  -- Gold set aside before the test was refundable is no gain of it.
  if not v_order.test_deposit or not exists(select 1 from private.live_mode_test_ledger_v1 where account_id=v_order.buyer_account_id and mode='player_market' and settlement_id is null and kind='gold' and quantity<0)
  then v_before:=null;end if;
  v_gold:=v_order.unit_price*v_order.remaining;
  perform private.market_order_gold_v26(v_order.buyer_account_id,v_gold);
  update private.market_buy_orders_v26 set status=p_status,closed_at=now(),last_error=null,next_try_at=null where order_id=p_order_id;
  perform private.market_test_after_v24(v_order.buyer_account_id,'order-end:'||p_order_id::text,v_before);
  return v_gold;
end;
$market_close_order_26$;

-- ---------------------------------------------------------------- what players call
-- p_total_gold is what the player was shown for both parts together. When it would be more by now, nothing happens.
create function public.market_order_v26(p_item_id text,p_quantity bigint,p_unit_price bigint,p_total_gold bigint,p_request_key text)
returns jsonb language plpgsql security definer set search_path='' as $market_order_26$
declare v_actor uuid:=private.market_require_access_v24();v_guide jsonb;v_hash text;v_claimed integer;v_prior private.market_order_receipts_v26%rowtype;
  v_plan jsonb;v_now bigint;v_bought jsonb;v_rest bigint;v_before jsonb;v_order uuid;v_game public.online_game_states%rowtype;v_answer jsonb;
begin
  if p_item_id is null or pg_catalog.length(p_item_id) not between 1 and 180 or p_item_id !~ '^[A-Za-z0-9_:-]+$' or p_quantity is null or p_quantity not between 1 and 2147483647
    or p_unit_price is null or p_unit_price not between 1 and 1000000000000 or p_quantity::numeric*p_unit_price>1000000000000000 or p_total_gold is null or p_total_gold<1
    or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,100}$' then raise exception 'invalid_market_request';end if;
  if not exists(select 1 from private.market_runtime_guard_v1 where singleton and trading_enabled and snapshot_bridge_ready) then raise exception 'market_disabled';end if;
  if not exists(select 1 from private.market_order_guard_v26 where singleton and orders_enabled) then raise exception 'market_orders_disabled';end if;
  v_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object('op','order26','itemId',p_item_id,'quantity',p_quantity,'unitPrice',p_unit_price,'totalGold',p_total_gold));
  insert into private.market_order_receipts_v26(account_id,request_key,request_hash) values(v_actor,p_request_key,v_hash) on conflict do nothing;
  get diagnostics v_claimed=row_count;
  if v_claimed=0 then
    select * into v_prior from private.market_order_receipts_v26 where account_id=v_actor and request_key=p_request_key;
    if v_prior.request_hash is distinct from v_hash then raise exception 'market_idempotency_conflict';end if;
    return v_prior.result;
  end if;
  v_guide:=private.market_price_guide_v18(p_item_id);
  if v_guide->>'approved' is distinct from 'true' then raise exception 'market_item_not_tradable';end if;
  if not private.market_offer_price_valid_v10(p_item_id,'resource','{}'::jsonb,p_unit_price) then raise exception 'market_price_out_of_range';end if;
  if p_quantity<(v_guide->>'minimumLot')::bigint then raise exception 'market_listing_quantity_not_approved';end if;

  -- What is on sale at this price or less comes first, at its own price. Every account of that purchase is locked in one go.
  v_plan:=private.market_purchase_plan_v26(p_item_id,p_quantity,p_unit_price,v_actor,10);v_now:=(v_plan->>'units')::bigint;
  if v_now>0 then v_bought:=public.market_buy_units_v21(p_item_id,v_now,v_now*p_unit_price,p_unit_price,p_request_key||'-now');end if;
  v_rest:=case when (v_plan->>'capped')::boolean then 0 else p_quantity-v_now end;
  if coalesce((v_bought->>'goldSpent')::bigint,0)+v_rest*p_unit_price>p_total_gold then raise exception 'market_fill_price_changed';end if;
  if v_rest>0 then
    perform private.market_lock_accounts_v24(array[v_actor]);
    v_before:=private.market_test_before_v24(v_actor);
    select * into v_game from public.online_game_states where account_id=v_actor for update;
    if v_game.state is null then raise exception 'market_state_missing';end if;
    perform private.market_assert_acquisition_level_v16(v_game.state,v_game.character_id::text,p_item_id,'resource',null,'purchase');
    if (select count(*) from private.market_buy_orders_v26 where buyer_account_id=v_actor and status='open')>=20 then raise exception 'market_order_cap';end if;
    perform private.market_order_gold_v26(v_actor,-(v_rest*p_unit_price));
    insert into private.market_buy_orders_v26(buyer_account_id,item_id,unit_price,quantity,remaining) values(v_actor,p_item_id,p_unit_price,v_rest,v_rest) returning order_id into v_order;
    perform private.market_test_after_v24(v_actor,'order:'||p_request_key,v_before);
    update private.market_buy_orders_v26 set test_deposit=true where order_id=v_order and exists(select 1 from private.live_mode_test_ledger_v1
      where account_id=v_actor and mode='player_market' and receipt='order:'||p_request_key and kind='gold');
  end if;
  v_answer:=pg_catalog.jsonb_build_object('itemId',p_item_id,'bought',v_now,'goldSpent',coalesce((v_bought->>'goldSpent')::bigint,0),
    'ordered',v_rest,'goldReserved',v_rest*p_unit_price,'orderId',v_order);
  update private.market_order_receipts_v26 set result=v_answer where account_id=v_actor and request_key=p_request_key;
  return v_answer;
end;
$market_order_26$;

-- An order ends once, so a repeated tap gets the same answer: goldReturned is what came back when it ended. p_request_key is only checked for form.
create function public.market_cancel_order_v26(p_order_id uuid,p_request_key text)
returns jsonb language plpgsql security definer set search_path='' as $market_cancel_order_26$
declare v_actor uuid:=private.market_require_access_v24(true);v_status text;v_gold bigint;v_back bigint;
begin
  if p_order_id is null or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,128}$' then raise exception 'invalid_market_request';end if;
  if not exists(select 1 from private.market_runtime_guard_v1 where singleton and trading_enabled and snapshot_bridge_ready) then raise exception 'market_disabled';end if;
  perform private.market_lock_accounts_v24(array[v_actor]);
  perform 1 from public.online_game_states where account_id=v_actor for update;
  select status,unit_price*remaining into v_status,v_back from private.market_buy_orders_v26 where order_id=p_order_id and buyer_account_id=v_actor;
  if v_status is null then raise exception 'market_order_not_found';end if;
  if v_status='filled' then raise exception 'market_order_filled';end if;
  v_gold:=private.market_close_order_v26(p_order_id,'cancelled');
  return pg_catalog.jsonb_build_object('orderId',p_order_id,'cancelled',true,'goldReturned',greatest(v_gold,v_back));
end;
$market_cancel_order_26$;

-- Sells to waiting orders at p_unit_price or more and lists the rest at p_unit_price. p_now_gold is what the player was
-- shown for the orders, before the fee: when they pay less by now, nothing happens and the player looks again.
create function public.market_sell_v26(p_location text,p_holder text,p_index integer,p_item_id text,p_quantity integer,p_unit_price bigint,p_now_gold bigint,p_request_key text)
returns jsonb language plpgsql security definer set search_path='' as $market_sell_26$
declare v_actor uuid:=private.market_require_access_v24();v_hash text;v_claimed integer;v_prior private.market_order_receipts_v26%rowtype;v_locked uuid[];v_account uuid;v_saves jsonb:='{}'::jsonb;
  v_offer uuid;v_target uuid;v_row record;v_plan jsonb;v_take integer:=p_quantity;v_left integer;v_leg integer;v_gross bigint:=0;v_net bigint:=0;v_orders integer:=0;v_buyer_revision bigint;v_revision bigint;v_result jsonb;v_answer jsonb;
begin
  if p_quantity is null or p_quantity<1 or p_unit_price is null or p_unit_price not between 1 and 1000000000000 or p_now_gold is null or p_now_gold<0
    or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,100}$' then raise exception 'invalid_market_request';end if;
  v_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object('op','sell26','location',p_location,'holder',p_holder,'index',p_index,'itemId',p_item_id,
    'quantity',p_quantity,'unitPrice',p_unit_price,'nowGold',p_now_gold));
  insert into private.market_order_receipts_v26(account_id,request_key,request_hash) values(v_actor,p_request_key,v_hash) on conflict do nothing;
  get diagnostics v_claimed=row_count;
  if v_claimed=0 then
    select * into v_prior from private.market_order_receipts_v26 where account_id=v_actor and request_key=p_request_key;
    if v_prior.request_hash is distinct from v_hash then raise exception 'market_idempotency_conflict';end if;
    return v_prior.result;
  end if;

  select pg_catalog.array_agg(o.buyer_account_id) into v_locked from private.market_orders_for_v26(p_item_id,v_actor,p_unit_price,11) o;
  v_locked:=coalesce(v_locked,'{}'::uuid[])||v_actor;
  perform private.market_lock_accounts_v24(v_locked);
  for v_account in select g.account_id from public.online_game_states g where g.account_id=any(v_locked) order by g.account_id for update loop
    v_saves:=v_saves||pg_catalog.jsonb_build_object(v_account::text,private.market_test_before_v24(v_account));end loop;

  select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(o) order by o.place) into v_plan from private.market_orders_for_v26(p_item_id,v_actor,p_unit_price,11) o;
  -- An eleventh order waits: what the first ten do not take stays in storage instead of being listed below that order.
  if pg_catalog.jsonb_array_length(v_plan)>10 then
    v_take:=least(p_quantity,(select sum((x->>'units')::bigint) from pg_catalog.jsonb_array_elements(v_plan) x where (x->>'place')::integer<=10));end if;
  v_left:=v_take;
  -- One listing of everything at the lowest price; each order takes its part out of it at its own price.
  v_offer:=(private.market_list_resource_v18(p_location,p_holder,p_index,p_item_id,v_take,p_unit_price,p_request_key||'-list')->>'offerId')::uuid;
  for v_row in select * from pg_catalog.jsonb_to_recordset(coalesce(v_plan,'[]'::jsonb)) as x(place bigint,order_id uuid,buyer_account_id uuid,units bigint,unit_price bigint) order by place loop
    exit when v_left=0;
    -- Ordered since the first look, so not locked. Waiting here could deadlock.
    if not v_row.buyer_account_id=any(v_locked) then raise exception 'market_busy';end if;
    v_leg:=least(v_left,v_row.units)::integer;
    v_target:=case when v_leg<v_left then private.market_split_resource_offer_v21(v_offer,v_leg) else v_offer end;
    update private.market_sale_offers_v3 set unit_price=v_row.unit_price where offer_id=v_target and unit_price<>v_row.unit_price;
    update private.market_buy_orders_v26 set remaining=remaining-v_leg,status=case when remaining=v_leg then 'filled' else 'open' end,
      closed_at=case when remaining=v_leg then now() end where order_id=v_row.order_id and status='open' and remaining>=v_leg;
    if not found then raise exception 'market_busy';end if;
    perform private.market_settlement_role_v24(true);
    update public.character_wallets w set gold=w.gold+v_leg*v_row.unit_price,updated_at=now() from public.online_game_states g where g.account_id=v_row.buyer_account_id and w.character_id=g.character_id;
    if not found then raise exception 'market_buyer_wallet_missing';end if;
    select revision into v_buyer_revision from public.online_game_states where account_id=v_row.buyer_account_id;
    select revision into v_revision from public.online_game_states where account_id=v_actor;
    v_result:=private.market_purchase_stack_offer_v3(v_row.buyer_account_id,v_target,v_row.unit_price,v_leg,v_buyer_revision,v_revision,
      'order-'||pg_catalog.replace(pg_catalog.gen_random_uuid()::text,'-',''),v_hash);
    perform private.market_settlement_role_v24(false);
    v_left:=v_left-v_leg;v_orders:=v_orders+1;v_gross:=v_gross+v_leg*v_row.unit_price;v_net:=v_net+(v_result->>'sellerGoldReceived')::bigint;
  end loop;
  if v_gross<p_now_gold then raise exception 'market_fill_price_changed';end if;
  for v_account in select distinct a from pg_catalog.unnest(v_locked) a order by a loop
    perform private.market_test_after_v24(v_account,case when v_account=v_actor then 'sell:' else 'order-fill:'||v_actor::text||':' end||p_request_key,nullif(v_saves->v_account::text,'null'::jsonb));end loop;
  v_answer:=pg_catalog.jsonb_build_object('itemId',p_item_id,'sold',v_take-v_left,'kept',p_quantity-v_take,'orders',v_orders,'goldReceived',v_net,'listed',v_left,'offerId',case when v_left>0 then v_offer end);
  update private.market_order_receipts_v26 set result=v_answer where account_id=v_actor and request_key=p_request_key;
  return v_answer;
end;
$market_sell_26$;

-- ---------------------------------------------------------------- what the screens already ask
create or replace function private.market_open_goods_v24(p_account_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $market_goods_26$
  select pg_catalog.jsonb_build_object(
    'openOrders',(select count(*) from private.market_buy_orders_v26 o where o.buyer_account_id=p_account_id and o.status='open'),
    'openListings',(select count(*) from private.market_sale_offers_v3 o where o.seller_account_id=p_account_id and o.status in ('draft','active')),
    'pendingDeliveries',
      (select count(*) from private.market_return_deliveries_v2 d where d.recipient_account_id=p_account_id and d.status='pending')
     +(select count(*) from private.market_purchase_deliveries_v3 d where d.buyer_account_id=p_account_id and d.status='pending')
     +(select count(*) from private.market_equipment_return_deliveries_v8 d where d.recipient_account_id=p_account_id and d.status='pending')
     +(select count(*) from private.market_equipment_purchase_deliveries_v9 d where d.buyer_account_id=p_account_id and d.status='pending'));
$market_goods_26$;

create or replace function private.market_require_access_v24(p_goods boolean default false,p_gear boolean default false)
returns uuid language plpgsql stable security invoker set search_path='' as $market_require_26$
declare v_actor uuid:=public.market_actor_v18();v jsonb;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if private.market_access_v24(v_actor) then return v_actor;end if;
  if p_goods then
    v:=private.market_open_goods_v24(v_actor);
    if (v->>'openListings')::bigint+(v->>'pendingDeliveries')::bigint+(v->>'openOrders')::bigint>0 then return v_actor;end if;
  end if;
  if p_gear then raise exception 'market_equipment_disabled';end if;
  raise exception 'market_disabled';
end;
$market_require_26$;

create or replace function public.market_status_v18()
returns jsonb language plpgsql stable security definer set search_path='' as $market_status_26$
declare v_actor uuid:=public.market_actor_v18();v_access boolean;v_open boolean;v_goods jsonb;v_answer jsonb;v_fees jsonb;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  v_access:=private.market_access_v24(v_actor);
  v_goods:=private.market_open_goods_v24(v_actor);
  v_open:=exists(select 1 from private.market_runtime_guard_v1 where singleton and trading_enabled and snapshot_bridge_ready);
  if v_access then v_answer:=private.market_status_v18();
  else
    select pg_catalog.jsonb_object_agg(r.category,r.fee_basis_points) into v_fees from private.market_fee_rates_v22 r;
    v_answer:=pg_catalog.jsonb_build_object('enabled',false,'equipmentEnabled',false,'scope','resources_only',
      'feeBasisPoints',coalesce((v_fees->>'resources')::integer,800),'feeBasisPointsByCategory',coalesce(v_fees,'{}'::jsonb),
      'maxActiveOffers',20,'listingDays',7,'activeOffers',0,'tradableItemIds','[]'::jsonb,'tradableEquipmentIds','[]'::jsonb);
  end if;
  -- paused: the emergency stop. Nothing moves, nothing is lost. test: everything traded now is undone after the test.
  return v_answer||v_goods||pg_catalog.jsonb_build_object('paused',not v_open
    and (v_access or (v_goods->>'openListings')::bigint+(v_goods->>'pendingDeliveries')::bigint+(v_goods->>'openOrders')::bigint>0),
    'ordersEnabled',v_access and v_open and coalesce((select orders_enabled from private.market_order_guard_v26 where singleton),false),'maxOpenOrders',20,
    'test',v_access and coalesce(private.live_mode_testing_v1('player_market',v_actor)->'refundable'='true'::jsonb,false));
end;
$market_status_26$;

create or replace function public.market_my_offers_v18(p_history boolean default false,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $market_mine_26$
declare v_actor uuid:=private.market_require_access_v24(true);
begin
  return private.market_my_offers_v18(p_history,p_offset)||case when p_history or p_offset>0 then '{}'::jsonb else pg_catalog.jsonb_build_object('orders',private.market_my_orders_v26(v_actor)) end;
end;
$market_mine_26$;

-- The Buy list also has the materials that are only wanted, with the best price somebody offers.
create or replace function private.market_resource_depth_v19(
  p_search text default null,
  p_actor uuid default null,
  p_limit integer default 30,
  p_offset integer default 0
) returns jsonb language plpgsql stable security invoker set search_path='' as $market_depth_26$
declare v_entries jsonb;v_total bigint;
begin
  if p_search is not null and (length(p_search) not between 1 and 60
      or p_search !~ '^[A-Za-z0-9_ :\-]+$')
    or p_limit is null or p_limit not between 1 and 60
    or p_offset is null or p_offset not between 0 and 1000
  then raise exception 'invalid_market_browse_request';end if;

  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;

  with listed as (
    select e.item_id,
      sum(e.quantity) as units,
      count(*) as listings,
      min(e.unit_price) as best_unit_price,
      max(e.unit_price) as high_unit_price,
      coalesce(sum(e.quantity) filter (where e.seller_account_id=p_actor),0) as mine_units,
      count(*) filter (where e.seller_account_id=p_actor) as mine_listings
    from private.market_eligible_resource_offers_v19 e
    where p_search is null or lower(e.item_id) like '%'||lower(p_search)||'%'
    group by e.item_id
  ), wanted as (
    select o.item_id,sum(o.remaining) as units,max(o.unit_price) as best_unit_price from private.market_eligible_orders_v26 o
    where p_search is null or lower(o.item_id) like '%'||lower(p_search)||'%' group by o.item_id
  ), grouped as (
    select coalesce(l.item_id,w.item_id) as item_id,coalesce(l.units,0) as units,coalesce(l.listings,0) as listings,l.best_unit_price,l.high_unit_price,
      coalesce(l.mine_units,0) as mine_units,coalesce(l.mine_listings,0) as mine_listings,coalesce(w.units,0) as wanted_units,w.best_unit_price as wanted_unit_price
    from listed l full join wanted w on w.item_id=l.item_id
  ), ranked as (
    select grouped.*,row_number() over (order by grouped.item_id) as page_rank
    from grouped
  ), page as (
    select * from ranked where page_rank>p_offset and page_rank<=p_offset+p_limit
  )
  select (select count(*) from grouped),
    coalesce(jsonb_agg(jsonb_build_object(
      'itemId',page.item_id,
      'units',page.units,
      'listings',page.listings,
      'bestUnitGold',page.best_unit_price,
      'highUnitGold',page.high_unit_price,
      'mineUnits',page.mine_units,
      'mineListings',page.mine_listings,
      'wantedUnits',page.wanted_units,
      'wantedUnitGold',page.wanted_unit_price
    ) order by page.page_rank),'[]'::jsonb)
  into v_total,v_entries from page;

  return jsonb_build_object('entries',coalesce(v_entries,'[]'::jsonb),
    'total',coalesce(v_total,0),'offset',p_offset,'limit',p_limit,
    'hasMore',coalesce(v_total,0)>p_offset+p_limit);
end;
$market_depth_26$;

-- One material brings its orders along: the 30 best this player can sell to, and their own. The listings say how much of
-- each this player can buy now; closed: nothing, because of a limit of the day. The 30 best open ones, and up to five closed.
alter function private.market_material_v19(text) rename to market_material_v25;
create function private.market_material_v19(p_item_id text)
returns jsonb language plpgsql stable security definer set search_path='' as $market_material_26$
declare v_actor uuid:=public.market_actor_v18();v_material jsonb;
begin
  v_material:=private.market_material_v25(p_item_id);
  if v_material->>'approved' is distinct from 'true' then return v_material;end if;
  return v_material||pg_catalog.jsonb_build_object('offers',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('units',case when b.units>0 then b.units else b.quantity end,
        'unitGold',b.unit_price,'mine',b.mine,'seller',coalesce(nullif(pg_catalog.btrim(p.social_name),''),nullif(pg_catalog.btrim(p.display_name),''),'Adventurer'))||case when b.units=0 then '{"closed":true}'::jsonb else '{}'::jsonb end
      order by b.unit_price,b.mine,b.place),'[]'::jsonb) from (
    select o.place,o.seller_account_id,o.units,o.quantity,o.unit_price,false as mine from (
      select f.*,row_number() over(partition by f.units>0 order by f.place) as rank from private.market_offers_for_v26(p_item_id,v_actor) f) o where o.rank<=case when o.units>0 then 30 else 5 end
    union all select 0,e.seller_account_id,e.quantity,e.quantity,e.unit_price,true from private.market_eligible_resource_offers_v19 e where e.item_id=p_item_id and e.seller_account_id=v_actor) b
    left join public.player_profiles p on p.account_id=b.seller_account_id),'orders',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('units',b.units,'unitGold',b.unit_price,'mine',b.mine)
      order by b.unit_price desc,b.mine,b.place),'[]'::jsonb) from (
    select o.place,o.units,o.unit_price,false as mine from private.market_orders_for_v26(p_item_id,v_actor,1,30) o
    union all select 0,e.remaining,e.unit_price,true from private.market_eligible_orders_v26 e where e.item_id=p_item_id and e.buyer_account_id=v_actor) b));
end;
$market_material_26$;

-- ---------------------------------------------------------------- expiry, refunds and removal
create or replace function private.market_expire_orders_v26(p_limit integer default 50)
returns jsonb language plpgsql security invoker set search_path='' as $market_expire_orders_26$
declare v_row record;v_done integer:=0;v_problems integer:=0;v_error text;
begin
  for v_row in select order_id,buyer_account_id from private.market_buy_orders_v26 where status='open' and expires_at<=now() and (next_try_at is null or next_try_at<=now())
      order by expires_at,order_id limit p_limit loop
    if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('party-account:'||v_row.buyer_account_id::text,0)) then continue;end if;
    perform 1 from public.online_game_states where account_id=v_row.buyer_account_id for update skip locked;
    if not found then continue;end if;
    begin
      perform private.market_close_order_v26(v_row.order_id,'expired');v_done:=v_done+1;
    exception when others then
      get stacked diagnostics v_error=message_text;
      update private.market_buy_orders_v26 set last_error=left(coalesce(nullif(v_error,''),'unknown'),300),next_try_at=now()+interval '1 hour' where order_id=v_row.order_id;
      v_problems:=v_problems+1;
    end;
  end loop;
  return pg_catalog.jsonb_build_object('ordersExpired',v_done,'orderProblems',v_problems);
end;
$market_expire_orders_26$;

create or replace function private.market_worker_v24()
returns jsonb language plpgsql security definer set search_path='' as $market_worker_26$
declare v_result jsonb;v_accounts jsonb;v_count integer;v_value jsonb;
begin
  v_result:=private.market_expire_due_v24(50);
  if (v_result->>'paused')::boolean then return v_result;end if;
  v_result:=v_result||private.market_expire_orders_v26(50);
  select count(*),pg_catalog.jsonb_agg(g.id order by g.id) into v_count,v_accounts from (
    select seller_account_id::text as id from private.market_sale_offers_v3 where status in ('draft','active')
    union select owner_account_id::text from private.market_custody_holds_v1 where status='held'
    union select buyer_account_id::text from private.market_buy_orders_v26 where status='open'
    union select recipient_account_id::text from private.market_return_deliveries_v2 where status='pending'
    union select buyer_account_id::text from private.market_purchase_deliveries_v3 where status='pending'
    union select recipient_account_id::text from private.market_equipment_return_deliveries_v8 where status='pending'
    union select buyer_account_id::text from private.market_equipment_purchase_deliveries_v9 where status='pending') g;
  -- More than a list may hold only happens after a public release; then everybody may see the entry.
  v_value:=case when v_count>500 then '{"mode":"all"}'::jsonb else pg_catalog.jsonb_build_object('mode','accounts','accounts',coalesce(v_accounts,'[]'::jsonb)) end;
  update public.ops_remote_config set current_value=v_value,updated_at=now() where config_key='feature.player_market.goods' and current_value is distinct from v_value;
  return v_result||pg_catalog.jsonb_build_object('accountsWithGoods',v_count);
end;
$market_worker_26$;

-- The refund and the removal of an account take the orders along. The Gold of an order was written to the test ledger as
-- spent when it was set aside, so the refund brings it back; Gold from before the test stops it, like goods from before.
alter function private.market_erase_records_v24(uuid) rename to market_erase_trades_v24;
create function private.market_erase_records_v24(p_account_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $market_erase_26$
declare v_orders integer;
begin
  select count(*) into v_orders from private.market_buy_orders_v26 where buyer_account_id=p_account_id and status='open';
  delete from private.market_buy_orders_v26 where buyer_account_id=p_account_id;
  delete from private.market_order_receipts_v26 where account_id=p_account_id;
  return private.market_erase_trades_v24(p_account_id)||pg_catalog.jsonb_build_object('openOrders',v_orders);
end;
$market_erase_26$;
alter function private.live_mode_test_wipe_player_market_v1(uuid[]) rename to live_mode_test_wipe_market_trades_v24;
create function private.live_mode_test_wipe_player_market_v1(p_accounts uuid[])
returns jsonb language plpgsql security invoker set search_path='' as $market_wipe_26$
begin
  if exists(select 1 from private.market_buy_orders_v26 where status='open' and buyer_account_id=any(p_accounts) and not test_deposit)
    or exists(select 1 from (select buyer_account_id,sum(unit_price::numeric*remaining) as gold from private.market_buy_orders_v26 where status='open' and buyer_account_id=any(p_accounts) group by 1) o
    where o.gold>coalesce((select -sum(l.quantity) from private.live_mode_test_ledger_v1 l where l.account_id=o.buyer_account_id and l.mode='player_market' and l.settlement_id is null and l.kind='gold' and l.quantity<0),0))
  then raise exception 'MARKET_GOODS_FROM_BEFORE_THE_TEST: Gold in a buy order. The player has to cancel it first';end if;
  return private.live_mode_test_wipe_market_trades_v24(p_accounts);
end;
$market_wipe_26$;

-- ---------------------------------------------------------------- rights
revoke all on private.market_order_guard_v26,private.market_buy_orders_v26,private.market_order_receipts_v26,private.market_eligible_orders_v26 from public,anon,authenticated,service_role;
do $market_grants_26$
declare v_function regprocedure;
begin
  for v_function in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace='private'::regnamespace
      and (p.proname like 'market\_%' or p.proname like 'live\_mode\_test\_wipe\_%market%') loop
    execute pg_catalog.format('revoke all on function %s from public,anon,authenticated,service_role',v_function);end loop;
  for v_function in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('market_order_v26','market_cancel_order_v26','market_sell_v26') loop
    execute pg_catalog.format('revoke all on function %s from public,anon,authenticated,service_role',v_function);
    execute pg_catalog.format('grant execute on function %s to authenticated',v_function);end loop;
  if (select pg_catalog.array_agg(p.proname::text order by p.proname::text) from pg_catalog.pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'market\_%'
      and pg_catalog.has_function_privilege('authenticated',p.oid,'execute')) is distinct from array['market_buy_equipment_v23','market_buy_units_v21','market_cancel_offer_v18','market_cancel_order_v26',
      'market_claim_v24','market_depth_v19','market_equipment_browse_v23','market_equipment_price_guide_v23','market_inbox_state_v4','market_list_equipment_v23','market_list_resource_v18','market_material_v19',
      'market_my_offers_v18','market_order_v26','market_price_guide_v18','market_quote_units_v21','market_sell_v26','market_status_v18'] then raise exception 'MARKET_V26_SURFACE';end if;
  if exists(select 1 from pg_catalog.pg_proc p,pg_catalog.unnest(array['anon','service_role']) r where p.pronamespace='public'::regnamespace and p.proname like 'market\_%' and pg_catalog.has_function_privilege(r,p.oid,'execute'))
  then raise exception 'MARKET_V26_EXPOSED';end if;
end
$market_grants_26$;
commit;
