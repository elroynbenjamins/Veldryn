import {strict as assert} from 'node:assert';
import {nativeEffectGemChannelsV2,mixedEffectGemChannelsV2} from '../../combat/v2/native-effect-gem-channels';
import {reviewPredatorHitV2,reviewEffectStackTransitionV2,emptyEffectStackReviewV2} from '../../combat/v2/effect-gem-trigger-review';
import {EFFECT_GEMS_V2} from './gem-catalog-v2';
import {summarizeMixedEffectSocketsV2,projectNativeEffectInstallV2,projectMixedEffectInstallV2,validateMixedEffectWornSetV2} from './gem-effect-runtime-v2';
import {nativeGemStatSourcesV2,summarizeNativeStatSocketsV2,projectNativeGemUtilityV2} from './gem-stat-runtime-v2';
import {GEM_SOURCE_POOLS_V2,buildGemDropsForSourceV2,projectNewGemRewardV2,settleNewGemSourcePreviewV2,nativeResonanceCacheChoicesV2} from './gem-acquisition-v2';
import {V1_TO_V2_GEM_CONVERSION} from './gem-catalog-v2';
import {EFFECT_GEMS_V1,STAT_GEMS_V1,validateGemCatalogV1} from './gem-catalog-v1';
import {combineGemV1,dismantleGemV1,gemCombineSuccessPercentV1,type GemWallet} from './gem-progression-v1';
import {applyStatGemsV1,summarizeGemLoadoutV1} from './gem-runtime-v1';
import {buildGemDropsForSourceV1,gemPoolForSourceV1,settleGemSourceV1,validateGemAcquisitionV1} from './gem-acquisition-v1';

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

assert.equal(GEM_SOURCE_POOLS_V2.length,13);
for(const pool of GEM_SOURCE_POOLS_V2){
 const old=gemPoolForSourceV1(pool.id)!;
 assert.equal(pool.chance,old.chance);
 assert.equal(pool.grade,old.grade);
 assert.equal(pool.pityAt,old.pityAt);
 assert.equal(pool.recipeChance,old.recipeChance);
 assert.equal(pool.catalystChance,old.catalystChance);
 assert.ok(Math.abs(pool.families.reduce((sum,f)=>sum+f.weight,0)-1)<1e-10);
 assert.equal(new Set(pool.families.map(f=>f.familyId)).size,pool.families.length);
 for(const row of pool.families)assert.equal(row.weight,old.families.filter(f=>V1_TO_V2_GEM_CONVERSION[f]===row.familyId).length/old.families.length);
 const drops=buildGemDropsForSourceV2(pool.id);
 assert.ok(Math.abs(drops.reduce((sum,d)=>sum+d.chance,0)-old.chance)<1e-10);
 assert.ok(drops.every(d=>/^raw_gem:(stat2_|effect2_)/.test(d.itemId)));
}
for(const result of [forcedPity,forcedElite,forcedRegionalBoss]){
 const old=result.gem!;
 const mapped=projectNewGemRewardV2(result)!;
 assert.equal(mapped.familyId,V1_TO_V2_GEM_CONVERSION[old.familyId]);
 assert.equal(mapped.grade,old.grade);
 assert.equal(mapped.pityTriggered,old.pityTriggered);
 assert.ok(mapped.itemId.startsWith('raw_gem:'));
 assert.equal(result.gem,old,'Projection must never rewrite original settlement');
}
assert.deepEqual(buildGemDropsForSourceV2('unknown_source'),[]);
assert.equal(projectNewGemRewardV2({...forcedPity,gem:undefined}),undefined);
assert.throws(()=>projectNewGemRewardV2({...forcedPity,gem:{...forcedPity.gem!,grade:1}}),/invalid_gem_source_reward/);

