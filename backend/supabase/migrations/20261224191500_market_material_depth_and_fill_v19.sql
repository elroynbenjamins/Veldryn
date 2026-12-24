-- Player Market V19 — material rows and cheapest-first fills.
--
-- V18 shipped a per-listing browse: one row per offer, which asks a player to
-- compare twenty near-identical stacks of the same ore and pick one. The
-- approved screen model is one row per MATERIAL — how many units are for sale
-- and what the cheapest one costs — and an amount chosen from what is actually
-- purchasable, which is what this migration serves.
--
-- Two facts constrain the design and are not worked around here:
--
--  1. A purchase is whole-offer. private.market_purchase_stack_offer_v3
--     refuses unless p_expected_quantity equals the offer's quantity, because
--     custody transfers a held stack rather than splitting one. A fill is
--     therefore a prefix of the cheapest offers, and the amounts a player may
--     choose are exactly the cumulative sums of that prefix. The ladder is
--     computed by the same function that performs the fill, so the amount on
--     the button and the amount settled cannot disagree.
--
--  2. Every per-offer gate still runs per offer. The V16 level policy, the
--     V17 throttles and the gold-conservation checks are inside the private
--     routine and are not relaxed, batched or hoisted. A ten-offer fill is ten
--     settlements in one transaction: if the tenth is refused, none of them
--     happened. A buyer is never left holding part of what they asked for.
--
-- It ACTIVATES NOTHING and GRANTS NOTHING to the private schema. The two new
-- read wrappers and the one new write wrapper run against the same hard-false
-- runtime guard as the rest of the surface.
begin;
set local lock_timeout='5s';

-- The eligible set, named once.
--
-- market_browse_verified_offers_v12 inlines this predicate, and depth that
-- disagreed with browse by one row would be a lie about what a player can buy.
-- Resources only: the equipment clauses in browse are all guarded by
-- asset_kind='equipment' and collapse away here, and equipment stays
-- untradable at launch. backend/tests/market-v19-depth-sql-disposable.cjs
-- asserts this view and browse return the same offers for every item.
create or replace view private.market_eligible_resource_offers_v19
with (security_invoker=true) as
select o.offer_id,o.seller_account_id,o.quantity,o.unit_price,o.created_at,
  h.expires_at,a.item_id
from private.market_sale_offers_v3 o
join private.market_custody_holds_v1 h
  on h.hold_id=o.source_hold_id and h.owner_account_id=o.seller_account_id
join private.market_custody_assets_v1 a
  on a.asset_id=h.asset_id and a.owner_account_id=o.seller_account_id
join private.market_item_policy_v1 policy
  on policy.item_id=a.item_id and policy.asset_kind=a.asset_kind
  and policy.tradable and policy.binding_policy='unbound'
where o.status='active' and h.status='held' and h.expires_at>now()
  and h.held_quantity=o.quantity and a.held_quantity=o.quantity
  and a.verification_state='verified' and not a.source_bound
  and a.asset_kind='resource'
  and private.market_offer_price_valid_v10(
    a.item_id,a.asset_kind,a.immutable_attributes,o.unit_price)
  and private.market_listing_lot_valid_v11(a.item_id,a.asset_kind,o.quantity)
  and o.unit_price::numeric*o.quantity::numeric<=1000000000000000;

-- The plan for one fill: the cheapest whole offers whose quantities sum to
-- EXACTLY p_quantity, or null when no prefix does.
--
-- Exactness is the whole safety property. A plan that overshot would spend
-- more Gold than the button said; one that undershot would deliver less than
-- it promised. Because the client only ever offers amounts taken from the
-- ladder below, an inexact amount means the listings changed under the player,
-- and refusing is the correct answer.
create or replace function private.market_resource_fill_plan_v19(
  p_item_id text,
  p_quantity bigint,
  p_exclude_account uuid default null,
  p_max_offers integer default 10
) returns jsonb language sql stable security invoker set search_path='' as $market_fill_plan$
  with ordered as (
    select e.offer_id,e.quantity,e.unit_price,
      sum(e.quantity) over (order by e.unit_price,e.created_at,e.offer_id) as cumulative,
      row_number() over (order by e.unit_price,e.created_at,e.offer_id) as rank
    from private.market_eligible_resource_offers_v19 e
    where e.item_id=p_item_id
      and (p_exclude_account is null or e.seller_account_id<>p_exclude_account)
  ), cut as (
    select min(rank) as rank from ordered
    where cumulative=p_quantity and rank<=p_max_offers
  ), taken as (
    select ordered.* from ordered,cut where cut.rank is not null and ordered.rank<=cut.rank
  )
  select case when not exists(select 1 from taken) then null else (
    select jsonb_build_object(
      'itemId',p_item_id,
      'units',sum(taken.quantity),
      'listings',count(*),
      'totalGold',sum(taken.unit_price::numeric*taken.quantity::numeric)::bigint,
      'unitGoldHigh',max(taken.unit_price),
      'offers',jsonb_agg(jsonb_build_object(
        'offerId',taken.offer_id::text,
        'unitGold',taken.unit_price,
        'quantity',taken.quantity) order by taken.rank))
    from taken
  ) end;
