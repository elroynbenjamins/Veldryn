#!/usr/bin/env node
/**
 * Generates the equipment half of the Player Market catalogue from the game's
 * own item definitions.
 *
 * WHY THIS IS GENERATED. A corridor has to clear what the vendor pays for the
 * same piece, or a seller at the floor would do better selling to an NPC --
 * the hole the V20 vendor guard exists to close. The vendor payout is not a
 * number anyone typed: it falls out of itemVendorSellGold() over the live
 * EQ2 catalogue, and that catalogue is itself derived. Typing 578 corridors
 * by hand would mean typing a derivation, and it would be wrong the first
 * time the derivation moved.
 *
 * So the floors are computed here from the same module the game sells with,
 * and backend/tests/market-equipment-corridors-v23-static.cjs regenerates
 * this file's output and fails if the committed SQL differs by a byte. The
 * day EQUIPMENT_RESALE_UPLIFT_RELEASED is flipped on -- which doubles the
 * vendor payout of every EQ2 piece, because none has a Forge recipe in the
 * V33 map -- that test goes red and says the corridors must be regenerated.
 * That is the point: the flag must not be able to move underneath the market.
 *
 *   node tools/generate-market-equipment-corridors-v23.mjs [--check]
 */
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {dirname,resolve,join} from 'node:path';
import {tmpdir} from 'node:os';

const here=dirname(fileURLToPath(import.meta.url));
const root=resolve(here,'..');
const require=createRequire(import.meta.url);
export const MIGRATION=resolve(root,
 'backend/supabase/release-candidates/market_equipment_activation_v23.sql');

/** The seller's fee on equipment, in basis points. Must match V22's rate for
 *  the 'equipment' category, or a floor would clear the vendor at the wrong
 *  percentage; the static test asserts the two agree. */
export const EQUIPMENT_FEE_BASIS_POINTS=1000;
/** The market's own ceiling rule, and the price band table's CHECK. */
export const CEILING_MULTIPLE=6;
/** The highest tier whose market purchase floor the owner has approved in
 *  private.market_equipment_tier_policy_v16. Raising this needs that approval
 *  first, not a change here: T5's floor is approved by
 *  20261224193500_market_t5_purchase_floor_v23.sql. */
export const APPROVED_TIER_CEILING=5;
/** Tier 1 does not trade.
 *
 *  Not a gate waiting to be opened -- a decision. All 91 T1 pieces vendor for
 *  the same 24 Gold, so all 91 carry the SAME corridor, 27 to 162: ninety-one
 *  item ids the Market cannot tell apart by price, filling the browse list
 *  with rows no one is choosing between. The buyer would be a level-6
 *  character, who has no Gold, and whose first set is the tutorial's job to
 *  teach them to make. Selling a spare T1 copy to a vendor for 24 Gold is
 *  what the vendor is for. */
export const MARKET_TIER_FLOOR=2;
/** How much of the cost of making a piece its floor must return to the
 *  seller. 1 means the floor is exactly cost recovery; lower would let a
 *  seller take a deliberate loss to move stock. This is the tuning knob for
 *  "are gear floors too high or too low" -- nothing else needs to move. */
export const COST_RECOVERY_RATE=1;

/** The game's live 2.0 gear, with the Gold a vendor actually pays for each.
 *  Compiled on demand: apps/mobile ships no dist, and parsing the catalogue
 *  as text would miss the alternate weapons and dungeon pieces, which are
 *  derived in TypeScript rather than listed. */
