import {strict as assert} from 'node:assert';
import {EFFECT_GEMS_V1,STAT_GEMS_V1,validateGemCatalogV1} from './gem-catalog-v1';
import {combineGemV1,dismantleGemV1,gemCombineSuccessPercentV1,type GemWallet} from './gem-progression-v1';
import {applyStatGemsV1,summarizeGemLoadoutV1} from './gem-runtime-v1';
import {MERGED_GEM_DROP_RELEASE_ENABLED,mergedGemSourceCandidate,previewMergedGemSelection,mergedDungeonBossSourceCandidate,previewMergedGemDrop,previewMergedAsterfallDrop,previewMergedCacheChoices,MERGED_ORDINARY_GEM_CHANCE_V2} from './gem-acquisition-v2-candidate';
import {V1_TO_V2_GEM_CONVERSION,STAT_GEMS_V2,EFFECT_GEMS_V2} from './gem-catalog-v2';
import {buildMixedTriggerChannels,reviewMergedPredatorHit,MERGED_EFFECT_TRIGGER_RELEASE_ENABLED} from '../../combat/gem-merged-trigger-candidate';
import {emptyEffectStackReviewV2,reviewEffectStackTransitionV2,reviewMercyBarrierV2,reviewRenewalApplyV2,reviewRenewalTicksV2} from '../../combat/v2/effect-gem-trigger-review';
import {summarizeMixedEffectGems,MIXED_EFFECT_RELEASE_ENABLED} from './gem-mixed-effect-candidate';
import {resolveMixedGemIdentity,projectMixedStatGem,MIXED_GEM_RUNTIME_RELEASE_ENABLED} from './gem-mixed-runtime-candidate';
import {GEM_SOURCE_POOLS_V1,buildGemDropsForSourceV1,gemPoolForSourceV1,settleGemSourceV1,validateGemAcquisitionV1} from './gem-acquisition-v1';

assert.equal(STAT_GEMS_V1.length,12);
assert.equal(EFFECT_GEMS_V1.length,20);
assert.deepEqual(validateGemCatalogV1(),[]);
assert.deepEqual(validateGemAcquisitionV1(),[]);
for (const [sourceId,chance,pityAt] of [
 ['ZONE_006',.00046875,undefined],
 ['ZONE_007',.00375,240],
 ['ZONE_008',.00375,240],
 ['ZONE_009',.00375,240],
 ['ZONE_010',.0075,100],
 ['COP_004',.045,32],
 ['COP_005',.045,32],
 ['COP_006',.045,32],
 ['COP_007',.045,32],
 ['COP_008',.045,32],
 ['COP_009',.045,32],
 ['PARTY_CONTRACT_WEEKLY',.0625,16],
] as const){
 const source=gemPoolForSourceV1(sourceId);
 assert.equal(source?.chance,chance,`${sourceId}: gem drop chance must match the 2.0.1 supply policy`);
 assert.equal(source?.pityAt,pityAt,`${sourceId}: pity must scale to match reduced drops`);
}
assert.equal(gemPoolForSourceV1('LIVE_COOP_RESONANCE_CACHE')?.chance,1,'Earned Live weekly cache stays guaranteed');
assert.ok(gemPoolForSourceV1('COP_004'));
assert.ok(buildGemDropsForSourceV1('COP_004').length>0);
const forcedPity=settleGemSourceV1('COP_004','forced-pity',{pityBySource:{COP_004:31},unlockedRecipeIds:[]});
assert.ok(forcedPity.gem,'Dungeon pity must settle one unrefined gem');
assert.ok(forcedPity.gem?.itemId.startsWith('raw_gem:'),'Gem acquisition must award an unrefined family gem');
assert.equal(forcedPity.gem?.pityTriggered,true);
assert.equal(forcedPity.pityBySource.COP_004,0);
const forcedElite=settleGemSourceV1('ZONE_007','forced-elite',{pityBySource:{ZONE_007:239},unlockedRecipeIds:[]});
assert.equal(forcedElite.gem?.grade,2,'Elite pity must preserve the configured Grade II raw gem');
assert.equal(forcedElite.pityBySource.ZONE_007,0);
const forcedRegionalBoss=settleGemSourceV1('ZONE_010','forced-regional-boss',{pityBySource:{ZONE_010:99},unlockedRecipeIds:[]});
assert.equal(forcedRegionalBoss.gem?.grade,3,'Regional boss pity must preserve the configured Grade III raw gem');
assert.equal(forcedRegionalBoss.pityBySource.ZONE_010,0);

