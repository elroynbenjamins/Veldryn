-- Player Market V18 — RELEASE ACTIVATION, with the V20 vendor guard and V22 fees.
--
-- GENERATED from backend/online/market-release-policy-v18.ts by
-- tools/generate-market-release-activation-v18.mjs. Do not hand-edit:
-- backend/tests/market-release-activation-v18-static.cjs regenerates it.
--
-- RELEASE CANDIDATE: not a migration. Apply it only when the owner says yes,
-- after every Market migration up to V24. It opens resource trading for the
-- accounts the tester list names and for nobody else.
--
-- This is the reviewed file the V12 readiness gate reserves for
-- launch. It drops seven of the eight hard-false launch gates and sets
-- the owner-approved values behind them. It deliberately does NOT touch
-- market_equipment_guard_v8: every V33 set is character-bound, the V10
-- tier fallback cannot price a single shipped equipment id, and V15
-- leaves enchant rank, quality and socket gems unvalued, so equipment
-- transfers stay impossible and no gear offer can exist.
--
-- Kill switch after this runs: the runtime guard is an ordinary boolean
-- again, so
--   update private.market_runtime_guard_v1 set trading_enabled=false;
-- stops the whole Market in one statement. Listings and deliveries stay where
-- they are, and nothing moves until it is set back to true. To close the
-- Market for players but let them take their goods out, empty or disable
-- the tester list instead.
begin;

-- 0. Every wrapper asks the tester list since V24. Without it this file would
--    open the Market to everybody.
do $market_v18_order$
begin
  if to_regprocedure('private.market_access_v24(uuid)') is null
  then raise exception 'market_v18_activation_needs_v24';end if;
end;
$market_v18_order$;

-- 1. Tradable catalog: 27 resources a player can actually obtain.
alter table private.market_item_policy_v1
  drop constraint if exists market_item_policy_v1_tradable_check;
insert into private.market_item_policy_v1(item_id,asset_kind,tradable,binding_policy) values
  ('AMBERGLASS','resource',true,'unbound'),
  ('ASTER_IRON_INGOT','resource',true,'unbound'),
  ('ASTER_IRON_ORE','resource',true,'unbound'),
  ('ASTERFALL_MINERAL_ESSENCE','resource',true,'unbound'),
  ('ASTRAL_SCRIPT','resource',true,'unbound'),
  ('BOAR_HIDE','resource',true,'unbound'),
  ('CHOIR_BLOOM','resource',true,'unbound'),
  ('COPPER_INGOT','resource',true,'unbound'),
  ('COPPER_ORE','resource',true,'unbound'),
  ('DUNEWOOD','resource',true,'unbound'),
  ('FROSTIRON','resource',true,'unbound'),
  ('FROSTIRON_INGOT','resource',true,'unbound'),
  ('GLASSBOUND_CORE','resource',true,'unbound'),
  ('GREENWOOD_LOG','resource',true,'unbound'),
  ('IRONWOOD_FANG','resource',true,'unbound'),
  ('IRONWOOD_LOG','resource',true,'unbound'),
  ('MEADOW_PERCH','resource',true,'unbound'),
  ('MOSS_FIBER','resource',true,'unbound'),
  ('RIMEGLASS','resource',true,'unbound'),
  ('SUNSTONE_INGOT','resource',true,'unbound'),
  ('SUNSTONE_ORE','resource',true,'unbound'),
  ('TEMPERING_CORE','resource',true,'unbound'),
  ('TEMPERING_DUST','resource',true,'unbound'),
  ('THORN_SAP','resource',true,'unbound'),
  ('TROLL_HIDE','resource',true,'unbound'),
  ('WISP_DUST','resource',true,'unbound'),
  ('WOLF_PELT','resource',true,'unbound')
on conflict(item_id) do update set asset_kind=excluded.asset_kind,
  tradable=excluded.tradable,binding_policy=excluded.binding_policy,updated_at=now();

-- Held back, and left non-tradable on purpose: BLACKGLASS_CORE, BLACKGLASS_INGOT, BLACKGLASS_ORE, CINDER_HEART, CINDERWOOD_LOG, FROZEN_HEART, GEM_DUST, REGENT_SIGIL.
-- These drafted corridors have no released source under the V16
-- acquisition policy, so every purchase of them would be refused.

