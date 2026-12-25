-- Player Market V18 — the authenticated client surface.
--
-- This migration is the missing transport the V12 readiness gate calls
-- "Protected gateway": every private market routine stays revoked from every
-- API role, and the only things a signed-in client can reach are the wrappers
-- below. Each one binds the acting account from auth.uid(), never from an
-- argument, resolves snapshot revisions itself under the same advisory locks
-- the private routines take, and computes its own request hash so a client
-- cannot replay one payload under another's receipt.
--
-- It ACTIVATES NOTHING. Every wrapper still runs against the hard-false
-- runtime guard, so each one answers market_disabled until the separate,
-- reviewed activation migration turns trading on.
begin;
set local lock_timeout='5s';

-- auth.uid() is the account id everywhere in this schema (see guild_focus_v1,
-- online_game_states). A wrapper that cannot resolve it must refuse.
create or replace function public.market_actor_v18()
returns uuid language sql stable security invoker set search_path='' as $$
  select auth.uid();
$$;

-- One canonical hash per request. The private routines require a 64-character
-- hex digest and compare it on replay; deriving it here means two different
-- payloads can never share an idempotency key, and the client never picks it.
create or replace function public.market_request_hash_v18(p_payload jsonb)
returns text language sql immutable security invoker set search_path='' as $$
  select pg_catalog.encode(pg_catalog.sha256(
    pg_catalog.convert_to(pg_catalog.jsonb_build_object('v',18,'p',p_payload)::text,'utf8')),'hex');
$$;

-- Whether the Market is open at all, plus the few numbers the client needs to
-- describe the rules honestly before a player acts. Deliberately NOT a
-- read of the abuse ceilings: those stay server-only.
create or replace function public.market_status_v18()
returns jsonb language plpgsql stable security definer set search_path='' as $market_status$
declare
  v_open boolean;v_actor uuid:=public.market_actor_v18();v_active integer:=0;
  v_tradable jsonb:='[]'::jsonb;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  select pg_catalog.count(*)>0 into v_open from private.market_runtime_guard_v1
    where singleton and trading_enabled and snapshot_bridge_ready;
  if v_open then
    select pg_catalog.count(*) into v_active from private.market_sale_offers_v3
      where seller_account_id=v_actor and status='active';
    -- The sell list needs to know which of the player's own materials can be
    -- listed at all. That set is the server's, not a copy in the bundle, so a
    -- policy change takes effect without a build.
    select coalesce(pg_catalog.jsonb_agg(p.item_id order by p.item_id),'[]'::jsonb)
      into v_tradable from private.market_item_policy_v1 p
      where p.tradable and p.binding_policy='unbound' and p.asset_kind='resource'
        and exists(select 1 from private.market_price_bands_v10 b
          where b.item_id=p.item_id and b.approved);
  end if;
  return pg_catalog.jsonb_build_object(
    'enabled',v_open,
    'scope','resources_only',
    'feeBasisPoints',500,
    'maxActiveOffers',20,
    'listingDays',7,
    'activeOffers',v_active,
    'tradableItemIds',v_tradable);
end;
$market_status$;

-- Approved corridor and minimum lot for one item: what the sell form shows
-- instead of a price graph. Unapproved or unpriced items answer approved=false
-- rather than an error, because "you cannot list this" is ordinary UI state.
create or replace function public.market_price_guide_v18(p_item_id text)
returns jsonb language plpgsql stable security definer set search_path='' as $market_guide$
declare v_band jsonb;v_lot integer;
begin
  if public.market_actor_v18() is null then raise exception 'auth_required';end if;
  if p_item_id is null or pg_catalog.length(p_item_id) not between 1 and 180
    or p_item_id !~ '^[A-Za-z0-9_:-]+$'
  then raise exception 'invalid_market_request';end if;
  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;
  v_band:=private.market_quote_price_band_v10(p_item_id,'resource','{}'::jsonb);
  if v_band->>'approved' is distinct from 'true'
    or not exists(select 1 from private.market_item_policy_v1
      where item_id=p_item_id and asset_kind='resource'
        and tradable and binding_policy='unbound')
  then return pg_catalog.jsonb_build_object('itemId',p_item_id,'approved',false);end if;
  select min_quantity into v_lot from private.market_listing_lot_policies_v11
    where item_id=p_item_id and approved;
  if v_lot is null then
    return pg_catalog.jsonb_build_object('itemId',p_item_id,'approved',false);
  end if;
  return v_band||pg_catalog.jsonb_build_object('minimumLot',v_lot,'feeBasisPoints',500);
