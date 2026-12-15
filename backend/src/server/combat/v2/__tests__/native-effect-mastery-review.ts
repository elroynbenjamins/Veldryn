import assert from 'node:assert/strict';
import type {AbilityEffect,AbilityDefinition,CombatInput,CombatantDefinition,CombatantState} from '../../types';
import {EFFECT_GEMS_V2} from '../../../equipment/gems/gem-catalog-v2';
import {nativeEffectGemChannelsV2,mixedEffectGemChannelsV2,NATIVE_EFFECT_GEM_POLICY_V2,MIXED_EFFECT_GEM_POLICY_V2} from '../native-effect-gem-channels';
import {issueNativeEffectGemAuthorityV2,combinePrivateGemWearersQA,authorizePrivateDamageGemReviewV2,type NativeEffectGemProjectionV2,type PrivateDamageGemAuthorityV2} from '../effect-gem-private-damage-authority';
import {enemyV2SnapshotDigest} from '../enemy-engine-authority';
import {EQUIPMENT_V2_TRAIT_ENGINE_POLICY,type VerifiedV2EquipmentEffectSource} from '../equipment-trait-engine-authority';
import {reconcileGemTalentPositiveDraft,resolvedGemSupportDraft} from '../stat-tree-gem-synergy-draft';

// Private synthetic QA fixtures. No persisted inventory or combat balance claim.
const close=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
let nativeSets=0,mixedSets=0;
for(const gem of EFFECT_GEMS_V2){
 for(const rank of [1,2,3])for(const grade of [1,2,3,4,5])for(const rollPercent of [80,100,120]){
  const copies=Array.from({length:rank},(_,i)=>({instanceId:'QA_ITEM_'+i,gemId:`gem:${gem.familyId}:g${grade}`,rollPercent}));
  const worn=copies.map(c=>c.instanceId);
  const review=nativeEffectGemChannelsV2(copies,worn);
  assert.equal(review.copyCount,rank);
  assert.equal(review.releaseEnabled,false);
  assert.ok(review.groups.length>0);
  assert.ok(review.groups.every(g=>g.nativeFamilyId===gem.familyId&&g.resonance===rank&&g.copies===rank&&g.totalValue>0&&!g.runtimeEnabled));
  assert.deepEqual(nativeEffectGemChannelsV2([...copies].reverse(),[...worn].reverse()),review);
  nativeSets++;
 }
 for(const predecessor of gem.mergedFrom)for(const rank of [1,2]){
  const copies=Array.from({length:rank},(_,i)=>({instanceId:'QA_NATIVE_'+i,gemId:`gem:${gem.familyId}:g5`,rollPercent:100}));
  copies.push({instanceId:'QA_LEGACY',gemId:`gem:${predecessor}:g5`,rollPercent:100});
  const worn=copies.map(c=>c.instanceId);
  const review=mixedEffectGemChannelsV2(copies,worn);
  assert.equal(review.copyCount,rank+1);
  assert.equal(review.nativeCopyCount,rank);
  assert.ok(!review.releaseEnabled&&review.groups.every(g=>g.resonance<=rank&&!g.runtimeEnabled&&g.totalValue>0));
  assert.deepEqual(mixedEffectGemChannelsV2([...copies].reverse(),[...worn].reverse()),review);
  mixedSets++;
 }
}
assert.equal(nativeSets,630);
assert.equal(mixedSets,40);

const shield:AbilityEffect={kind:'shield',flat:100,durationMs:5000};
const untimed:AbilityEffect={kind:'shield',flat:50};
const heal:AbilityEffect={kind:'heal',flat:500};
const ability=(id:string,effect:AbilityEffect):AbilityDefinition=>({id,name:id,cooldownMs:1000,castTimeMs:0,target:'self',priority:1,effects:[effect]});
const player=(i:number):CombatantDefinition=>({id:'QA_P'+i,name:'QA '+i,team:'players',role:'support',level:60,classId:'DAWNKEEPER',
 stats:{maxHp:1000,attackPower:100,healingPower:100,defense:100,accuracy:1000,evasion:0,critChance:.1,critMultiplier:1.5,haste:0},
 combatV2:{version:2,resource:'radiance',specializationId:'qa'},basicAttackMs:1000,basicAttackCoeff:1,
 abilities:[ability('qa:v2:shield',shield),ability('qa:v2:untimed',untimed),ability('qa:v2:heal',heal)]});