-- 2. Price corridors. The floor is the vendor price plus the 8% seller
--    fee, so a listing at the floor still pays better than vendoring and
--    a buyer can never resell a purchase to a vendor at a profit.
alter table private.market_price_bands_v10
  drop constraint if exists market_price_bands_v10_unapproved_check;
insert into private.market_price_bands_v10(item_id,asset_kind,min_unit_price,max_unit_price,vendor_unit_gold,fee_basis_points,approved) values
  ('AMBERGLASS','resource',196,1140,180,800,true), -- vendor 180
  ('ASTER_IRON_INGOT','resource',70,408,64,800,true), -- vendor 64
  ('ASTER_IRON_ORE','resource',16,90,14,800,true), -- vendor 14
  ('ASTERFALL_MINERAL_ESSENCE','resource',82,474,75,800,true), -- vendor 75
  ('ASTRAL_SCRIPT','resource',457,2658,420,800,true), -- vendor 420
  ('BOAR_HIDE','resource',9,54,8,800,true), -- vendor 8
  ('CHOIR_BLOOM','resource',522,3036,480,800,true), -- vendor 480
  ('COPPER_INGOT','resource',31,180,28,800,true), -- vendor 28
  ('COPPER_ORE','resource',6,36,5,800,true), -- vendor 5
  ('DUNEWOOD','resource',93,540,85,800,true), -- vendor 85
  ('FROSTIRON','resource',164,948,150,800,true), -- vendor 150
  ('FROSTIRON_INGOT','resource',522,3036,480,800,true), -- vendor 480
  ('GLASSBOUND_CORE','resource',392,2274,360,800,true), -- vendor 360
  ('GREENWOOD_LOG','resource',5,30,4,800,true), -- vendor 4
  ('IRONWOOD_FANG','resource',31,180,28,800,true), -- vendor 28
  ('IRONWOOD_LOG','resource',15,84,13,800,true), -- vendor 13
  ('MEADOW_PERCH','resource',5,30,4,800,true), -- vendor 4
  ('MOSS_FIBER','resource',4,24,3,800,true), -- vendor 3
  ('RIMEGLASS','resource',468,2718,430,800,true), -- vendor 430
  ('SUNSTONE_INGOT','resource',283,1644,260,800,true), -- vendor 260
  ('SUNSTONE_ORE','resource',71,414,65,800,true), -- vendor 65
  ('TEMPERING_CORE','resource',196,1140,180,800,true), -- vendor 180
  ('TEMPERING_DUST','resource',24,144,22,800,true), -- vendor 22
  ('THORN_SAP','resource',22,132,20,800,true), -- vendor 20
  ('TROLL_HIDE','resource',46,270,42,800,true), -- vendor 42
  ('WISP_DUST','resource',8,48,7,800,true), -- vendor 7
  ('WOLF_PELT','resource',15,84,13,800,true) -- vendor 13
on conflict(item_id) do update set asset_kind=excluded.asset_kind,
  min_unit_price=excluded.min_unit_price,max_unit_price=excluded.max_unit_price,
  vendor_unit_gold=excluded.vendor_unit_gold,fee_basis_points=excluded.fee_basis_points,
  approved=excluded.approved,updated_at=now();

-- 3. Minimum lots, unchanged from the curated V11 drafts, approved only
--    for the launch catalog.
alter table private.market_listing_lot_policies_v11
  drop constraint if exists market_listing_lot_policies_v11_unapproved_check;