const summary=summarizeGemLoadoutV1([
 {equipmentItemId:'a',sockets:{effect:{familyId:'effect_momentum',grade:5},stat:{familyId:'stat_might',grade:5}}},
 {equipmentItemId:'b',sockets:{effect:{familyId:'effect_momentum',grade:3}}},
 {equipmentItemId:'c',sockets:{effect:{familyId:'effect_momentum',grade:1}}},
]);
assert.equal(summary.effects[0]?.resonance,3);
assert.equal(summary.effects[0]?.copies,3);
assert.equal(summary.statPercent.attack,.035);
assert.equal(summary.statPercent.power,undefined,'Might cannot directly increase Power');
const combatBase={maxHp:500,power:400,armor:100,ward:0,accuracy:.8,evasion:.05,critRate:.05,critDamage:.5,haste:.1,tenacity:0,penetration:0,potency:0,attack:200};
const combatAfter=applyStatGemsV1(combatBase,summary);
assert.equal(combatAfter.attack,207,'G5 Might increases real Attack by 3.5%');
assert.equal(combatAfter.power,400,'Derived Power must not be changed by Might itself');
assert.deepEqual(STAT_GEMS_V1.find(g=>g.familyId==='stat_might')?.values,{1:.01,2:.015,3:.02,4:.0275,5:.035});
for(const family of STAT_GEMS_V1){
 const values=[1,2,3,4,5].map(grade=>family.values[grade as 1|2|3|4|5]);
 assert.ok(values.every((v,i)=>v>0&&(i===0||v>values[i-1])),`Gem family ${family.familyId} must strengthen every grade`);
}
const maxAttackFromTenPerfectG5=10*STAT_GEMS_V1.find(g=>g.familyId==='stat_might')!.values[5]*1.2;
assert.ok(maxAttackFromTenPerfectG5<=.45,'Ten perfected G5 ATK gems exceed the preview budget');

const wallet:GemWallet={gold:100000,dust:100,regionalCatalysts:2,radiantCatalysts:1,gems:[{familyId:'stat_might',grade:1,quantity:3}]};
assert.deepEqual([1,2,3,4,5,6,7].map(gemCombineSuccessPercentV1),[90,80,70,60,55,50,45]);
const combined=combineGemV1(wallet,'stat_might',1,.1);
assert.equal(combined.gems.find(v=>v.grade===2)?.quantity,1);
const failed=combineGemV1(wallet,'stat_might',1,.99);
assert.equal(failed.gems.find(v=>v.grade===1)?.quantity,2,'Failed merges lose just one gem');
assert.equal(failed.gems.some(v=>v.grade===2),false,'Failed merges never mint a higher gem');
assert.equal(failed.gold,wallet.gold-1800,'Failed merges still pay the current Forge Gold cost');
const radiantWallet:GemWallet={...wallet,gems:[{familyId:'stat_might',grade:4,quantity:3}]};
const radiantFailure=combineGemV1(radiantWallet,'stat_might',4,.99);
assert.equal(radiantFailure.gems.find(v=>v.grade===4)?.quantity,2,'A failed G4 merge must return 2 Flawless gems');
assert.equal(radiantFailure.gold,radiantWallet.gold-72000,'G4 merge must use the same 20%-increased Forge Gold cost');
assert.equal(radiantFailure.dust,radiantWallet.dust-40,'Failed G4 merge spends Gem Dust');
assert.equal(radiantFailure.radiantCatalysts,0,'Failed G4 merge consumes its Radiant Catalyst');
const radiantSuccess=combineGemV1(radiantWallet,'stat_might',4,.1);
assert.equal(radiantSuccess.gems.find(v=>v.grade===5)?.quantity,1,'Successful G4 merge must award 1 Radiant gem');
const dismantled=dismantleGemV1(combined,'stat_might',2,1);
assert.equal(dismantled.dust,103);