const input:CombatInput={seed:'native-mastery-qa',players:[0,1,2,3].map(player),enemies:[{...player(9),team:'enemies',role:'enemy'}]};
const states:CombatantState[]=input.players.map(definition=>({definition,hp:1000,shield:0,alive:true,downed:false,modifiers:[],periodic:[],threat:{},cooldownReadyAt:{},nextBasicAt:0,damageDone:0,healingDone:0,damageTaken:0,interrupts:0,triggeredPhases:[]}));
const gear=new Map<string,VerifiedV2EquipmentEffectSource>(input.players.map((p,i)=>[p.id,{source:'server-persisted-equipment-v2',policy:EQUIPMENT_V2_TRAIT_ENGINE_POLICY,accountId:'QA_AC'+i,characterId:'QA_C'+i,revision:7,actorId:p.id,ownedEquippedInstanceIds:[0,1,2].map(n=>'QA_ITEM_'+i+'_'+n),equipmentReceiptDigest:(i+1).toString().repeat(64),traits:[],basicAttackDamagePct:0,abilityDamagePct:0,reflectDamagePct:0}]));
const projection=(i:number,ids:readonly string[],policy:NativeEffectGemProjectionV2['policy']=NATIVE_EFFECT_GEM_POLICY_V2):NativeEffectGemProjectionV2=>{
 const g=gear.get(input.players[i].id)!;
 return {policy,accountId:g.accountId,actorId:g.actorId,revision:g.revision,equipmentDigest:g.equipmentReceiptDigest,wornIds:g.ownedEquippedInstanceIds,copies:ids.map((gemId,j)=>({instanceId:g.ownedEquippedInstanceIds[j],gemId,rollPercent:100})),releaseEnabled:false};
};
const issue=(p:NativeEffectGemProjectionV2)=>{
 const expected=enemyV2SnapshotDigest(p),inputDigest=enemyV2SnapshotDigest(input);
 return issueNativeEffectGemAuthorityV2(input,p,(verified,digest)=>enemyV2SnapshotDigest(verified)===expected&&digest===inputDigest);
};
const p0=projection(0,['gem:effect2_aegis:g5']);
const tokens=[issue(p0),issue(projection(1,['gem:effect2_aegis:g5'])),issue(projection(2,['gem:effect2_mercy:g5'])),
 issue(projection(3,['gem:effect2_momentum:g5','gem:effect_momentum:g5'],MIXED_EFFECT_GEM_POLICY_V2))];
assert.throws(()=>issueNativeEffectGemAuthorityV2(input,p0,()=>false));
assert.throws(()=>combinePrivateGemWearersQA(input,[tokens[0],tokens[0]]));
const combined=combinePrivateGemWearersQA(input,tokens);
const wrong=new Map(gear);
wrong.set('QA_P0',{...wrong.get('QA_P0')!,revision:8});
assert.throws(()=>authorizePrivateDamageGemReviewV2(input,combined,wrong,true));
assert.throws(()=>authorizePrivateDamageGemReviewV2({...input,seed:'changed'},combined,gear,true));
assert.throws(()=>authorizePrivateDamageGemReviewV2(input,{} as PrivateDamageGemAuthorityV2,gear,true));
const runtime=authorizePrivateDamageGemReviewV2(input,combined,gear,true)!;
assert.ok(runtime.masteryCoexistenceEligible());
const target=states[3];
runtime.beginAction(100,states[0],'qa:v2:shield');
const a=runtime.aegisBarrier(100,states[0],target,'qa:v2:shield',100,shield)!;
target.shield+=a.amount;
runtime.beginAction(100,states[1],'qa:v2:untimed');
const b=runtime.aegisBarrier(100,states[1],target,'qa:v2:untimed',50,untimed)!;
target.shield+=b.amount;
assert.equal(a.owned,true);
assert.equal(b.owned,false);
close(runtime.masteryOwnedShieldHp(100,target),a.amount+b.amount-50);
close(runtime.masterySecondaryShieldHp(100,target),0);
close(runtime.absorbOwned(101,target,50),0);
target.shield-=50;
assert.deepEqual(runtime.takeMasteryOwnedNativeAbsorption(),{amount:0,depleted:false});
const remainder=target.shield;
close(runtime.absorbOwned(102,target,remainder),remainder);
target.shield=0;
const owned=runtime.takeMasteryOwnedNativeAbsorption();
close(owned.amount,100);
assert.equal(owned.depleted,true);
assert.deepEqual(runtime.takeMasteryOwnedNativeAbsorption(),{amount:0,depleted:false});
close(runtime.masteryOwnedShieldHp(102,target),0);
runtime.beginAction(200,states[2],'qa:v2:heal');
const mercy=runtime.afterHeal(200,states[2],target,'qa:v2:heal',500,0).mercy;
assert.ok(mercy>0);
target.shield+=mercy;
close(runtime.masterySecondaryShieldHp(200,target),mercy);
close(runtime.absorbOwned(201,target,mercy),mercy);
target.shield=0;
assert.deepEqual(runtime.takeMasteryOwnedNativeAbsorption(),{amount:0,depleted:false});
close(runtime.masterySecondaryShieldHp(201,target),0);
// Direct provenance seam only, not a simulated Sustenance kill.
runtime.recordMasterySustenanceBarrier(states[0],10);
states[0].shield=10;
close(runtime.masterySecondaryShieldHp(202,states[0]),10);
close(runtime.masterySecondaryShieldHp(202,target),0);
close(runtime.absorbOwned(203,states[0],10),10);
states[0].shield=0;
runtime.beginAction(300,states[0],'qa:v2:shield');
const timed=runtime.aegisBarrier(300,states[0],target,'qa:v2:shield',100,shield)!;
target.shield+=timed.amount;
assert.equal(runtime.tickLifecycle(5299).expired.length,0);
assert.equal(runtime.tickLifecycle(5300).expired.length,1);
assert.equal(runtime.tickLifecycle(5300).expired.length,0);
const fresh=authorizePrivateDamageGemReviewV2(input,combined,gear,true)!;
close(fresh.masteryOwnedShieldHp(5300,target),0);
const h=reconcileGemTalentPositiveDraft('missing_hp_heal_multiplier',[{sourceId:'QA_TALENT',amount:.18}],resolvedGemSupportDraft(1.16));
close(h.combinedFraction,.25);
close(1.16*h.incrementalMultiplier,1.25);
console.log('Native mastery QA: '+nativeSets+' native / '+mixedSets+' mixed configurations; shared lifecycle, authority and heal cap checks passed.');