$market_fill_plan$;

-- Every amount a player may pick for one material, cheapest offers first.
--
-- Each rung is a plan that exists: rung k is the first k cheapest listings.
-- The screen shows these as the amount choices, so a player never types a
-- number the market cannot fill and never sees a refusal they could have been
-- spared.
create or replace function private.market_resource_fill_ladder_v19(
  p_item_id text,
  p_exclude_account uuid default null,
  p_max_offers integer default 10
) returns jsonb language sql stable security invoker set search_path='' as $market_fill_ladder$
  with ordered as (
    select e.quantity,e.unit_price,
      sum(e.quantity) over w as units,
      sum(e.unit_price::numeric*e.quantity::numeric) over w as total_gold,
      max(e.unit_price) over w as unit_high,
      row_number() over w as rank
    from private.market_eligible_resource_offers_v19 e
    where e.item_id=p_item_id
      and (p_exclude_account is null or e.seller_account_id<>p_exclude_account)
    window w as (order by e.unit_price,e.created_at,e.offer_id)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'units',ordered.units,
    'listings',ordered.rank,
    'totalGold',ordered.total_gold::bigint,
    'unitGoldHigh',ordered.unit_high) order by ordered.rank),'[]'::jsonb)
  from ordered where ordered.rank<=p_max_offers
    and ordered.total_gold<=1000000000000000;
$market_fill_ladder$;

-- One row per material: what is for sale, and from what price.
--
-- Deliberately not a price history. The corridor the server enforces plus the
-- cheapest live listing is everything a median line would say about 27
-- materials, and it cannot imply a trend that does not exist.
create or replace function private.market_resource_depth_v19(
  p_search text default null,
  p_actor uuid default null,
  p_limit integer default 30,
  p_offset integer default 0
) returns jsonb language plpgsql stable security invoker set search_path='' as $market_depth$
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

  with grouped as (
    select e.item_id,
      sum(e.quantity) as units,
      count(*) as listings,
      min(e.unit_price) as best_unit_price,
      coalesce(sum(e.quantity) filter (where e.seller_account_id=p_actor),0) as mine_units,
      count(*) filter (where e.seller_account_id=p_actor) as mine_listings
    from private.market_eligible_resource_offers_v19 e
    where p_search is null or lower(e.item_id) like '%'||lower(p_search)||'%'
    group by e.item_id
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
      'mineUnits',page.mine_units,
      'mineListings',page.mine_listings
    ) order by page.page_rank),'[]'::jsonb)
  into v_total,v_entries from page;

  return jsonb_build_object('entries',coalesce(v_entries,'[]'::jsonb),
    'total',coalesce(v_total,0),'offset',p_offset,'limit',p_limit,
    'hasMore',coalesce(v_total,0)>p_offset+p_limit);
end;
$market_depth$;

revoke all on table private.market_eligible_resource_offers_v19
  from public,anon,authenticated,service_role;
revoke all on function private.market_resource_fill_plan_v19(text,bigint,uuid,integer),
  private.market_resource_fill_ladder_v19(text,uuid,integer),
  private.market_resource_depth_v19(text,uuid,integer,integer)
  from public,anon,authenticated,service_role;

-- ---------------------------------------------------------------------------
-- Authenticated surface.
-- ---------------------------------------------------------------------------

-- The Buy list: one row per material, the caller's own listings marked.
create or replace function public.market_depth_v19(
  p_search text default null,
  p_limit integer default 30,
  p_offset integer default 0
) returns jsonb language plpgsql stable security definer set search_path='' as $market_depth_api$
declare v_actor uuid:=public.market_actor_v18();
begin
  if v_actor is null then raise exception 'auth_required';end if;
  return private.market_resource_depth_v19(p_search,v_actor,p_limit,p_offset);
end;
$market_depth_api$;

-- Everything the amount sheet for one material needs, in one round trip: the
-- corridor, the lot size, how much is for sale, and the amounts that can
-- actually be bought. Own listings are excluded from the ladder, because
-- buying your own is market_self_trade_denied and should not be offered.
create or replace function public.market_material_v19(p_item_id text)
returns jsonb language plpgsql stable security definer set search_path='' as $market_material$
declare
  v_actor uuid:=public.market_actor_v18();
  v_guide jsonb;
  v_depth jsonb;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if p_item_id is null or pg_catalog.length(p_item_id) not between 1 and 180
    or p_item_id !~ '^[A-Za-z0-9_:-]+$'
  then raise exception 'invalid_market_request';end if;
  -- market_price_guide_v18 already refuses a closed Market and answers
  -- approved=false for anything unpriced or untradable.
  v_guide:=public.market_price_guide_v18(p_item_id);
  if v_guide->>'approved' is distinct from 'true' then return v_guide;end if;
  select entry into v_depth from pg_catalog.jsonb_array_elements(
    private.market_resource_depth_v19(null,v_actor,60,0)->'entries') as rows(entry)
    where entry->>'itemId'=p_item_id;
  return v_guide
    ||coalesce(v_depth,pg_catalog.jsonb_build_object(
      'units',0,'listings',0,'bestUnitGold',null,'mineUnits',0,'mineListings',0))
    ||pg_catalog.jsonb_build_object('ladder',
      private.market_resource_fill_ladder_v19(p_item_id,v_actor,10));
