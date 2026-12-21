/** Regional combat executes a whole saved build: the Stat Tree's stat channels
 * and skills already arrive frozen in the reservation, and this covers the
 * last piece — the Gems 2.0 effect families its keystones grant.
 *
 * The grant has its own release gate. With the gate unset (every deployment
 * today) a reservation that carries families must resolve to exactly the same
 * replay it resolves to without them, so shipping the receipt field cannot
 * move live regional balance on its own.
 */
import {strict as assert} from 'node:assert';
import type {CombatantDefinition} from '../types';
import type {RegionalCombatReservationV1,RegionalCombatStoredResultV1,RegionalCombatStoreV1} from '../regional-combat-runtime-v1';
import {REGIONAL_KEYSTONE_GRADE_V1,REGIONAL_KEYSTONE_GRANT_VERSION_V1,resolveRegionalCombatV1,startRegionalCombatV1} from '../regional-combat-runtime-v1';
import {KEYSTONE_EFFECT_GRADE_V2} from '../v2/stat-tree-constellation.generated';
import {RESOURCE_BY_CLASS_V2} from '../v2/class-resource-policy-v2';

// The regional receipt declares the grade rather than importing the Stat Tree,
// so the live Edge lane gains no tree import. Keep the two in step here.
assert.equal(REGIONAL_KEYSTONE_GRADE_V1,KEYSTONE_EFFECT_GRADE_V2);

class MemoryStore implements RegionalCombatStoreV1{
  reservations=new Map<string,RegionalCombatReservationV1>();
  results=new Map<string,RegionalCombatStoredResultV1>();
  async reserve(input:RegionalCombatReservationV1){this.reservations.set(input.receiptId,structuredClone(input));return structuredClone(input);}
  async load(receiptId:string){const row=this.reservations.get(receiptId);if(!row)throw new Error('regional_receipt_not_found');return structuredClone(row);}
  async readResult(receiptId:string){const row=this.results.get(receiptId);return row?structuredClone(row):undefined;}
  async commitResult(input:RegionalCombatStoredResultV1){const prior=this.results.get(input.receiptId);if(prior)return {duplicate:true,result:structuredClone(prior)};this.results.set(input.receiptId,structuredClone(input));return {duplicate:false,result:structuredClone(input)};}
}

const snapshot={
 characterId:'char-keystone',classId:'DAWNKEEPER',displayName:'Keystone Tester',role:'damage' as const,level:38,
 maxHp:40000,attackPower:520,healingPower:300,defense:4000,accuracy:2000,evasion:400,critChance:.25,haste:.2,
};
const ability:CombatantDefinition['abilities'][number]={id:'REGIONAL_KEYSTONE_STRIKE',name:'Keystone Strike',cooldownMs:900,castTimeMs:0,target:'current_target',priority:100,effects:[{kind:'damage',coeff:1,damageType:'physical'}]};
const runtimeV2={combatV2:{version:2 as const,resource:RESOURCE_BY_CLASS_V2.DAWNKEEPER,specializationId:'QA'},regionalSkillTreeVersion:'regional-skills-v2-20261210',regionalSkillBuildRevision:7};
const grant={version:REGIONAL_KEYSTONE_GRANT_VERSION_V1,grade:REGIONAL_KEYSTONE_GRADE_V1,buildRevision:7,families:['effect2_momentum']};

function deps(extra:Record<string,unknown>|undefined,store=new MemoryStore()){
 let n=0;
 return {
  store,
  authorizer:{async assertEncounterUnlocked(){},async loadVerifiedPlayer(){return {snapshot,abilities:[ability],...(extra?{extra}:{})};}},
  rewards:{async rpc<T>():Promise<T>{return {eligible:false,duplicate:false} as T;}},
  randomId:()=>('receipt-keystone-'+(++n)),
  randomSeed:()=>'seed-keystone-fixed',
  nowMs:()=>Date.UTC(2026,11,21,12,0,0),
 };
}
async function resolveOnce(extra:Record<string,unknown>|undefined){
 const d=deps(extra);
 const reserved=await startRegionalCombatV1(d,{accountId:'account-keystone',characterId:'char-keystone',encounterId:'REGCOM_SUN_008_ELITE',requestId:'regional-keystone-0001'});
 return (await resolveRegionalCombatV1(d,{accountId:'account-keystone',receiptId:reserved.receiptId})).result;
}

async function main(){
 delete process.env.STAT_TREE_EFFECT_GEM_AUTHORITY;
 const control=await resolveOnce(runtimeV2);
 const dark=await resolveOnce({...runtimeV2,statTreeEffectGrant:grant});
 assert.equal(dark.eventDigest,control.eventDigest,'A frozen keystone grant must be inert until its own gate is set');
 assert.equal(dark.damageDone,control.damageDone);

 process.env.STAT_TREE_EFFECT_GEM_AUTHORITY='true';
 try{
  const granted=await resolveOnce({...runtimeV2,statTreeEffectGrant:grant});
  assert.notEqual(granted.eventDigest,control.eventDigest,'With the gate set the keystone family must execute');
  // Identity is the frozen receipt, so the same receipt replays identically.
  assert.equal((await resolveOnce({...runtimeV2,statTreeEffectGrant:grant})).eventDigest,granted.eventDigest);

  for(const broken of [
   {...grant,version:'regional-keystones-v0'},
   {...grant,grade:5},
   {...grant,buildRevision:0},
   {...grant,families:[]},
   {...grant,families:['effect2_momentum','effect2_momentum']},
  ]) await assert.rejects(resolveOnce({...runtimeV2,statTreeEffectGrant:broken}),/invalid_regional_keystone_receipt/);
  // Keystones are Gems 2.0 effects, so a legacy receipt cannot carry them.
  await assert.rejects(resolveOnce({statTreeEffectGrant:grant}),/invalid_regional_keystone_receipt/);
 }finally{delete process.env.STAT_TREE_EFFECT_GEM_AUTHORITY;}

 console.log('PASS: regional combat resolves a saved build\u2019s keystone grant, dark until its gate is set');
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