let resonanceCapBlocked=false;
try{
 summarizeGemLoadoutV1([
  {equipmentItemId:'1',sockets:{effect:{familyId:'effect_execution',grade:1}}},
  {equipmentItemId:'2',sockets:{effect:{familyId:'effect_execution',grade:1}}},
  {equipmentItemId:'3',sockets:{effect:{familyId:'effect_execution',grade:1}}},
  {equipmentItemId:'4',sockets:{effect:{familyId:'effect_execution',grade:1}}},
 ]);
}catch(error){resonanceCapBlocked=error instanceof Error&&error.message==='effect_gem_resonance_cap';}
assert.ok(resonanceCapBlocked,'Fourth matching Effect Gem must be rejected');

console.log('gem v1 tests passed');

assert.equal(MERGED_GEM_DROP_RELEASE_ENABLED,false);
for(const source of GEM_SOURCE_POOLS_V1){
 const candidate=mergedGemSourceCandidate(source.id);
 assert.equal(candidate.chance,source.chance);
 assert.equal(candidate.pityAt,source.pityAt);
 assert.equal(candidate.grade,source.grade);
 assert.equal(candidate.totalWeight,source.families.length);
 const expected=new Map<string,number>(),actual=new Map<string,number>();
 for(const family of source.families){
  const id='raw_gem:'+V1_TO_V2_GEM_CONVERSION[family]+':g'+source.grade;
  expected.set(id,(expected.get(id)??0)+1);
 }
 for(let i=0;i<candidate.totalWeight;i++){
  const id=previewMergedGemSelection(source.id,(i+.5)/candidate.totalWeight);
  assert.match(id,/^raw_gem:(stat2_|effect2_)/);
  actual.set(id,(actual.get(id)??0)+1);
 }
 assert.deepEqual(actual,expected);
 assert.equal(new Set(candidate.options.map(x=>x.itemId)).size,candidate.options.length);
}
assert.throws(()=>previewMergedGemSelection('unknown',.5));
for(const roll of [-1,1,NaN,Infinity])assert.throws(()=>previewMergedGemSelection('COP_004',roll));
console.log('merged gem candidate tests passed (release disabled)');

assert.equal(MIXED_GEM_RUNTIME_RELEASE_ENABLED,false);
for(const [generation,stats,effects] of [[1,STAT_GEMS_V1,EFFECT_GEMS_V1],[2,STAT_GEMS_V2,EFFECT_GEMS_V2]] as const){
 for(const [kind,families] of [['stat',stats],['effect',effects]] as const){
  for(const family of families)for(const grade of [1,2,3,4,5] as const){
   for(const raw of [false,true]){
    const itemId=(raw?'raw_gem:':'gem:')+family.familyId+':g'+grade;
    assert.deepEqual(resolveMixedGemIdentity(itemId),{itemId,generation,kind,familyId:family.familyId,grade,raw});
   }
  }
 }
}
for(const family of STAT_GEMS_V1)for(const grade of [1,2,3,4,5] as const)for(let roll=80;roll<=120;roll+=5){
 const id='gem:'+family.familyId+':g'+grade;
 const result=projectMixedStatGem(id,roll);
 assert.deepEqual(result.legacy,[{stat:family.stat,unit:family.unit,value:Math.round(family.values[grade]*roll/100*1e9)/1e9}]);
 assert.equal(result.identity.itemId,id);assert.equal(result.rollPercent,roll);assert.equal(result.modern.length,0);
}
assert.deepEqual(projectMixedStatGem('gem:stat2_fortitude:g5',120).modern,[
 {stat:'defense_pct',unit:'relative_percent',value:.03},{stat:'ward_pp',unit:'percentage_points',value:.0132}
]);
assert.deepEqual(projectMixedStatGem('gem:stat2_potent:g5').modern,[{stat:'ability_power_pct',unit:'relative_percent',value:.014}]);
assert.deepEqual(projectMixedStatGem('gem:stat2_swift:g5').modern,[{stat:'speed_pp',unit:'percentage_points',value:.015}]);
assert.equal(projectMixedStatGem('gem:stat_resolute:g5').legacy[0]?.stat,'tenacity');
assert.equal(projectMixedStatGem('gem:stat_elusive:g5').legacy[0]?.stat,'evasion');
for(const id of ['raw_gem:stat2_might:g5','gem:effect2_mercy:g5','gem:stat2_unknown:g1','gem:stat2_might:g6'])assert.throws(()=>projectMixedStatGem(id));
for(const roll of [79,81,121,NaN])assert.throws(()=>projectMixedStatGem('gem:stat2_might:g5',roll));
console.log('mixed gem identity and stat projection tests passed (release disabled)');

