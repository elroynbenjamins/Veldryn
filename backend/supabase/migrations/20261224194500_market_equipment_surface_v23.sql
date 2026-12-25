-- Player Market V23: the equipment surface players can actually reach.
--
-- The private equipment lane has existed since V8/V9 -- reserve an exact
-- instance, publish it, settle it, deliver it, return it -- and has never had
-- a door. Everything public was resources_only, so the lane could only be
-- exercised by a test. This opens the door.
--
-- Equipment is not resources with a quantity of one. A resource listing is
-- fungible: the screen shows a material, a price and a depth, and one unit is
-- any other unit. A gear listing is a COPY -- this rarity, this Forge quality,
-- this enhancement rank, these gems, this stat roll -- and two listings of the
-- same item id can be worth very different Gold. So there is no depth row and
-- no cheapest-first fill here. A buyer picks a listing, not an amount, and
-- the browse surface carries enough of each copy to choose between them.
--
-- NOTHING HERE OPENS TRADING. Every wrapper checks market_equipment_guard_v8,
-- whose CHECK still makes 'on' impossible, so each one answers
-- market_equipment_disabled until a reviewed activation says otherwise.
begin;
set local lock_timeout='5s';

-- The gate every equipment wrapper asks. Separate from the resource runtime
-- guard on purpose: closing the Market closes equipment too, but equipment
-- can be closed on its own without taking resources down with it.
create or replace function private.market_equipment_open_v23()
returns boolean language sql stable security invoker set search_path='' as $market_gear_open$
  select exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
    and exists(select 1 from private.market_equipment_guard_v8
      where singleton and equipment_transfers_enabled);
$market_gear_open$;

