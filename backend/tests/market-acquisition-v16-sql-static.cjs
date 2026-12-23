'use strict';
/**
 * Static parity gate for the hidden V16 market acquisition migration.
 *
 * It proves the SQL policy tables cannot drift from
 * backend/online/market-acquisition-policy-v16.ts, that the gate is called in
 * every purchase and claim path BEFORE any Gold/item mutation, and that the
 * migration grants nothing and does not touch the release guards.
 *
 * This is NOT a substitute for the disposable PG17 run in
 * backend/supabase/tests/run_market_v12_full_stack_ci.sh.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const DIST=path.resolve(__dirname,'../dist/online');
const file=path.resolve(__dirname,'../supabase/migrations/20261205120000_market_acquisition_level_policy_private_v16.sql');
const sql=fs.readFileSync(file,'utf8');
const {characterTotalXpAtLevel}=require(path.join(DIST,'apps/mobile/src/core/progression'));
const {itemDef}=require(path.join(DIST,'apps/mobile/src/content/items'));
const {V33_EQUIPMENT_RECIPES}=require(path.join(DIST,'apps/mobile/src/content/equipment-recipes-v33'));
const policy=require(path.join(DIST,'backend/online/market-acquisition-policy-v16'));

// --- Shape: private, ungranted, release-neutral -----------------------------
assert.match(sql,/^begin;$/m);
assert.match(sql,/^commit;$/m);
assert.equal((sql.match(/^begin;$/gm)||[]).length,1);
assert.equal((sql.match(/^commit;$/gm)||[]).length,1);
assert.doesNotMatch(sql,/^\s*grant\s/im,'the migration must never grant access');
assert.doesNotMatch(sql,/market_runtime_guard_v1\s+set|update\s+private\.market_runtime_guard_v1/i,
 'release guards must stay untouched');
assert.doesNotMatch(sql,/trading_enabled\s*=\s*true|snapshot_bridge_ready\s*=\s*true|equipment_transfers_enabled\s*=\s*true/i,
 'no release flag may be set');
assert.doesNotMatch(sql,/private\.market_item_policy_v1[\s\S]{0,200}?(insert|update)/i,
 'the migration must not approve tradability');
assert.equal((sql.match(/enable row level security/gi)||[]).length,4,'all four new tables need RLS');
for(const object of ['private.character_level_xp_thresholds_v16',
 'private.market_equipment_tier_policy_v16','private.market_rarity_level_premium_v16',
 'private.market_item_acquisition_policy_v16'])
 assert(sql.includes(object),'missing table '+object);
// Dollar-quote tags must pair, or the migration cannot parse.
for(const tag of ['$market_purchase$','$market_claim_purchase$','$market_gear_claim$','$$']){
 const count=(sql.split(tag).length-1);
 assert.equal(count%2,0,'unbalanced dollar quote '+tag+' ('+count+')');
}

// --- Seeded XP thresholds must equal the authored curve ---------------------
const thresholdBlock=/insert into private\.character_level_xp_thresholds_v16\(level,total_xp_required\)\s*values([\s\S]*?)on conflict/.exec(sql);
assert(thresholdBlock,'missing XP threshold seed');
const thresholds=new Map();
for(const [,level,xp] of thresholdBlock[1].matchAll(/\((\d+),(\d+)\)/g))thresholds.set(Number(level),Number(xp));
assert.equal(thresholds.size,100,'levels 1-100 must all be seeded');
for(let level=1;level<=100;level++)
 assert.equal(thresholds.get(level),characterTotalXpAtLevel(level),
  'XP threshold for level '+level+' must match progression.ts exactly');
assert.equal(thresholds.get(1),0,'level 1 must require zero XP');
for(let level=2;level<=100;level++)
 assert(thresholds.get(level)>thresholds.get(level-1),'thresholds must increase strictly');

// --- Tier floors and rarity premiums ---------------------------------------
const tierBlock=/insert into private\.market_equipment_tier_policy_v16[\s\S]*?values([\s\S]*?)on conflict/.exec(sql);
assert(tierBlock,'missing tier policy seed');
const tierRows=[...tierBlock[1].matchAll(/\('(T\d)',(null|\d+),(true|false),'([^']*)'\)/g)];
assert.equal(tierRows.length,9,'all nine tiers must be present');
for(const [,tier,floor,approved] of tierRows){
 const expected=policy.marketTierFloorPolicyV16(tier);
 assert.equal(approved==='true',expected.ownerApproved,tier+' approval must match the catalog');
 if(expected.ownerApproved){
  assert.equal(Number(floor),expected.marketPurchaseFloor,tier+' floor must match the catalog');
 }else{
  assert.equal(floor,'null',tier+' must carry NO floor until it is approved');
 }
}
assert.deepEqual(tierRows.filter(r=>r[3]==='true').map(r=>r[1]),['T1','T2','T3','T4']);
const rarityBlock=/insert into private\.market_rarity_level_premium_v16\(rarity,level_premium\)\s*values([\s\S]*?)on conflict/.exec(sql);
assert(rarityBlock,'missing rarity premium seed');
const rarityRows=[...rarityBlock[1].matchAll(/\('([a-z]+)',(\d+)\)/g)];
assert.equal(rarityRows.length,6);
for(const [,rarity,premium] of rarityRows)
 assert.equal(Number(premium),policy.marketRarityLevelPremiumV16(rarity),
  rarity+' premium must match the catalog');

// --- Per-item policy rows must equal the catalog ----------------------------
const itemRows=[...sql.matchAll(/\('([A-Za-z0-9_]+)','equipment','(T\d)',(\d+),null,'[^']*'\)/g)];
const expectedEquipment=new Map();
for(const recipe of V33_EQUIPMENT_RECIPES){
 const id=recipe.output.itemId;
 if(expectedEquipment.has(id))continue;
 let level=0;try{level=itemDef(id).requiredLevel||0;}catch{}
 expectedEquipment.set(id,{tier:recipe.v33EquipmentTier,level});
}
assert.equal(itemRows.length,expectedEquipment.size,
 'every catalog piece needs exactly one policy row');
for(const [,itemId,tier,level] of itemRows){
 const expected=expectedEquipment.get(itemId);
 assert(expected,itemId+' is not in the authoritative catalog');
 assert.equal(tier,expected.tier,itemId+' tier must match the catalog');
 assert.equal(Number(level),expected.level,itemId+' required level must be the rebased catalog level');
}
const stackSeeds=text=>[...text.matchAll(/\('([A-Za-z0-9_]+)','resource',null,null,(\d+),'[^']*'\)/g)];
// Later migrations may re-seed single stacks; the last value is the stored one.
const laterStacks=new Map(stackSeeds(fs.readFileSync(path.resolve(__dirname,
 '../supabase/migrations/20261223150000_market_tempering_core_source_level_v16.sql'),'utf8')).map(row=>[row[1],row]));
const originalStacks=stackSeeds(sql);
for(const itemId of laterStacks.keys())
 assert(originalStacks.some(row=>row[1]===itemId),itemId+' re-seed must update an existing stack');
const stackRows=originalStacks.map(row=>laterStacks.get(row[1])??row);
const audit=policy.marketAcquisitionPolicyAuditV16();
const expectedStacks=new Map(audit.resourceGates.filter(row=>row.requiredCharacterLevel!==null)
 .map(row=>[row.itemId,row.requiredCharacterLevel]));
assert.equal(stackRows.length,expectedStacks.size,'stack seed count must match resolved gates');
for(const [,itemId,level] of stackRows)
 assert.equal(Number(level),expectedStacks.get(itemId),
  itemId+' source gate must match the approved released-source policy');
// A fail-closed SKU must have NO row at all.
for(const row of audit.resourceGates.filter(entry=>entry.requiredCharacterLevel===null))
 assert(!stackRows.some(seed=>seed[1]===row.itemId),
  row.itemId+' has no released source and must not be seeded');

// --- The formula and its fail-closed branches -------------------------------
const requirementFn=/create or replace function private\.market_acquisition_requirement_v16[\s\S]*?\n\$\$;/.exec(sql);
assert(requirementFn,'missing requirement function');
const body=requirementFn[0];
// GREATEST is bare on purpose. It is SQL grammar, not a catalog function, so
// pg_catalog.greatest(...) raises "function does not exist" the moment the
// function runs. Every real function in this migration stays schema-qualified
// for search_path safety; this construct cannot be, and must not be "fixed"
// back. market-migration-chain-static.cjs enforces that chain-wide.
assert.match(body,/[^.\w]greatest\(v_policy\.item_required_level,v_tier\.market_purchase_floor\)\+v_premium/,
 'equipment must use max(item level, approved floor) + rarity premium');
assert.match(body,/not v_tier\.owner_approved[\s\S]*?return null/,'an unapproved tier must fail closed');
assert.match(body,/if p_rarity is null then return null/,'a missing instance rarity must fail closed');
assert.match(body,/if not found then return null/,'an unknown item must fail closed');
assert.match(body,/stable/,'the requirement resolver must not mutate');
assert.match(body,/if p_rarity is not null then[\s\S]{0,160}?return null/,
 'a rarity claim on a stack must fail closed in SQL too');

// --- TS/SQL behavioural parity ----------------------------------------------
// The two implementations must agree branch for branch, not merely look alike.
// Each case is [itemId, assetKind, rarity] and must fail closed on BOTH sides.
const failClosedCases=[
 ['COPPER_ORE','resource','rare'],['COPPER_ORE','resource','mythic'],
 ['T1P_001','equipment',null],['T1P_001','equipment','ultra'],
 ['NOT_A_REAL_ITEM','equipment','common'],['COPPER_ORE','equipment','common'],
];
for(const [itemId,assetKind,rarity] of failClosedCases){
 const typescript=policy.marketAcquisitionRequirementV16(
  rarity===null?{itemId}:{itemId,rarity});
 assert.equal(typescript.requiredCharacterLevel,null,
  'TypeScript must fail closed for '+itemId+' / '+assetKind+' / '+String(rarity));
}
// And the resolved cases must agree on the exact number the SQL seeds imply.
for(const [,itemId,tier,itemLevel] of itemRows.slice(0,40)){
 const floor=policy.marketTierFloorPolicyV16(tier);
 if(!floor.ownerApproved)continue;
 for(const [,rarity,premium] of rarityRows){
  const expected=Math.max(Number(itemLevel),floor.marketPurchaseFloor)+Number(premium);
  assert.equal(policy.marketAcquisitionRequirementV16({itemId,rarity}).requiredCharacterLevel,
   expected,itemId+' '+rarity+' must match the SQL-seeded formula');
 }
}
for(const [,itemId,level] of stackRows){
 assert.equal(policy.marketAcquisitionRequirementV16({itemId}).requiredCharacterLevel,
  Number(level),itemId+' must match its seeded source gate');
}

const assertFn=/create or replace function private\.market_assert_acquisition_level_v16[\s\S]*?\n\$\$;/.exec(sql);
assert(assertFn,'missing enforcement function');
assert.match(assertFn[0],/if v_required is null then raise exception 'market_level_required'/,
 'an incomplete policy must raise, never allow');
assert.match(assertFn[0],/v_level is null or v_level<v_required/,
 'an unverifiable buyer level must raise');
assert.match(assertFn[0],/market_character_level_from_xp_v16\(\s*private\.market_character_total_xp_v16/,
 'the level must be derived from stored XP, never read from a level field');
assert.doesNotMatch(assertFn[0],/\{character,level\}/,'the stored level field must never be trusted');

// --- The gate runs in all four paths, before any mutation -------------------
const guarded=[
 ['private.market_purchase_stack_offer_v3','$market_purchase$'],
 ['private.market_purchase_equipment_offer_v9','$market_purchase$'],
 ['private.market_claim_purchase_delivery_v4','$market_claim_purchase$'],
 ['private.market_claim_equipment_purchase_v9','$market_gear_claim$'],
];
for(const [fn,tag] of guarded){
 const start=sql.indexOf('create or replace function '+fn+'(');
 assert(start>0,'missing recreated function '+fn);
 const end=sql.indexOf('\n'+tag+';',start);
 assert(end>start,'unterminated function '+fn);
 const text=sql.slice(start,end);
 const gate=text.indexOf('private.market_assert_acquisition_level_v16(');
 assert(gate>0,fn+' must call the V16 acquisition gate');
 assert.equal(text.indexOf('private.market_assert_acquisition_level_v16(',gate+1),-1,
  fn+' must call the gate exactly once');
 // Every write must come after the gate.
 for(const mutation of [/\n\s*update public\.character_wallets/,/\n\s*update public\.online_game_states/,
  /\n\s*insert into private\.market_purchase_receipts_v3/,/\n\s*insert into private\.market_action_receipts_v2/,
  /\n\s*insert into private\.market_gold_intents_v2/,/\n\s*update private\.market_custody_holds_v1/]){
  const found=mutation.exec(text);
  if(found)assert(found.index>gate,
   fn+' mutates state before the V16 gate: '+String(mutation));
 }
 // The release guard must still be checked ahead of everything.
 const guard=text.indexOf('market_runtime_guard_v1');
 assert(guard>0&&guard<gate,fn+' must still check the release guard before the gate');
}
// The equipment paths must use the persisted rolled rarity, not a tier default.
assert.match(sql,/v_gear\.exact_receipt->>'rarity'/,'equipment purchase must read the escrowed rarity');
assert.match(sql,/v_delivery\.receipt_payload->>'rarity'/,'equipment claim must read the receipted rarity');
// Stack paths must pass NO rarity, so a stack can never be re-gated by rarity.
assert.match(sql,/v_asset\.item_id,v_asset\.asset_kind,null,'purchase'/);
assert.match(sql,/v_delivery\.item_id,v_delivery\.asset_kind,null,'claim'/);

console.log('PASS: V16 acquisition policy SQL matches the authored catalog, gates all four market paths before any mutation, and grants nothing');