assert.equal(MIXED_EFFECT_RELEASE_ENABLED,false);
for(const [generation,families] of [[1,EFFECT_GEMS_V1],[2,EFFECT_GEMS_V2]] as const){
 for(const family of families)for(const grade of [1,2,3,4,5] as const)for(let roll=80;roll<=120;roll+=5){
  const itemId='gem:'+family.familyId+':g'+grade;
  const copies=[1,2,3].map(i=>({instanceId:'copy-'+i,itemId,rollPercent:roll}));
  for(let n=1;n<=3;n++){
   const [group]=summarizeMixedEffectGems(copies.slice(0,n));
   assert.equal(group.generation,generation);
   assert.equal(group.resonance,n);
   assert.equal(group.unlockedResonance.length,n-1);
   assert.equal(group.effects[0].identity.itemId,itemId);
   assert.equal(group.effects[0].rollPercent,roll);
   const perCopy=Math.round(family.values[grade]*roll/100*1e9)/1e9;
   assert.equal(group.totalValue,Math.round(perCopy*n*1e9)/1e9);
   if(generation===1){
    const original=summarizeGemLoadoutV1(copies.slice(0,n).map(copy=>({equipmentItemId:copy.instanceId,sockets:{effect:{familyId:family.familyId,grade,rollPercent:roll}}}))).effects[0];
    assert.equal(group.resonance,original.resonance);
    assert.ok(Math.abs(group.totalValue-original.totalValue)<=.00000051);
   }
  }
  assert.throws(()=>summarizeMixedEffectGems([...copies,{...copies[0],instanceId:'copy-4'}]),/mixed_effect_family_cap/);
 }
}
for(const legacy of EFFECT_GEMS_V1){
 const modern=V1_TO_V2_GEM_CONVERSION[legacy.familyId];
 assert.throws(()=>summarizeMixedEffectGems([{instanceId:'a',itemId:'gem:'+legacy.familyId+':g5'},{instanceId:'b',itemId:'gem:'+modern+':g5'}]),/mixed_effect_generation_overlap/);
}
// Existing builds with two old families mapping to one new family remain legal.
assert.equal(summarizeMixedEffectGems(['effect_momentum','effect_critical_surge'].flatMap(family=>[1,2,3].map(i=>({instanceId:family+i,itemId:'gem:'+family+':g5',rollPercent:120})))).length,2);
assert.equal(summarizeMixedEffectGems([{instanceId:'a',itemId:'gem:effect_mercy:g5'},{instanceId:'b',itemId:'gem:effect2_execution:g5'}]).length,2);
assert.equal(summarizeMixedEffectGems([{instanceId:'a',itemId:'gem:effect_mercy:g5'}])[0].effects[0].rollPercent,100);
for(const itemId of ['raw_gem:effect2_mercy:g5','gem:stat2_might:g5','gem:effect2_unknown:g1'])assert.throws(()=>summarizeMixedEffectGems([{instanceId:'a',itemId}]));
assert.throws(()=>summarizeMixedEffectGems([{instanceId:'a',itemId:'gem:effect2_mercy:g5'},{instanceId:'a',itemId:'gem:effect2_ruin:g5'}]));
console.log('mixed effect resonance compatibility tests passed (release disabled)');