-- One listing, told as a copy rather than as a row.
--
-- The receipt is the escrow's, not the seller's word: market_reserve_exact_
-- equipment_v8 verified it against the owner's snapshot before custody took
-- the piece, and nothing can edit it afterwards.
create or replace function private.market_equipment_listing_v23(p_offer_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $market_gear_row$
  select pg_catalog.jsonb_build_object(
    'offerId',o.offer_id::text,
    'sellerAccountId',o.seller_account_id::text,
    'unitGold',o.unit_price,
    'listedAt',o.created_at,
    'expiresAt',h.expires_at,
    'itemId',a.item_id,
    'instanceId',a.exact_instance_id,
    'rarity',g.exact_receipt->>'rarity',
    'quality',(g.exact_receipt->'quality'),
    'enhancementRank',(g.exact_receipt#>'{enhancement,rank}'),
    -- What a corridor cannot price, shown because the buyer -- not the band
    -- -- is what judges it.
    --
    -- The ROLLED BONUSES are the headline: a copy's extra affixes, each
    -- {stat,basisPoints}, which are what actually separates two copies of the
    -- same piece. Weapons roll weaponBonuses and armour rolls
    -- equipmentBonuses; a listing carries whichever it has, and armour was
    -- previously carrying neither, so most of the board showed no bonuses at
    -- all.
    --
    -- statRoll rides along as well, but it is NOT a stat: it is the variance
    -- multiplier, 0.85x to 1.15x on the piece's base stats. On its own the
    -- raw 0..1 number means nothing to a buyer, so the client turns it into a
    -- percentage of standard rather than showing it as a roll.
    'statRoll',(g.exact_receipt->'statRoll'),
    'weaponBonuses',coalesce(g.exact_receipt->'weaponBonuses','[]'::jsonb),
    'equipmentBonuses',coalesce(g.exact_receipt->'equipmentBonuses','[]'::jsonb),
    -- The mint version each list was rolled under. Without it the client can
    -- only guess which range a roll came from, and a roll graded against the
    -- wrong range would be worse than one left ungraded.
    'weaponBonusRollVersion',(g.exact_receipt->'weaponBonusRollVersion'),
    'equipmentBonusRollVersion',(g.exact_receipt->'equipmentBonusRollVersion'),
    'gems',coalesce(a.immutable_attributes#>'{exactReceipt,gems}','[]'::jsonb))
  from private.market_sale_offers_v3 o
  join private.market_custody_holds_v1 h
    on h.hold_id=o.source_hold_id and h.owner_account_id=o.seller_account_id
  join private.market_custody_assets_v1 a
    on a.asset_id=h.asset_id and a.owner_account_id=o.seller_account_id
  join private.market_equipment_escrows_v8 g
    on g.source_hold_id=o.source_hold_id and g.owner_account_id=o.seller_account_id
  where o.offer_id=p_offer_id and a.asset_kind='equipment';
$market_gear_row$;

-- What is for sale, narrowed the way a player narrows it: by slot, by tier,
-- by what their class can wear. The filters are the query, not a client-side
-- sieve over everything -- the point of the category hub is that a screen
-- asks for its own corner of the market and nothing else.
create or replace view private.market_eligible_equipment_offers_v23
with (security_invoker=true) as
select o.offer_id,o.seller_account_id,o.quantity,o.unit_price,o.created_at,
  h.expires_at,a.item_id,a.exact_instance_id,g.exact_receipt
from private.market_sale_offers_v3 o
join private.market_custody_holds_v1 h
  on h.hold_id=o.source_hold_id and h.owner_account_id=o.seller_account_id
join private.market_custody_assets_v1 a
  on a.asset_id=h.asset_id and a.owner_account_id=o.seller_account_id
join private.market_equipment_escrows_v8 g
  on g.source_hold_id=o.source_hold_id and g.owner_account_id=o.seller_account_id
join private.market_item_policy_v1 policy
  on policy.item_id=a.item_id and policy.asset_kind=a.asset_kind
  and policy.tradable and policy.binding_policy='unbound'
where o.status='active' and h.status='held' and h.expires_at>now()
  and o.quantity=1 and h.held_quantity=1 and a.quantity=1 and a.held_quantity=1
  and a.verification_state='verified' and not a.source_bound
  and a.asset_kind='equipment'
  and private.market_offer_price_valid_v10(
    a.item_id,a.asset_kind,a.immutable_attributes,o.unit_price);

revoke all on function private.market_equipment_open_v23(),
  private.market_equipment_listing_v23(uuid)
  from public,anon,authenticated,service_role;

-- Browse. p_item_ids is how a class filter arrives: the client knows which
-- ids its class can wear, the server does not need a second copy of that
-- rule, and an empty filter means everything.
create or replace function public.market_equipment_browse_v23(
  p_item_ids text[] default null,
  p_sort text default 'price_asc',
  p_limit integer default 30,
  p_offset integer default 0
) returns jsonb language plpgsql stable security definer set search_path='' as $market_gear_browse$
declare
  v_actor uuid:=public.market_actor_v18();
  v_rows jsonb;
  v_total bigint;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if p_sort is null or p_sort not in ('price_asc','price_desc','newest')
    or p_limit is null or p_limit not between 1 and 60
    or p_offset is null or p_offset not between 0 and 10000
    -- A class filter can be long -- a class wears a few hundred of the 578
    -- live pieces -- but it is still a bounded list of well-formed ids.
    or (p_item_ids is not null and (pg_catalog.array_length(p_item_ids,1) is null
        or pg_catalog.array_length(p_item_ids,1)>800
        or exists(select 1 from pg_catalog.unnest(p_item_ids) as f(id)
           where f.id is null or pg_catalog.length(f.id) not between 1 and 180
             or f.id !~ '^[A-Za-z0-9_:-]+$')))
  then raise exception 'invalid_market_request';end if;
  if not private.market_equipment_open_v23()
  then raise exception 'market_equipment_disabled';end if;

  select pg_catalog.count(*) into v_total
    from private.market_eligible_equipment_offers_v23 e
    where (p_item_ids is null or e.item_id=any(p_item_ids));

  select coalesce(pg_catalog.jsonb_agg(entry order by rank),'[]'::jsonb)
    into v_rows from (
      select private.market_equipment_listing_v23(e.offer_id)
        ||pg_catalog.jsonb_build_object('mine',e.seller_account_id=v_actor) as entry,
        row_number() over(order by
          case when p_sort='price_asc' then e.unit_price end asc,
          case when p_sort='price_desc' then e.unit_price end desc,
          case when p_sort='newest' then e.created_at end desc,
          e.offer_id) as rank
      from private.market_eligible_equipment_offers_v23 e
      where (p_item_ids is null or e.item_id=any(p_item_ids))
      order by rank limit p_limit offset p_offset) page;

  return pg_catalog.jsonb_build_object(
    'entries',v_rows,'total',v_total,'limit',p_limit,'offset',p_offset);
end;
$market_gear_browse$;

-- The corridor for ONE copy, which is what the sell form needs: the same
-- band the settlement will check, already scaled by this copy's rarity,
-- quality and enhancement rank.
create or replace function public.market_equipment_price_guide_v23(
  p_item_id text,
  p_attributes jsonb
) returns jsonb language plpgsql stable security definer set search_path='' as $market_gear_guide$
declare v_band jsonb;
begin
  if public.market_actor_v18() is null then raise exception 'auth_required';end if;
  if p_item_id is null or pg_catalog.length(p_item_id) not between 1 and 180
    or p_item_id !~ '^[A-Za-z0-9_:-]+$'
    or p_attributes is null
    or pg_catalog.jsonb_typeof(p_attributes) is distinct from 'object'
  then raise exception 'invalid_market_request';end if;
  if not private.market_equipment_open_v23()
  then raise exception 'market_equipment_disabled';end if;
  v_band:=private.market_quote_price_band_v10(p_item_id,'equipment',p_attributes);
  if v_band->>'approved' is distinct from 'true' then return v_band;end if;
  return v_band||pg_catalog.jsonb_build_object(
    'feeCategory','equipment',
    'feeBasisPoints',private.market_fee_basis_points_v22(p_item_id,'equipment'));
end;
$market_gear_guide$;

-- List one copy: reserve it out of the pouch and publish it, in one
-- transaction, under one lock, exactly as the resource path does.
create or replace function public.market_list_equipment_v23(
  p_location text,
  p_holder text,
  p_index integer,
  p_item_id text,
  p_instance_id text,
  p_unit_price bigint,
  p_request_key text
) returns jsonb language plpgsql volatile security definer set search_path='' as $market_gear_list$
declare
  v_actor uuid:=public.market_actor_v18();
  v_revision bigint;
  v_hash text;
  v_hold jsonb;
  v_offer jsonb;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,120}$'
    or p_location is null or p_location not in ('inventory','bank','equipment_pouch')
    or p_index is null or p_index not between 0 and 10000
    or p_item_id is null or pg_catalog.length(p_item_id) not between 1 and 180
    or p_item_id !~ '^[A-Za-z0-9_:-]+$'
    or p_instance_id is null
    or pg_catalog.length(p_instance_id) not between 1 and 180
    or p_unit_price is null or p_unit_price not between 1 and 1000000000000
    or (p_location='bank') <> (p_holder is null)
    or (p_holder is not null and pg_catalog.length(p_holder) not between 1 and 180)
  then raise exception 'invalid_market_request';end if;
  if not private.market_equipment_open_v23()
  then raise exception 'market_equipment_disabled';end if;

  -- Same lock and lock order as the private reservation, so the revision read
  -- here cannot be overtaken by a gameplay commit before it is used.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('party-account:'||v_actor::text,0));
  select revision into v_revision from public.online_game_states
    where account_id=v_actor for update;
  if v_revision is null then raise exception 'market_state_missing';end if;

  v_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object(
    'op','list-equipment','location',p_location,'holder',p_holder,
    'index',p_index,'itemId',p_item_id,'instanceId',p_instance_id,
    'unitPrice',p_unit_price));
  v_hold:=private.market_reserve_exact_equipment_v8(v_actor,v_revision,p_location,
    p_holder,p_index,p_item_id,p_instance_id,p_request_key||'-hold',v_hash);
  v_offer:=private.market_publish_equipment_offer_v9(v_actor,
    (v_hold->>'holdId')::uuid,p_unit_price,1,p_request_key||'-offer',v_hash);
  return v_offer||pg_catalog.jsonb_build_object('revision',v_hold->'revision');
end;
$market_gear_list$;

create or replace function public.market_cancel_equipment_v23(
  p_offer_id uuid,p_request_key text
) returns jsonb language plpgsql volatile security definer set search_path='' as $market_gear_cancel$
declare v_actor uuid:=public.market_actor_v18();
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if p_offer_id is null or p_request_key is null
    or p_request_key !~ '^[A-Za-z0-9_-]{8,128}$'
  then raise exception 'invalid_market_request';end if;
  if not private.market_equipment_open_v23()
  then raise exception 'market_equipment_disabled';end if;
  return private.market_cancel_equipment_offer_v9(v_actor,p_offer_id,p_request_key,
    public.market_request_hash_v18(pg_catalog.jsonb_build_object(
      'op','cancel-equipment','offerId',p_offer_id)));
end;
$market_gear_cancel$;

-- Buy one copy.
--
-- The buyer names the offer and the price they were shown. There is no
-- amount and no plan: one listing, one settlement, and a refusal rather than
-- a surprise if the price is not the one on screen.
create or replace function public.market_buy_equipment_v23(
  p_offer_id uuid,
  p_expected_unit_gold bigint,
  p_request_key text
) returns jsonb language plpgsql volatile security definer set search_path='' as $market_gear_buy$
declare
  v_actor uuid:=public.market_actor_v18();
  v_seller uuid;
  v_revision bigint;
  v_seller_revision bigint;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if p_offer_id is null
    or p_expected_unit_gold is null
    or p_expected_unit_gold not between 1 and 1000000000000
    or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,120}$'
  then raise exception 'invalid_market_request';end if;
  if not private.market_equipment_open_v23()
  then raise exception 'market_equipment_disabled';end if;

  select e.seller_account_id into v_seller
    from private.market_eligible_equipment_offers_v23 e where e.offer_id=p_offer_id;
  if v_seller is null then raise exception 'market_offer_not_found';end if;
  if v_seller=v_actor then raise exception 'market_self_trade_denied';end if;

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

  return private.market_purchase_equipment_offer_v9(
    v_actor,p_offer_id,p_expected_unit_gold,1,v_revision,v_seller_revision,
    p_request_key,public.market_request_hash_v18(pg_catalog.jsonb_build_object(
      'op','buy-equipment','offerId',p_offer_id,'unitGold',p_expected_unit_gold)));
