import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {
 DUNGEON_EQUIPMENT_DROPS_VERSION_V1,
 DUNGEON_EQUIPMENT_POOLS_V1,
 SHIVERLAKE_T5_DROP_ITEMS_V1,
 buildDungeonEquipmentDropsForSourceV1,
 dungeonEquipmentPoolV1,
 eligibleDungeonEquipmentV1,
 settleDungeonEquipmentSourceV1,
 validateDungeonEquipmentDropsV1,
} from './dungeon-equipment-drops-v1';

assert.deepEqual(validateDungeonEquipmentDropsV1(),[]);
assert.equal(DUNGEON_EQUIPMENT_DROPS_VERSION_V1,'shiverlake-t5-equipment-drops-v1-2026-12-14');
assert.equal(DUNGEON_EQUIPMENT_POOLS_V1.length,1);
assert.equal(SHIVERLAKE_T5_DROP_ITEMS_V1.length,29);
assert.equal(new Set(SHIVERLAKE_T5_DROP_ITEMS_V1.map(item=>item.itemId)).size,29);

// The lane may only award ids the pinned launch catalogue marks dungeon_drop_candidate.
// Read the catalogue as text so the backend test takes no dependency on mobile types.
const cataloguePath=resolve(process.cwd(),'../apps/mobile/src/content/equipment-v2-launch-preview.generated.ts');
const catalogue=readFileSync(cataloguePath,'utf8');
const catalogueIds=new Set<string>();
for(const row of catalogue.matchAll(/\["(EQ2_[A-Z0-9_]+)",[^\]]*?"dungeon_drop_candidate"/g))catalogueIds.add(row[1]);
assert.equal(catalogueIds.size,29,'catalogue dungeon_drop_candidate count drifted from the drop lane');
for(const item of SHIVERLAKE_T5_DROP_ITEMS_V1){
 assert.ok(catalogueIds.has(item.itemId),`${item.itemId} is not a dungeon_drop_candidate in the catalogue`);
}

const pool=dungeonEquipmentPoolV1('COP_008');
assert.ok(pool);
assert.equal(pool.regionId,'REG_003');
assert.equal(pool.minLevel,58);
assert.equal(pool.chance,.15);
assert.equal(pool.pityAt,10);
assert.equal(dungeonEquipmentPoolV1('COP_999'),undefined);

// Sets are unrestricted; a class only ever sees its own armaments.
const ironwarden=eligibleDungeonEquipmentV1('COP_008','IRONWARDEN');
assert.equal(ironwarden.length,18,'16 set pieces + the Ironwarden weapon and off-hand');
assert.ok(ironwarden.some(item=>item.itemId==='EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_IRONWARDEN'));
assert.ok(ironwarden.some(item=>item.itemId==='EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_IRONWARDEN'));
assert.ok(!ironwarden.some(item=>item.itemId==='EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_RAVAGER'));
assert.ok(ironwarden.some(item=>item.itemId==='EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_CAPE'),'role is a stat profile, not a restriction');
// Ravager has a dungeon weapon but no dungeon off-hand in the catalogue.
assert.equal(eligibleDungeonEquipmentV1('COP_008','RAVAGER').length,17);
assert.equal(eligibleDungeonEquipmentV1('COP_999','RAVAGER').length,0);

// Settlement is deterministic and retry-safe.
const empty={pityBySource:{}} as const;
const first=settleDungeonEquipmentSourceV1('COP_008','IRONWARDEN','seed-a',empty);
assert.deepEqual(settleDungeonEquipmentSourceV1('COP_008','IRONWARDEN','seed-a',empty),first);
assert.throws(()=>settleDungeonEquipmentSourceV1('COP_999','IRONWARDEN','seed-a',empty),/unknown_dungeon_equipment_source/);

// No class ever receives another class's armament, whatever the seed.
const armamentOwner=new Map(SHIVERLAKE_T5_DROP_ITEMS_V1.filter(item=>item.classId).map(item=>[item.itemId,item.classId]));
for(const classId of ['IRONWARDEN','BASTION','DREADGUARD','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER','DAWNKEEPER','STONECALLER'] as const){
 for(let seed=0;seed<200;seed+=1){
  const settlement=settleDungeonEquipmentSourceV1('COP_008',classId,`${classId}-${seed}`,empty);
  if(!settlement.itemId)continue;
  const owner=armamentOwner.get(settlement.itemId);
  assert.ok(owner===undefined||owner===classId,`${classId} must never be awarded ${settlement.itemId}`);
 }
}

// Pity: the tenth clear without a piece is guaranteed and resets the counter.
const forced=settleDungeonEquipmentSourceV1('COP_008','IRONWARDEN','forced-pity',{pityBySource:{COP_008:9}});
assert.equal(forced.pityTriggered,true);
assert.ok(forced.itemId);
assert.equal(forced.pityBySource.COP_008,0);
assert.ok(ironwarden.some(item=>item.itemId===forced.itemId),'a pity award is still class-eligible');

// A miss advances the counter; a hit clears it.
let progress:{pityBySource:Record<string,number>}={pityBySource:{}};
let awarded=0;
for(let clear=1;clear<=120;clear+=1){
 const settlement=settleDungeonEquipmentSourceV1('COP_008','IRONWARDEN','run-'+clear,progress);
 if(settlement.itemId){awarded+=1;assert.equal(settlement.pityBySource.COP_008,0);}
 else assert.equal(settlement.pityBySource.COP_008,(progress.pityBySource.COP_008??0)+1);
 assert.ok((settlement.pityBySource.COP_008??0)<pool.pityAt,'pity never exceeds its cap');
 progress={pityBySource:settlement.pityBySource};
}
assert.ok(awarded>=120/pool.pityAt,`pity floor guarantees at least 12 pieces in 120 clears, got ${awarded}`);
assert.ok(awarded<=30,`120 clears must not flood the lane, got ${awarded}`);