assert.deepEqual(nativeGemStatSourcesV2('gem:stat2_fortitude:g5',120),[
 {stat:'defense_pct',value:.03,unit:'relative_percent'},
 {stat:'ward_pp',value:.0132,unit:'percentage_points'},
]);
assert.deepEqual(nativeGemStatSourcesV2('gem:stat2_ferocity:g1',80),[
 {stat:'crit_rate_pp',value:.00144,unit:'percentage_points'},
 {stat:'crit_damage_pct',value:.0088,unit:'relative_percent'},
]);
assert.deepEqual(nativeGemStatSourcesV2('gem:stat2_sharpness:g5'),[
 {stat:'accuracy_pp',value:.008,unit:'percentage_points'},
 {stat:'penetration_pp',value:.007,unit:'percentage_points'},
]);
const nativeTotals=summarizeNativeStatSocketsV2([
 {instanceId:'a',gemId:'gem:stat2_might:g5'},
 {instanceId:'b',gemId:'gem:stat2_vitality:g5',rollPercent:80},
 {instanceId:'c',gemId:'gem:stat2_swift:g5',rollPercent:120},
 {instanceId:'d',gemId:'gem:stat2_potent:g5',rollPercent:120},
 {instanceId:'e',gemId:'gem:stat2_might:g5',rollPercent:120},
]);
assert.deepEqual(nativeTotals,{attack_pct:.077,max_hp_pct:.04,speed_pp:.018,ability_power_pct:.0168});
assert.deepEqual(projectNativeGemUtilityV2({speed:.2,abilityPower:.1},nativeTotals),{speed:.218,abilityPower:.1168,haste:.209,evasionPp:.05225,abilityDamagePct:.1168,forgeHealingPowerPct:.1168,releaseEnabled:false});
assert.throws(()=>nativeGemStatSourcesV2('raw_gem:stat2_might:g1'),/invalid_native_stat_gem/);
assert.throws(()=>nativeGemStatSourcesV2('gem:stat_might:g1'),/invalid_native_stat_gem/);
assert.throws(()=>nativeGemStatSourcesV2('gem:stat2_might:g1',81),/invalid_native_gem_roll/);
assert.throws(()=>summarizeNativeStatSocketsV2([{instanceId:'a',gemId:'gem:stat2_swift:g1'},{instanceId:'a',gemId:'gem:stat2_potent:g1'}]),/duplicate_or_invalid_stat_socket/);

const oldMergedEffects=[{instanceId:'a',gemId:'gem:effect_flow:g1'},{instanceId:'b',gemId:'gem:effect_battle_rhythm:g1'},{instanceId:'c',gemId:'gem:effect_flow:g1'},{instanceId:'d',gemId:'gem:effect_battle_rhythm:g1'}];
const grandfathered=summarizeMixedEffectSocketsV2(oldMergedEffects);
assert.equal(grandfathered.successorCopies.effect2_cadence,4,'Grandfathered legacy groups must remain readable');
assert.deepEqual(grandfathered.groups.map(g=>[g.familyId,g.copies,g.resonance]),[['effect_flow',2,2],['effect_battle_rhythm',2,2]]);
assert.throws(()=>projectNativeEffectInstallV2(oldMergedEffects,{instanceId:'a',gemId:'gem:effect2_cadence:g1'}),/mixed_effect_successor_cap/);
const projectedEffect=projectNativeEffectInstallV2(oldMergedEffects.slice(0,3),{instanceId:'a',gemId:'gem:effect2_cadence:g1',rollPercent:120});
assert.equal(projectedEffect.after.successorCopies.effect2_cadence,3);
assert.equal(projectedEffect.after.groups.find(g=>g.native)?.resonance,1,'Legacy effects must not silently amplify new resonance');
assert.throws(()=>projectNativeEffectInstallV2([projectedEffect.installed],{...projectedEffect.installed,rollPercent:80}),/native_effect_already_perfected/);
const rerollEffect=projectNativeEffectInstallV2([{instanceId:'a',gemId:'gem:effect2_cadence:g1',rollPercent:110}],{instanceId:'a',gemId:'gem:effect2_cadence:g1',rollPercent:80});
assert.equal(rerollEffect.installed.rollPercent,110);
assert.throws(()=>summarizeMixedEffectSocketsV2([{instanceId:'x',gemId:'raw_gem:effect2_cadence:g1'}]),/invalid_effect_socket_identity/);

for(const def of EFFECT_GEMS_V2)for(const grade of [1,5] as const)for(const rollPercent of [80,120]){
 const copies=['a','b','c'].map(instanceId=>({instanceId,gemId:'gem:'+def.familyId+':g'+grade,rollPercent}));
 const projected=nativeEffectGemChannelsV2(copies,['a','b','c']);
 assert.equal(projected.copyCount,3);
 assert.equal(projected.groups.length,def.mergedFrom.length);
 assert.ok(projected.groups.every(g=>g.nativeFamilyId===def.familyId&&g.copies===3&&g.resonance===3&&g.totalValue>0));
 assert.ok(Math.abs(projected.groups[0].totalValue-def.values[grade]*rollPercent/100*3)<1e-8);
 assert.deepEqual(projected,nativeEffectGemChannelsV2([...copies].reverse(),['c','b','a']));
 assert.throws(()=>nativeEffectGemChannelsV2([...copies,{...copies[0],instanceId:'d'}],['a','b','c','d']),/native_effect_family_cap/);
}
const nativeMercy=nativeEffectGemChannelsV2([{instanceId:'a',gemId:'gem:effect2_mercy:g5',rollPercent:100}],['a']).groups;
assert.equal(nativeMercy[0].totalValue,.075);
assert.ok(nativeMercy[1].totalValue<=.02,'Mercy overheal magnitude must not be used as HoT magnitude');
assert.throws(()=>nativeEffectGemChannelsV2([{instanceId:'other',gemId:'gem:effect2_mercy:g5',rollPercent:100}],['a']),/native_effect_invalid_copy/);