insert into private.market_listing_lot_policies_v11(item_id,min_quantity,approved) values
  ('AMBERGLASS',1,true),
  ('ASTER_IRON_INGOT',1,true),
  ('ASTER_IRON_ORE',5,true),
  ('ASTERFALL_MINERAL_ESSENCE',1,true),
  ('ASTRAL_SCRIPT',1,true),
  ('BOAR_HIDE',10,true),
  ('CHOIR_BLOOM',1,true),
  ('COPPER_INGOT',5,true),
  ('COPPER_ORE',10,true),
  ('DUNEWOOD',5,true),
  ('FROSTIRON',1,true),
  ('FROSTIRON_INGOT',1,true),
  ('GLASSBOUND_CORE',1,true),
  ('GREENWOOD_LOG',10,true),
  ('IRONWOOD_FANG',5,true),
  ('IRONWOOD_LOG',5,true),
  ('MEADOW_PERCH',10,true),
  ('MOSS_FIBER',10,true),
  ('RIMEGLASS',1,true),
  ('SUNSTONE_INGOT',1,true),
  ('SUNSTONE_ORE',5,true),
  ('TEMPERING_CORE',1,true),
  ('TEMPERING_DUST',1,true),
  ('THORN_SAP',5,true),
  ('TROLL_HIDE',5,true),
  ('WISP_DUST',10,true),
  ('WOLF_PELT',5,true)
on conflict(item_id) do update set min_quantity=excluded.min_quantity,
  approved=excluded.approved,updated_at=now();

-- 4. Abuse ceilings. Sized against the measured economy, not round
--    numbers; the throttle refuses every purchase until they are real.
alter table private.market_abuse_limit_policy_v17
  drop constraint if exists market_abuse_limit_policy_v17_unapproved_check;
insert into private.market_abuse_limit_policy_v17(
  limit_id,kind,window_seconds,max_value,review_status,owner_approved,rationale) values
  ('buyer_gold_outflow','gold',86400,1500000,'owner_approved',true,'A full ten-piece T9 material list costs about 170,000 Gold at the floor and about 1,000,000 at the ceiling, so this clears the largest honest purchase in a day while bounding Gold moved to another account.'),
  ('buyer_purchase_velocity','count',3600,40,'owner_approved',true,'Forty purchases an hour covers restocking a tier kit lot by lot and still bounds a script sweeping every cheap listing the moment it appears.'),
  ('counterparty_pair_trades','count',86400,6,'owner_approved',true,'Six settled trades a day between the same two accounts allows guildmates to supply each other and bounds the repeated-pair pattern that wash trading and real-money transfer both produce.'),
  ('seller_gold_inflow','gold',86400,1500000,'owner_approved',true,'Symmetric with the buyer ceiling: Gold concentrated into one account in a day is bounded at the same size as the largest honest purchase.'),
  ('seller_sale_velocity','count',3600,30,'owner_approved',true,'A seller may hold twenty active listings, so thirty sales an hour allows a full board to clear and refill once and still bounds a mule liquidating a stockpile in one burst.')
on conflict(limit_id) do update set kind=excluded.kind,
  window_seconds=excluded.window_seconds,max_value=excluded.max_value,
  review_status=excluded.review_status,owner_approved=excluded.owner_approved,
  rationale=excluded.rationale,recorded_at=now();

-- 5. Open the Market. The snapshot bridge is what lets a reservation and a
--    settlement write the authoritative game state inside one transaction.
alter table private.market_runtime_guard_v1
  drop constraint if exists market_runtime_guard_v1_trading_enabled_check;
alter table private.market_runtime_guard_v1
  drop constraint if exists market_runtime_guard_v1_snapshot_bridge_ready_check;
update private.market_runtime_guard_v1
  set trading_enabled=true,snapshot_bridge_ready=true,updated_at=now()
  where singleton;

-- Equipment stays untradable: assert it rather than trusting the comment.
do $market_v18_assert$
begin
  if exists(select 1 from private.market_equipment_guard_v8
      where singleton and equipment_transfers_enabled)
  then raise exception 'market_v18_equipment_must_stay_disabled';end if;
  if exists(select 1 from private.market_price_bands_v10
      where approved and asset_kind<>'resource')
  then raise exception 'market_v18_only_resources_may_be_priced';end if;
  if exists(select 1 from private.market_item_policy_v1 p
      where p.tradable and not exists(select 1 from private.market_price_bands_v10 b
        where b.item_id=p.item_id and b.approved))
  then raise exception 'market_v18_tradable_item_without_approved_band';end if;
  if exists(select 1 from private.market_item_policy_v1 p
      where p.tradable and not exists(select 1 from private.market_listing_lot_policies_v11 l
        where l.item_id=p.item_id and l.approved))
  then raise exception 'market_v18_tradable_item_without_approved_lot';end if;
end;
$market_v18_assert$;

commit;