export function loadLiveGear(){
 const out=mkdtempSync(join(tmpdir(),'eq2-corridors-'));
 try{
  const config=join(out,'tsconfig.json');
  writeFileSync(config,JSON.stringify({compilerOptions:{
   target:'ES2020',module:'CommonJS',moduleResolution:'node',skipLibCheck:true,
   noEmitOnError:false,strict:false,esModuleInterop:true,resolveJsonModule:true,
   ignoreDeprecations:'6.0',outDir:out,rootDir:root},
   include:[resolve(root,'apps/mobile/src/content/equipment-v2-items.ts'),
    resolve(root,'apps/mobile/src/content/items.ts'),
    resolve(root,'apps/mobile/src/core/equipment-vendor-value.ts')]}));
  // tsc reports the repo's standing type errors and still emits; the exit
  // code is therefore not a failure signal here, a missing output is.
  try{execFileSync(process.execPath,
   [resolve(root,'apps/mobile/node_modules/typescript/lib/tsc.js'),'-p',config],
   {stdio:'pipe'});}catch{}
  const items=require(join(out,'apps/mobile/src/content/equipment-v2-items.js'));
  const vendor=require(join(out,'apps/mobile/src/core/equipment-vendor-value.js'));
  const {itemDef}=require(join(out,'apps/mobile/src/content/items.js'));
  const {isPartyEventGearId}=require(join(out,'apps/mobile/src/content/party-event-equipment.js'));
  const recipeByOutput=new Map(
   items.EQ2_GEAR_RECIPES.map(recipe=>[recipe.output.itemId,recipe]));
  const materialGold=id=>{try{return itemDef(id).value??0;}catch{return 0;}};
  /** Forge fee plus every input at its own value. The recipe already carries
   *  the tier scaling and the rare-set multiplier, so this is what the piece
   *  really costs its maker. */
  const craftGold=itemId=>{
   const recipe=recipeByOutput.get(itemId);
   if(!recipe)return 0;
   return recipe.gold+recipe.inputs.reduce(
    (sum,input)=>sum+input.quantity*materialGold(input.itemId),0);
  };
  const live=items.EQ2_GEAR_ITEMS
   // T5's market purchase floor is 'provisional-unapproved' in the V16 tier
   // policy, so a T5 purchase can only ever raise market_level_required.
   // Listing gear that cannot be bought would be worse than not listing it,
   // so the catalogue stops where the owner's approval stops.
   .filter(item=>item.equipmentTier>=MARKET_TIER_FLOOR
    &&item.equipmentTier<=APPROVED_TIER_CEILING
    // Party Event gear comes from its own chests and is never tradable.
    &&!isPartyEventGearId(item.id))
   .map(item=>({
    itemId:item.id,
    tier:'T'+item.equipmentTier,
    requiredLevel:item.requiredLevel,
    vendorGold:vendor.itemVendorSellGold(item),
    craftGold:craftGold(item.id),
   }));
  // A dungeon drop costs nothing to make, so it has no cost of its own to be
  // floored by. Anchoring it to the CHEAPEST craftable piece of the same tier
  // keeps it in the tier's economy without ever flooring it above the
  // cheapest comparable piece a player could make instead.
  const cheapestByTier=new Map();
  for(const piece of live){
   if(!piece.craftGold)continue;
   const seen=cheapestByTier.get(piece.tier);
   if(seen===undefined||piece.craftGold<seen)cheapestByTier.set(piece.tier,piece.craftGold);
  }
  return live.map(piece=>({...piece,
    craftGold:piece.craftGold||cheapestByTier.get(piece.tier)||0,
    craftPriced:piece.craftGold>0}))
   .sort((a,b)=>a.itemId<b.itemId?-1:a.itemId>b.itemId?1:0);
 }finally{rmSync(out,{recursive:true,force:true});}
}

/** What a floor has to return to the seller.
 *
 *  V20 set this to the vendor payout: list at the floor and you still do
 *  better than selling to an NPC. That turned out to be far too low a bar for
 *  gear, because the vendor payout is a SALVAGE price -- it is 'max(value,
 *  40% of the Forge fee)', and for a 2.0 piece it collapses to the authored
 *  item value, a flat function of tier and wear level. Making the piece costs
 *  seven to nine times that: the Forge fee plus every material. A floor on
 *  the vendor price therefore let a player list a piece that cost them 35,000
 *  Gold in materials and fees for 3,734, and the Market called it fair.
 *
 *  So the bar is the cost of making the thing. List at the floor and you get
 *  your materials and your Forge fee back, and nothing for your trouble.
 *  Below that is not a cheap listing, it is a mistake, and a corridor exists
 *  to refuse mistakes.
 *
 *  What this deliberately means: buying gear is never cheaper than making it.
 *  The Market is for a good ROLL -- a Mythic at quality 95 is worth a
 *  multiple of its cost -- not for dumping surplus. Surplus goes to a vendor,
 *  as it always did. */
export const recoveryBasis=piece=>Math.max(piece.vendorGold,
 Math.round(piece.craftGold*COST_RECOVERY_RATE));
/** The lowest price whose seller, after the equipment fee, still clears that
 *  basis. Integer arithmetic, matching the SQL CHECK. */
export const floorFor=basisGold=>
 Math.ceil(basisGold*10000/(10000-EQUIPMENT_FEE_BASIS_POINTS));

