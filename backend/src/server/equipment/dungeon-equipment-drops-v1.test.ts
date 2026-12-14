import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {CLASS_ROLES_V2} from '../combat/v2/build-contract';
import type {ClassIdV2} from '../combat/v2/build-contract';
import {
 DUNGEON_CHEST_EXPEDITIONS_V1,
 DUNGEON_CHESTS_PER_REGION_V1,
 DUNGEON_CHEST_POOLS_V1,
 DUNGEON_CHEST_RARITY_ODDS_V1,
 DUNGEON_EQUIPMENT_CHESTS_VERSION_V1,
 DUNGEON_EQUIPMENT_ISSUANCE_LIVE_V1,
 assertDungeonEquipmentMintRequestV1,
 makeDungeonEquipmentMintRequestV1,
 dungeonChestEarnedByClearV1,
 dungeonChestEligibleV1,
 dungeonChestPoolV1,
 dungeonChestRegionForExpeditionV1,
 openDungeonChestV1,
 validateDungeonChestPoolsV1,
} from './dungeon-equipment-drops-v1';

const CLASSES=Object.keys(CLASS_ROLES_V2) as ClassIdV2[];

function check(condition:unknown,message:string):void{
 if(!condition)throw new Error(message);
}

check(DUNGEON_EQUIPMENT_CHESTS_VERSION_V1==='dungeon-equipment-chests-v1-2026-12-14','version id drifted');

// Pools are internally consistent.
const poolErrors=validateDungeonChestPoolsV1();
check(poolErrors.length===0,'pool validation failed: '+poolErrors.join(', '));
check(DUNGEON_CHEST_POOLS_V1.length===3,'expected three regional pools');
check(Object.keys(DUNGEON_CHEST_EXPEDITIONS_V1).length===6,'expected six chest-earning expeditions');

// One chest per region, however many expedition ids map to it.
check(DUNGEON_CHESTS_PER_REGION_V1===1,'a region pays exactly one chest');
for(const pool of DUNGEON_CHEST_POOLS_V1){
 const ids=Object.entries(DUNGEON_CHEST_EXPEDITIONS_V1).filter(([,region])=>region===pool.region).map(([id])=>id);
 check(ids.length>0,`${pool.region} has no expedition mapped to it`);
 // Whichever of the region's ids the merged dungeon ends up as, the first clear
 // pays, and no other id can pay a second time for the same region.
 for(const id of ids){
  const first=dungeonChestEarnedByClearV1(id,[]);
  check(first.earned&&first.region===pool.region&&first.reason==='first_clear',`${id} should earn ${pool.region} on a first clear`);
  for(const other of ids){
   const again=dungeonChestEarnedByClearV1(other,[pool.region]);
   check(!again.earned&&again.reason==='region_already_earned',`${other} paid ${pool.region} twice`);
  }
 }
}
// Three regions, so three chests from clears, no matter how the dungeons merge.
const everyClear=Object.keys(DUNGEON_CHEST_EXPEDITIONS_V1).concat(['EXP_007','EXP_008']);
const earnedRegions:string[]=[];
for(const id of everyClear){
 const result=dungeonChestEarnedByClearV1(id,earnedRegions);
 if(result.earned&&result.region)earnedRegions.push(result.region);
}
check(earnedRegions.length===3,`clearing everything earned ${earnedRegions.length} chests, expected 3`);
check(dungeonChestEarnedByClearV1('EXP_007',[]).reason==='region_has_no_equipment','Ashlands earns no equipment chest');
check(dungeonChestRegionForExpeditionV1('EXP_005')==='Frostmarch','EXP_005 should be Frostmarch');
check(dungeonChestRegionForExpeditionV1('EXP_007')===undefined,'Ashlands earns no equipment chest');
check(dungeonChestPoolV1('Nowhere')===undefined,'unknown region should have no pool');

// Every region has gear, at the tier its dungeons sit at.
const tiers=DUNGEON_CHEST_POOLS_V1.map(pool=>`${pool.region}:${pool.tier}:${pool.pieces.length}`).join(' ');
check(tiers==='Asterfall:2:12 Sunscar:4:12 Frostmarch:5:29','pool shape drifted: '+tiers);