end;
$market_material$;

-- Buy an amount of one material: the cheapest whole listings that sum to it,
-- settled one by one in a single transaction.
--
-- p_total_gold is the total the player was shown. A plan that costs more than
-- that is refused rather than charged, so a listing bought out from under them
-- can never quietly raise the price. The buyer's snapshot revision is re-read
-- before each settlement because every settled offer bumps it.
create or replace function public.market_buy_units_v19(
  p_item_id text,
  p_quantity bigint,
  p_total_gold bigint,
  p_request_key text
) returns jsonb language plpgsql volatile security definer set search_path='' as $market_buy_units$
declare
  v_actor uuid:=public.market_actor_v18();
  v_plan jsonb;
  v_offer jsonb;
  v_hash text;
  v_index integer:=0;
  v_spent bigint:=0;
  v_deliveries jsonb:='[]'::jsonb;
  v_result jsonb;
  v_seller uuid;
  v_revision bigint;
  v_seller_revision bigint;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if p_item_id is null or pg_catalog.length(p_item_id) not between 1 and 180
    or p_item_id !~ '^[A-Za-z0-9_:-]+$'
    or p_quantity is null or p_quantity not between 1 and 2147483647
    or p_total_gold is null or p_total_gold not between 1 and 1000000000000000
    or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,110}$'
  then raise exception 'invalid_market_request';end if;
  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;

  v_plan:=private.market_resource_fill_plan_v19(p_item_id,p_quantity,v_actor,10);
  if v_plan is null then raise exception 'market_fill_not_available';end if;
  if (v_plan->>'totalGold')::bigint>p_total_gold
  then raise exception 'market_fill_price_changed';end if;

  -- One hash for the whole fill, so a replay of this request key can only
  -- replay THIS fill: a different amount or material hashes differently and
  -- the per-offer receipts refuse it as market_idempotency_conflict.
  v_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object(
    'op','fill','itemId',p_item_id,'quantity',p_quantity,
    'offers',v_plan->'offers'));

  for v_offer in select * from pg_catalog.jsonb_array_elements(v_plan->'offers') loop
    v_index:=v_index+1;
    select seller_account_id into v_seller from private.market_sale_offers_v3
      where offer_id=(v_offer->>'offerId')::uuid;
    if v_seller is null then raise exception 'market_offer_not_found';end if;
    if v_seller=v_actor then raise exception 'market_self_trade_denied';end if;

    -- Same pair lock and same strict order as market_buy_v18. Advisory
    -- transaction locks are re-entrant, so a second offer from a seller
    -- already locked costs nothing and cannot self-deadlock.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
      'party-account:'||least(v_actor::text,v_seller::text),0));
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
      'party-account:'||greatest(v_actor::text,v_seller::text),0));
    select revision into v_revision from public.online_game_states
      where account_id=v_actor for update;
    select revision into v_seller_revision from public.online_game_states
      where account_id=v_seller for update;
    if v_revision is null or v_seller_revision is null
    then raise exception 'market_account_state_missing';end if;

    v_result:=private.market_purchase_stack_offer_v3(
      v_actor,(v_offer->>'offerId')::uuid,(v_offer->>'unitGold')::bigint,
      (v_offer->>'quantity')::integer,v_revision,v_seller_revision,
      p_request_key||'-'||v_index::text,v_hash);
    v_spent:=v_spent+(v_result->>'goldSpent')::bigint;
    v_deliveries:=v_deliveries||pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'deliveryId',v_result->>'deliveryId',
        'quantity',(v_result->>'quantity')::integer,
        'unitGold',(v_result->>'unitPrice')::bigint));
  end loop;

  -- The quote and the settlement are the same prefix of the same ordering, so
  -- a difference here means a gate changed a price mid-fill. Refuse the lot.
  if v_spent<>(v_plan->>'totalGold')::bigint
  then raise exception 'market_fill_price_changed';end if;

  return pg_catalog.jsonb_build_object(
    'itemId',p_item_id,
    'units',(v_plan->>'units')::bigint,
    'listings',v_index,
    'goldSpent',v_spent,
    'deliveries',v_deliveries,
    'itemStatus','pending_delivery');
end;
$market_buy_units$;

revoke all on function public.market_depth_v19(text,integer,integer) from public,anon;
revoke all on function public.market_material_v19(text) from public,anon;
revoke all on function public.market_buy_units_v19(text,bigint,bigint,text) from public,anon;

grant execute on function public.market_depth_v19(text,integer,integer) to authenticated;
grant execute on function public.market_material_v19(text) to authenticated;
grant execute on function public.market_buy_units_v19(text,bigint,bigint,text) to authenticated;

commit;