// Every eligible piece must be reachable. CombatRng's default normalization
// returns [0, 0.5), which would strand the back half of the pool; the lane asks
// for full range, and this test fails if that ever regresses.
const reached=new Set<string>();
for(let seed=0;seed<4000&&reached.size<ironwarden.length;seed+=1){
 const settlement=settleDungeonEquipmentSourceV1('COP_008','IRONWARDEN','reach-'+seed,{pityBySource:{COP_008:9}});
 if(settlement.itemId)reached.add(settlement.itemId);
}
assert.equal(reached.size,ironwarden.length,'every class-eligible piece must be reachable');

// Preview rows sum to the pool chance and stay class-eligible.
const preview=buildDungeonEquipmentDropsForSourceV1('COP_008','IRONWARDEN');
assert.equal(preview.length,18);
assert.ok(Math.abs(preview.reduce((sum,row)=>sum+row.chance,0)-pool.chance)<1e-9);
assert.deepEqual(buildDungeonEquipmentDropsForSourceV1('COP_999','IRONWARDEN'),[]);

console.log(`Shiverlake T5 dungeon equipment drop lane tests passed (${awarded} pieces in 120 clears)`);

// Issuance boundary: a frozen contract, deliberately not live.
import {
 SHIVERLAKE_EQUIPMENT_ISSUANCE_LIVE_V1,
 SHIVERLAKE_EQUIPMENT_ISSUER_VERSION_V1,
 assertDungeonEquipmentFrozenItemV1,
 makeDungeonEquipmentMintRequestV1,
 type DungeonEquipmentFrozenReceiptV1,
} from './dungeon-equipment-drops-v1';

assert.equal(SHIVERLAKE_EQUIPMENT_ISSUANCE_LIVE_V1,false,'no shared issuer exists for a non-crafted lane yet');

const accountId='3f1c2b7a-5d4e-4a1b-8c2d-9e0f1a2b3c4d';
const characterId='7a2b3c4d-5e6f-4a7b-9c8d-0e1f2a3b4c5d';
const hit=settleDungeonEquipmentSourceV1('COP_008','IRONWARDEN','mint-seed',{pityBySource:{COP_008:9}});
assert.ok(hit.itemId);
const request=makeDungeonEquipmentMintRequestV1({
 settlement:hit,accountId,characterId,classId:'IRONWARDEN',
 sourceKey:'dungeon:COP_008:'+accountId+':run-1',acquireSource:'dungeon_drop',
});
assert.ok(request);
assert.equal(request.itemId,hit.itemId);
assert.equal(request.tier,5);
assert.equal(request.acquireSource,'dungeon_drop');
assert.equal(request.issuerVersion,SHIVERLAKE_EQUIPMENT_ISSUER_VERSION_V1);

// A clear that awarded nothing mints nothing.
let miss=settleDungeonEquipmentSourceV1('COP_008','IRONWARDEN','miss-0',{pityBySource:{}});
for(let seed=1;miss.itemId&&seed<50;seed+=1)miss=settleDungeonEquipmentSourceV1('COP_008','IRONWARDEN','miss-'+seed,{pityBySource:{}});
assert.ok(!miss.itemId,'needed a non-awarding settlement for this case');
assert.equal(makeDungeonEquipmentMintRequestV1({
 settlement:miss,accountId,characterId,classId:'IRONWARDEN',
 sourceKey:'dungeon:COP_008:'+accountId+':run-2',acquireSource:'dungeon_drop',
}),null);

const base={settlement:hit,accountId,characterId,classId:'IRONWARDEN'} as const;
assert.throws(()=>makeDungeonEquipmentMintRequestV1({...base,sourceKey:'dungeon:COP_008:x:1',accountId:'not-a-uuid',acquireSource:'dungeon_drop'}),/invalid_identity/);
assert.throws(()=>makeDungeonEquipmentMintRequestV1({...base,sourceKey:'short',acquireSource:'dungeon_drop'}),/invalid_source_key/);
assert.throws(()=>makeDungeonEquipmentMintRequestV1({...base,sourceKey:'dungeon:COP_999:'+accountId+':run-3',acquireSource:'dungeon_drop'}),/source_key_mismatch/);
assert.throws(()=>makeDungeonEquipmentMintRequestV1({...base,sourceKey:'dungeon:COP_008:'+accountId+':run-4',acquireSource:'gift' as never}),/invalid_acquire_source/);
// A settlement cannot be replayed against another class to launder an armament.
const ravagerWeapon={...hit,itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_RAVAGER'};
assert.throws(()=>makeDungeonEquipmentMintRequestV1({
 ...base,settlement:ravagerWeapon,sourceKey:'dungeon:COP_008:'+accountId+':run-5',acquireSource:'dungeon_drop',
}),/ineligible_award/);

const receipt:DungeonEquipmentFrozenReceiptV1={
 ...request,instanceId:'1b2c3d4e-5f60-4718-8293-a4b5c6d7e8f9',
 custody:'character_bound_unclaimed_inventory',mutable:false,
};
assertDungeonEquipmentFrozenItemV1(request,receipt);
assert.throws(()=>assertDungeonEquipmentFrozenItemV1(request,{...receipt,itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_RAVAGER'}),/untrusted_issued_item/);
assert.throws(()=>assertDungeonEquipmentFrozenItemV1(request,{...receipt,mutable:true as never}),/untrusted_issued_item/);
assert.throws(()=>assertDungeonEquipmentFrozenItemV1(request,{...receipt,instanceId:'nope'}),/untrusted_issued_item/);

console.log('Shiverlake equipment issuance contract tests passed');