end;
$market_guide$;

-- Browse. The private read model already restricts the projection to verified,
-- policy-approved, in-range offers and never exposes a seller identity; this
-- wrapper only adds whether a row is the caller's own listing, so the client
-- can show "Your listing" instead of letting a player tap Buy and collect
-- market_self_trade_denied.
create or replace function public.market_browse_v18(
  p_search text default null,
  p_sort text default 'price_asc',
  p_limit integer default 25,
  p_offset integer default 0
) returns jsonb language plpgsql stable security definer set search_path='' as $market_browse$
declare v_actor uuid:=public.market_actor_v18();v_page jsonb;v_mine jsonb;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  v_page:=private.market_browse_verified_offers_v12(
    'resource',null,p_search,p_sort,null,null,p_limit,p_offset);
  select coalesce(pg_catalog.jsonb_agg(o.offer_id::text),'[]'::jsonb)
    into v_mine from private.market_sale_offers_v3 o
    where o.seller_account_id=v_actor and o.status='active';
  return pg_catalog.jsonb_set(v_page,'{entries}',(
    select coalesce(pg_catalog.jsonb_agg(
      entry||pg_catalog.jsonb_build_object('mine',v_mine@>pg_catalog.jsonb_build_array(entry->>'offerId'))
      order by ordinality),'[]'::jsonb)
    from pg_catalog.jsonb_array_elements(v_page->'entries') with ordinality as rows(entry,ordinality)
  ));
end;
$market_browse$;

create or replace function public.market_my_offers_v18(
  p_history boolean default false,p_offset integer default 0
) returns jsonb language plpgsql stable security definer set search_path='' as $market_mine$
declare v_actor uuid:=public.market_actor_v18();
begin
  if v_actor is null then raise exception 'auth_required';end if;
  return private.market_seller_offers_snapshot_v5(v_actor,p_history,p_offset);
end;
$market_mine$;

create or replace function public.market_inbox_state_v4(
  p_history boolean default false,p_offset integer default 0
) returns jsonb language plpgsql stable security definer set search_path='' as $market_inbox$
declare v_actor uuid:=public.market_actor_v18();
begin
  if v_actor is null then raise exception 'auth_required';end if;
  return private.market_inbox_snapshot_v4(v_actor,p_history,p_offset);
end;
$market_inbox$;