const nativeTriple=(familyId:string)=>nativeEffectGemChannelsV2(['a','b','c'].map(instanceId=>({instanceId,gemId:'gem:'+familyId+':g5',rollPercent:100})),['a','b','c']).groups;
const predatorChannel=nativeTriple('effect2_predator').find(g=>g.familyId==='effect_predator')!;
const bossTarget={id:'boss',boss:true,tags:[]};
const firstPredator=reviewPredatorHitV2(predatorChannel,bossTarget,100,[],true);
assert.equal(firstPredator.bonus,predatorChannel.totalValue);
assert.ok(Math.abs(reviewPredatorHitV2(predatorChannel,bossTarget,200,firstPredator.windows,true).bonus-predatorChannel.totalValue*1.2)<1e-10);
assert.equal(reviewPredatorHitV2(predatorChannel,bossTarget,8100,firstPredator.windows,true).boosted,false);
const surgeChannel=nativeTriple('effect2_momentum').find(g=>g.familyId==='effect_critical_surge')!;
let nativeSurge=emptyEffectStackReviewV2();
for(let i=0;i<4;i++)nativeSurge=reviewEffectStackTransitionV2(surgeChannel,nativeSurge,{now:i*1000,actionSequence:i,kind:'direct_hit',eligible:true,successful:true,critical:true}).state;
assert.deepEqual(nativeSurge.expiries,[8000,10000,12000,14000],'Native Momentum critical stacks decay one at a time');
assert.equal(reviewEffectStackTransitionV2(surgeChannel,nativeSurge,{now:8000,actionSequence:4,kind:'tick',eligible:true,successful:true}).stacks,3);

// Candidate settlement uses the exact original RNG stream and unchanged pity.
for(const pool of GEM_SOURCE_POOLS_V2)for(let i=0;i<64;i++){
 const seed='native-reward-'+pool.id+'-'+i;
 const progress={pityBySource:{[pool.id]:i%2===0?(pool.pityAt??1)-1:0},unlockedRecipeIds:[]};
 const old=settleGemSourceV1(pool.id,seed,progress),next=settleNewGemSourcePreviewV2(pool.id,seed,progress);
 assert.deepEqual(next.pityBySource,old.pityBySource);
 assert.equal(next.regionalCatalysts,old.regionalCatalysts);
 assert.equal(!!next.gem,!!old.gem);
 if(old.gem){assert.equal(next.gem!.familyId,V1_TO_V2_GEM_CONVERSION[old.gem.familyId]);assert.equal(next.gem!.grade,old.gem.grade);assert.equal(next.gem!.pityTriggered,old.gem.pityTriggered);}
 assert.equal(!!next.recipeUnlockedId,!!old.recipeUnlockedId);
 if(next.recipeUnlockedId){
  const known=settleNewGemSourcePreviewV2(pool.id,seed,{...progress,unlockedRecipeIds:[next.recipeUnlockedId]});
  assert.equal(known.recipeUnlockedId,undefined);assert.equal(known.duplicateRecipeDust,25);
 }
}
const cacheTickets=gemPoolForSourceV1('LIVE_COOP_RESONANCE_CACHE')!.families;
const newCache=nativeResonanceCacheChoicesV2(cacheTickets);
assert.equal(newCache.length,3);assert.equal(new Set(newCache).size,3);
assert.ok(newCache.every(id=>id.startsWith('effect2_')));
assert.throws(()=>nativeResonanceCacheChoicesV2([...cacheTickets.slice(1),cacheTickets[1]]),/invalid_cache_selection_tickets/);