end;
$market_gear_buy$;

-- Claim a bought copy out of the inbox and into a pouch.
create or replace function public.market_claim_equipment_v23(
  p_delivery_id uuid,
  p_location text,
  p_holder text,
  p_request_key text
) returns jsonb language plpgsql volatile security definer set search_path='' as $market_gear_claim_wrap$
declare
  v_actor uuid:=public.market_actor_v18();
  v_revision bigint;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if p_delivery_id is null
    or p_location is null or p_location not in ('inventory','bank','equipment_pouch')
    or (p_location='bank') <> (p_holder is null)
    or (p_holder is not null and pg_catalog.length(p_holder) not between 1 and 180)
    or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,120}$'
  then raise exception 'invalid_market_request';end if;
  if not private.market_equipment_open_v23()
  then raise exception 'market_equipment_disabled';end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('party-account:'||v_actor::text,0));
  select revision into v_revision from public.online_game_states
    where account_id=v_actor for update;
  if v_revision is null then raise exception 'market_state_missing';end if;

  return private.market_claim_equipment_purchase_v9(v_actor,p_delivery_id,
    v_revision,p_location,p_holder,p_request_key,
    public.market_request_hash_v18(pg_catalog.jsonb_build_object(
      'op','claim-equipment','deliveryId',p_delivery_id,'location',p_location)));
