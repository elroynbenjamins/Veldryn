-- Player Market V20: no quoted corridor may undercut the game's own vendor.
--
-- V18 rebased every resource floor on `ceil(vendor / (1 - fee))`, so a material
-- seller at the floor nets at least the vendor price and a buyer who vendors
-- the stack always loses Gold. Equipment never got that guarantee, and the way
-- gear is priced takes it away again: a gear corridor is a per-tier anchor
-- scaled by rarity x quality x enhancement, and the quality term is
-- `0.70 + quality*0.006`. The worst copy of an item -- common, quality 0,
-- unenhanced -- is therefore quoted at 0.70 of the stored floor. A floor that
-- exactly clears the vendor when it is authored does NOT clear it once scaled.
-- That is a Gold faucet: buy the cheapest legal copy, sell it to the vendor,
-- keep the difference. The vendor price used here is `itemVendorSellGold`, the
-- price the game actually pays, which equals `item.value` for every piece in
-- today's catalogue but may exceed it once a Forge cost changes.
--
-- This migration enforces the rule on the QUOTED price rather than the stored
-- one, which is where it was missing, and makes it impossible to approve a
-- corridor without declaring the vendor price it was checked against.
--
-- Activates nothing. Equipment transfers stay off: market_equipment_guard_v8
-- keeps its hard-false constraint and is not touched here. No grant changes.
begin;
set local lock_timeout='5s';

-- What the game pays for one unit with no Market. Null means "not declared",
-- which is only allowed for a corridor that is not approved.
alter table private.market_price_bands_v10
  add column if not exists vendor_unit_gold bigint;

alter table private.market_price_bands_v10
  drop constraint if exists market_price_band_vendor_range_v20;
alter table private.market_price_bands_v10
  add constraint market_price_band_vendor_range_v20 check(
    vendor_unit_gold is null or vendor_unit_gold between 1 and 1000000000000);

-- The 27 approved launch materials, from the same source the V18 activation
-- migration was generated from (backend/online/market-release-policy-v18.ts).
-- An activated band already sits at ceil(vendor / 0.95) and is left alone. The
-- V10 drafts were written before vendor prices counted, so on a database that is
-- not activated yet their floors are raised here; they stay unapproved. The
-- constraint added next re-proves the result rather than trusting it.
update private.market_price_bands_v10 as b
   set vendor_unit_gold=seed.vendor_unit_gold,
       min_unit_price=greatest(b.min_unit_price,(seed.vendor_unit_gold*10000+9499)/9500),
       max_unit_price=greatest(b.max_unit_price,(seed.vendor_unit_gold*10000+9499)/9500)
  from (values
 ('AMBERGLASS',180::bigint),
 ('ASTER_IRON_INGOT',64),
 ('ASTER_IRON_ORE',14),
 ('ASTERFALL_MINERAL_ESSENCE',75),
 ('ASTRAL_SCRIPT',420),
 ('BOAR_HIDE',8),
 ('CHOIR_BLOOM',480),
 ('COPPER_INGOT',28),
 ('COPPER_ORE',5),
 ('DUNEWOOD',85),
 ('FROSTIRON',150),
 ('FROSTIRON_INGOT',480),
 ('GLASSBOUND_CORE',540),
 ('GREENWOOD_LOG',4),
 ('IRONWOOD_FANG',28),
 ('IRONWOOD_LOG',13),
 ('MEADOW_PERCH',4),
 ('MOSS_FIBER',3),
 ('RIMEGLASS',430),
 ('SUNSTONE_INGOT',260),
 ('SUNSTONE_ORE',65),
 ('TEMPERING_CORE',180),
 ('TEMPERING_DUST',22),
 ('THORN_SAP',20),
 ('TROLL_HIDE',42),
 ('WISP_DUST',7),
 ('WOLF_PELT',13)
  ) as seed(item_id,vendor_unit_gold)
 where b.item_id=seed.item_id and b.asset_kind='resource';

-- A declared floor must leave a seller at least the vendor price after the
-- 5% fee. Integer ceil of the fee on one unit: (p*500 + 9999) / 10000.
alter table private.market_price_bands_v10
  drop constraint if exists market_price_band_clears_vendor_v20;
alter table private.market_price_bands_v10
  add constraint market_price_band_clears_vendor_v20 check(
    vendor_unit_gold is null
    or min_unit_price-((min_unit_price*500+9999)/10000)>=vendor_unit_gold);

-- An approved corridor must say what it was checked against. This is what stops
-- a future equipment corridor from being approved with no vendor reference at
-- all, which is how the gap above was reached in the first place.
alter table private.market_price_bands_v10
  drop constraint if exists market_approved_band_declares_vendor_v20;
alter table private.market_price_bands_v10
  add constraint market_approved_band_declares_vendor_v20 check(
    not approved or vendor_unit_gold is not null);