// Final-worn-set validation must apply irrespective of install order,
// including a legacy socket added after a native successor.
const mixedCapBase=[{instanceId:'cap_a',gemId:'gem:effect2_cadence:g1',rollPercent:100},{instanceId:'cap_b',gemId:'gem:effect_flow:g1',rollPercent:100},{instanceId:'cap_c',gemId:'gem:effect_battle_rhythm:g1',rollPercent:100}];
assert.equal(validateMixedEffectWornSetV2(mixedCapBase).successorCopies.effect2_cadence,3);
for(const incomingId of ['gem:effect_flow:g1','gem:effect_battle_rhythm:g1','gem:effect2_cadence:g1']){
 const fourth={instanceId:'cap_d',gemId:incomingId,rollPercent:100};
 assert.throws(()=>projectMixedEffectInstallV2(mixedCapBase,fourth),/mixed_effect_successor_cap/);
 assert.throws(()=>validateMixedEffectWornSetV2([...mixedCapBase,fourth]),/mixed_effect_successor_cap/);
}
const legacyOnlyCap=[{instanceId:'cap_a',gemId:'gem:effect_flow:g1'},{instanceId:'cap_b',gemId:'gem:effect_flow:g1'},{instanceId:'cap_c',gemId:'gem:effect_battle_rhythm:g1'},{instanceId:'cap_d',gemId:'gem:effect_battle_rhythm:g1'}];
assert.equal(validateMixedEffectWornSetV2(legacyOnlyCap).successorCopies.effect2_cadence,4,'Grandfather legacy-only groups');
assert.throws(()=>projectMixedEffectInstallV2(legacyOnlyCap,{instanceId:'cap_d',gemId:'gem:effect2_cadence:g1'}),/mixed_effect_successor_cap/);
const mixedCapSwap=projectMixedEffectInstallV2(mixedCapBase,{instanceId:'cap_b',gemId:'gem:effect2_cadence:g2',rollPercent:100});
assert.equal(mixedCapSwap.after.successorCopies.effect2_cadence,3,'Replacement excludes the prior socket');
assert.equal(mixedCapSwap.after.groups.find(x=>x.native)?.resonance,2,'Only native copies determine native resonance');
const mixedCapUnrelated=projectMixedEffectInstallV2(mixedCapBase,{instanceId:'cap_d',gemId:'gem:effect2_ruin:g1'});
assert.equal(mixedCapUnrelated.after.successorCopies.effect2_ruin,1,'Unrelated families keep independent caps');
assert.throws(()=>validateMixedEffectWornSetV2([...mixedCapBase,mixedCapBase[0]]),/duplicate_or_invalid_effect_socket/);

const collisionCopies=[{instanceId:'m1',gemId:'gem:effect2_momentum:g5',rollPercent:100},{instanceId:'m2',gemId:'gem:effect_momentum:g5',rollPercent:100},{instanceId:'m3',gemId:'gem:effect_critical_surge:g5',rollPercent:100}];
const collisionWorn=['m1','m2','m3'];
const collision=mixedEffectGemChannelsV2(collisionCopies,collisionWorn);
assert.equal(collision.copyCount,3);
assert.equal(collision.nativeCopyCount,1);
assert.equal(collision.groups.length,2,'A shared mechanic gets a single state, not competing rows');
assert.equal(new Set(collision.groups.map(g=>g.familyId)).size,2);
assert.ok(collision.groups.every(g=>g.resonance===1),'Different generations do not pool resonance ranks');
const collisionMomentum=collision.groups.find(g=>g.familyId==='effect_momentum')!;
assert.equal(collisionMomentum.totalValue,.0069,'Native and legacy magnitude included exactly once');
assert.deepEqual(collision.contributions.find(g=>g.familyId==='effect_momentum'),{familyId:'effect_momentum',legacyCopies:1,nativeCopies:1,legacyValue:.0036,nativeValue:.0033});
assert.deepEqual(mixedEffectGemChannelsV2([...collisionCopies].reverse(),[...collisionWorn].reverse()),collision);
const earnedLegacyRank=mixedEffectGemChannelsV2([collisionCopies[0],collisionCopies[1],{...collisionCopies[1],instanceId:'m3'}],collisionWorn);
assert.equal(earnedLegacyRank.groups.find(g=>g.familyId==='effect_momentum')!.resonance,2);
assert.equal(earnedLegacyRank.groups.find(g=>g.familyId==='effect_critical_surge')!.resonance,1);
assert.throws(()=>mixedEffectGemChannelsV2([...collisionCopies,{...collisionCopies[1],instanceId:'m4'}],[...collisionWorn,'m4']),/mixed_effect_successor_cap/);
assert.throws(()=>mixedEffectGemChannelsV2([collisionCopies[0],{...collisionCopies[1],instanceId:'m1'}],collisionWorn),/duplicate_or_invalid_effect_socket/);
assert.throws(()=>mixedEffectGemChannelsV2(collisionCopies,['m1','m2','other']),/mixed_effect_invalid_copy/);