const sqlText=value=>"'"+String(value).replace(/'/g,"''")+"'";

export function renderCorridorSql(gear=loadLiveGear()){
 if(!gear.length)throw new Error('the live gear catalogue is empty');
 const bands=gear.map(piece=>{
  const basis=recoveryBasis(piece);
  const floor=floorFor(basis);
  const net=floor-Math.ceil(floor*EQUIPMENT_FEE_BASIS_POINTS/10000);
  if(net<basis)throw new Error(
   piece.itemId+' floor '+floor+' nets '+net+', below its cost basis '+basis);
  if(net<piece.vendorGold)throw new Error(
   piece.itemId+' floor '+floor+' nets '+net+', below its vendor '+piece.vendorGold);
  return '  ('+[sqlText(piece.itemId),"'equipment'",floor,floor*CEILING_MULTIPLE,
   piece.vendorGold,EQUIPMENT_FEE_BASIS_POINTS,'true'].join(',')+')';
 });
 const policy=gear.map(piece=>
  '  ('+[sqlText(piece.itemId),"'equipment'",'true',"'unbound'"].join(',')+')');
 const acquisition=gear.map(piece=>
  '  ('+[sqlText(piece.itemId),"'equipment'",sqlText(piece.tier),
   piece.requiredLevel,'null',sqlText('market-v23-equipment-catalogue')].join(',')+')');
 const idArray='array['+gear.map(piece=>sqlText(piece.itemId)).join(',')+']';
 const vendors=gear.map(p=>p.vendorGold);
 const bases=gear.map(recoveryBasis);
 const dropOnly=gear.filter(p=>!p.craftPriced).length;
 return `-- Player Market V23: the equipment catalogue, and the switch that opens gear trading.
--
-- GENERATED from apps/mobile/src/content/equipment-v2-items.ts by
-- tools/generate-market-equipment-corridors-v23.mjs. Do not hand-edit:
-- backend/tests/market-equipment-corridors-v23-static.cjs regenerates it.
--
-- ${gear.length} pieces get a price corridor and a tradable, unbound policy
-- row: every live 2.0 piece of Tiers ${MARKET_TIER_FLOOR} to ${APPROVED_TIER_CEILING}. "Live" is the game's own
-- test -- a piece belongs to a set, or is a weapon or an off-hand.
--
-- Tier 1 is left out deliberately, not pending. All 91 T1 pieces vendor for
-- the same 24 Gold and so share one corridor, 27 to 162: ninety-one ids the
-- Market cannot tell apart by price, and a buyer who would be level 6 with
-- no Gold. The first set is the tutorial's to teach, and a spare T1 copy is
-- what a vendor is for.
--
-- A corridor covers an item ID; what gets traded is a Forge instance of it.
-- Every instance is one, however it was obtained, so a chest-dropped copy and
-- a crafted copy of the same piece are equally listable -- but a piece with no
-- instance behind it is not listable at all, whatever this table says.
--
-- Each floor is the lowest price whose seller, after the ${EQUIPMENT_FEE_BASIS_POINTS/100}% equipment
-- fee, still gets back what the piece COST to make: the Forge fee plus every
-- material at its own value. Not what a vendor pays for it -- that is a
-- salvage price, seven to nine times lower, and flooring on it let a piece
-- that cost 35,000 Gold to make be listed for 3,734.
--
-- Cost bases run from ${Math.min(...bases)} to ${Math.max(...bases)} Gold, so the floors run from
-- ${floorFor(Math.min(...bases))} to ${floorFor(Math.max(...bases))}. Ceilings are the table's own ${CEILING_MULTIPLE}x rule.
-- Vendor payouts (${Math.min(...vendors)} to ${Math.max(...vendors)}) no longer bind any floor, but the V20
-- guard still holds: every floor clears them many times over.
--
-- ${dropOnly} dungeon-drop pieces have no recipe and so no cost of their own. Each is
-- anchored to the cheapest craftable piece of its own tier, which keeps it in
-- the tier's economy without flooring it above what a player could make
-- instead.
--
-- Buying gear is therefore never cheaper than making it. That is the point:
-- the Market is for a good ROLL, not for dumping surplus. Surplus goes to a
-- vendor, as it always did.
--
-- WHAT A CORRIDOR CANNOT DO. These are per-ITEM bounds, and the thing being
-- sold is a per-COPY instance: the band quote already scales them by rarity,
-- Forge quality and enhancement rank, but a copy's stat roll, its weapon
-- bonus rolls and its socketed gems are not priced by anything. That is
-- deliberate. A corridor's job is to stop a nonsense price, not to set a fair
-- one -- the seller names the price inside it and the buyer judges the copy.
-- Which is why the Equipment screens must show the whole copy, not a name and
-- a number.
--
-- RELEASE CANDIDATE: not a migration. Apply it only when the owner says yes, after
-- market_release_activation_v18.sql. It opens gear trading for the accounts the
-- tester list names and for nobody else. To close gear trading again:
--   update private.market_equipment_guard_v8 set equipment_transfers_enabled=false;
begin;

do $market_equipment_order$
begin
 if to_regprocedure('private.market_access_v24(uuid)') is null
 then raise exception 'market_equipment_activation_needs_v24';end if;
 if not exists(select 1 from private.market_runtime_guard_v1 where singleton and trading_enabled and snapshot_bridge_ready)
 then raise exception 'market_equipment_activation_needs_resources_first';end if;
end;
$market_equipment_order$;

-- 1. Price corridors, one per live piece.
insert into private.market_price_bands_v10
 (item_id,asset_kind,min_unit_price,max_unit_price,vendor_unit_gold,
  fee_basis_points,approved) values
${bands.join(',\n')}
on conflict(item_id) do update set asset_kind=excluded.asset_kind,
 min_unit_price=excluded.min_unit_price,max_unit_price=excluded.max_unit_price,
 vendor_unit_gold=excluded.vendor_unit_gold,
 fee_basis_points=excluded.fee_basis_points,approved=excluded.approved,
 updated_at=now();

-- 2. Tradable catalogue. Unbound: no 2.0 piece carries a binding flag, and
-- the custody lane refuses anything whose source snapshot says otherwise.
insert into private.market_item_policy_v1(item_id,asset_kind,tradable,binding_policy) values
${policy.join(',\n')}
on conflict(item_id) do update set asset_kind=excluded.asset_kind,
 tradable=excluded.tradable,binding_policy=excluded.binding_policy,updated_at=now();

-- 3. Acquisition policy. The V16 gate asks, per item, what level a buyer must
-- be; without a row it refuses the purchase rather than guessing, so every
-- tradable piece needs one. The level is the piece's own wear level; the tier
-- floor and the rarity premium on top of it are V16's, not this file's.
insert into private.market_item_acquisition_policy_v16(
 item_id,asset_kind,tier,item_required_level,source_character_level,review_ref) values
${acquisition.join(',\n')}
on conflict(item_id,asset_kind) do update set tier=excluded.tier,
 item_required_level=excluded.item_required_level,
 source_character_level=excluded.source_character_level,
 review_ref=excluded.review_ref;

-- 4. This file is the whole equipment catalogue, not an addition to it.
-- Narrowing the tier range has to REMOVE the rows it dropped, or a cluster
-- that applied an earlier version would go on offering gear this one does not
-- approve. Resources and gems are untouched; only equipment is governed here.
delete from private.market_item_acquisition_policy_v16 a
 where a.asset_kind='equipment' and a.item_id<>all(${idArray});
delete from private.market_item_policy_v1 p
 where p.asset_kind='equipment' and p.item_id<>all(${idArray});
delete from private.market_price_bands_v10 b
 where b.asset_kind='equipment' and b.item_id<>all(${idArray});

-- 5. Open gear trading. Every wrapper still asks the tester list first.
alter table private.market_equipment_guard_v8
 drop constraint if exists market_equipment_guard_v8_equipment_transfers_enabled_check;
update private.market_equipment_guard_v8 set equipment_transfers_enabled=true where singleton;

commit;
`;
}

if(process.argv[1]&&resolve(process.argv[1])===resolve(fileURLToPath(import.meta.url))){
 const sql=renderCorridorSql();
 if(process.argv.includes('--check')){
  const committed=readFileSync(MIGRATION,'utf8').replace(/\r\n/g,'\n');
  if(committed!==sql){
   console.error('the committed V23 corridors differ from the catalogue; regenerate');
   process.exitCode=1;
  }else console.log('ok: the committed V23 corridors match the live catalogue');
 }else{
  writeFileSync(MIGRATION,sql);
  console.log('wrote '+MIGRATION);
 }
}