assert.equal(MERGED_EFFECT_TRIGGER_RELEASE_ENABLED,false);
for(const family of EFFECT_GEMS_V2)for(const grade of [1,2,3,4,5] as const)for(let roll=80;roll<=120;roll+=5){
 const channels=buildMixedTriggerChannels([{instanceId:'a',itemId:'gem:'+family.familyId+':g'+grade,rollPercent:roll}]);
 assert.equal(channels.length,family.mergedFrom.length);
 assert.deepEqual(new Set(channels.map(c=>c.familyId)),new Set(family.mergedFrom));
 for(const channel of channels){
  assert.equal(channel.sourceFamilyId,family.familyId);
  assert.equal(channel.generation,2);
  assert.equal(channel.runtimeEnabled,false);
  assert.equal(channel.resonance,1);
  assert.ok(channel.totalValue>0);
  if(channel.calibration==='proposed_secondary'){
   const old=EFFECT_GEMS_V1.find(f=>f.familyId===channel.familyId)!;
   assert.ok(channel.totalValue<=old.values[grade]*roll/100+1e-9);
  }
 }
}
for(const family of EFFECT_GEMS_V1){
 const [channel]=buildMixedTriggerChannels([{instanceId:'a',itemId:'gem:'+family.familyId+':g5',rollPercent:120}]);
 assert.equal(channel.familyId,family.familyId);
 assert.equal(channel.totalValue,Math.round(family.values[5]*1.2*1e9)/1e9);
 assert.equal(channel.calibration,'legacy');
}
const momentumChannels=buildMixedTriggerChannels([{instanceId:'a',itemId:'gem:effect2_momentum:g5'}]);
const m=momentumChannels.find(c=>c.familyId==='effect_momentum')!;
const surge=momentumChannels.find(c=>c.familyId==='effect_critical_surge')!;
const event={now:1000,actionSequence:1,kind:'direct_hit' as const,eligible:true,successful:true,critical:true,abilityId:'BASIC'};
const momentumHit=reviewEffectStackTransitionV2(m,emptyEffectStackReviewV2(),event);
const surgeHit=reviewEffectStackTransitionV2(surge,emptyEffectStackReviewV2(),event);
assert.equal(momentumHit.stacks,1);assert.equal(surgeHit.stacks,1);
assert.equal(reviewEffectStackTransitionV2(m,momentumHit.state,event).stacks,1);
assert.equal(reviewEffectStackTransitionV2(surge,emptyEffectStackReviewV2(),{...event,critical:false}).stacks,0);
const mercyChannels=buildMixedTriggerChannels([{instanceId:'a',itemId:'gem:effect2_mercy:g5'}]);
const mercy=mercyChannels.find(c=>c.familyId==='effect_mercy')!;
const renewal=mercyChannels.find(c=>c.familyId==='effect_renewal')!;
assert.equal(mercy.totalValue,.075);assert.equal(renewal.totalValue,.01875);
const barrier=reviewMercyBarrierV2(mercy,{id:'b',casterId:'a',recipientId:'t',now:0,attempted:1000,actual:600,maxHp:1000,externalShield:0,rows:[],authoredDirect:true});
assert.equal(barrier.granted,30);
const healing=reviewRenewalApplyV2(renewal,{id:'h',casterId:'a',targetId:'t',now:0,actualHeal:600,authoredDirect:true,rows:[]});
assert.equal(healing.total,11.25);
const ticks=reviewRenewalTicksV2(healing.rows,4000);
assert.equal(ticks.heals.reduce((sum,h)=>sum+h.amount,0),11.25);
assert.ok(ticks.heals.every(h=>h.mayTriggerEffects===false));
assert.equal(reviewRenewalTicksV2(ticks.rows,4000).heals.length,0);
const predatorChannels=buildMixedTriggerChannels([1,2,3].map(i=>({instanceId:'p'+i,itemId:'gem:effect2_predator:g5'})));
const boss={id:'boss',boss:true,tags:[]};
const initialPred=reviewMergedPredatorHit(predatorChannels,boss,0,[],null,true,true);
assert.equal(initialPred.bonus,.078);
const boostedPred=reviewMergedPredatorHit(predatorChannels,boss,1000,initialPred.windows,initialPred.openingState,true,true);
assert.equal(boostedPred.bonus,.0858);
const expiredPred=reviewMergedPredatorHit(predatorChannels,boss,11000,boostedPred.windows,boostedPred.openingState,true,true);
assert.equal(expiredPred.bonus,.039);
const phasePred=reviewMergedPredatorHit(predatorChannels,boss,12000,expiredPred.windows,expiredPred.openingState,true,true,true);
assert.equal(phasePred.bonus,.078);
const noDamage=reviewMergedPredatorHit(predatorChannels,boss,13000,phasePred.windows,phasePred.openingState,true,false);
assert.equal(noDamage.bonus,0);
console.log('merged trigger channel tests passed (release disabled)');