-- Reserve one stack out of the authoritative snapshot and publish it as one
-- offer, in a single transaction: a hold that failed to become a listing would
-- otherwise strand the player's materials for seven days. The two private
-- routines keep their own idempotency receipts, so the one request key the
-- client sends is suffixed per step rather than reused.
create or replace function public.market_list_resource_v18(
  p_location text,
  p_holder text,
  p_index integer,
  p_item_id text,
  p_quantity integer,
  p_unit_price bigint,
  p_request_key text
) returns jsonb language plpgsql volatile security definer set search_path='' as $market_list$
declare
  v_actor uuid:=public.market_actor_v18();
  v_revision bigint;
  v_hash text;
  v_hold jsonb;
  v_offer jsonb;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,120}$'
    or p_location is null or p_location not in ('inventory','bank')
    or p_index is null or p_index not between 0 and 10000
    or p_item_id is null or pg_catalog.length(p_item_id) not between 1 and 180
    or p_item_id !~ '^[A-Za-z0-9_:-]+$'
    or p_quantity is null or p_quantity not between 1 and 2147483647
    or p_unit_price is null or p_unit_price not between 1 and 1000000000000
    or (p_location='bank') <> (p_holder is null)
    or (p_holder is not null and pg_catalog.length(p_holder) not between 1 and 180)
  then raise exception 'invalid_market_request';end if;

  -- Same lock and lock order as the private reservation, so the revision read
  -- here cannot be overtaken by a gameplay commit before it is used.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('party-account:'||v_actor::text,0));
  select revision into v_revision from public.online_game_states
    where account_id=v_actor for update;
  if v_revision is null then raise exception 'market_state_missing';end if;

  v_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object(
    'op','list','location',p_location,'holder',p_holder,'index',p_index,
    'itemId',p_item_id,'quantity',p_quantity,'unitPrice',p_unit_price));
  v_hold:=private.market_reserve_stack_v2(v_actor,v_revision,p_location,p_holder,
    p_index,p_item_id,p_quantity,p_request_key||'-hold',v_hash);
  v_offer:=private.market_publish_sale_offer_v5(v_actor,(v_hold->>'holdId')::uuid,
    p_unit_price,p_quantity,p_request_key||'-offer',v_hash);
  return v_offer||pg_catalog.jsonb_build_object('revision',v_hold->'revision');
end;
$market_list$;

create or replace function public.market_cancel_offer_v18(
  p_offer_id uuid,p_request_key text
) returns jsonb language plpgsql volatile security definer set search_path='' as $market_cancel$
declare v_actor uuid:=public.market_actor_v18();
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if p_offer_id is null or p_request_key is null
    or p_request_key !~ '^[A-Za-z0-9_-]{8,128}$'
  then raise exception 'invalid_market_request';end if;
  return private.market_cancel_sale_offer_v5(v_actor,p_offer_id,p_request_key,
    public.market_request_hash_v18(pg_catalog.jsonb_build_object(
      'op','cancel','offerId',p_offer_id)));
end;
$market_cancel$;

-- Buy. The client proves which offer it saw, at which price and lot size; both
-- snapshot revisions are resolved here under the private routine's own lock
-- order, because a buyer cannot know the seller's revision and must not be
-- asked to send one.
create or replace function public.market_buy_v18(
  p_offer_id uuid,p_unit_price bigint,p_quantity integer,p_request_key text
) returns jsonb language plpgsql volatile security definer set search_path='' as $market_buy$
declare
  v_actor uuid:=public.market_actor_v18();
  v_seller uuid;
  v_buyer_revision bigint;
  v_seller_revision bigint;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if p_offer_id is null
    or p_unit_price is null or p_unit_price not between 1 and 1000000000000
    or p_quantity is null or p_quantity not between 1 and 2147483647
    or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,128}$'
  then raise exception 'invalid_market_request';end if;
  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;

  select seller_account_id into v_seller from private.market_sale_offers_v3
    where offer_id=p_offer_id;
  if v_seller is null then raise exception 'market_offer_not_found';end if;
  if v_seller=v_actor then raise exception 'market_self_trade_denied';end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'party-account:'||least(v_actor::text,v_seller::text),0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'party-account:'||greatest(v_actor::text,v_seller::text),0));
  select revision into v_buyer_revision from public.online_game_states
    where account_id=v_actor for update;
  select revision into v_seller_revision from public.online_game_states
    where account_id=v_seller for update;
  if v_buyer_revision is null or v_seller_revision is null
  then raise exception 'market_account_state_missing';end if;

  return private.market_purchase_stack_offer_v3(v_actor,p_offer_id,p_unit_price,
    p_quantity,v_buyer_revision,v_seller_revision,p_request_key,
    public.market_request_hash_v18(pg_catalog.jsonb_build_object(
      'op','buy','offerId',p_offer_id,'unitPrice',p_unit_price,'quantity',p_quantity)));