// Set pieces are open to every class; armaments are not.
for(const pool of DUNGEON_CHEST_POOLS_V1){
 for(const classId of CLASSES){
  const eligible=dungeonChestEligibleV1(pool.region,classId);
  check(eligible.length>0,`${pool.region} has nothing for ${classId}`);
  const foreign=eligible.filter(piece=>piece.classId!==null&&piece.classId!==classId);
  check(foreign.length===0,`${pool.region} offered ${classId} another class's armament`);
  const sets=pool.pieces.filter(piece=>piece.classId===null);
  check(sets.every(piece=>eligible.includes(piece)),`${pool.region} withheld a set piece from ${classId}`);
 }
}

// Opening is deterministic in (region, class, seed) and varies with the seed.
for(const pool of DUNGEON_CHEST_POOLS_V1){
 const once=openDungeonChestV1(pool.region,'IRONWARDEN','clear:1');
 const twice=openDungeonChestV1(pool.region,'IRONWARDEN','clear:1');
 check(JSON.stringify(once)===JSON.stringify(twice),`${pool.region} chest is not deterministic`);
 const other=openDungeonChestV1(pool.region,'IRONWARDEN','clear:2');
 check(JSON.stringify(once)!==JSON.stringify(other),`${pool.region} chest ignored the seed`);
 check(once.tier===pool.tier,`${pool.region} awarded the wrong tier`);
}

// Every eligible piece is reachable, and nothing outside the pool ever is.
for(const pool of DUNGEON_CHEST_POOLS_V1){
 for(const classId of CLASSES){
  const eligible=new Set(dungeonChestEligibleV1(pool.region,classId).map(piece=>piece.itemId));
  const seen=new Set<string>();
  for(let i=0;i<4000;i+=1){
   const award=openDungeonChestV1(pool.region,classId,`reach:${pool.region}:${classId}:${i}`);
   check(eligible.has(award.itemId),`${classId} drew ineligible ${award.itemId} from ${pool.region}`);
   seen.add(award.itemId);
  }
  check(seen.size===eligible.size,`${pool.region}/${classId} reached ${seen.size} of ${eligible.size} pieces`);
 }
}

// Rolls stay inside the ranges a crafted copy uses, and the whole quality band is reachable.
const rarities=new Set(DUNGEON_CHEST_RARITY_ODDS_V1.map(row=>row.rarity));
let minQuality=101,maxQuality=-1,minStat=1,maxStat=0;
for(let i=0;i<6000;i+=1){
 const award=openDungeonChestV1('Frostmarch','HEXWEAVER',`roll:${i}`);
 check(rarities.has(award.rarity),'unknown rarity '+award.rarity);
 check(Number.isInteger(award.quality)&&award.quality>=0&&award.quality<=100,'quality out of range: '+award.quality);
 check(award.statRoll>=0&&award.statRoll<1,'stat roll out of range: '+award.statRoll);
 minQuality=Math.min(minQuality,award.quality);
 maxQuality=Math.max(maxQuality,award.quality);
 minStat=Math.min(minStat,award.statRoll);
 maxStat=Math.max(maxStat,award.statRoll);
}
// The whole band has to be live: a half-range RNG would cap quality near 50.
check(minQuality<=2&&maxQuality>=98,`quality band only spanned ${minQuality}..${maxQuality}`);
check(minStat<=.02&&maxStat>=.98,`stat roll only spanned ${minStat.toFixed(3)}..${maxStat.toFixed(3)}`);

// Rarity lands near the published odds rather than collapsing onto common.
const SAMPLES=40000;
const counts=new Map<string,number>();
for(let i=0;i<SAMPLES;i+=1){
 const award=openDungeonChestV1('Asterfall','WAYFINDER',`rarity:${i}`);
 counts.set(award.rarity,(counts.get(award.rarity)??0)+1);
}
for(const row of DUNGEON_CHEST_RARITY_ODDS_V1){
 const share=(counts.get(row.rarity)??0)/SAMPLES;
 const tolerance=Math.max(.004,row.chance*.35);
 check(Math.abs(share-row.chance)<=tolerance,`${row.rarity} came out at ${(share*100).toFixed(3)}%, expected ${(row.chance*100).toFixed(3)}%`);
}

// Unknown regions and impossible requests fail loudly instead of awarding nothing.
let threw=false;
try{openDungeonChestV1('Ashlands','RAVAGER','x');}catch(error){threw=(error as Error).message==='unknown_dungeon_chest_region';}
check(threw,'an unknown region should throw unknown_dungeon_chest_region');