// Cutover economy: the live EXP rotation, not just historical COP aliases.
for(const [exp,boss,expected] of [
 ['EXP_001','BOSS_EXP_ROOT',['effect2_bulwark','effect2_mercy','stat2_vitality']],
 ['EXP_001','BOSS_EXP_BELL',['effect2_bulwark','effect2_ruin','effect2_execution','stat2_vitality']],
 ['EXP_003','BOSS_EXP_SOLAR',['effect2_momentum','effect2_retaliation','stat2_sharpness']],
 ['EXP_003','BOSS_EXP_SPHINX',['effect2_momentum','effect2_cadence','effect2_benediction','stat2_sharpness']],
] as const){
 const pool=mergedDungeonBossSourceCandidate(exp,boss);
 assert.equal(pool.sourceId,exp);
 assert.equal(pool.totalWeight,4);
 assert.equal(pool.grade,3);
 assert.equal(pool.chance,.045);
 assert.equal(pool.pityAt,32);
 assert.deepEqual(pool.options.map(o=>o.familyId),expected);
 const forced=previewMergedGemDrop(pool,31,.999,.1);
 assert.equal(forced.pityTriggered,true);
 assert.equal(forced.nextMisses,0);
 assert.ok(forced.itemId?.endsWith(':g3'));
 const missed=previewMergedGemDrop(pool,30,.999,.1);
 assert.equal(missed.itemId,undefined);
 assert.equal(missed.nextMisses,31);
}
assert.throws(()=>mergedDungeonBossSourceCandidate('EXP_005','BOSS_EXP_BELLBEAST'),/unreleased/);
assert.throws(()=>mergedDungeonBossSourceCandidate('EXP_001','BOSS_EXP_SOLAR'),/unknown/);
assert.equal(MERGED_ORDINARY_GEM_CHANCE_V2,.001875/4);
const ordinary=mergedGemSourceCandidate('ZONE_006');
assert.equal(previewMergedGemDrop(ordinary,0,.00046874,0).itemId,'raw_gem:stat2_might:g1');
assert.equal(previewMergedGemDrop(ordinary,0,.00046875,0).itemId,undefined);
for(const [family,chance] of [['stat_might',.004],['stat_swift',.005],['stat_precision',.0055],['stat_potent',.006]] as const){
 const result=previewMergedAsterfallDrop(family,chance);
 assert.equal(result.chance,chance/4);
 assert.equal(result.itemId,'raw_gem:'+V1_TO_V2_GEM_CONVERSION[family]+':g1');
}
const newChoices=previewMergedCacheChoices([0,0,0]);
assert.equal(new Set(newChoices).size,3);
assert.ok(newChoices.every(id=>id.startsWith('effect2_')));
assert.throws(()=>previewMergedCacheChoices([0,0]),/count/);
assert.throws(()=>previewMergedCacheChoices([0,0,1]),/roll/);
const earnedCache=previewMergedGemDrop(mergedGemSourceCandidate('LIVE_COOP_RESONANCE_CACHE'),0,.999,.5);
assert.ok(earnedCache.itemId?.endsWith(':g3'));
console.log('PASS: merged supply candidate retains live dungeon pity and guaranteed cache');