end;
$market_buy$;

-- Claim a purchased or returned stack into storage. The destination character
-- for an Inventory claim is the account's active character in the locked
-- snapshot: the client never names a holder for a stack, and gear claims are
-- a different route that stays unavailable while equipment is untradable.
create or replace function public.market_inbox_claim_v4(
  p_kind text,p_delivery_id uuid,p_destination text
) returns jsonb language plpgsql volatile security definer set search_path='' as $market_claim$
declare
  v_actor uuid:=public.market_actor_v18();
  v_state public.online_game_states%rowtype;
  v_character text;
  v_key text;
  v_hash text;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if p_kind is null or p_kind not in ('purchased','returned')
    or p_delivery_id is null
    or p_destination is null or p_destination not in ('inventory','bank','gem_pouch')
  then raise exception 'invalid_market_request';end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('party-account:'||v_actor::text,0));
  select * into v_state from public.online_game_states
    where account_id=v_actor for update;
  if not found or v_state.state is null then raise exception 'market_state_missing';end if;
  v_character:=case when p_destination='inventory'
    then v_state.state#>>'{character,id}' else null end;
  if p_destination='inventory' and v_character is null
  then raise exception 'market_character_required';end if;

  -- One delivery is claimed once: keying the receipt on the delivery makes a
  -- retried tap idempotent without the client having to remember a key.
  v_key:='claim-'||pg_catalog.replace(p_delivery_id::text,'-','');
  v_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object(
    'op','claim','kind',p_kind,'deliveryId',p_delivery_id,'destination',p_destination));
  -- A refusal is an exception, so reaching here means the stack was delivered.
  -- `claimed` is added for the client, which should not have to infer success
  -- from the shape of two different private results.
  if p_kind='purchased' then
    return pg_catalog.jsonb_build_object('claimed',true)
      ||private.market_claim_purchase_delivery_v4(v_actor,p_delivery_id,
        v_state.revision,p_destination,v_character,v_key,v_hash);
  end if;
  return pg_catalog.jsonb_build_object('claimed',true)
    ||private.market_claim_return_delivery_v3(v_actor,p_delivery_id,
      v_state.revision,p_destination,v_character,v_key,v_hash);
end;
$market_claim$;

-- Only the wrappers are reachable, and only by a signed-in account.
revoke all on function public.market_actor_v18() from public,anon,authenticated;
revoke all on function public.market_request_hash_v18(jsonb) from public,anon,authenticated;
revoke all on function public.market_status_v18() from public,anon;
revoke all on function public.market_price_guide_v18(text) from public,anon;
revoke all on function public.market_browse_v18(text,text,integer,integer) from public,anon;
revoke all on function public.market_my_offers_v18(boolean,integer) from public,anon;
revoke all on function public.market_inbox_state_v4(boolean,integer) from public,anon;
revoke all on function public.market_list_resource_v18(text,text,integer,text,integer,bigint,text) from public,anon;
revoke all on function public.market_cancel_offer_v18(uuid,text) from public,anon;
revoke all on function public.market_buy_v18(uuid,bigint,integer,text) from public,anon;
revoke all on function public.market_inbox_claim_v4(text,uuid,text) from public,anon;

grant execute on function public.market_status_v18() to authenticated;
grant execute on function public.market_price_guide_v18(text) to authenticated;
grant execute on function public.market_browse_v18(text,text,integer,integer) to authenticated;
grant execute on function public.market_my_offers_v18(boolean,integer) to authenticated;
grant execute on function public.market_inbox_state_v4(boolean,integer) to authenticated;
grant execute on function public.market_list_resource_v18(text,text,integer,text,integer,bigint,text) to authenticated;
grant execute on function public.market_cancel_offer_v18(uuid,text) to authenticated;
grant execute on function public.market_buy_v18(uuid,bigint,integer,text) to authenticated;
grant execute on function public.market_inbox_claim_v4(text,uuid,text) to authenticated;

commit;