-- Byte-identical to the 20261110095000 definition apart from the vendor clamp
-- and the equipment corridor requirement, both marked V20 below.
create or replace function private.market_quote_price_band_v10(
 p_item_id text,p_kind text,p_attributes jsonb default '{}'::jsonb
) returns jsonb
language plpgsql stable security invoker set search_path=''
as $market_band$
declare
 v_policy private.market_price_bands_v10%rowtype;
 v_tier private.market_equipment_tier_bands_v10%rowtype;
 v_receipt jsonb;v_rarity text;v_quality integer;v_rank integer;
 v_floor bigint;v_cap bigint;v_tick bigint;
 v_mul numeric:=1;v_raw_floor numeric;v_lower bigint;v_upper bigint;
 v_vendor bigint;v_vendor_floor bigint;
begin
 if p_item_id is null or p_kind is null or p_kind not in ('resource','gem','equipment')
    or p_attributes is null or pg_catalog.jsonb_typeof(p_attributes)<>'object'
 then return pg_catalog.jsonb_build_object('approved',false,'reason','invalid_request');end if;
 select * into v_policy from private.market_price_bands_v10
   where item_id=p_item_id and asset_kind=p_kind and approved;
 if found then
   v_floor:=v_policy.min_unit_price;v_cap:=v_policy.max_unit_price;
   v_vendor:=v_policy.vendor_unit_gold;
 elsif p_kind='equipment' and p_item_id ~ '^T[1-9]_[A-Za-z0-9_]+$' then
   -- V20: a tier anchor knows a tier, not an item, so it cannot say what the
   -- vendor pays for THIS piece and cannot be checked against it. Equipment is
   -- therefore priceable only from a per-item corridor that declares one.
   return pg_catalog.jsonb_build_object('approved',false,'reason','vendor_floor_undeclared');
 else
   return pg_catalog.jsonb_build_object('approved',false,'reason','unapproved_or_unpriced');
 end if;
 if p_kind='equipment' then
   v_receipt:=p_attributes->'exactReceipt';
   if pg_catalog.jsonb_typeof(v_receipt) is distinct from 'object'
     or v_receipt->>'itemId' is distinct from p_item_id
     or coalesce(v_receipt->>'rarity','') not in
       ('common','uncommon','rare','epic','legendary','mythic')
     or pg_catalog.jsonb_typeof(v_receipt->'quality') is distinct from 'number'
     or coalesce(v_receipt->>'quality','') !~ '^(100|[1-9]?[0-9])$'
     or pg_catalog.jsonb_typeof(v_receipt->'enhancement') is distinct from 'object'
     or coalesce(v_receipt#>>'{enhancement,rank}','') !~ '^[0-4]$'
   then return pg_catalog.jsonb_build_object('approved',false,'reason','unverified_equipment_traits');end if;
   v_rarity:=v_receipt->>'rarity';
   v_quality:=(v_receipt->>'quality')::integer;
   v_rank:=(v_receipt#>>'{enhancement,rank}')::integer;
   v_mul:=(case v_rarity when 'common' then 1 when 'uncommon' then 1.25
     when 'rare' then 1.65 when 'epic' then 2.5
     when 'legendary' then 4 when 'mythic' then 6.5 else 0 end)
     *(.70::numeric+v_quality::numeric*.006::numeric)
     *(1+v_rank::numeric*.12::numeric);
 end if;
 v_raw_floor:=v_floor::numeric*v_mul;
 v_tick:=case when v_raw_floor>=100000 then 100
   when v_raw_floor>=10000 then 10 else 1 end;
 v_lower:=greatest(v_tick,(pg_catalog.floor(v_raw_floor/v_tick)*v_tick)::bigint);
 v_upper:=(pg_catalog.ceil(v_cap::numeric*v_mul/v_tick)*v_tick)::bigint;
 -- V20: the quality term scales a gear floor down to 0.70 of the stored one, so
 -- the clamp is applied AFTER scaling. Resources quote with v_mul = 1 and are
 -- unaffected; their stored floors already clear the vendor.
 if v_vendor is not null then
   v_vendor_floor:=(v_vendor*10000+9499)/9500;
   if v_vendor_floor>v_lower then
     v_lower:=(pg_catalog.ceil(v_vendor_floor::numeric/v_tick)*v_tick)::bigint;
   end if;
   if v_lower>v_upper
   then return pg_catalog.jsonb_build_object('approved',false,'reason','vendor_floor_above_cap');
   end if;
 end if;
 if v_lower>v_upper or v_upper>1000000000000
 then return pg_catalog.jsonb_build_object('approved',false,'reason','price_overflow');end if;
 return pg_catalog.jsonb_build_object('approved',true,'itemId',p_item_id,
   'kind',p_kind,'minUnitPrice',v_lower,'maxUnitPrice',v_upper,
   'tick',v_tick,'policyVersion',10);
end;
$market_band$;

revoke all on function private.market_quote_price_band_v10(text,text,jsonb)
 from public,anon,authenticated,service_role;

commit;