// Every piece a chest can award is a real catalogue row.
const catalogue=[
 readFileSync(resolve(process.cwd(),'../apps/mobile/src/content/equipment-v2-launch-preview.generated.ts'),'utf8'),
 readFileSync(resolve(process.cwd(),'../apps/mobile/src/content/equipment-v2-dungeon-sets.ts'),'utf8'),
].join('\n');
for(const pool of DUNGEON_CHEST_POOLS_V1){
 for(const piece of pool.pieces){
  check(catalogue.includes(`"${piece.itemId}"`)||catalogue.includes(`'${piece.itemId}'`),`${piece.itemId} is not in the catalogue`);
 }
}

// The issuance boundary: frozen, reproducible, and closed until the DB opens it.
check(DUNGEON_EQUIPMENT_ISSUANCE_LIVE_V1===false,'issuance must stay gated until 2.1 release');

const firstClear=makeDungeonEquipmentMintRequestV1({acquireSource:'dungeon_chest_first_clear',expeditionId:'EXP_003',classId:'RAVAGER',seed:'mint:1'});
check(firstClear.region==='Sunscar','EXP_003 should mint a Sunscar chest');
check(Object.isFrozen(firstClear),'a mint request must be frozen');
check(firstClear.award.tier===4,'Sunscar awards tier 4');
assertDungeonEquipmentMintRequestV1(firstClear);

const bought=makeDungeonEquipmentMintRequestV1({acquireSource:'dungeon_marks_chest',expeditionId:null,classId:'RAVAGER',region:'Frostmarch',seed:'mint:2'});
check(bought.expeditionId===null&&bought.region==='Frostmarch','a purchase names its own region');
assertDungeonEquipmentMintRequestV1(bought);

const rejects:[string,()=>unknown][]=[
 ['first_clear_mint_requires_expedition',()=>makeDungeonEquipmentMintRequestV1({acquireSource:'dungeon_chest_first_clear',expeditionId:null,classId:'RAVAGER',seed:'s'})],
 ['expedition_earns_no_equipment_chest',()=>makeDungeonEquipmentMintRequestV1({acquireSource:'dungeon_chest_first_clear',expeditionId:'EXP_007',classId:'RAVAGER',seed:'s'})],
 ['expedition_region_mismatch',()=>makeDungeonEquipmentMintRequestV1({acquireSource:'dungeon_chest_first_clear',expeditionId:'EXP_003',classId:'RAVAGER',seed:'s',region:'Frostmarch'})],
 ['shop_mint_takes_no_expedition',()=>makeDungeonEquipmentMintRequestV1({acquireSource:'dungeon_marks_chest',expeditionId:'EXP_003',classId:'RAVAGER',seed:'s',region:'Sunscar'})],
 ['shop_mint_requires_known_region',()=>makeDungeonEquipmentMintRequestV1({acquireSource:'dungeon_marks_chest',expeditionId:null,classId:'RAVAGER',seed:'s'})],
 ['dungeon_equipment_mint_requires_seed',()=>makeDungeonEquipmentMintRequestV1({acquireSource:'dungeon_marks_chest',expeditionId:null,classId:'RAVAGER',seed:'',region:'Sunscar'})],
];
for(const [expected,call] of rejects){
 let message='';
 try{call();}catch(error){message=(error as Error).message;}
 check(message===expected,`expected ${expected}, got ${message||'no error'}`);
}

// A tampered award never passes the boundary, however well-formed it looks.
for(const [expected,tampered] of [
 ['award_outside_region_pool',{...bought,award:{...bought.award,itemId:'EQ2_DUNGEON_T2_HEARTWARD_AMULET'}}],
 ['award_does_not_reproduce_from_seed',{...bought,award:{...bought.award,quality:100,rarity:'mythic'}}],
 ['unknown_dungeon_equipment_issuer',{...bought,issuer:'forged' as never}],
] as const){
 let message='';
 try{assertDungeonEquipmentMintRequestV1(tampered);}catch(error){message=(error as Error).message;}
 check(message===expected,`expected ${expected}, got ${message||'no error'}`);
}

console.log(`Dungeon equipment chest tests passed (${DUNGEON_CHEST_POOLS_V1.reduce((n,p)=>n+p.pieces.length,0)} pieces across ${DUNGEON_CHEST_POOLS_V1.length} regions)`);