end;
$market_gear_claim_wrap$;

-- Status tells the truth about gear, and tells the client which pieces it may
-- filter by.
--
-- Two things were wrong once the equipment surface existed. 'scope' was the
-- literal string 'resources_only', which is true while the gate is shut and a
-- lie the moment it opens -- so it is derived from the guard instead of
-- restated. And tradableItemIds is resources only, which left the Equipment
-- screen's slot and class filters resolving against the wrong catalogue and
-- matching nothing.
--
-- The client has every item's slot and class in its bundle; what it cannot
-- know is which the server will accept. That stays the server's answer, so a
-- policy change takes effect without a build.
create or replace function public.market_status_v18()
returns jsonb language plpgsql stable security definer set search_path='' as $market_status$
declare
  v_actor uuid:=public.market_actor_v18();
  v_open boolean:=false;
  v_gear boolean:=false;
  v_active integer:=0;
  v_tradable jsonb:='[]'::jsonb;
  v_gear_tradable jsonb:='[]'::jsonb;
  v_fees jsonb;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  select pg_catalog.count(*)>0 into v_open from private.market_runtime_guard_v1
    where singleton and trading_enabled and snapshot_bridge_ready;
  v_gear:=private.market_equipment_open_v23();
  if v_open then
    select pg_catalog.count(*) into v_active from private.market_sale_offers_v3
      where seller_account_id=v_actor and status='active';
    -- The sell list needs to know which of the player's own items can be
    -- listed at all. That set is the server's, not a copy in the bundle, so a
    -- policy change takes effect without a build.
    select coalesce(pg_catalog.jsonb_agg(p.item_id order by p.item_id),'[]'::jsonb)
      into v_tradable from private.market_item_policy_v1 p
      where p.tradable and p.binding_policy='unbound' and p.asset_kind='resource'
        and exists(select 1 from private.market_price_bands_v10 b
          where b.item_id=p.item_id and b.approved);
  end if;
  if v_gear then
    select coalesce(pg_catalog.jsonb_agg(p.item_id order by p.item_id),'[]'::jsonb)
      into v_gear_tradable from private.market_item_policy_v1 p
      where p.tradable and p.binding_policy='unbound' and p.asset_kind='equipment'
        and exists(select 1 from private.market_price_bands_v10 b
          where b.item_id=p.item_id and b.approved)
        -- A tier with no approved purchase floor cannot be bought, so listing
        -- it would advertise gear every buyer is refused.
        and exists(select 1 from private.market_item_acquisition_policy_v16 a
          join private.market_equipment_tier_policy_v16 tier on tier.tier=a.tier
          where a.item_id=p.item_id and a.asset_kind='equipment'
            and tier.owner_approved and tier.market_purchase_floor is not null);
  end if;
  select pg_catalog.jsonb_object_agg(r.category,r.fee_basis_points)
    into v_fees from private.market_fee_rates_v22 r;
  return pg_catalog.jsonb_build_object(
    'enabled',v_open,
    'equipmentEnabled',v_gear,
    'scope',case when v_gear then 'resources_and_equipment' else 'resources_only' end,
    -- Kept for clients built before V22, and equal to the resource rate.
    'feeBasisPoints',coalesce((v_fees->>'resources')::integer,800),
    'feeBasisPointsByCategory',coalesce(v_fees,'{}'::jsonb),
    'maxActiveOffers',20,
    'listingDays',7,
    'activeOffers',v_active,
    'tradableItemIds',v_tradable,
    'tradableEquipmentIds',v_gear_tradable);
end;
$market_status$;

revoke all on function public.market_status_v18() from public,anon;
grant execute on function public.market_status_v18() to authenticated;

revoke all on function
  public.market_equipment_browse_v23(text[],text,integer,integer),
  public.market_equipment_price_guide_v23(text,jsonb),
  public.market_list_equipment_v23(text,text,integer,text,text,bigint,text),
  public.market_cancel_equipment_v23(uuid,text),
  public.market_buy_equipment_v23(uuid,bigint,text),
  public.market_claim_equipment_v23(uuid,text,text,text)
  from public,anon;
grant execute on function
  public.market_equipment_browse_v23(text[],text,integer,integer),
  public.market_equipment_price_guide_v23(text,jsonb),
  public.market_list_equipment_v23(text,text,integer,text,text,bigint,text),
  public.market_cancel_equipment_v23(uuid,text),
  public.market_buy_equipment_v23(uuid,bigint,text),
  public.market_claim_equipment_v23(uuid,text,text,text)
  to authenticated;

commit;
