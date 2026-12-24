import {executeGameCommand} from '../src/core/game-commands';
import {executeWithPartialHuntRecovery} from '../../../backend/online/solo-hunt-checkpoint-recovery';
import {createCharacter,newGame,effectiveStats,startCombat,claimActivity,previewActivityReward,activeCombatRuntimeProjection,activeCombatHitProjection,eatFood,soloHuntEffectiveStats} from '../src/core/game';
import {earlyLevelBaseStatScale} from '../src/core/early-level-scaling';
import {classScaledPower,classScaledRating} from '../src/core/class-stat-identity';
import {characterTotalXpAtLevel,legacyCharacterLevelFromXp} from '../src/core/progression';
import {combatPowerRating,MAX_COMPANION_COMBAT_POWER_SHARE,redistributeCompanionCombatPower} from '../src/core/combat-power';
import {unlockCombatCompanion,equipCombatCompanion} from '../src/core/combat-companions';
import {equal,ok} from './account-test-helpers';
import {confirmedTreeDisplayEffectsV2,confirmedTreeHoldV2,confirmedTreeHeldEffectsV2,soloHuntTreeEffectsV2,projectConfirmedTreeEffectsV2,treeHuntOutputMultiplierV2,treeDamageMultiplierV2,treeResistanceMultiplierV2,treeRetaliationDamageV2} from '../src/core/stat-tree-stat-projection-v2';
import {equipmentScreenModel} from '../src/core/equipment-screen';
import {statTreeTotalsV2,statTreeV2} from '../src/core/stat-tree-concept-v2';
import {displayStat} from '../src/core/stat-display';
import {regionalHuntDamageChannel} from '../src/core/regional-enemy-stats';
import {MONSTERS} from '../src/content/monsters';
import {COMPACT_SKILL_VERSION_V2,assertCompactRuntimeSupportV2,compactStrikeScaleV2,compactTargetConditionsV2,compactWayfinderIncomingV2,compactFinalVerdictScaleV2,compactDirectSelfHealV2,compactLifestealRecoveryV2,resolveCompactSupportV2,compactSupportCooldownsV2,compactDotEntriesV2,compactConsumeOwnedDotV2,compactRuptureDamageV2,compactApplyPeriodicV2,compactPopTickV2,compactNextTickAtV2,compactEndlessWeaveV2,compactTimedSupportStateV2,compactScheduleSupportCastV2,compactAdvanceSupportV2,compactAbsorbShieldsV2,compactStoreSupportV2,compactGrantShieldV2,compactShieldReflectionV2,compactApplyModifiersV2,compactApplySupportModifiersV2,compactSelfModifierScaleV2,compactDamageModifierV2,compactCriticalBonusV2,compactEvasionBonusV2,compactHasteScaleV2,compactKnifeOutgoingV2,compactWayfinderOutgoingV2,compactWayfinderRecordHitV2,compactKnifeEvadeV2,compactKnifeCriticalV2,compactKnifeCountersV2,compactIronIncomingV2,compactBastionIncomingV2,compactBastionProcV2,compactSupportSpendMultiplierV2,compactStoryHealScaleV2,compactSupportStoryProcV2,compactTotemEntriesV2,compactResourceSpendPreviewV2,compactDreadIncomingV2,compactDreadProcV2,compactDreadRecordThreatV2,compactDreadOutgoingV2,compactStoryDamageTakenProcV2,compactIronHuntIncomingV2,compactIronHuntAfterDamageV2,compactIronProcV2,compactTriggerSkillProcV2,compactConsumeOffenseCapstoneV2,compactConsumePendingSkillBonusV2,compactInterruptWindowV2,compactResourceStateV2,compactGainResourceV2,compactSpendResourceV2,compactHuntResourceV2,compactResetResourceV2,type CompactActiveModifierV2,type CompactSkillV2,type CompactPeriodicV2,type CompactSkillProfileV2} from '../src/core/compact-skill-runtime-v2';
import {regionalHuntPlan} from '../src/core/ordinary-hunt';
import {REGIONAL_COMBAT_FIXTURES,regionalCombatFixture} from '../src/core/regional-combat-fixtures';
import type {GameState} from '../src/core/types';
import {shouldObserveLiveStatTreeV2,type OnlineSnapshot} from '../src/core/online-game-repository';

{
  const day=86_400_000,now=Date.now(),plain=createCharacter(newGame(0),'IRONWARDEN','Adjusted'),id=plain.character!.id,before=combatPowerRating(plain),cut=100;
  const adjusted:GameState={...plain,combatPowerAdjustment:{characterId:id,reduction:cut,startsAtMs:now-day,endsAtMs:now+day}},after=combatPowerRating(adjusted);
  equal(after.total,before.total-cut,'an active adjustment lowers only the rating');
  equal(after.unadjustedTotal,before.total,'combat scaling keeps the real rating');
  equal(after.player+after.companion,after.total,'adjusted shares must reconcile');
  equal(after.rows.reduce((sum,row)=>sum+row.value,0),after.total,'adjusted breakdown must reconcile');
  equal(JSON.stringify(effectiveStats(adjusted)),JSON.stringify(effectiveStats(plain)),'an adjustment must never change real stats');
  equal(combatPowerRating({...plain,combatPowerAdjustment:{characterId:id,reduction:cut,startsAtMs:now-2*day,endsAtMs:now-day}}).total,before.total,'an adjustment expires by itself');
  equal(combatPowerRating({...plain,combatPowerAdjustment:{characterId:'other',reduction:cut,startsAtMs:now-day,endsAtMs:now+day}}).total,before.total,'an adjustment only touches its own character');
  equal(combatPowerRating({...plain,combatPowerAdjustment:{characterId:id,reduction:9_999_999,startsAtMs:now-day,endsAtMs:now+day}}).total,0,'the rating never goes negative');
}

const oldSplit=redistributeCompanionCombatPower(7500,2500);
equal(oldSplit.total,10000,'reweighting must never change total Combat Power');
equal(oldSplit.player,8200,'a 25% companion share redistributes 7% to personal power');
equal(oldSplit.companion,1800,'a 25% companion share becomes 18%');
equal(oldSplit.reallocated,700,'the full reduction is allocated back to personal power');
equal(redistributeCompanionCombatPower(8500,1500).reallocated,0,'lower companion shares must stay untouched');

let state=createCharacter(newGame(0),'IRONWARDEN','Power Test');
const bare=combatPowerRating(state);
ok(bare.total>0,'a character must have a positive Combat Power score');
equal(bare.companion,0,'an unequipped companion must not add Combat Power');
state=equipCombatCompanion(unlockCombatCompanion(state,'UNIT_001',0),'UNIT_001');
const withCompanion=combatPowerRating(state);
ok(withCompanion.companion>0,'an equipped companion must contribute to Combat Power');
ok(withCompanion.total>bare.total,'Combat Power must increase with a combat companion');
equal(withCompanion.rows.map(row=>row.id).join(','),withCompanion.rows.some(row=>row.id==='allocation')?'base,build,passives,allocation,companion':'base,build,passives,companion','the rating must expose its full breakdown');
ok(withCompanion.companion<=Math.floor(withCompanion.total*MAX_COMPANION_COMBAT_POWER_SHARE),'equipped companion share must not exceed 18%');
equal(withCompanion.player+withCompanion.companion,withCompanion.total,'personal and companion shares must reconcile');
equal(withCompanion.rows.reduce((total,row)=>total+row.value,0),withCompanion.total,
 'Combat Power source rows must reconcile without estimating passive percentages');
const boosted={...state,account:{...state.account,combatCompanionProgress:{...state.account.combatCompanionProgress,UNIT_001:{...state.account.combatCompanionProgress!['UNIT_001'],level:70,ascensionTier:3 as const,bondLevel:10}}}};
const boostedPower=combatPowerRating(boosted);
ok(boostedPower.rows.some(row=>row.id==='allocation'),'high-level companions should reallocate excess rating to personal power');
equal(boostedPower.companion,Math.floor(boostedPower.total*MAX_COMPANION_COMBAT_POWER_SHARE),'high-level companions must use the exact cap');
equal(boostedPower.rows.reduce((sum,row)=>sum+row.value,0),boostedPower.total,'redistributed source rows must reconcile');
const noGear={...state,character:{...state.character!,equipment:{}}};
const noGearPower=combatPowerRating(noGear);
ok(withCompanion.player>=noGearPower.player,'Equipped gear must not reduce the personal Combat Power rating');
equal(noGearPower.rows.find(row=>row.id==='build')?.value,0,
 'No equipment means no gear/set/gem build contribution');

// The class-base breakdown uses the same primary-stat and derived Power rules
// as combat, while the independent rebased Combat Power level weight remains 17.
for(const level of [1,6,25,60]){
 const character={...state.character!,level,xp:characterTotalXpAtLevel(level),equipment:{},equipmentInstanceIds:{}};
 const fixture={...state,character};
 const scale=earlyLevelBaseStatScale(level),hp=Math.ceil(character.hp*scale),attack=character.attack*scale,defense=character.defense*scale;
 const power=Math.round(classScaledPower(character.classId,attack,defense,hp)+legacyCharacterLevelFromXp(character.xp)*2.5);
 const expected=Math.round(1.04*(classScaledRating(character.classId,attack,defense,hp)+power*4+level*17+.05*220+1.5*18+.84*45+.04*50+.05*150));
 const rating=combatPowerRating(fixture);
 equal(rating.rows.find(row=>row.id==='base')?.value,expected,'Class base rating matches combat Power at level '+level);
 equal(rating.rows.reduce((sum,row)=>sum+row.value,0),rating.total,'Corrected attribution preserves total at level '+level);
}

console.log('PASS: Combat Power rating reweights companion to at most 18%, preserves total, and reconciles breakdown');

const original=JSON.stringify(state);
const baselineStats=effectiveStats(state);
const shieldbreakerIds=['b1a','b1b','b1c','b1n','k','t1','t2','t3','t4','t5','t6'].map(id=>'IRONWARDEN:2:'+id);
const shieldbreaker=statTreeTotalsV2(statTreeV2('IRONWARDEN'),shieldbreakerIds);
equal(shieldbreaker.find(row=>row.stat==='attackFlat')?.amount,9,'Shieldbreaker grants nine raw Attack');
equal(shieldbreaker.find(row=>row.stat==='attackFlat')?.value,'+90','tree displays flat Attack in Character units');
equal(displayStat(effectiveStats(state,{attackFlat:9}).attack)-displayStat(baselineStats.attack),90,'Character Attack gain reconciles with the tree label');
equal(shieldbreaker.find(row=>row.stat==='physicalDamageBps')?.value,'+11%','physical damage remains a separate percentage');
equal(JSON.stringify(effectiveStats(state,{})),JSON.stringify(baselineStats),'empty tree must preserve all existing stats');
equal(JSON.stringify(effectiveStats(state,{attackFlat:0})),JSON.stringify(baselineStats),'zero allocation must preserve all existing stats');
equal(JSON.stringify(combatPowerRating(state,{})),JSON.stringify(withCompanion),'empty tree must preserve CP and breakdown');
const effects={attackFlat:10,maxHpFlat:20,defenseFlat:5};
const projected=effectiveStats(state,effects);
equal(projected.attack,baselineStats.attack+10,'confirmed tree adds attack exactly once');
equal(projected.hp,Math.ceil(baselineStats.hp+20),'confirmed tree adds HP exactly once');
equal(projected.defense,baselineStats.defense+5,'confirmed tree adds defense exactly once');
const treeRating=combatPowerRating(state,effects);
ok(treeRating.total>withCompanion.total,'positive primary stats increase CP');
ok((treeRating.rows.find(row=>row.id==='stat_tree')?.value??0)>0,'tree gains attributed separately');
equal(treeRating.rows.reduce((sum,row)=>sum+row.value,0),treeRating.total,'tree and companion rows reconcile');
equal(JSON.stringify(state),original,'confirmed stats are a pure projection, not a save mutation');
let rejected=false;try{effectiveStats(state,{unknownStat:1});}catch{rejected=true;}
ok(rejected,'unknown server effect key is rejected');
console.log('PASS: confirmed tree stat and CP projection, zero allocation parity and save immutability');

const displayScope={accountId:'owner',characterId:state.character!.id,gameRevision:7};
const display={...displayScope,buildRevision:3,effects};
const readback=confirmedTreeDisplayEffectsV2(display,displayScope);
ok(readback,'same revision authenticated projection accepted');
equal(equipmentScreenModel(state,readback).stats.attack,projected.attack,'character screen adds the same confirmed attack');
equal(equipmentScreenModel(state,readback).stats.maxHp,projected.hp,'character screen uses the projected max HP');
equal(equipmentScreenModel(state,readback).stats.defense,projected.defense,'character screen uses projected defense');
equal(combatPowerRating(state,readback).total,treeRating.total,'character screen CP uses the same effects');
for(const mismatch of [{...displayScope,accountId:'other'},{...displayScope,characterId:'other'},{...displayScope,gameRevision:8}]){
 equal(confirmedTreeDisplayEffectsV2(display,mismatch),undefined,'reject foreign or stale projection');
}
equal(confirmedTreeDisplayEffectsV2({...display,effects:{unknownStat:1}},displayScope),undefined,'reject malformed effects');
equal(confirmedTreeDisplayEffectsV2(null,displayScope),undefined,'empty server build has no tree effects');
equal(JSON.stringify(state),original,'display path does not alter saved base stats');
console.log('PASS revision-scoped character stat and CP readback');

// A restart, a character switch, an unsent pending command or a failed read all
// leave the gameplay snapshot unable to answer for this character. Reading that
// as "no tree" made the character sheet fall back to base stats, so allocated
// points looked reset on every app start and every switch.
{
 const scope='owner:'+state.character!.id,other='owner:other-character';
 const waiting={scope,live:undefined,trusted:false,hasProjection:false};
 let held=confirmedTreeHoldV2(null,waiting);
 equal(held,null,'nothing is held before the first trusted read');
 held=confirmedTreeHoldV2(held,{scope,live:readback,trusted:true,hasProjection:true});
 ok(held,'a trusted read is held');
 equal(confirmedTreeHeldEffectsV2(held,scope),readback,'the held tree is the one that was read');
 equal(equipmentScreenModel(state,confirmedTreeHeldEffectsV2(held,scope)).stats.attack,projected.attack,'the held tree keeps the sheet on the projected attack');
 equal(combatPowerRating(state,confirmedTreeHeldEffectsV2(held,scope)).total,treeRating.total,'the held tree keeps Combat Power');
 // App start and character switch: the snapshot is absent or still the old one.
 equal(confirmedTreeHoldV2(held,waiting),held,'a restart keeps the last tree while the snapshot loads');
 equal(confirmedTreeHoldV2(held,{scope,live:undefined,trusted:false,hasProjection:true}),held,'an unsent pending command keeps the last tree');
 equal(confirmedTreeHoldV2(held,{scope,live:undefined,trusted:true,hasProjection:true}),held,'a projection this revision cannot read keeps the last tree');
 // Another character, and another account, never inherit it.
 equal(confirmedTreeHoldV2(held,{...waiting,scope:other}),null,'a character switch drops the previous character tree');
 equal(confirmedTreeHeldEffectsV2(held,other),undefined,'a held tree is never read for another character');
 equal(confirmedTreeHoldV2(held,{...waiting,scope:undefined}),null,'signing out drops the held tree');
 // Clearing the build really does empty the list.
 equal(confirmedTreeHoldV2(held,{scope,live:undefined,trusted:true,hasProjection:false}),null,'a trusted snapshot with no tree clears the hold');
 equal(confirmedTreeHoldV2(held,{scope,live:readback,trusted:true,hasProjection:true}),held,'an unchanged read is not rebuilt');
 const zeroed=confirmedTreeDisplayEffectsV2({...displayScope,buildRevision:4,effects:{attackFlat:0}},displayScope);
 ok(zeroed,'a refunded tree still reads as a projection');
 equal(confirmedTreeHoldV2(held,{scope,live:zeroed,trusted:true,hasProjection:true})?.effects,zeroed,'refunding every point replaces the held tree');
}
console.log('PASS character tree is held across restart and character switch');

const soloBase=createCharacter(newGame(0),'WAYFINDER','Hunt Tree');
soloBase.account.longTermAccountScopeId='hunt-owner';
const soloEffects={attackFlat:100,maxHpFlat:50,defenseFlat:25,accuracyFlat:84,damageReductionBps:800};
const soloContext={activeFromMs:1000,projection:{accountId:'hunt-owner',characterId:soloBase.character!.id,gameRevision:7,buildRevision:1,effects:soloEffects}};
const legacyHunt=startCombat(soloBase,'MOSS_RAT',500,'balanced','open',soloContext);
equal(legacyHunt.activity?.soloHuntTreeV2,undefined,'no allocation applied to a pre-cutover hunt');
const baseHunt=startCombat(soloBase,'MOSS_RAT',1000);
const treeHunt=startCombat(soloBase,'MOSS_RAT',1000,'balanced','open',soloContext);
equal(soloHuntTreeEffectsV2(treeHunt),soloEffects,'new hunt freezes the allocation');
equal(soloHuntTreeEffectsV2(baseHunt),undefined,'legacy start remains unchanged');
const frozen=JSON.parse(JSON.stringify(treeHunt)) as typeof treeHunt;
equal(soloHuntTreeEffectsV2(frozen),soloEffects,'offline reload preserves frozen effects');
ok(activeCombatRuntimeProjection(frozen)!.playerHitChance>=activeCombatRuntimeProjection(baseHunt)!.playerHitChance,'hunt uses projected accuracy');
ok(activeCombatRuntimeProjection(frozen)!.killCycleSeconds<activeCombatRuntimeProjection(baseHunt)!.killCycleSeconds,'hunt throughput uses tree attack');
equal(activeCombatHitProjection(frozen,1000)?.playerMaxHp,effectiveStats(frozen,soloEffects).hp,'live hit replay uses frozen max HP');
const end=1000+120000;
const preview=previewActivityReward(frozen,end),settled=claimActivity(frozen,end);
equal(settled.reward.kills,preview.kills,'offline settlement agrees with preview kills');
equal(settled.reward.endHp,preview.endHp,'offline settlement agrees with preview HP');
ok(settled.reward.kills>0,'fixture completes real encounters');
equal(effectiveStats(frozen),effectiveStats(baseHunt),'shared base projection is not contaminated by the solo activity');
equal(combatPowerRating(frozen),combatPowerRating(baseHunt),'legacy rating remains unchanged without explicit tree input');
const revised={...soloContext,projection:{...soloContext.projection,buildRevision:2,effects:{attackFlat:1}}};
equal(claimActivity(frozen,end,undefined,undefined,revised).reward,settled.reward,'later allocation cannot alter the existing hunt interval');
let foreignRejected=false;
try{soloHuntTreeEffectsV2({...frozen,character:{...frozen.character!,id:'foreign'}})}catch{foreignRejected=true}
ok(foreignRejected,'reject a frozen allocation belonging to another character');
console.log('PASS frozen solo hunt effects, live/AFK parity, legacy cutover and revision isolation');
{
 const live={...revised,liveStatRefresh:true as const};
 const receipt={accountId:'hunt-owner',characterId:frozen.character!.id,receiptRevision:2,activeTreeChanged:true};
 const snapshot:OnlineSnapshot={accountId:receipt.accountId,state:frozen,version:7,serverNow:1001,liveStatTreeRefreshV2:true,confirmedTreeV2:live.projection};
 ok(shouldObserveLiveStatTreeV2(snapshot,receipt),'a confirmed active-tree receipt observes changed effects');
 for(const denied of [{...receipt,activeTreeChanged:false},{...receipt,accountId:'other'},{...receipt,characterId:'other'},{...receipt,receiptRevision:3}])equal(shouldObserveLiveStatTreeV2(snapshot,denied),false,'unrelated or newer receipts must not trigger an automatic claim');
 equal(shouldObserveLiveStatTreeV2({...snapshot,liveStatTreeRefreshV2:undefined},receipt),false,'default off client gate');
 equal(shouldObserveLiveStatTreeV2({...snapshot,version:8},receipt),false,'stale projection cannot trigger automatic claim');
 equal(shouldObserveLiveStatTreeV2({...snapshot,confirmedTreeV2:{...live.projection,effects:soloEffects}},receipt),false,'identical effects need no extra claim');
 equal(shouldObserveLiveStatTreeV2({...snapshot,state:{...frozen,character:{...frozen.character!,id:'other'}}},receipt),false,'a delayed receipt cannot claim another character');
 // A 1ms interval cannot complete the first enemy. The confirmed change
 // must not alter any of that interval, but becomes durable for the next kill.
 const observed=claimActivity(frozen,1001,undefined,undefined,live);
 equal(observed.reward,claimActivity(frozen,1001).reward,'observation does not reprice elapsed combat');
 equal(observed.state.activity?.soloHuntTreeV2?.buildRevision,1,'in-flight enemy keeps its tree');
 equal(observed.state.activity?.pendingSoloHuntTreeV2?.buildRevision,2,'latest server revision queued');
 const reloaded=JSON.parse(JSON.stringify(observed.state)) as GameState;
 equal(shouldObserveLiveStatTreeV2({...snapshot,state:reloaded},receipt),false,'already pending revision needs no second claim');
 const forecast=activeCombatRuntimeProjection(reloaded)!;
 ok(forecast.killCycleSeconds>activeCombatRuntimeProjection(frozen)!.killCycleSeconds,'future pace reflects lower attack');
 let firstKill=1001;
 while(firstKill<end&&previewActivityReward(reloaded,firstKill).kills===0)firstKill+=100;
 const projected=previewActivityReward(reloaded,firstKill),claimed=claimActivity(reloaded,firstKill);
 ok(claimed.reward.kills>0,'complete a real old-tree enemy');
 const beforeBoundary=Math.max(1001,firstKill-100);
 const originalBefore=previewActivityReward({...reloaded,activity:{...reloaded.activity!,pendingSoloHuntTreeV2:undefined}},beforeBoundary);
 equal(previewActivityReward(reloaded,beforeBoundary),originalBefore,'pending tree cannot alter any hit or reward before first kill');
 equal(claimed.reward.kills,projected.kills,'mixed revision preview and settlement agree');
 equal(claimed.state.activity?.soloHuntTreeV2?.buildRevision,2,'new tree applies without restarting the hunt');
 equal(claimed.state.activity?.pendingSoloHuntTreeV2,undefined,'pending revision consumed exactly once');
 equal(claimed.state.activity?.startedAtMs,frozen.activity?.startedAtMs,'session preserved');
 const replay=claimActivity(claimed.state,firstKill);
 equal(replay.reward.kills,0,'same-time claim cannot duplicate kills');
 const cleared=claimActivity(observed.state,1002,undefined,undefined,{...live,projection:{...live.projection,buildRevision:3,effects:soloEffects}});
 equal(cleared.state.activity?.pendingSoloHuntTreeV2,undefined,'reverting before the kill cancels the queued effects');
 equal(cleared.state.activity?.soloHuntTreeV2?.effects,soloEffects,'current enemy remains unchanged');
 equal(cleared.state.activity?.soloHuntTreeV2?.buildRevision,3,'reverting acknowledges the latest revision');
 const stale=claimActivity(cleared.state,1003,undefined,undefined,live);
 equal(stale.state.activity?.pendingSoloHuntTreeV2,undefined,'an older read cannot requeue a cancelled change');
 const early=activeCombatHitProjection(reloaded,1002)!;
 equal(early.cursor.projected.activity?.soloHuntTreeV2?.buildRevision,1,'foreground current enemy still uses original tree');
 const frame=activeCombatHitProjection(reloaded,firstKill,early.cursor)!;
 equal(frame.cursor.projected.activity?.soloHuntTreeV2?.buildRevision,2,'foreground replay crosses the same next-enemy boundary');
 equal(frame.cursor.projected.activity?.pendingSoloHuntTreeV2,undefined,'live replay consumes pending tree without a server write');
 equal(frame.playerMaxHp,soloHuntEffectiveStats(frame.cursor.projected).hp,'live HP bar reflects the applied revision');
 equal(reloaded.activity?.pendingSoloHuntTreeV2?.buildRevision,2,'read-only replay does not mutate authoritative input');
 // At an untouched encounter boundary, a higher cap is not a heal, and
 // refunding HP clamps the actual HP without restarting the hunt.
 const upgrade={...live,projection:{...live.projection,effects:{...soloEffects,maxHpFlat:250}}};
 const immediate=claimActivity(frozen,1000,undefined,undefined,upgrade);
 equal(immediate.state.activity?.soloHuntTreeV2?.buildRevision,2,'empty boundary can apply immediately');
 equal(immediate.state.character?.currentHp,frozen.character?.currentHp,'raising max HP grants no free healing');
 ok(soloHuntEffectiveStats(immediate.state).hp>soloHuntEffectiveStats(frozen).hp,'higher maximum HP is applied');
 const full={...immediate.state,character:{...immediate.state.character!,currentHp:soloHuntEffectiveStats(immediate.state).hp}};
 const refund=claimActivity(full,1000,undefined,undefined,{...upgrade,projection:{...upgrade.projection,buildRevision:3,effects:soloEffects}});
 equal(refund.state.character?.currentHp,soloHuntEffectiveStats(refund.state).hp,'refund clamps HP to the lower cap');
 equal(refund.state.activity?.startedAtMs,frozen.activity?.startedAtMs,'HP change does not restart the session');
 const preCutover=claimActivity(legacyHunt,1001,undefined,undefined,live);
 equal(preCutover.state.activity?.pendingSoloHuntTreeV2,undefined,'legacy pre-cutover hunt is never upgraded');
 console.log('PASS ordinary hunt next-enemy stat revision handoff');
 // A family-only edit must be observed even if capped numerical stats match.
 const withFamily={...soloContext,projection:{...soloContext.projection,effectFamilies:['effect2_momentum']}};
 const old=startCombat(soloBase,'MOSS_RAT',1000,'balanced','open',withFamily);
 const changed={...withFamily,liveStatRefresh:true as const,projection:{...withFamily.projection,buildRevision:2,effectFamilies:['effect2_cadence']}};
 const familySnapshot:OnlineSnapshot={...snapshot,state:old,confirmedTreeV2:changed.projection};
 ok(shouldObserveLiveStatTreeV2(familySnapshot,receipt),'family-only active receipt must be observed');
 const pending=claimActivity(old,1001,undefined,undefined,changed);
 equal(pending.reward,claimActivity(old,1001).reward,'family edit never reprices the earlier interval');
 equal(pending.state.activity?.soloHuntTreeV2?.effectFamilies,['effect2_momentum'],'current enemy retains previous family');
 equal(pending.state.activity?.pendingSoloHuntTreeV2?.effectFamilies,['effect2_cadence'],'new family is frozen in pending revision');
 const after=claimActivity(JSON.parse(JSON.stringify(pending.state)),end);
 ok(after.reward.kills>0,'complete at least one enemy');
 equal(after.state.activity?.soloHuntTreeV2?.effectFamilies,['effect2_cadence'],'family changes at enemy boundary');
 equal(after.state.activity?.pendingSoloHuntTreeV2,undefined,'pending family consumed once');
 const refundFamily={...changed,projection:{...changed.projection,buildRevision:3,effectFamilies:[]}};
 const refunded=claimActivity(after.state,end,undefined,undefined,refundFamily);
 const final=claimActivity(refunded.state,end+120000);
 equal(final.state.activity?.soloHuntTreeV2?.effectFamilies,[],'refund clears Keystone family at boundary');
 const protectedStart=startCombat(soloBase,'MOSS_RAT',1000,'balanced','open',{...withFamily,projection:{...withFamily.projection,effectFamilies:['effect2_mercy','effect2_sustenance','effect2_bulwark']}});
 const staleProtection={...protectedStart,activity:{...protectedStart.activity!,nativeSoloSupportCheckpointV2:{charges:[],hasteUntil:0,barriers:[{remaining:10,expiresAt:2000}],renewals:[]},nativeSustenanceCheckpointV2:{readyAt:3000,barrierFraction:.01},nativeSoloDefenseCheckpointV2:{bulwarkUntil:2000,lastStandUntil:0,lastStandUsed:false,armorExpiries:[],armorReady:0,retaliationUntil:0,retaliationReady:0,healReady:0}}};
 const immediateFamilyRefund=claimActivity(staleProtection,1000,undefined,undefined,{...changed,projection:{...changed.projection,effectFamilies:[]}});
 equal(immediateFamilyRefund.state.activity?.soloHuntTreeV2?.effectFamilies,[],'empty boundary refunds families immediately');
 equal(immediateFamilyRefund.state.activity?.nativeSoloSupportCheckpointV2,undefined,'refund cannot retain old support protection');
 equal(immediateFamilyRefund.state.activity?.nativeSoloDefenseCheckpointV2,undefined,'refund cannot retain old defense protection');
 equal(immediateFamilyRefund.state.activity?.nativeSustenanceCheckpointV2,undefined,'refund cannot retain old Sustenance protection');
 console.log('PASS Keystone-only revision observation, frozen interval and explicit refund');
}

const hungry={...frozen,character:{...frozen.character!,currentHp:effectiveStats(frozen).hp},inventory:{...frozen.inventory,stacks:[{itemId:'TRAVEL_RATION',quantity:1}]}};
const fed=eatFood(hungry,'TRAVEL_RATION');
ok(fed.character!.currentHp>effectiveStats(frozen).hp,'food can restore tree-granted HP');
ok(fed.character!.currentHp<=soloHuntEffectiveStats(fed).hp,'food respects projected max HP');
const penetrationOnly=startCombat(soloBase,'MOSS_RAT',1000,'balanced','open',{...soloContext,projection:{...soloContext.projection,effects:{penetrationBps:2000}}});
ok(activeCombatRuntimeProjection(penetrationOnly)!.killCycleSeconds<=activeCombatRuntimeProjection(baseHunt)!.killCycleSeconds,'tree penetration cannot slow the same hunt');
console.log('PASS solo tree health cap and incremental penetration');

const channelTree=projectConfirmedTreeEffectsV2({physicalDamageBps:1000,shadowDamageBps:1500,arcaneResistanceBps:1200});
ok(Math.abs(treeHuntOutputMultiplierV2(channelTree.elementalDamage,'HX_CURSE',.35)-(1.10*.65+1.15*.35))<1e-10,'elemental technique receives its own budget share, never double multiplied');
ok(Math.abs(treeHuntOutputMultiplierV2(channelTree.elementalDamage,'WF_SHOT',.33)-1.10)<1e-10,'physical class ignores shadow damage');
equal(treeResistanceMultiplierV2(channelTree.elementalResistance,'physical'),1,'elemental resistance cannot reduce physical strikes');
equal(treeResistanceMultiplierV2(channelTree.elementalResistance,'arcane'),.88,'matching resistance lowers the incoming channel');
equal(treeResistanceMultiplierV2(channelTree.elementalResistance,'fire'),1,'unmatched resistance cannot lower the incoming channel');
equal(treeDamageMultiplierV2(projectConfirmedTreeEffectsV2({physicalDamageBps:9999}).elementalDamage,'physical'),1.15,'damage capped by server allocation policy');
equal(treeResistanceMultiplierV2(projectConfirmedTreeEffectsV2({iceResistanceBps:9999}).elementalResistance,'ice'),.88,'resistance capped by server allocation policy');
equal(regionalHuntDamageChannel(MONSTERS.find(m=>m.id==='MOSS_RAT')!),'physical','martial hunt retains physical pressure');
equal(regionalHuntDamageChannel(MONSTERS.find(m=>m.id==='FIELD_WISP')!),'arcane','wisp uses existing arcane identity');
equal(regionalHuntDamageChannel(MONSTERS.find(m=>m.id==='VENOM_WEAVER')!),'nature','venom maps to the existing nature channel');
const physicalHunt=startCombat(soloBase,'MOSS_RAT',1000,'balanced','open',{...soloContext,projection:{...soloContext.projection,effects:{physicalDamageBps:1500}}});
const wrongChannelHunt=startCombat(soloBase,'MOSS_RAT',1000,'balanced','open',{...soloContext,projection:{...soloContext.projection,effects:{shadowDamageBps:1500,arcaneResistanceBps:1200}}});
ok(activeCombatRuntimeProjection(physicalHunt)!.killCycleSeconds<=activeCombatRuntimeProjection(baseHunt)!.killCycleSeconds,'matching physical bonus cannot slow actual hunt cadence');
equal(activeCombatRuntimeProjection(wrongChannelHunt),activeCombatRuntimeProjection(baseHunt),'irrelevant elemental channels preserve physical hunt cadence');
equal(previewActivityReward(wrongChannelHunt,end),previewActivityReward(baseHunt,end),'irrelevant elemental channels preserve physical settlement');
const physicalPreview=previewActivityReward(physicalHunt,end),physicalClaim=claimActivity(physicalHunt,end);
equal(physicalClaim.reward.kills,physicalPreview.kills,'typed hunt preview and settlement use the same cadence');
equal(physicalClaim.reward.endHp,physicalPreview.endHp,'typed hunt preview and settlement use the same HP calculation');
console.log('PASS solo hunt typed damage, resistance limits and settlement parity');

const retaliationInput={fraction:.12,actualHpLost:20,defenderMaxHp:400,attackerMaxHp:500,attackerHp:500,atMs:1000,history:[]};
const firstRetaliation=treeRetaliationDamageV2(retaliationInput);
ok(firstRetaliation>0,'survived damage can trigger a real counterstrike');
equal(treeRetaliationDamageV2({...retaliationInput,actualHpLost:0}),0,'fully absorbed damage cannot trigger retaliation');
equal(treeRetaliationDamageV2({...retaliationInput,attackerHp:1}),1,'retaliation cannot exceed remaining enemy HP');
const fullBudget=500*.002*21;
equal(treeRetaliationDamageV2({...retaliationInput,history:[{atMs:999,amount:fullBudget}]}),0,'an exhausted five-second budget cannot be reused');
equal(treeRetaliationDamageV2({...retaliationInput,atMs:6000,history:[{atMs:1000,amount:fullBudget}]}),firstRetaliation,'budget reopens after five seconds');


const directProfile:CompactSkillProfileV2={version:COMPACT_SKILL_VERSION_V2,classId:'WAYFINDER',selectedIds:['TEST_SHOT'],direct:[{id:'TEST_SHOT',name:'Selected Shot',cooldownMs:6000,priority:10,damage:[{coeff:1.4,channel:'nature'}]}],unresolved:[]};
const rejectsCompact=(profile:CompactSkillProfileV2,lane:'hunt'|'story',reason:string)=>{
 let message='';try{assertCompactRuntimeSupportV2(JSON.parse(JSON.stringify(profile)),lane);}catch(e){message=e instanceof Error?e.message:String(e);}
 ok(message.includes('combat_v2_compact_unsupported_'+reason),'reloaded compact receipt must reject '+reason+': '+message);
};
rejectsCompact({...directProfile,unresolved:['TEST_SHOT']},'hunt','effects');
const unsupportedContext={...soloContext,projection:{...soloContext.projection,compactSkills:{...directProfile,unresolved:['TEST_SHOT']}}};
// A build the compiler could not fully model no longer costs the player the
// encounter. The hunt starts on the subset this lane executes, the persisted
// snapshot names what was left out, and the frozen profile carries no
// unresolved report, so the engine still receives only what it fully supports.
const degradedStart=startCombat(soloBase,'MOSS_RAT',1000,'balanced','open',unsupportedContext);
const degradedFrozen=degradedStart.activity?.soloHuntTreeV2;
ok(!!degradedFrozen?.compactSkills,'an unmodelled effect still freezes an executable profile');
equal(degradedFrozen?.compactSkills?.unresolved.length,0,'the frozen profile carries no unresolved report');
ok((degradedFrozen?.omittedEffects??[]).includes('effect:TEST_SHOT'),'the persisted hunt names the effect it could not run');
assertCompactRuntimeSupportV2(degradedFrozen!.compactSkills!,'hunt');
equal(soloBase.activity,null,'failed launch does not create an activity');
const blockedContext={activeFromMs:1000,blockedReason:'Review Stats & Skills before starting queued combat.'};
equal(claimActivity(frozen,end,undefined,undefined,blockedContext).reward,settled.reward,'invalid new build cannot change existing frozen settlement');
let blockedLaunch=false;
try{startCombat(soloBase,'MOSS_RAT',1000,'balanced','open',blockedContext);}catch(e){blockedLaunch=e instanceof Error&&e.message===blockedContext.blockedReason;}
ok(blockedLaunch,'deferred invalid build must never launch a legacy fallback');
rejectsCompact({...directProfile,capstoneId:'v2:capstone:wayfinder:perfect_aim'},'story','capstone');
rejectsCompact({...directProfile,passiveRanks:{'v2:passive:wayfinder:trail_sense':1}},'hunt','reactive_or_conditional_passive');
ok(assertCompactRuntimeSupportV2({...directProfile,direct:[{...directProfile.direct[0],castTimeMs:500}]},'story').direct[0].castTimeMs===500,'story permits direct casts with scheduled completion');
const executeProfile:CompactSkillProfileV2={...directProfile,direct:[{...directProfile.direct[0],damage:[{coeff:1.4,channel:'nature',executeBelowHpPct:.3,executeBonus:.2}]}]};
ok(assertCompactRuntimeSupportV2(executeProfile,'story')===executeProfile,'authored execute is supported in story');
ok(compactStrikeScaleV2(executeProfile.direct[0],undefined,0,.29)>compactStrikeScaleV2(executeProfile.direct[0],undefined,0,.30),'execute applies only below authored HP threshold');
rejectsCompact({...directProfile,direct:[{...directProfile.direct[0],taunt:true}]},'hunt','interrupt_or_taunt');
rejectsCompact({...directProfile,classId:'RAVAGER',resource:'fury',direct:[{...directProfile.direct[0],resourceSpend:{spend:1,bonusPerStack:.055}}]},'hunt','resource_timeline');
equal(assertCompactRuntimeSupportV2(JSON.parse(JSON.stringify(directProfile)),'hunt'),directProfile,'supported saved skill survives reload');
const huntOptions={zone:'Greenfields',monsterHp:1000,playerHit:30,hitChance:.99,critChance:0,critMultiplier:1.5,haste:0,tempo:1,enemyHaste:0,environmentTimeMultiplier:1,seed:'compact-skill-test',compactSkills:directProfile};
// Knife Dancer pass 1: the saved opt-in marker preserves the old receipt
// boundary and grants Rhythm only from a real landed direct hit or enemy miss.
const rhythmProfile:CompactSkillProfileV2={...directProfile,classId:'KNIFE_DANCER',resource:'rhythm',rhythmEvadeTimeline:true,direct:[{...directProfile.direct[0],resourceSpend:{spend:1,bonusPerStack:.055}}]};
rejectsCompact({...rhythmProfile,rhythmEvadeTimeline:undefined},'hunt','resource_timeline');
const rhythmOptions={...huntOptions,monsterHp:10000,playerHit:30,enemyHitChance:.55,compactSkills:rhythmProfile};
const rhythmPlan=regionalHuntPlan(rhythmOptions);
const dodges=rhythmPlan.strikes.filter(x=>x.actor==='enemy'&&x.missed);
ok(dodges.length>0,'Rhythm planner resolves actual enemy evades');
ok(dodges.every(x=>x.incomingScale===0),'enemy misses carry no incoming damage');
ok(dodges.some(x=>x.resourceAfter!==undefined&&x.resourceAfter>x.resourceBefore!),'real evades generate Rhythm');
ok(rhythmPlan.strikes.some(x=>x.actor==='player'&&(x.resourceSpent??0)>0),'Scarlet Loop spends earned Rhythm');
ok(rhythmPlan.strikes.filter(x=>x.actor==='enemy'&&!x.missed).every(x=>Math.abs((x.incomingScale??1)-1/.55)<1e-8),'landed pressure compensates the preexisting expected hit chance exactly once');
equal(regionalHuntPlan({...rhythmOptions,compactSkills:JSON.parse(JSON.stringify(rhythmProfile))}),rhythmPlan,'Rhythm receipt replay is deterministic');
equal(rhythmPlan.strikes.filter(x=>x.actor==='player').reduce((n,x)=>n+x.damage,0),10000,'Rhythm combat preserves exact enemy HP settlement');
const timedEvade={...rhythmProfile.direct[0],modifiers:[{subject:'self' as const,tag:'evasion' as const,value:84/1400,durationMs:4500}]};
const activeEvades:CompactActiveModifierV2[]=[];
compactApplyModifiersV2(activeEvades,timedEvade,1000,false);
equal(compactEvasionBonusV2(activeEvades,999),0,'evasion does not apply before casting');
ok(Math.abs(compactEvasionBonusV2(activeEvades,1000)-.06)<1e-8,'84 authored evasion rating is six percentage points');
equal(compactEvasionBonusV2(activeEvades,5500),0,'evasion expires on exact boundary');
compactApplyModifiersV2(activeEvades,timedEvade,2000,true);
ok(Math.abs(compactEvasionBonusV2(activeEvades,3000)-.06)<1e-8,'recasting refreshes rather than duplicating evasion');
const timedRhythm={...rhythmProfile,direct:[timedEvade]};
ok(assertCompactRuntimeSupportV2(timedRhythm,'hunt')===timedRhythm,'timed self evasion is supported');
const mixedHeal={...rhythmProfile,direct:[{...rhythmProfile.direct[0],selfHealCoeff:.28}]};
const mixedPlan=regionalHuntPlan({...rhythmOptions,hitChance:.55,compactSkills:mixedHeal});
ok(mixedPlan.strikes.some(x=>x.missed&&x.actor==='player'&&x.selfHeal?.coeff),'self heal is independent of the damage accuracy roll');
ok(mixedPlan.strikes.filter(x=>x.selfHeal).every(x=>x.actor==='player'&&x.selfHeal!.coeff>=.28),'self heal occurs only on authored casts, including spend scaling');
equal(regionalHuntPlan({...rhythmOptions,hitChance:.55,compactSkills:JSON.parse(JSON.stringify(mixedHeal))}),mixedPlan,'mixed heal timeline survives reload');
ok(Math.abs(compactDirectSelfHealV2(.28,{hp:50,maxHp:100,healingBase:100,healingMultiplier:1})-28)<1e-8,'authored healing coefficient');
equal(compactDirectSelfHealV2(.28,{hp:99,maxHp:100,healingBase:100,healingMultiplier:1}),1,'overheal is never credited');
equal(compactDirectSelfHealV2(.28,{hp:0,maxHp:100,healingBase:100,healingMultiplier:1}),0,'a heal cannot revive');
const hasteSkill={...rhythmProfile.direct[0],modifiers:[{subject:'self' as const,tag:'haste' as const,value:.04,durationMs:5000}]};
const activeHaste:CompactActiveModifierV2[]=[];
compactApplyModifiersV2(activeHaste,hasteSkill,1000,true);
equal(compactHasteScaleV2(activeHaste,999),1,'haste never precedes its cast');
equal(compactHasteScaleV2(activeHaste,1000),1.04,'Flow State keeps authored 4% haste');
equal(compactHasteScaleV2(activeHaste,6000),1,'haste expires at the authored time');
const hastePlan=regionalHuntPlan({...rhythmOptions,compactSkills:{...rhythmProfile,direct:[hasteSkill]}});
const normalStrikes=rhythmPlan.strikes.filter(x=>x.actor==='player');
const hasteStrikes=hastePlan.strikes.filter(x=>x.actor==='player');
equal(hasteStrikes[0].atSeconds,normalStrikes[0].atSeconds,'first cast unaffected by its own haste');
ok(hasteStrikes[1].atSeconds<normalStrikes[1].atSeconds,'active haste reduces next actual attack interval');
equal(regionalHuntPlan({...rhythmOptions,compactSkills:JSON.parse(JSON.stringify({...rhythmProfile,direct:[hasteSkill]}))}),hastePlan,'timed haste survives reload');
const knifeTalents:CompactSkillProfileV2={...rhythmProfile,knifeTalentTimeline:true,passiveRanks:{'v2:passive:knife_dancer:endless_dance':3,'v2:passive:knife_dancer:critical_tempo':2,'v2:passive:knife_dancer:exit_wound':3},capstoneId:'v2:capstone:knife_dancer:scarlet_crescendo'};
const knifeResource=compactResourceStateV2(knifeTalents)!;
equal(compactKnifeOutgoingV2(knifeResource),1,'Endless Dance requires four stacks');
knifeResource.stacks=4;
equal(compactKnifeOutgoingV2(knifeResource),1.06,'Endless Dance applies authored rank scaling');
compactKnifeEvadeV2(knifeResource);
ok(Math.abs(compactKnifeOutgoingV2(knifeResource)-1.06*1.12)<1e-8,'Exit Wound stacks with Endless Dance after evade');
equal(compactKnifeOutgoingV2(knifeResource),1.06,'Exit Wound consumed exactly once');
const tempoMods:CompactActiveModifierV2[]=[];
compactKnifeCriticalV2(knifeResource,tempoMods,1000);
equal(compactHasteScaleV2(tempoMods,1000),1.04,'Critical Tempo uses rank and three second duration');
equal(compactHasteScaleV2(tempoMods,4000),1,'Critical Tempo expires');
for(let i=0;i<4;i++)compactTriggerSkillProcV2(knifeResource,'hit',1000+i*1000);
equal(knifeResource.pendingDamageBonus,0,'four clean hits do not prime the capstone');
compactTriggerSkillProcV2(knifeResource,'hit',5000);
equal(compactConsumePendingSkillBonusV2(knifeResource,'damage'),1.22,'fifth clean hit primes Scarlet Crescendo');
equal(compactConsumePendingSkillBonusV2(knifeResource,'damage'),1,'capstone consumed once');
for(let i=0;i<5;i++)compactTriggerSkillProcV2(knifeResource,'hit',6000+i*1000);
equal(knifeResource.pendingDamageBonus,0,'Scarlet Crescendo respects internal cooldown');
const perfect={...rhythmProfile.direct[0],damage:[{coeff:.7,channel:'physical' as const,critMultiplierBonus:.12}]};
ok(Math.abs(compactStrikeScaleV2(perfect,undefined,0,1,1.5)*1.5-1.62)<1e-8,'Perfect Point is additive to crit multiplier, not permanent');
equal(compactStrikeScaleV2(perfect,undefined,0),1,'Perfect Point does not boost noncritical damage');
const talentedPlan=regionalHuntPlan({...rhythmOptions,critChance:.65,compactSkills:knifeTalents});
equal(regionalHuntPlan({...rhythmOptions,critChance:.65,compactSkills:JSON.parse(JSON.stringify(knifeTalents))}),talentedPlan,'talent and capstone encounter replay');
const counterProfile:CompactSkillProfileV2={...knifeTalents,capstoneId:'v2:capstone:knife_dancer:silent_answer',passiveRanks:{'v2:passive:knife_dancer:countercraft':3}};
const counterResource=compactResourceStateV2(counterProfile)!;
const counterMods:CompactActiveModifierV2[]=[];
const firstCounter=compactKnifeCountersV2(counterResource,counterMods,1000);
equal(firstCounter.map(p=>p.name),['Silent Answer','Countercraft'],'capstone and talent respond separately to a real evade');
ok(Math.abs(firstCounter[0].coeff-.9)<1e-8&&Math.abs(firstCounter[1].coeff-.354)<1e-8,'authored counter coefficients and rank scaling');
equal(compactDamageModifierV2(counterMods,1000,'incoming'),.97,'Silent Answer applies its 3% ward');
equal(compactDamageModifierV2(counterMods,4000,'incoming'),1,'Silent Answer ward expires after three seconds');
equal(compactKnifeCountersV2(counterResource,counterMods,8999),[],'counter cooldown prevents repeated free hits');
equal(compactKnifeCountersV2(counterResource,counterMods,9000).map(p=>p.name),['Countercraft'],'eight second talent cooldown');
equal(compactKnifeCountersV2(counterResource,counterMods,11000).map(p=>p.name),['Silent Answer'],'ten second capstone cooldown');
equal(counterResource.stacks,0,'counter procs never generate Rhythm');
const counterPlan=regionalHuntPlan({...rhythmOptions,compactSkills:counterProfile});
const procHits=counterPlan.strikes.filter(x=>x.activeAbility?.id.startsWith('V2_'));
ok(procHits.length>0,'counter abilities deal actual enemy HP damage');
ok(procHits.every(x=>counterPlan.strikes.some(y=>y.actor==='enemy'&&y.missed&&y.atSeconds===x.atSeconds)),'counter hits only occur on actual evades');
ok(procHits.every(x=>x.resourceAfter===undefined),'counter hits cannot generate extra Rhythm');
equal(counterPlan.strikes.filter(x=>x.actor==='player').reduce((n,x)=>n+x.damage,0),10000,'counter kills do not overkill or bypass exact HP');
equal(regionalHuntPlan({...rhythmOptions,compactSkills:JSON.parse(JSON.stringify(counterProfile))}),counterPlan,'counter encounter replay deterministic');
const ironRally:CompactSkillProfileV2={...directProfile,classId:'IRONWARDEN',resource:'guard',direct:[{...directProfile.direct[0],modifiers:[{subject:'self',tag:'haste',value:.03,durationMs:5000}]}]};
assertCompactRuntimeSupportV2(ironRally,'hunt');
const ironRallyPlan=regionalHuntPlan({...huntOptions,monsterHp:10000,compactSkills:ironRally});
const ironPlainPlan=regionalHuntPlan({...huntOptions,monsterHp:10000,compactSkills:{...ironRally,direct:[{...ironRally.direct[0],modifiers:undefined}]}});
const rallyAttacks=ironRallyPlan.strikes.filter(x=>x.actor==='player'),plainIronAttacks=ironPlainPlan.strikes.filter(x=>x.actor==='player');
equal(rallyAttacks[0].atSeconds,plainIronAttacks[0].atSeconds,'Rallying cannot haste its own initial cast');
ok(rallyAttacks[1].atSeconds<plainIronAttacks[1].atSeconds,'Rallying modifies the actual next idle attack');
const directGuardProfile:CompactSkillProfileV2={...ironRally,guardTauntTimeline:true,direct:[{id:'IRON_TAUNT',name:'Rune Challenge',priority:95,cooldownMs:9000,damage:[{coeff:.55,channel:'physical'}],taunt:true,resourceSpend:{spend:1,bonusPerStack:.055}},{id:'IRON_JUDGMENT',name:'Runic Judgment',priority:72,cooldownMs:11000,damage:[{coeff:1.65,channel:'physical'}],resourceSpend:{spend:'all',bonusPerStack:.055}}],selectedIds:['IRON_TAUNT','IRON_JUDGMENT']};
assertCompactRuntimeSupportV2(directGuardProfile,'hunt');
const directGuardPlan=regionalHuntPlan({...huntOptions,monsterHp:10000,hitChance:.55,compactSkills:directGuardProfile});
ok(directGuardPlan.strikes.some(s=>s.actor==='player'&&s.resourceAfter===1),'actual taunt earns Guard Marks');
ok(directGuardPlan.strikes.some(s=>s.actor==='player'&&(s.resourceSpent??0)>0),'Judgment and Rune Challenge spend previously earned marks');
ok(directGuardPlan.strikes.every(s=>(s.resourceAfter??0)<=3),'Guard Marks are capped at three');
ok(directGuardPlan.strikes.every(s=>s.actor==='player'||s.resourceAfter===undefined),'normal enemy swings do not create Guard Marks');
equal(regionalHuntPlan({...huntOptions,monsterHp:10000,hitChance:.55,compactSkills:JSON.parse(JSON.stringify(directGuardProfile))}),directGuardPlan,'Guard Mark encounter replay is deterministic');
const shieldReflectProfile:CompactSkillProfileV2={...ironRally,guardTauntTimeline:true,direct:[],support:[{id:'OATH',name:'Oathwall',priority:90,cooldownMs:12000,condition:'below50',effects:[{kind:'shield',coeff:1.25,reflectPct:.15}]}],timedSupport:true,selectedIds:['OATH']};
assertCompactRuntimeSupportV2(shieldReflectProfile,'story');
assertCompactRuntimeSupportV2(shieldReflectProfile,'hunt');
rejectsCompact({...shieldReflectProfile,direct:directGuardProfile.direct,selectedIds:[...directGuardProfile.selectedIds,'OATH']},'hunt','shield_timeline');
const shieldGuard=compactHuntResourceV2(shieldReflectProfile,'support')!;
equal(shieldGuard.resource,'guard','actual shield settlement owns Guard Marks');
equal(compactHuntResourceV2(shieldReflectProfile,'offense'),undefined,'shield-only profile cannot have a duplicate resource ledger');
compactGainResourceV2(shieldGuard,'shield_absorb',1000,'ENEMY_SWING');
compactGainResourceV2(shieldGuard,'shield_absorb',1000,'ENEMY_SWING');
equal(shieldGuard.stacks,1,'one Guard Mark per actual absorbed swing');
const layers:Parameters<typeof compactGrantShieldV2>[0]={shields:[],hots:[]};
equal(compactGrantShieldV2(layers,{id:'PLAIN',name:'Plain ward'},100,1000),100,'ordinary shield grant');
equal(compactGrantShieldV2(layers,{id:'OATH',name:'Oathwall'},500,1000),250,'all layers share the aggregate shield cap');
const shieldHit=compactAbsorbShieldsV2(layers,200,1000);
equal(shieldHit.damage,0,'layers absorb actual incoming damage');
equal(shieldHit.blocked.map(s=>compactShieldReflectionV2(shieldReflectProfile,s.id,s.amount)),[0,15],'only the reflective layer returns 15% of its own absorbed damage');
const ironTalentProfile:CompactSkillProfileV2={...directGuardProfile,passiveRanks:{'v2:passive:ironwarden:steady_guard':3,'v2:passive:ironwarden:last_bastion':2,'v2:passive:ironwarden:stand_together':1,'v2:passive:ironwarden:vengeful_rhythm':3},capstoneId:'v2:capstone:ironwarden:oathkeeper'};
const ironTalentState=compactResourceStateV2(ironTalentProfile)!;
const ironMods:CompactActiveModifierV2[]=[];
equal(compactIronIncomingV2(ironTalentState,false),1,'Steady Guard requires an active shield');
equal(compactIronIncomingV2(ironTalentState,true),.94,'Steady Guard reduces incoming damage by 2% per rank');
compactIronProcV2(ironTalentState,ironMods,1000,'taunt');
equal(compactDamageModifierV2(ironMods,1000,'incoming'),.98,'Stand Together activates on actual taunt');
compactIronProcV2(ironTalentState,ironMods,2000,'damage_taken',{hpFraction:.35});
equal(compactDamageModifierV2(ironMods,2000,'incoming'),.98,'Last Bastion requires less than 35% HP');
compactIronProcV2(ironTalentState,ironMods,2001,'damage_taken',{hpFraction:.34});
equal(compactDamageModifierV2(ironMods,2001,'incoming'),.9,'Last Bastion adds authored rank-based ward');
compactIronProcV2(ironTalentState,ironMods,10000,'damage_taken',{hpFraction:.2});
equal(compactDamageModifierV2(ironMods,10000,'incoming'),1,'Last Bastion respects 30-second cooldown');
for(const t of [12000,13000])compactIronProcV2(ironTalentState,ironMods,t,'hit',{abilityName:'Iron Riposte'});
equal(compactHasteScaleV2(ironMods,13000),1,'Vengeful Rhythm needs three real Riposte hits');
compactIronProcV2(ironTalentState,ironMods,14000,'hit',{abilityName:'Iron Riposte'});
equal(compactHasteScaleV2(ironMods,14000),1.06,'third Riposte triggers temporary haste');
ironTalentState.spentTotal=3;
compactIronProcV2(ironTalentState,ironMods,20000,'spend',{spent:1});
equal(compactDamageModifierV2(ironMods,20000,'incoming'),.92,'Oathkeeper triggers per three total marks spent');
compactIronProcV2(ironTalentState,ironMods,26000,'spend',{spent:1});
equal(compactDamageModifierV2(ironMods,26000,'incoming'),1,'Oathkeeper cannot retrigger without new milestone');
const retributionState=compactResourceStateV2({...ironTalentProfile,capstoneId:'v2:capstone:ironwarden:runic_retribution'})!;
equal(compactIronProcV2(retributionState,[],1000,'spend',{spent:2}),undefined,'Retribution requires spending at least three marks or interrupt');
equal(compactIronProcV2(retributionState,[],1001,'interrupt')?.coeff,1.3,'actual interrupt triggers authored counter');
equal(compactIronProcV2(retributionState,[],13000,'spend',{spent:3}),undefined,'12 second shared cooldown');
equal(compactIronProcV2(retributionState,[],13001,'spend',{spent:3})?.coeff,1.3,'three-mark spend triggers when ready');
// No shield or HP-dependent talent in this direct-only route. Stand Together
// and Oathkeeper change actual incoming strike budgets; Vengeful Rhythm
// affects subsequent attack times only after a real third Riposte hit.
const directIronTalents:CompactSkillProfileV2={...directGuardProfile,passiveRanks:{'v2:passive:ironwarden:stand_together':3},capstoneId:'v2:capstone:ironwarden:oathkeeper'};
assertCompactRuntimeSupportV2(directIronTalents,'hunt');
const lastBastionProfile:CompactSkillProfileV2={...directIronTalents,passiveRanks:{'v2:passive:ironwarden:last_bastion':3,'v2:passive:ironwarden:steady_guard':2}};
assertCompactRuntimeSupportV2(lastBastionProfile,'hunt');
const lastBastionState=compactTimedSupportStateV2(lastBastionProfile,undefined,0);
equal(compactIronHuntAfterDamageV2(lastBastionProfile,lastBastionState,1000,35,100,10),false,'threshold excludes exactly 35%');
equal(compactIronHuntAfterDamageV2(lastBastionProfile,lastBastionState,1001,34,100,0),false,'fully absorbed hit cannot trigger low HP ward');
equal(compactIronHuntAfterDamageV2(lastBastionProfile,lastBastionState,1002,0,100,34),false,'lethal hit cannot trigger ward');
equal(compactIronHuntAfterDamageV2(lastBastionProfile,lastBastionState,1003,34,100,1),true,'surviving actual HP loss below threshold triggers Last Bastion');
const savedBastion=compactTimedSupportStateV2(lastBastionProfile,JSON.parse(JSON.stringify(lastBastionState)),2000);
ok(Math.abs(compactIronHuntIncomingV2(lastBastionProfile,savedBastion,2000,-.25)-.7/.75)<1e-8,'saved ward combines with existing mitigation and respects shared cap');
equal(compactIronHuntIncomingV2(lastBastionProfile,savedBastion,6003,-.25),1,'ward expires at five seconds');
equal(compactIronHuntAfterDamageV2(lastBastionProfile,savedBastion,31002,34,100,1),false,'cooldown survives JSON reload');
equal(compactIronHuntAfterDamageV2(lastBastionProfile,savedBastion,31003,34,100,1),true,'30-second cooldown is exact');
const ironProcOptions={...huntOptions,monsterHp:100000,playerHit:30,hitChance:.99,compactSkills:directIronTalents};
const oathPlan=regionalHuntPlan(ironProcOptions);
ok(oathPlan.strikes.some(s=>s.actor==='enemy'&&(s.incomingScale??1)<.9),'actual mark spend and taunt wards reduce incoming strike pressure');
equal(regionalHuntPlan({...ironProcOptions,compactSkills:JSON.parse(JSON.stringify(directIronTalents))}),oathPlan,'direct Ironwarden talent replay');
const retributionProfile:CompactSkillProfileV2={...directGuardProfile,capstoneId:'v2:capstone:ironwarden:runic_retribution',direct:directGuardProfile.direct.map(a=>a.taunt?{...a,cooldownMs:5000,resourceSpend:undefined}:a.name==='Runic Judgment'?{...a,cooldownMs:24000}:a)};
assertCompactRuntimeSupportV2(retributionProfile,'hunt');
const retributionPlan=regionalHuntPlan({...ironProcOptions,compactSkills:retributionProfile});
const retributionHits=retributionPlan.strikes.filter(s=>s.activeAbility?.id==='V2_CAPSTONE:runic_retribution');
ok(retributionHits.length>0,'three earned marks trigger real Runic Retribution damage');
ok(retributionHits.every(s=>s.resourceAfter===undefined),'counter itself cannot create marks');
equal(retributionPlan.strikes.filter(s=>s.actor==='player').reduce((n,s)=>n+s.damage,0),100000,'counter damage is part of the actual monster HP budget');
const scopedWayfinder:CompactSkillProfileV2={...directProfile,direct:[{...directProfile.direct[0],damage:[{coeff:.7,channel:'physical',critMultiplierBonus:.05}]}]};
assertCompactRuntimeSupportV2(scopedWayfinder,'hunt');
ok(Math.abs(compactStrikeScaleV2(scopedWayfinder.direct[0],undefined,0,1,1.5)*1.5-1.55)<1e-8,'Deadeye scoped bonus applies to critical Perfect Quarry damage');
equal(compactStrikeScaleV2(scopedWayfinder.direct[0],undefined,0),1,'Deadeye bonus cannot change noncritical damage');
const directPlan=regionalHuntPlan(huntOptions);
const directCasts=directPlan.strikes.filter(x=>x.activeAbility);
ok(directCasts.length>1,'selected active skill produces landed damage');
for(let i=1;i<directCasts.length;i++)ok(directCasts[i].atSeconds-directCasts[i-1].atSeconds>=6,'selected skill obeys its authored cooldown');
equal(directPlan.strikes.filter(x=>x.actor==='player').reduce((n,x)=>n+x.damage,0),1000,'selected skill kill remains exact HP damage');
equal(regionalHuntPlan({...huntOptions,compactSkills:JSON.parse(JSON.stringify(directProfile))}),directPlan,'frozen skill snapshot replay is deterministic');
const emptyDirect=regionalHuntPlan({...huntOptions,compactSkills:{...directProfile,direct:[],selectedIds:[]}});
ok(emptyDirect.strikes.every(x=>!x.activeAbility),'empty active slots do not manufacture a cast');
ok(directPlan.cycleSeconds<emptyDirect.cycleSeconds,'selected direct damage changes real encounter cadence');
const boostedDirect=regionalHuntPlan({...huntOptions,treeDamage:projectConfirmedTreeEffectsV2({natureDamageBps:1500}).elementalDamage});
ok(boostedDirect.cycleSeconds<=directPlan.cycleSeconds,'matching selected damage type affects actual kill plan');
// Cast time is real encounter time, not just extra cooldown. Damage and
// modifiers cannot land until completion, and enemy swings continue meanwhile.
const castProfile:CompactSkillProfileV2={...directProfile,direct:[{...directProfile.direct[0],castTimeMs:2000}]};
const castPlan=regionalHuntPlan({...huntOptions,compactSkills:castProfile});
const castHits=castPlan.strikes.filter(x=>x.activeAbility?.id==='TEST_SHOT');
ok(castHits.length>1,'cast-time ability executes more than once');
const firstSwing=directPlan.strikes.find(x=>x.actor==='player')!,firstCompletion=castPlan.strikes.find(x=>x.actor==='player')!;
ok(Math.abs(firstCompletion.atSeconds-firstSwing.atSeconds-2)<1e-6,'first ability resolves after full authored cast time');
ok(castPlan.strikes.some(x=>x.actor==='enemy'&&x.atSeconds<firstCompletion.atSeconds&&x.atSeconds>firstSwing.atSeconds),'enemy can attack during cast');
for(let i=1;i<castHits.length;i++)ok(castHits[i].atSeconds-castHits[i-1].atSeconds>=6-1e-6,'authored cooldown measured from cast start separates completions');
equal(castPlan.strikes.filter(x=>x.actor==='player').reduce((n,x)=>n+x.damage,0),1000,'cast-time damage preserves exact HP accounting');
equal(regionalHuntPlan({...huntOptions,compactSkills:JSON.parse(JSON.stringify(castProfile))}),castPlan,'cast-time profile replay is deterministic');
for(const plan of [directPlan,castPlan,emptyDirect]){
 equal(plan.enemyAttackCount,plan.strikes.filter(x=>x.actor==='enemy').length,'scheduled incoming count matches emitted swings');
 ok(plan.strikes.every((x,i)=>i===0||x.atSeconds>=plan.strikes[i-1].atSeconds),'shared planner events are chronological');
 ok(plan.strikes.filter(x=>x.actor==='enemy').every(x=>x.atSeconds<plan.cycleSeconds),'no incoming swing at or after lethal damage');
}
console.log('PASS compact selected direct strikes, chronological enemy swings, authored hunt cast times, cooldown and deterministic replay');

const supportProfile:CompactSkillProfileV2={version:COMPACT_SKILL_VERSION_V2,classId:'WAYFINDER',selectedIds:['TEST_SHIELD_HEAL'],direct:[],support:[{id:'TEST_SHIELD_HEAL',name:'Selected Guard',cooldownMs:6000,priority:10,condition:'below50',effects:[{kind:'shield',coeff:2},{kind:'heal',coeff:1}]}],unresolved:[]};
const supportInput={atMs:1000,hp:80,maxHp:200,incoming:30,baseHealing:0,healingBase:10,healingMultiplier:1,shieldBase:8,shieldMultiplier:1};
const supportCast=resolveCompactSupportV2(supportProfile,{},supportInput)!;
equal(supportCast.blocked,16,'shield prevents actual incoming HP damage');
equal(supportCast.damage,14,'incoming damage reduced once');
equal(supportCast.healing,10,'direct heal restores only available HP');
equal(resolveCompactSupportV2(supportProfile,{}, {...supportInput,incoming:0}),undefined,'no support proc from zero damage');
equal(resolveCompactSupportV2(supportProfile,{}, {...supportInput,hp:200,incoming:10}),undefined,'threshold conditions respected');
equal(resolveCompactSupportV2(supportProfile,{}, {...supportInput,hp:5,incoming:50})!.healing,0,'heal cannot revive a lethal strike');
const supportSaved=JSON.parse(JSON.stringify({[supportCast.skill.id]:supportCast.readyAtMs}));
const supportReload=compactSupportCooldownsV2(supportProfile,supportSaved,2000);
equal(resolveCompactSupportV2(supportProfile,supportReload,{...supportInput,atMs:2000}),undefined,'partial claim cannot refresh the selected support cooldown');
equal(resolveCompactSupportV2(supportProfile,supportReload,{...supportInput,atMs:7000})!.blocked,16,'support cooldown reopens at exact boundary');
ok(resolveCompactSupportV2(supportProfile,{}, {...supportInput,shieldMultiplier:1.5})!.blocked>supportCast.blocked,'Ability Power improves actual shield prevention');
ok(resolveCompactSupportV2(supportProfile,{}, {...supportInput,healingMultiplier:1.5})!.healing>supportCast.healing,'Ability Power improves actual healing');
console.log('PASS selected support damage prevention, actual restoration, thresholds and persisted cooldowns');

const dotProfile:CompactSkillProfileV2={...directProfile,direct:[{...directProfile.direct[0],damage:[],dots:[{coeff:.7,channel:'nature',durationMs:4000,tickMs:1000}]}]};
const dotPlan=regionalHuntPlan({...huntOptions,monsterHp:100,compactSkills:dotProfile});
const dotTicks=dotPlan.strikes.filter(x=>x.activeAbility?.id==='TEST_SHOT');
ok(dotTicks.length>0,'DoT applies actual timed damage');
equal(dotPlan.strikes.filter(x=>x.actor==='player').reduce((n,x)=>n+x.damage,0),100,'DoT kill cannot over-award enemy HP');
const queue:CompactPeriodicV2[]=[];
compactApplyPeriodicV2(queue,compactDotEntriesV2(dotProfile.direct[0],1000,30,undefined));
equal(compactPopTickV2(queue,1999),undefined,'no early DoT tick');
const firstDotTick=compactPopTickV2(queue,2000);
ok(firstDotTick!==undefined&&Math.abs(firstDotTick.amount-30)<1e-10,'first DoT tick uses authored coefficient');
compactApplyPeriodicV2(queue,compactDotEntriesV2(dotProfile.direct[0],2500,30,undefined));
equal(queue.length,1,'recast refreshes rather than duplicates DoT');
equal(compactPopTickV2(queue,3000),undefined,'recast replaces pending tick schedule');
const timedProfile:CompactSkillProfileV2={...supportProfile,timedSupport:true,support:[{...supportProfile.support![0],effects:[{kind:'shield',coeff:4},{kind:'hot',coeff:1,durationMs:3000,tickMs:1000}]}]};
const timedCast=resolveCompactSupportV2(timedProfile,{}, {...supportInput,incoming:10})!;
const timed=compactTimedSupportStateV2(timedProfile,undefined,1000);
compactStoreSupportV2(timed,timedCast,200);
equal(timed.shields[0].remaining,22,'unused shield capacity survives the first hit');
const restoredTimed=compactTimedSupportStateV2(timedProfile,JSON.parse(JSON.stringify(timed)),1500);
equal(compactAbsorbShieldsV2(restoredTimed,15,200).damage,0,'remaining shield prevents a subsequent hit after reload');
equal(restoredTimed.shields[0].remaining,7,'only actual absorption consumes the pool');
equal(compactPopTickV2(restoredTimed.hots,1999),undefined,'HoT cannot heal before first tick');
equal(compactPopTickV2(restoredTimed.hots,2000)?.amount,10,'HoT has actual scheduled restorative output');
equal(compactPopTickV2(restoredTimed.hots,2000),undefined,'same elapsed tick cannot be consumed twice');
console.log('PASS timed skill refresh, exact enemy HP, persisted shield absorption and periodic recovery');
// Rupture consumes only a live owned DoT. Its authored coefficient, not
// already amplified periodic damage, determines the extra original strike.
const ruptureSkill:CompactSkillV2={...directProfile.direct[0],id:'HX_RUPTURE_TEST',name:'Rupture',priority:10,cooldownMs:4000,consumeOwnedDotFraction:.35};
const longDot:CompactSkillV2={...dotProfile.direct[0],id:'HX_DOT_TEST',name:'Long Thread',priority:20,cooldownMs:60000,dots:[{coeff:.2,channel:'shadow',durationMs:12000,tickMs:2000}]};
const ruptureQueue:CompactPeriodicV2[]=[];
compactApplyPeriodicV2(ruptureQueue,compactDotEntriesV2(longDot,1000,100,undefined,5,false,true));
compactPopTickV2(ruptureQueue,3000);
const ordinaryRupture=compactConsumeOwnedDotV2(ruptureQueue,3500,ruptureSkill)!;
equal(ordinaryRupture.ticks,5,'remaining original ticks only');
ok(Math.abs(ordinaryRupture.coefficient-.35)<1e-10,'no repeated periodic modifier or already elapsed tick');
equal(ruptureQueue.length,0,'consumed DoT cannot tick again');
equal(compactConsumeOwnedDotV2(ruptureQueue,3500,ruptureSkill),undefined,'no repeat consumption');
const capQueue=compactDotEntriesV2({...longDot,dots:[{...longDot.dots![0],coeff:1}]},1000,30,undefined,1,false,true);
equal(compactConsumeOwnedDotV2(capQueue.map(e=>({...e})),1500,ruptureSkill)?.coefficient,.65,'ordinary damage cap');
equal(compactConsumeOwnedDotV2(capQueue.map(e=>({...e})),1500,ruptureSkill,true)?.coefficient,.35,'boss damage cap');
equal(compactConsumeOwnedDotV2(capQueue.map(e=>({...e})),13000,ruptureSkill),undefined,'expired effect cannot be consumed');
equal(compactConsumeOwnedDotV2(capQueue.map(e=>({...e})),3000,ruptureSkill),undefined,'a due tick must settle before consumption');
equal(compactConsumeOwnedDotV2(compactDotEntriesV2(longDot,1000,30,undefined),1500,ruptureSkill),undefined,'old or nonowned queue entry lacks authored receipt');
ok(Math.abs(compactRuptureDamageV2(70,.35,'shadow',undefined)-35)<1e-10,'conversion uses compact basic coefficient units');
const ruptureProfile:CompactSkillProfileV2={...directProfile,classId:'HEXWEAVER',resource:'threads',offenseCapstoneTimeline:true,direct:[longDot,ruptureSkill],selectedIds:[longDot.id,ruptureSkill.id]};
assertCompactRuntimeSupportV2(ruptureProfile,'hunt');
const ruptureOptions={...huntOptions,monsterHp:6000,hitChance:.99,compactSkills:ruptureProfile};
const rupturePlan=regionalHuntPlan(ruptureOptions);
const ruptureHit=rupturePlan.strikes.find(s=>s.rupture);
ok(!!ruptureHit&&ruptureHit.damage>0&&ruptureHit.activeAbility?.id===ruptureSkill.id,'actual original strike consumes DoT');
ok(!rupturePlan.strikes.some(s=>s.atSeconds>ruptureHit!.atSeconds&&s.atSeconds<ruptureHit!.atSeconds+20&&s.activeAbility?.id===longDot.id),'consumed DoT no longer ticks');
const baselineRupture=regionalHuntPlan({...ruptureOptions,compactSkills:{...ruptureProfile,direct:[longDot,{...ruptureSkill,consumeOwnedDotFraction:undefined}]}});
const sameCast=baselineRupture.strikes.find(s=>s.atSeconds===ruptureHit!.atSeconds&&s.activeAbility?.id===ruptureSkill.id);
ok(!!sameCast&&ruptureHit!.damage>sameCast.damage,'converted remainder increases original hit');
equal(regionalHuntPlan({...ruptureOptions,compactSkills:JSON.parse(JSON.stringify(ruptureProfile))}),rupturePlan,'Rupture replay stable');
for(let seed=0;seed<8;seed++){
 const misses=regionalHuntPlan({...ruptureOptions,seed:'rupture-miss-'+seed,hitChance:.55});
 ok(!misses.strikes.some(s=>s.missed&&s.rupture),'missed cast cannot consume status');
}
console.log('PASS actual Rupture consumption, remaining ticks, boss/ordinary caps, no miss consumption and replay');

const modSkill:CompactSkillV2={...directProfile.direct[0],modifiers:[{subject:'enemy',tag:'damage_done',value:-.1,durationMs:5000},{subject:'enemy',tag:'damage_taken',value:.2,durationMs:5000}]};
const activeModifiers:CompactActiveModifierV2[]=[];
compactApplyModifiersV2(activeModifiers,modSkill,1000,false);
equal(activeModifiers.length,0,'a missed cast does not debuff an enemy');
compactApplyModifiersV2(activeModifiers,modSkill,1000,true);
equal(compactDamageModifierV2(activeModifiers,1500,'outgoing'),1.2,'target vulnerability modifies actual outgoing damage');
equal(compactDamageModifierV2(activeModifiers,1500,'incoming'),.9,'enemy weakening reduces actual incoming damage');
compactApplyModifiersV2(activeModifiers,modSkill,2000,true);
equal(activeModifiers.length,2,'recast refreshes rather than stacking the same modifier');
equal(compactDamageModifierV2(activeModifiers,7000,'outgoing'),1,'modifier expires exactly on schedule');
const modPlan=regionalHuntPlan({...huntOptions,compactSkills:{...directProfile,direct:[modSkill]}});
ok(modPlan.cycleSeconds<=directPlan.cycleSeconds,'vulnerability improves real hunt cadence');
ok(modPlan.strikes.some(x=>x.actor==='enemy'&&x.incomingScale===.9),'weakening changes an actual monster swing');
ok(compactInterruptWindowV2({interruptible:true,telegraphMs:900},5000,4500),'real casting window is interruptible');
equal(compactInterruptWindowV2({telegraphMs:900},5000,4500),false,'unmarked cast is immune');
equal(compactInterruptWindowV2({interruptible:true,telegraphMs:900},5000,5000),false,'interrupt cannot cancel a completed cast');
const criticalMark:CompactSkillV2={...directProfile.direct[0],modifiers:[{subject:'enemy',tag:'crit_taken',value:.03,durationMs:6000},{subject:'self',tag:'crit',value:.04,durationMs:3000}]};
const critMods:CompactActiveModifierV2[]=[];
compactApplyModifiersV2(critMods,criticalMark,1000,false);
ok(Math.abs(compactCriticalBonusV2(critMods,1500,'outgoing')-.04)<1e-10,'self buff applies on cast, missed enemy mark does not');
compactApplyModifiersV2(critMods,criticalMark,2000,true);
ok(Math.abs(compactCriticalBonusV2(critMods,2500,'outgoing')-.07)<1e-10,'critical vulnerability adds chance not damage');
equal(compactCriticalBonusV2(critMods,2500,'incoming'),0,'enemy mark does not increase enemy critical chance');
equal(compactDamageModifierV2(critMods,2500,'outgoing'),1,'critical chance is not counted as damage');
equal(compactCriticalBonusV2(critMods,8000,'outgoing'),0,'critical modifiers expire on their own clocks');
rejectsCompact({...directProfile,direct:[{...directProfile.direct[0],modifiers:[{subject:'self',tag:'crit_taken',value:-.05,durationMs:4000}]}]},'hunt','incoming_critical_timeline');
const critPlan=regionalHuntPlan({...huntOptions,monsterHp:100000,critChance:0,compactSkills:{...directProfile,direct:[{...criticalMark,modifiers:[{subject:'self',tag:'crit',value:.5,durationMs:60000}]}]}});
ok(critPlan.strikes.some(x=>x.actor==='player'&&x.critical),'authored critical modifier changes actual strike rolls');
console.log('PASS compact modifier refresh and expiration, critical chance, hunt damage lanes and explicit interrupt windows');
// Conditional damage: true authored enemy debuffs, never a self buff,
// expired mark, unlanded application or bare critical vulnerability.
const conditionalMods:CompactActiveModifierV2[]=[];
const markCast:CompactSkillV2={...directProfile.direct[0],id:'MARK_FIXTURE',priority:20,cooldownMs:60000,modifiers:[{subject:'enemy',tag:'damage_taken',value:.04,durationMs:6000,authoredDebuff:true}]};
compactApplyModifiersV2(conditionalMods,markCast,1000,false);
equal(compactTargetConditionsV2(conditionalMods,1000),{marked:false,debuffed:false},'missed mark does not activate conditional damage');
compactApplyModifiersV2(conditionalMods,{...markCast,modifiers:[{subject:'enemy',tag:'crit_taken',value:.03,durationMs:6000,authoredDebuff:true}]},1000,true);
equal(compactTargetConditionsV2(conditionalMods,1000),{marked:false,debuffed:true},'critical vulnerability is a debuff but not a mark');
compactApplyModifiersV2(conditionalMods,markCast,2000,true);
equal(compactTargetConditionsV2(conditionalMods,1999),{marked:false,debuffed:false},'no retroactive mark');
equal(compactTargetConditionsV2(conditionalMods,2000),{marked:true,debuffed:true},'live authored mark');
equal(compactTargetConditionsV2(conditionalMods,8000),{marked:false,debuffed:false},'half-open expiration');
for(const rank of [1,2,3]){
 const markedShot:CompactSkillV2={...directProfile.direct[0],damage:[{...directProfile.direct[0].damage[0],criticalDamageBonusVsMarked:.04*rank,criticalHitBonusVsMarked:.02*rank}]};
 const active={marked:true,debuffed:true},inactive={marked:false,debuffed:false};
 const plain=compactStrikeScaleV2(directProfile.direct[0],undefined,0,1,1.5);
 const boosted=compactStrikeScaleV2(markedShot,undefined,0,1,1.5,0,false,active);
 ok(Math.abs(boosted-plain*(1.5+.04*rank)/1.5*(1+.02*rank))<1e-10,'both marked critical bonuses use authored units');
 equal(compactStrikeScaleV2(markedShot,undefined,0,1,1.5,0,false,inactive),plain,'unmarked critical unchanged');
 equal(compactStrikeScaleV2(markedShot,undefined,0,1,undefined,0,false,active),plain,'marked noncritical unchanged');
 const profile:CompactSkillProfileV2={...directProfile,direct:[markCast,markedShot],selectedIds:[markCast.id,markedShot.id]};
 for(const lane of ['hunt','story'] as const)assertCompactRuntimeSupportV2(profile,lane);
 const options={...huntOptions,monsterHp:10000,critChance:.65};
 const base=regionalHuntPlan({...options,compactSkills:{...profile,direct:[markCast,directProfile.direct[0]]}});
 const result=regionalHuntPlan({...options,compactSkills:profile});
 const marks=base.strikes.filter(s=>s.activeAbility?.id===markCast.id&&s.damage>0);
 const firstCritical=base.strikes.find(s=>s.activeAbility?.id===markedShot.id&&s.critical&&marks.some(m=>s.atSeconds>m.atSeconds&&s.atSeconds<m.atSeconds+6));
 ok(!!firstCritical,'fixture includes an actual marked critical');
 const matched=result.strikes.find(s=>s.activeAbility?.id===markedShot.id&&s.atSeconds===firstCritical!.atSeconds);
 ok(!!matched&&matched.damage>firstCritical!.damage,'actual marked critical is increased');
 equal(regionalHuntPlan({...options,compactSkills:JSON.parse(JSON.stringify(profile))}),result,'marked damage replay stable');
 const hexShot:CompactSkillV2={...directProfile.direct[0],damage:[{...directProfile.direct[0].damage[0],bonusVsDebuffed:.03*rank}]};
 const hex={...profile,classId:'HEXWEAVER' as const,direct:[markCast,hexShot]};
 for(const lane of ['hunt','story'] as const)assertCompactRuntimeSupportV2(hex,lane);
 const hexBase=compactStrikeScaleV2(directProfile.direct[0],undefined,0);
 ok(Math.abs(compactStrikeScaleV2(hexShot,undefined,0,1,undefined,0,false,active)-hexBase*(1+.03*rank))<1e-10,'Unravel rank multiplier');
 equal(compactStrikeScaleV2(hexShot,undefined,0,1,undefined,0,false,inactive),hexBase,'no debuff no bonus');
}
console.log('PASS conditional marked critical and debuffed direct damage, ranks and expiration');
for(const rank of [1,2,3]){
 const profile:CompactSkillProfileV2={...directProfile,offenseCapstoneTimeline:true,resource:'focus',direct:[markCast,directProfile.direct[0]],selectedIds:[markCast.id,directProfile.direct[0].id],passiveRanks:{'v2:passive:wayfinder:trail_sense':rank}};
 for(const lane of ['hunt','story'] as const)assertCompactRuntimeSupportV2(profile,lane);
 equal(compactWayfinderIncomingV2(profile,conditionalMods,2000),1-.02*rank,'Trail Sense protects while owned mark is active');
 equal(compactWayfinderIncomingV2(profile,conditionalMods,8000),1,'expired mark no longer protects');
 const opt={...huntOptions,monsterHp:10000};
 const plain=regionalHuntPlan({...opt,compactSkills:{...profile,passiveRanks:{}}});
 const defended=regionalHuntPlan({...opt,compactSkills:profile});
 const incoming=plain.strikes.filter(s=>s.actor==='enemy');
 const protectedHits=defended.strikes.filter(s=>s.actor==='enemy');
 const marks=plain.strikes.filter(s=>s.activeAbility?.id===markCast.id&&s.damage>0);
 let affected=0;
 for(let i=0;i<incoming.length;i++){
  const a=incoming[i],b=protectedHits[i];
  equal(b.atSeconds,a.atSeconds,'defense talent does not change enemy timeline');
  const marked=marks.some(m=>m.atSeconds<a.atSeconds&&a.atSeconds<m.atSeconds+6);
  if(marked){ok(Math.abs((b.incomingScale??1)-(a.incomingScale??1)*(1-.02*rank))<1e-10,'actual incoming strike is reduced');affected++;}
  else equal(b.incomingScale??1,a.incomingScale??1,'unmarked incoming strike unchanged');
 }
 ok(affected>0,'fixture exercises protected strikes');
 equal(regionalHuntPlan({...opt,compactSkills:JSON.parse(JSON.stringify(profile))}),defended,'Trail Sense replay stable');
}
console.log('PASS Trail Sense actual incoming strike timeline, all ranks and expiry');
for(const rank of [1,2,3]){
 const profile:CompactSkillProfileV2={...directProfile,classId:'DREADGUARD',resource:'dread',dreadStoryTimeline:true,passiveRanks:Object.fromEntries(['pain_dividend','scar_pact','oppressive_gaze','unbroken_will'].map(n=>['v2:passive:dreadguard:'+n,rank])),capstoneId:'v2:capstone:dreadguard:dread_dominion'};
 assertCompactRuntimeSupportV2(profile,'story');
 rejectsCompact(profile,'hunt','capstone');
 const state=compactResourceStateV2(profile)!,mods:CompactActiveModifierV2[]=[];
 const hp={hp:500,maxHp:1000};
 equal(compactDreadIncomingV2(state,200,400,1000),200,'Scar Pact strict 40 percent threshold');
 equal(compactDreadIncomingV2(state,200,399,1000),200-20*rank,'Scar Pact rank flat reduction');
 equal(compactDreadIncomingV2(state,1,399,1000),0,'Scar Pact cannot turn damage into healing');
 state.stacks=4;
 ok(Math.abs(compactDreadIncomingV2(state,200,500,1000)-200*(1-.02*rank))<1e-10,'Oppressive Gaze uses pre-hit Dread');
 compactDreadProcV2(state,mods,1000,'damage_taken',{...hp,amount:119});
 equal(compactDamageModifierV2(mods,1000,'outgoing'),1,'light hit cannot activate Pain Dividend');
 compactDreadProcV2(state,mods,2000,'damage_taken',{...hp,amount:120});
 ok(Math.abs(compactDamageModifierV2(mods,2000,'outgoing')-(1+.02*rank))<1e-10,'heavy damage activates five-second buff');
 compactDreadProcV2(state,mods,6999,'damage_taken',{...hp,amount:200});
 equal(compactDamageModifierV2(mods,7000,'outgoing'),1,'Pain Dividend cannot refresh during internal cooldown');
 compactDreadProcV2(state,mods,8000,'interrupt',hp);
 ok(Math.abs(compactDamageModifierV2(mods,8000,'incoming')-(1-.02*rank))<1e-10,'Unbroken Will requires real interrupt');
 state.stacks=5;
 compactDreadProcV2(state,mods,14000,'gain',hp);
 ok(Math.abs(compactDamageModifierV2(mods,14000,'incoming')-.93)<1e-10,'Dread Dominion five-stack enemy debuff');
 equal(compactDamageModifierV2(mods,20000,'incoming'),1,'Dread Dominion expires');
 const oath=compactResourceStateV2({...profile,capstoneId:'v2:capstone:dreadguard:blood_oath'})!;
 equal(compactDreadProcV2(oath,[],1000,'spend',{...hp,spent:2}),0,'Blood Oath minimum actual spend');
 equal(compactDreadProcV2(oath,[],2000,'spend',{...hp,spent:3}),25,'Blood Oath heals five percent missing HP');
 equal(compactDreadProcV2(oath,[],16999,'spend',{...hp,spent:5}),0,'Blood Oath cooldown');
 equal(compactDreadProcV2(oath,[],17000,'spend',{...hp,spent:3}),25,'Blood Oath exact cooldown boundary');
 equal(compactDreadProcV2(oath,[],32000,'spend',{...hp,hp:0,spent:5}),0,'Blood Oath cannot revive');
}
console.log('PASS Dreadguard story-only conditional HP, actual resource, buff and capstone boundaries');
for(const rank of [1,2,3]){
 const profile:CompactSkillProfileV2={...directProfile,classId:'DREADGUARD',resource:'dread',dreadStoryTimeline:true,passiveRanks:{'v2:passive:dreadguard:predator':rank,'v2:passive:dreadguard:dark_presence':rank}};
 const state=compactResourceStateV2(profile)!;
 assertCompactRuntimeSupportV2(profile,'story');
 equal(compactDreadOutgoingV2(state),1,'Predator starts without target threat');
 compactDreadRecordThreatV2(state,0);equal(compactDreadOutgoingV2(state),1,'zero damage creates no positive threat');
 compactDreadRecordThreatV2(state,1);
 equal(compactDreadOutgoingV2(state),1+.03*rank,'Predator applies only after positive threat');
 const reset=compactResourceStateV2(profile)!;equal(compactDreadOutgoingV2(reset),1,'new encounter has empty threat');
}
console.log('PASS Predator requires positive target threat, not merely an equipped talent');
for(const rank of [1,2,3]){
 const secondProfile:CompactSkillProfileV2={...directProfile,offenseCapstoneTimeline:true,resource:'focus',passiveRanks:{'v2:passive:wayfinder:second_wind':rank}};
 const calmProfile:CompactSkillProfileV2={...directProfile,classId:'HEXWEAVER',offenseCapstoneTimeline:true,resource:'threads',passiveRanks:{'v2:passive:hexweaver:calm_mind':rank}};
 for(const p of [secondProfile,calmProfile]){assertCompactRuntimeSupportV2(p,'story');rejectsCompact(p,'hunt','reactive_or_conditional_passive');}
 const second=compactResourceStateV2(secondProfile)!;
 const crossing={beforeHp:350,hp:349,maxHp:1000,amount:1};
 equal(compactStoryDamageTakenProcV2(second,1000,{...crossing,hp:350}),0,'35 percent is not below threshold');
 equal(compactStoryDamageTakenProcV2(second,1000,{...crossing,beforeHp:349,hp:348}),0,'already low HP is not a new threshold crossing');
 equal(compactStoryDamageTakenProcV2(second,2000,crossing),20*rank,'Second Wind rank recovery on crossing');
 equal(compactStoryDamageTakenProcV2(second,31999,crossing),0,'Second Wind 30 second cooldown');
 equal(compactStoryDamageTakenProcV2(second,32000,crossing),20*rank,'Second Wind exact cooldown boundary');
 equal(compactStoryDamageTakenProcV2(second,62000,{...crossing,hp:0,amount:350}),0,'Second Wind cannot revive');
 const calm=compactResourceStateV2(calmProfile)!;
 const heavy={beforeHp:900,hp:780,maxHp:1000,amount:120};
 equal(compactStoryDamageTakenProcV2(calm,1000,{...heavy,amount:119}),0,'light damage produces no recovery');
 equal(calm.pendingDamageBonus,0,'light damage cannot prime Calm Mind');
 equal(compactStoryDamageTakenProcV2(calm,2000,heavy),0,'Calm Mind primes damage, not healing');
 equal(calm.pendingDamageBonus,.02*rank,'Calm Mind rank-scaled queued damage');
 equal(compactConsumeOffenseCapstoneV2(calm,undefined).damageScale,1,'basic strikes do not consume Calm Mind');
 ok(Math.abs(compactConsumeOffenseCapstoneV2(calm,directProfile.direct[0]).damageScale-(1+.02*rank))<1e-10,'next selected damaging cast consumes Calm Mind');
 equal(compactConsumeOffenseCapstoneV2(calm,directProfile.direct[0]).damageScale,1,'queued bonus consumed once');
 compactStoryDamageTakenProcV2(calm,21999,heavy);equal(calm.pendingDamageBonus,0,'Calm Mind cooldown');
 calm.pendingDamageBonus=.25;
 compactStoryDamageTakenProcV2(calm,22000,heavy);equal(calm.pendingDamageBonus,.25,'Calm Mind does not stack on stronger queued Void Surge');
}
console.log('PASS Second Wind threshold recovery and Calm Mind queued damage on chronological story ledger');

const focusProfile:CompactSkillProfileV2={...directProfile,resource:'focus',direct:[{...directProfile.direct[0],resourceSpend:{spend:'all',bonusPerStack:.055}}]};
const focus=compactResourceStateV2(focusProfile)!;
equal(focus.stacks,0,'new encounter starts with empty resource');
equal(compactGainResourceV2(focus,'damage_taken',1000,'BOSS_STRIKE'),undefined,'wrong trigger does not grant Focus');
for(const source of ['GEM_TEST','COMPANION_TEST','V2_PASSIVE_TEST','V2_CAPSTONE_TEST','V2_TOTEM_TEST','V2_COUNTER_TEST'])equal(compactGainResourceV2(focus,'direct_hit',1000,source),undefined,'synthetic source must not generate class resource');
equal(compactGainResourceV2(focus,'direct_hit',1000,'TEST_SHOT')?.after,1,'real direct hit earns Focus');
equal(compactGainResourceV2(focus,'direct_hit',1000,'TEST_SHOT'),undefined,'same source and tick are deduplicated');
for(let t=2000;t<=6000;t+=1000)compactGainResourceV2(focus,'direct_hit',t,'BASIC');
equal(focus.stacks,3,'Focus obeys the canonical cap');
const spendFocus=compactSpendResourceV2(focus,focusProfile.direct[0].resourceSpend);
equal(spendFocus.spent,3,'all spender consumes only held stacks');
ok(Math.abs(spendFocus.scale-1.165)<1e-10,'canonical stack coefficient bonus is applied');
equal(focus.stacks,0,'spend cannot produce negative stacks');
equal(compactSpendResourceV2(focus,focusProfile.direct[0].resourceSpend).scale,1,'no stacks means no resource bonus');
// All ranks boost the fifth direct landed hit itself, not the following
// one. Compare the actual hunt planner against a deterministic matched rotation.
for(const rank of [1,2,3]){
 const relentless={...directProfile,resource:'focus' as const,passiveRanks:{'v2:passive:wayfinder:relentless_arrows':rank}};
 const counter=compactResourceStateV2(relentless)!;
 for(let hit=1;hit<=15;hit++){
  const scale=hit%5===0?1+.06*rank:1;
  equal(compactWayfinderOutgoingV2(counter),scale,'fifth hit multiplier');
  equal(compactWayfinderOutgoingV2(counter),scale,'preview or miss never advances the counter');
  compactGainResourceV2(counter,'periodic_hit',hit*1000,'DOT');
  equal(compactWayfinderOutgoingV2(counter),scale,'DoT does not spend the direct hit bonus');
  compactWayfinderRecordHitV2(counter);
  equal(compactConsumePendingSkillBonusV2(counter,'damage'),1,'no extra delayed damage bonus');
 }
 compactResetResourceV2(counter);
 equal(compactWayfinderOutgoingV2(counter),1,'new enemy resets direct hit count');
 const options={...huntOptions,monsterHp:6000,hitChance:.72,critChance:0};
 const plain=regionalHuntPlan({...options,compactSkills:{...relentless,passiveRanks:{}}});
 const talented=regionalHuntPlan({...options,compactSkills:relentless});
 const landed=(plan:typeof plain)=>plan.strikes.filter(x=>x.actor==='player'&&x.damage>0);
 const a=landed(plain),b=landed(talented);
 ok(Math.min(a.length,b.length)>=15,'enough direct strikes for three proc cycles');
 for(let i=0;i<15;i++){
  equal(a[i].atSeconds,b[i].atSeconds,'matched cadence');
  if((i+1)%5===0)ok(b[i].damage>a[i].damage,'fifth landed strike is boosted');
  else equal(b[i].damage,a[i].damage,'other direct strikes unchanged');
 }
 equal(regionalHuntPlan({...options,compactSkills:JSON.parse(JSON.stringify(relentless))}),talented,'frozen talent replay deterministic');
}
console.log('PASS Relentless Arrows all ranks: fifth landed hit, no sixth-hit queue, no periodic advance, encounter reset and replay');
// Offensive capstones use the same event thresholds as the full server
// runtime. Opt-in is part of the frozen profile, not a mutable rollout flag.
const aimProfile:CompactSkillProfileV2={...focusProfile,offenseCapstoneTimeline:true,capstoneId:'v2:capstone:wayfinder:perfect_aim'};
const aim=compactResourceStateV2(aimProfile)!;
for(const lane of ['hunt','story'] as const)assertCompactRuntimeSupportV2(aimProfile,lane);
compactTriggerSkillProcV2(aim,'spend',1000,{spent:1});
compactTriggerSkillProcV2(aim,'spend',2000,{spent:2});
equal(aim.pendingCritMultiplierBonus,0,'Perfect Aim does not aggregate smaller spends');
compactTriggerSkillProcV2(aim,'spend',3000,{spent:3});
equal(aim.pendingCritMultiplierBonus,.25,'three Focus spent at once primes Perfect Aim');
equal(compactConsumeOffenseCapstoneV2(aim,undefined),{damageScale:1,critBonus:0},'basic attacks cannot consume the next ability bonus');
equal(compactConsumeOffenseCapstoneV2(aim,{...directProfile.direct[0],damage:[],dots:[{coeff:.7,channel:'nature',durationMs:4000,tickMs:1000}]}),{damageScale:1,critBonus:0},'periodic-only cast cannot consume queued direct damage bonus');
equal(compactConsumeOffenseCapstoneV2(aim,directProfile.direct[0]),{damageScale:1,critBonus:.25},'selected cast consumes even before accuracy roll');
equal(compactConsumeOffenseCapstoneV2(aim,directProfile.direct[0]),{damageScale:1,critBonus:0},'queued crit bonus is one-shot');
compactTriggerSkillProcV2(aim,'spend',14999,{spent:3});equal(aim.pendingCritMultiplierBonus,0,'12-second cooldown');
compactTriggerSkillProcV2(aim,'spend',15000,{spent:3});equal(aim.pendingCritMultiplierBonus,.25,'cooldown exact boundary');
ok(Math.abs(compactStrikeScaleV2(directProfile.direct[0],undefined,0,1,1.5,.25)-2*1.75/1.5)<1e-10,'Perfect Aim adds .25 critical multiplier, not 25 percent multiplicative');
const trailProfile:CompactSkillProfileV2={...focusProfile,offenseCapstoneTimeline:true,capstoneId:'v2:capstone:wayfinder:unbroken_trail'};
const trail=compactResourceStateV2(trailProfile)!,trailMods:CompactActiveModifierV2[]=[];
for(let i=1;i<=4;i++)compactTriggerSkillProcV2(trail,'hit',i*1000,{modifiers:trailMods});
equal(compactHasteScaleV2(trailMods,4000),1,'first four landed hits never trigger Unbroken Trail');
compactTriggerSkillProcV2(trail,'hit',5000,{modifiers:trailMods});
equal(compactHasteScaleV2(trailMods,5000),1.06,'fifth hit grants 6 percent haste');
equal(compactHasteScaleV2(trailMods,10999),1.06,'haste active immediately before expiry');
equal(compactHasteScaleV2(trailMods,11000),1,'haste expires at six seconds');
for(let i=6;i<=10;i++)compactTriggerSkillProcV2(trail,'hit',i*1000,{modifiers:trailMods});
equal(compactHasteScaleV2(trailMods,15999),1.06,'tenth hit refreshes duration without stacking');
equal(compactHasteScaleV2(trailMods,16000),1,'refreshed haste expires');
const oldTrail={...trailProfile,offenseCapstoneTimeline:undefined};
const oldTrailPlan=regionalHuntPlan({...huntOptions,monsterHp:6000,compactSkills:oldTrail});
const plainTrailPlan=regionalHuntPlan({...huntOptions,monsterHp:6000,compactSkills:{...oldTrail,capstoneId:undefined}});
equal(oldTrailPlan,plainTrailPlan,'existing snapshots keep the historical no-op haste behavior until next hunt');
const newTrailPlan=regionalHuntPlan({...huntOptions,monsterHp:6000,compactSkills:trailProfile});
const oldTrailHits=oldTrailPlan.strikes.filter(x=>x.actor==='player'&&x.damage>0),newTrailHits=newTrailPlan.strikes.filter(x=>x.actor==='player'&&x.damage>0);
for(let i=0;i<5;i++)equal(newTrailHits[i].atSeconds,oldTrailHits[i].atSeconds,'pre-proc hit times unchanged');
ok(newTrailHits[5].atSeconds<oldTrailHits[5].atSeconds,'real sixth landed hit follows the fifth-hit haste proc');
equal(regionalHuntPlan({...huntOptions,monsterHp:6000,compactSkills:JSON.parse(JSON.stringify(trailProfile))}),newTrailPlan,'new capstone frozen replay deterministic');
const voidProfile:CompactSkillProfileV2={...directProfile,classId:'HEXWEAVER',resource:'threads',offenseCapstoneTimeline:true,capstoneId:'v2:capstone:hexweaver:void_surge'};
// Hexweaver: match canonical spend scaling and the real temporary Haste clock.
const hexSpendSkill:CompactSkillV2={...directProfile.direct[0],id:'HX_SPEND_TEST',cooldownMs:12000,resourceSpend:{spend:'all',bonusPerStack:.055}};
const hexThreadProfile:CompactSkillProfileV2={...voidProfile,capstoneId:undefined,direct:[longDot,hexSpendSkill],selectedIds:[longDot.id,hexSpendSkill.id]};
for(const rank of [1,2,3]){
 const thread={...hexThreadProfile,passiveRanks:{'v2:passive:hexweaver:thread_focus':rank}};
 const memory={...hexThreadProfile,passiveRanks:{'v2:passive:hexweaver:void_memory':rank}};
 for(const lane of ['hunt','story'] as const){assertCompactRuntimeSupportV2(thread,lane);assertCompactRuntimeSupportV2(memory,lane);}
 const state=compactResourceStateV2(thread)!;
 equal(compactSpendResourceV2(state,hexSpendSkill.resourceSpend).scale,1,'Thread Focus requires actual Threads spent');
 for(let i=1;i<=5;i++)compactGainResourceV2(state,'periodic_hit',i*1000,'HEX_DOT');
 const spent=compactSpendResourceV2(state,hexSpendSkill.resourceSpend);
 equal(spent.spent,5,'five Threads consumed');
 ok(Math.abs(spent.scale-1.275*(1+.04*rank))<1e-10,'Thread Focus matches canonical multiplier at each rank');
 equal(state.stacks,0,'Thread Focus cannot duplicate resource');
 const mem=compactResourceStateV2(memory)!,mods:CompactActiveModifierV2[]=[];
 compactTriggerSkillProcV2(mem,'spend',1000,{spent:2,modifiers:mods});
 equal(compactHasteScaleV2(mods,1000),1,'two Threads cannot trigger Void Memory');
 compactTriggerSkillProcV2(mem,'spend',2000,{spent:3,modifiers:mods});
 ok(Math.abs(compactHasteScaleV2(mods,2000)-(1+.02*rank))<1e-10,'three Threads trigger rank-scaled Haste');
 compactTriggerSkillProcV2(mem,'spend',6999,{spent:5,modifiers:mods});
 equal(compactHasteScaleV2(mods,7000),1,'internal cooldown prevents premature refresh');
 compactTriggerSkillProcV2(mem,'spend',7000,{spent:3,modifiers:mods});
 ok(Math.abs(compactHasteScaleV2(mods,7000)-(1+.02*rank))<1e-10,'exact cooldown boundary can refresh');
 equal(compactHasteScaleV2(mods,12000),1,'Void Memory expires at five seconds');
 const options={...huntOptions,monsterHp:20000};
 const plain=regionalHuntPlan({...options,compactSkills:hexThreadProfile});
 const boosted=regionalHuntPlan({...options,compactSkills:thread});
 const original=plain.strikes.find(s=>s.activeAbility?.id===hexSpendSkill.id&&(s.resourceSpent??0)>0&&s.damage>0);
 ok(!!original,'fixture contains landed Thread spender');
 const matched=boosted.strikes.find(s=>s.activeAbility?.id===hexSpendSkill.id&&s.atSeconds===original!.atSeconds);
 ok(!!matched&&matched.damage>original!.damage,'Thread Focus increases actual landed spending cast damage');
 equal(regionalHuntPlan({...options,compactSkills:JSON.parse(JSON.stringify(thread))}),boosted,'Thread Focus frozen replay');
}
console.log('PASS Hexweaver Thread Focus and Void Memory ranks, spending thresholds, Haste expiry and deterministic hunt');
const surge=compactResourceStateV2(voidProfile)!;
surge.spentTotal=20;
compactTriggerSkillProcV2(surge,'spend',1000,{spent:4});equal(surge.pendingDamageBonus,0,'Void Surge requires five Threads in one spend, not lifetime total');
compactTriggerSkillProcV2(surge,'spend',2000,{spent:5});equal(surge.pendingDamageBonus,.25,'five Threads prime next damaging cast');
equal(compactConsumeOffenseCapstoneV2(surge,undefined),{damageScale:1,critBonus:0},'basic attack cannot consume Void Surge');
equal(compactConsumeOffenseCapstoneV2(surge,directProfile.direct[0]),{damageScale:1.25,critBonus:0},'next selected damaging cast receives 25 percent');
equal(compactConsumeOffenseCapstoneV2(surge,directProfile.direct[0]),{damageScale:1,critBonus:0},'Void Surge consumed once');
for(const lane of ['hunt','story'] as const)assertCompactRuntimeSupportV2(voidProfile,lane);
rejectsCompact({...aimProfile,resource:undefined,direct:directProfile.direct},'hunt','capstone');
rejectsCompact({...aimProfile,direct:[{...aimProfile.direct[0],damage:[...aimProfile.direct[0].damage,...aimProfile.direct[0].damage]}]},'story','capstone');
console.log('PASS offensive capstones: exact single spends, queued direct cast, critical units, haste refresh, old snapshots and replay');
for(const rank of [1,2,3]){
 const furyProfile:CompactSkillProfileV2={...directProfile,classId:'RAVAGER',resource:'fury',offenseCapstoneTimeline:true,capstoneId:'v2:capstone:ravager:unbound_fury',passiveRanks:Object.fromEntries(['adrenaline','relentless','unchained'].map(n=>['v2:passive:ravager:'+n,rank]))};
 assertCompactRuntimeSupportV2(furyProfile,'story');rejectsCompact(furyProfile,'hunt','capstone');
 const fury=compactResourceStateV2(furyProfile)!,mods:CompactActiveModifierV2[]=[];
 const spend={spend:'all' as const,bonusPerStack:.055};
 equal(compactHasteScaleV2(mods,0,fury),1,'empty Fury grants no Adrenaline');
 equal(compactSpendResourceV2(fury,spend).scale,1,'no actual spend means no Relentless multiplier');
 for(let i=1;i<=5;i++){const gain=compactGainResourceV2(fury,i%2?'direct_hit':'damage_taken',i*1000,'ORIGINAL');ok(!!gain,'real Fury trigger');compactTriggerSkillProcV2(fury,'gain',i*1000,{modifiers:mods});}
 equal(compactDamageModifierV2(mods,4000,'incoming'),1,'no Unbound Fury before full stacks');
 ok(Math.abs(compactHasteScaleV2(mods,5000,fury)-(1+.07+.02*rank))<1e-10,'Adrenaline and Unbound Fury combine once');
 ok(Math.abs(compactDamageModifierV2(mods,5000,'outgoing')-(1+.02*rank))<1e-10,'Unchained is a timed damage buff');
 equal(fury.pendingDamageBonus,0,'Unchained never queues an extra next-cast bonus');
 ok(Math.abs(compactDamageModifierV2(mods,5000,'incoming')-1.03)<1e-10,'Unbound Fury has its authored risk');
 const spent=compactSpendResourceV2(fury,spend);equal(spent.spent,5,'full Fury spend');
 ok(Math.abs(spent.scale-1.275*(1+.04*rank))<1e-10,'Relentless scales actual spend');
 equal(compactHasteScaleV2(mods,5001,fury),1.07,'Adrenaline ends immediately when Fury is empty');
 equal(compactDamageModifierV2(mods,10000,'outgoing'),1,'five-second Unchained expiry');
 equal(compactHasteScaleV2(mods,11000,fury),1,'six-second Unbound Fury expiry');
 equal(compactDamageModifierV2(mods,11000,'incoming'),1,'risk expires with haste');
}
const weaveProfile:CompactSkillProfileV2={...hexThreadProfile,capstoneId:'v2:capstone:hexweaver:endless_weave'};
for(const lane of ['hunt','story'] as const)assertCompactRuntimeSupportV2(weaveProfile,lane);
const weaving=compactResourceStateV2(weaveProfile)!,weaveDots:CompactPeriodicV2[]=[];
const wovenDot:CompactPeriodicV2={id:'WOVEN_DOT',name:'Woven curse',index:0,amount:10,nextAtMs:2000,endAtMs:5000,tickMs:2000};
compactApplyPeriodicV2(weaveDots,[wovenDot]);
for(let i=1;i<=3;i++)equal(compactEndlessWeaveV2(weaving,weaveDots,i*100,directProfile.direct[0]),undefined,'first three direct spells do not extend');
equal(compactEndlessWeaveV2(weaving,weaveDots,1000,undefined),undefined,'basic hit does not count');
equal(compactEndlessWeaveV2(weaving,weaveDots,1000,{...directProfile.direct[0],damage:[]}),undefined,'periodic-only cast does not count');
compactPopTickV2(weaveDots,2000,true);compactPopTickV2(weaveDots,4000,true);
equal(compactNextTickAtV2(weaveDots),Infinity,'live curse after final planned tick cannot tick beyond expiry');
equal(compactEndlessWeaveV2(weaving,weaveDots,4500,directProfile.direct[0])?.endsAtMs,7000,'fourth direct spell extends one still-live application');
equal(compactNextTickAtV2(weaveDots),6000,'extension schedules an additional real tick');
for(let i=0;i<4;i++)compactEndlessWeaveV2(weaving,weaveDots,4600+i,directProfile.direct[0]);
equal(weaveDots[0].endAtMs,7000,'same application may extend only once');
compactApplyPeriodicV2(weaveDots,[{...wovenDot,nextAtMs:7000,endAtMs:10000}]);
for(let i=0;i<4;i++)compactEndlessWeaveV2(weaving,weaveDots,5100+i,directProfile.direct[0]);
equal(weaveDots[0].endAtMs,12000,'new application may extend again');
const expired=[{...wovenDot}];
for(let i=0;i<4;i++)compactEndlessWeaveV2(weaving,expired,5000+i,directProfile.direct[0]);
equal(expired[0].endAtMs,5000,'expired application cannot be revived');
rejectsCompact({...weaveProfile,direct:[{...weaveProfile.direct[0],damage:[...directProfile.direct[0].damage,...directProfile.direct[0].damage]}]},'story','capstone');
console.log('PASS Ravager actual-spend Fury rules and Endless Weave original spell/periodic boundaries');
for(const rank of [1,2,3]){
 const bastion:CompactSkillProfileV2={...directProfile,classId:'BASTION',resource:'barrier',bastionStoryTimeline:true,passiveRanks:Object.fromEntries(['immovability','seismic_guard','unbroken_line'].map(n=>['v2:passive:bastion:'+n,rank])),capstoneId:'v2:capstone:bastion:immovable'};
 assertCompactRuntimeSupportV2(bastion,'story');rejectsCompact(bastion,'hunt','capstone');
 const state=compactResourceStateV2(bastion)!,mods:CompactActiveModifierV2[]=[];
 equal(compactBastionIncomingV2(state,600,1000),1,'Immovability strict 60 percent threshold');
 ok(Math.abs(compactBastionIncomingV2(state,601,1000)-(1-.014*rank))<1e-10,'Immovability rank reduction');
 compactBastionProcV2(state,mods,1000,'taunt');
 ok(Math.abs(compactDamageModifierV2(mods,1000,'incoming')-(1-.02*rank))<1e-10,'Unbroken Line actual taunt');
 equal(compactDamageModifierV2(mods,5000,'incoming'),1,'taunt buff expires at four seconds');
 compactBastionProcV2(state,mods,6000,'interrupt');
 ok(Math.abs(compactDamageModifierV2(mods,6000,'incoming')-(1-.02*rank))<1e-10,'Seismic Guard actual interrupt');
 equal(compactDamageModifierV2(mods,11000,'incoming'),1,'interrupt debuff expires at five seconds');
 state.stacks=2;
 equal(compactBastionProcV2(state,mods,12000,'shield',{amount:200,maxHp:1000}),undefined,'Immovable needs three Barrier Layers');
 compactGainResourceV2(state,'shield_granted',12000,'SHIELD_ORIGINAL');
 equal(compactBastionProcV2(state,mods,12000,'shield',{amount:0,maxHp:1000}),undefined,'no shield grant no capstone');
 const proc=compactBastionProcV2(state,mods,12000,'shield',{amount:200,maxHp:1000});
 equal(proc?.budget,80,'Immovable grants eight percent max HP');
 equal(compactGainResourceV2(state,'shield_granted',12000,proc!.id),undefined,'derived capstone shield cannot grant resources');
 equal(compactBastionProcV2(state,mods,21999,'shield',{amount:200,maxHp:1000}),undefined,'ten-second cooldown');
 equal(compactBastionProcV2(state,mods,22000,'shield',{amount:200,maxHp:1000})?.budget,80,'cooldown exact boundary');
 const wall=compactResourceStateV2({...bastion,capstoneId:'v2:capstone:bastion:sheltering_wall'})!;
 equal(compactBastionProcV2(wall,mods,1000,'shield',{amount:200,maxHp:1000}),undefined,'self shield is not party shield');
 equal(compactBastionProcV2(wall,mods,1000,'shield',{amount:200,maxHp:1000,partyShield:true})?.budget,30,'party shield grants fifteen percent supplement');
 equal(compactBastionProcV2(wall,mods,20999,'shield',{amount:200,maxHp:1000,partyShield:true}),undefined,'twenty-second cooldown');
 equal(compactBastionProcV2(wall,mods,21000,'shield',{amount:200,maxHp:1000,partyShield:true})?.budget,30,'party shield exact cooldown');
}
console.log('PASS Bastion story HP, control, actual shield grant and capstone boundaries');
// Verify an actual extra curse tick in the ordinary hunt plan. Keep the
// application distinct from the original damaging casts and long enough
// for four successful spells, with no second application in the window.
const weaveHuntDot:CompactSkillV2={...longDot,dots:[{...longDot.dots![0],durationMs:18000}]};
const weaveHuntSpell:CompactSkillV2={...directProfile.direct[0],cooldownMs:1200};
const weaveHuntProfile:CompactSkillProfileV2={...weaveProfile,direct:[weaveHuntDot,weaveHuntSpell],selectedIds:[weaveHuntDot.id,weaveHuntSpell.id]};
const weaveHuntOptions={...huntOptions,monsterHp:10000,hitChance:.99,seed:'weave-extra-tick-hunt'};
const weavePlain=regionalHuntPlan({...weaveHuntOptions,compactSkills:{...weaveHuntProfile,capstoneId:undefined}});
const weaveBoosted=regionalHuntPlan({...weaveHuntOptions,compactSkills:weaveHuntProfile});
const weaveTimes=(plan:typeof weavePlain)=>plan.strikes.filter(s=>s.actor==='player'&&s.activeAbility?.id===weaveHuntDot.id&&s.damage>0).map(s=>s.atSeconds);
const originalWeaveTimes=weaveTimes(weavePlain),extendedWeaveTimes=weaveTimes(weaveBoosted);
ok(originalWeaveTimes.length>0,'original curse is applied');
const firstWindow=originalWeaveTimes.filter(t=>t<originalWeaveTimes[0]+30);
const lastOriginal=firstWindow[firstWindow.length-1];
ok(extendedWeaveTimes.some(t=>Math.abs(t-lastOriginal-2)<1e-6),'Endless Weave produces the additional scheduled tick in an actual hunt');
equal(regionalHuntPlan({...weaveHuntOptions,compactSkills:JSON.parse(JSON.stringify(weaveHuntProfile))}),weaveBoosted,'extended curse hunt replay deterministic');
console.log('PASS Endless Weave actual ordinary hunt extra tick and frozen replay');
const dawnStory:CompactSkillProfileV2={...directProfile,classId:'DAWNKEEPER',resource:'radiance',supportStoryTimeline:true,capstoneId:'v2:capstone:dawnkeeper:dawn_renewal'};
assertCompactRuntimeSupportV2(dawnStory,'story');rejectsCompact(dawnStory,'hunt','capstone');
const dawnState=compactResourceStateV2(dawnStory)!,supportMods:CompactActiveModifierV2[]=[];
for(let i=1;i<=4;i++)compactSupportStoryProcV2(dawnState,supportMods,i*1000,'heal',{amount:50});
compactSupportStoryProcV2(dawnState,supportMods,4500,'heal',{amount:0});
equal(compactStoryHealScaleV2(dawnState,true),1,'overheal and first four heals do not prime Dawn Renewal');
compactSupportStoryProcV2(dawnState,supportMods,5000,'heal',{amount:50});
equal(compactStoryHealScaleV2(dawnState,false,true),1,'shield/periodic-only casts cannot consume queued healing');
equal(compactStoryHealScaleV2(dawnState,true),1.2,'preview does not consume queued healing');
equal(compactStoryHealScaleV2(dawnState,true,true),1.2,'next direct heal consumes queued twenty percent');
equal(compactStoryHealScaleV2(dawnState,true),1,'queue consumed once');
for(let i=1;i<=5;i++)compactSupportStoryProcV2(dawnState,supportMods,5000+i*1000,'heal',{amount:50});
equal(compactStoryHealScaleV2(dawnState,true),1,'Dawn Renewal cooldown prevents every-fifth proc');
for(let i=1;i<=5;i++)compactSupportStoryProcV2(dawnState,supportMods,15000+i*1000,'heal',{amount:50});
equal(compactStoryHealScaleV2(dawnState,true),1.2,'exact fifteen-second cooldown boundary');
for(const rank of [1,2,3]){
 const stone:CompactSkillProfileV2={...directProfile,classId:'STONECALLER',resource:'resonance',supportStoryTimeline:true,capstoneId:'v2:capstone:stonecaller:ritual_surge',passiveRanks:{'v2:passive:stonecaller:echo_flow':rank,'v2:passive:stonecaller:harmonic_circle':rank}};
 const state=compactResourceStateV2(stone)!,mods:CompactActiveModifierV2[]=[];
 assertCompactRuntimeSupportV2(stone,'story');rejectsCompact(stone,'hunt','capstone');
 const config={spend:'all' as const,bonusPerStack:.055};
 equal(compactSpendResourceV2(state,config).scale,1,'no Echo Flow bonus on zero spend');
 for(let i=1;i<=5;i++)compactGainResourceV2(state,'shield_granted',i*1000,'ORIGINAL_SHIELD');
 const preview=compactResourceSpendPreviewV2(state.stacks,config,compactSupportSpendMultiplierV2(state));
 const spent=compactSpendResourceV2(state,config);
 equal(spent.scale,preview.scale,'reactive support preview exactly matches committed spend');
 ok(Math.abs(spent.scale-1.275*(1+.04*rank))<1e-10,'Echo Flow authored rank multiplier');
 compactSupportStoryProcV2(state,mods,6000,'spend',{spent:3});
 equal(compactHasteScaleV2(mods,6000),1,'Harmonic Circle requires four Resonance');
 compactSupportStoryProcV2(state,mods,7000,'spend',{spent:4});
 ok(Math.abs(compactHasteScaleV2(mods,7000)-(1+.016*rank))<1e-10,'Harmonic Circle actual rank Haste');
 compactSupportStoryProcV2(state,mods,10999,'spend',{spent:5});
 equal(compactHasteScaleV2(mods,11000),1,'Harmonic Circle cannot refresh inside cooldown');
 const totem:CompactSkillV2={...directProfile.direct[0],id:'SC_THUNDER:v2:0',name:'Thunder Totem',totem:true};
 const pulses=compactTotemEntriesV2(totem,20000,70,undefined);
 equal(compactPopTickV2(pulses,21999),undefined,'totem cannot pulse early');
 for(const at of [22000,24000,26000]){const pulse=compactPopTickV2(pulses,at);ok(!!pulse&&Math.abs(pulse.amount-18)<1e-10,'three original nature pulses');equal(compactGainResourceV2(state,'direct_hit',at,pulse!.id),undefined,'derived totem cannot grant resources');}
 equal(pulses.length,0,'totem expires after third pulse');
 compactSupportStoryProcV2(state,mods,26000,'totem_expires');
 equal(compactHasteScaleV2(mods,26000),1.04,'Ritual Surge Haste after expiry');
 equal(compactHasteScaleV2(mods,31000),1,'Ritual Surge expiry');
 compactSupportStoryProcV2(state,mods,41999,'totem_expires');equal(compactHasteScaleV2(mods,41999),1,'Ritual Surge cooldown');
 compactSupportStoryProcV2(state,mods,42000,'totem_expires');equal(compactHasteScaleV2(mods,42000),1.04,'Ritual Surge exact cooldown');
}
console.log('PASS support story Dawn Renewal, Echo Flow, Harmonic Circle and Ritual Surge boundaries');
const modifierSupport:CompactSkillProfileV2={...dawnStory,capstoneId:undefined,timedSupport:true,timedSupportModifiers:true,direct:[],selectedIds:['TEST_SUPPORT'],support:[{id:'TEST_SUPPORT',name:'Support modifier fixture',priority:10,cooldownMs:8000,condition:'always',effects:[{kind:'heal',coeff:1}],modifiers:[{subject:'self',tag:'damage_done',value:.05,durationMs:5000},{subject:'self',tag:'defense_pct',value:.10,durationMs:5000},{subject:'self',tag:'healing_received',value:.12,durationMs:5000}]}]};
assertCompactRuntimeSupportV2(modifierSupport,'story');
rejectsCompact(modifierSupport,'hunt','support_modifier_timeline');
const modifierQueue:CompactActiveModifierV2[]=[];
compactApplySupportModifiersV2(modifierQueue,modifierSupport.support![0],1000);
equal(compactDamageModifierV2(modifierQueue,999,'outgoing'),1,'support buff not retroactive');
equal(compactDamageModifierV2(modifierQueue,1000,'outgoing'),1.05,'support damage buff active');
equal(compactSelfModifierScaleV2(modifierSupport,modifierQueue,1000,'defense_pct'),1.1,'actual defense modifier');
equal(compactSelfModifierScaleV2(modifierSupport,modifierQueue,1000,'healing_received'),1.12,'actual healing received modifier');
equal(compactSelfModifierScaleV2(modifierSupport,modifierQueue,6000,'defense_pct'),1,'defense expiry');
equal(compactSelfModifierScaleV2({...modifierSupport,timedSupportModifiers:undefined},modifierQueue,1000,'healing_received'),1,'old snapshots keep old modifier behavior');
const directModifier={...directProfile,timedSupportModifiers:true as const,direct:[{...directProfile.direct[0],modifiers:[{subject:'self' as const,tag:'defense_pct' as const,value:.1,durationMs:5000}]}]};
rejectsCompact(directModifier,'hunt','self_modifier_timeline');
assertCompactRuntimeSupportV2(directModifier,'story');
console.log('PASS support modifier completion, self-stat duration, legacy receipt and hunt gating');
// Merciless has its own strict threshold and boss cap; Final Verdict is
// independent of Fury and therefore still works in a projected solo hunt.
const verdictProfile:CompactSkillProfileV2={...directProfile,classId:'RAVAGER',offenseCapstoneTimeline:true,capstoneId:'v2:capstone:ravager:final_verdict'};
for(const lane of ['hunt','story'] as const)assertCompactRuntimeSupportV2(verdictProfile,lane);
for(const rank of [1,2,3]){
 const merciless={...directProfile.direct[0],damage:[{...directProfile.direct[0].damage[0],additionalExecuteBelowHpPct:.30,additionalExecuteBonus:.04*rank}]};
 const profile={...verdictProfile,direct:[merciless]};
 assertCompactRuntimeSupportV2(profile,'hunt');
 const plain=compactStrikeScaleV2(directProfile.direct[0],undefined,0,.29);
 equal(compactStrikeScaleV2(merciless,undefined,0,.30),plain,'Merciless never applies at the exact 30 percent boundary');
 ok(Math.abs(compactStrikeScaleV2(merciless,undefined,0,.29)/plain-(1+.04*rank))<1e-10,'Merciless rank applied below threshold');
 ok(Math.abs(compactStrikeScaleV2(merciless,undefined,0,.29,undefined,0,true)/plain-(1+Math.min(.08,.04*rank)))<1e-10,'Merciless respects the boss cap');
}
equal(compactFinalVerdictScaleV2(verdictProfile,.30),1,'Final Verdict exact threshold');
equal(compactFinalVerdictScaleV2(verdictProfile,.29),1.18,'Final Verdict ordinary enemy multiplier');
equal(compactFinalVerdictScaleV2(verdictProfile,.29,true),1.08,'Final Verdict boss multiplier');
equal(compactFinalVerdictScaleV2({...verdictProfile,offenseCapstoneTimeline:undefined},.29),1,'old frozen profiles unchanged');
const verdictOptions={...huntOptions,monsterHp:6000,compactSkills:verdictProfile};
const verdictPlan=regionalHuntPlan(verdictOptions);
const noVerdictPlan=regionalHuntPlan({...verdictOptions,compactSkills:{...verdictProfile,capstoneId:undefined}});
let left=6000,executed=false;
const verdictHits=verdictPlan.strikes.filter(x=>x.actor==='player'&&x.damage>0),noVerdictHits=noVerdictPlan.strikes.filter(x=>x.actor==='player'&&x.damage>0);
for(let i=0;i<Math.min(verdictHits.length,noVerdictHits.length);i++){
 if(left/6000>=.30)equal(verdictHits[i].damage,noVerdictHits[i].damage,'no damage bonus before threshold');
 else if(left>verdictHits[i].damage){ok(verdictHits[i].damage>noVerdictHits[i].damage,'actual below-threshold hit is stronger');executed=true;}
 left-=verdictHits[i].damage;
}
ok(executed,'fixture actually crosses the execute threshold');
ok(verdictPlan.cycleSeconds<=noVerdictPlan.cycleSeconds,'execute cannot make the same ordinary hunt slower');
equal(regionalHuntPlan({...verdictOptions,compactSkills:JSON.parse(JSON.stringify(verdictProfile))}),verdictPlan,'execute replay deterministic');
console.log('PASS Ravager Merciless all ranks and boss caps; Final Verdict actual hunt strikes and replay');
const statProfile:CompactSkillProfileV2={...directProfile,classId:soloBase.character!.classId,statBonus:{hp:.05,attack:.06,defense:.06,healing:.05,accuracy:.01,speed:.05,critChance:.04,critMultiplier:.1}};
const boostedSkillStats=effectiveStats(soloBase,undefined,statProfile),unboostedSkillStats=effectiveStats(soloBase);
ok(boostedSkillStats.hp>unboostedSkillStats.hp&&boostedSkillStats.defense>unboostedSkillStats.defense&&boostedSkillStats.attack>unboostedSkillStats.attack,'frozen specialization bonuses modify actual compact stats');
ok(boostedSkillStats.haste>unboostedSkillStats.haste&&boostedSkillStats.critChance>unboostedSkillStats.critChance,'specialization Speed and crit alter combat stats');
console.log('PASS canonical compact resource caps, deduplication, spends and actual specialization stat projection');

const focusHunt=regionalHuntPlan({...huntOptions,compactSkills:focusProfile});
ok(focusHunt.strikes.some(x=>(x.resourceSpent??0)>0),'real planned hunt hits generate Focus spent by selected finisher');
ok(focusHunt.strikes.every(x=>x.resourceAfter===undefined||x.resourceAfter>=0&&x.resourceAfter<=3),'every planned transition obeys Focus cap');
ok(focusHunt.cycleSeconds<=directPlan.cycleSeconds,'resource-based finisher modifies actual kill cadence');
equal(regionalHuntPlan({...huntOptions,compactSkills:JSON.parse(JSON.stringify(focusProfile))}),focusHunt,'same saved build and encounter seed reproduce resource transitions');
const threadProfile:CompactSkillProfileV2={...dotProfile,classId:'HEXWEAVER',resource:'threads',direct:[{...dotProfile.direct[0],resourceSpend:{spend:1,bonusPerStack:.055}}]};
const threadPlan=regionalHuntPlan({...huntOptions,compactSkills:threadProfile});
ok(threadPlan.strikes.some(x=>x.activeAbility&&x.resourceAfter===1),'periodic hits earn actual Threads');
ok(threadPlan.strikes.some(x=>x.resourceSpent===1),'periodic resource is consumed before selected recast');
const radianceProfile:CompactSkillProfileV2={...timedProfile,classId:'DAWNKEEPER',resource:'radiance',support:[{...timedProfile.support![0],resourceSpend:{spend:1,bonusPerStack:.055}}]};
const radianceState=compactTimedSupportStateV2(radianceProfile,undefined,1000);
compactGainResourceV2(radianceState.resource,'shield_granted',1000,'TEST_SHIELD_HEAL');
compactGainResourceV2(radianceState.resource,'effective_heal',1100,'TEST_SHIELD_HEAL');
const radianceReload=compactTimedSupportStateV2(radianceProfile,JSON.parse(JSON.stringify(radianceState)),1200);
equal(radianceReload.resource?.stacks,2,'support resource persists across reload of partial claim');
equal(compactGainResourceV2(radianceReload.resource,'effective_heal',1100,'TEST_SHIELD_HEAL'),undefined,'reloaded state deduplicates already applied healing');
const boostedGuard=resolveCompactSupportV2(radianceProfile,{}, {...supportInput,resourceStacks:radianceReload.resource?.stacks})!;
const unboostedGuard=resolveCompactSupportV2(radianceProfile,{},supportInput)!;
ok(boostedGuard.blocked+boostedGuard.remainingShield>unboostedGuard.blocked+unboostedGuard.remainingShield,'held resource increases actual shield budget');
compactSpendResourceV2(radianceReload.resource,boostedGuard.skill.resourceSpend);
equal(radianceReload.resource?.stacks,1,'successful support cast consumes held stack');
radianceReload.resource!.spentTotal=3;radianceReload.resource!.pendingDamageBonus=.2;radianceReload.resource!.pendingCritMultiplierBonus=.25;radianceReload.resource!.pendingHealingBonus=.15;radianceReload.resource!.procCounters={test:4};
compactResetResourceV2(radianceReload.resource);
equal(radianceReload.resource,compactResourceStateV2({...supportProfile,classId:'DAWNKEEPER',resource:'radiance'}),'next monster resets every encounter-local resource counter');
equal(compactHuntResourceV2({...focusProfile,classId:'RAVAGER',resource:'fury'},'offense'),undefined,'mixed-source Fury cannot be estimated from incomplete lane');
rejectsCompact({...radianceProfile,classId:'DREADGUARD',resource:'dread'},'hunt','support_resource_timeline');
const delayedProfile:CompactSkillProfileV2={...radianceProfile,support:[{...radianceProfile.support![0],castTimeMs:2000,effects:[{kind:'heal',coeff:1},{kind:'shield',coeff:1}]}]};
rejectsCompact(delayedProfile,'hunt','cast_time'); // full shared offensive timeline remains a release gate
const pending=compactTimedSupportStateV2(delayedProfile,undefined,1000),ready:Record<string,number>={};
ok(compactScheduleSupportCastV2(pending,ready,delayedProfile.support![0],1000),'starts delayed support cast');
ok(!compactScheduleSupportCastV2(pending,ready,delayedProfile.support![0],1100),'cannot stack concurrent support casts');
const delayedInput={hp:40,maxHp:200,healingBase:30,healingMultiplier:1,shieldBase:8,shieldMultiplier:1};
equal(compactAdvanceSupportV2(delayedProfile,pending,2000,delayedInput).hp,40,'no healing before completion');
equal(pending.shields,[],'no shield before completion');
const restoredPending=compactTimedSupportStateV2(delayedProfile,JSON.parse(JSON.stringify(pending)),2000);
equal(restoredPending.pendingCast,pending.pendingCast,'pending cast survives partial claim and reload');
const fullSupport=compactAdvanceSupportV2(delayedProfile,pending,3000,delayedInput);
const resumedSupport=compactAdvanceSupportV2(delayedProfile,restoredPending,3000,delayedInput);
equal(fullSupport,resumedSupport,'split and uninterrupted support completion agree');
ok(fullSupport.hp>40&&pending.shields.length===1,'completion applies actual heal and shield');
equal(pending,restoredPending,'resource and support state identical after reload');
equal(compactAdvanceSupportV2(delayedProfile,restoredPending,3000,{...delayedInput,hp:fullSupport.hp}).healing,0,'completion cannot replay twice');
equal(compactAdvanceSupportV2(delayedProfile,{...pending,pendingCast:{id:delayedProfile.support![0].id,startedAtMs:1000,completesAtMs:3000}},3000,{...delayedInput,hp:1}).hp,1,'no healing after defeat');
console.log('PASS deterministic hunt resource transitions and persisted delayed support completion');


// Use the established progression-valid regional fixtures, not a level-one
// character transplanted into an end-of-chapter hunt. The latter can have
// only mandatory fatigue (no positive enemy hit) under pressure normalization.
// Discover an eligible hit in an independent no-retaliation control FIRST;
// it must be before the first kill, with actual HP loss and a surviving player.
let longHunt:GameState|undefined,procAt=0;
const diagnostic:Array<{region:string;preparation:string;enemySwings:number;damagingSwings:number;stopped:string}>=[];
for(const def of REGIONAL_COMBAT_FIXTURES.slice(1,7)){
 for(const preparation of ['underprepared','prepared'] as const){
  const ready=regionalCombatFixture(def,preparation,'WAYFINDER');
  ready.account.longTermAccountScopeId='hunt-owner';
  // Empty slots increase pressure without an impossible level mismatch.
  const character={...ready.character!,equipment:preparation==='underprepared'?{}:ready.character!.equipment};
  const base={...ready,character};
  const context={activeFromMs:1000,projection:{accountId:'hunt-owner',characterId:character.id,gameRevision:7,buildRevision:1,effects:{maxHpFlat:500,retaliationBps:1200}}};
  // This matches the established regional test harness: the activity is
  // already started; the snapshot is exactly the one produced by freeze.
  const frozen={accountId:'hunt-owner',characterId:character.id,buildRevision:1,effects:context.projection.effects};
  const candidate:GameState={...base,character:{...character,currentHp:effectiveStats(base,context.projection.effects).hp},activity:{kind:'combat',targetId:def.monsterId,combatTacticId:'balanced',startedAtMs:1000,lastClaimAtMs:1000,sessionKills:0,combatEnemyHp:MONSTERS.find(m=>m.id===def.monsterId)!.hp,soloHuntTreeV2:frozen}};
  const control:GameState={...candidate,activity:{...candidate.activity!,soloHuntTreeV2:{...frozen,effects:{maxHpFlat:500}}}};
  let enemySwings=0,damagingSwings=0,stopped='',lastAt=-1;
  for(let at=1100;at<=181000;at+=100){
   const frame=activeCombatHitProjection(control,at)!;
   if(frame.stoppedReason||(frame.cursor.projected.activity?.sessionKills??0)>0){stopped=frame.stoppedReason||'first kill';break;}
   if(frame.lastHit?.actor!=='enemy'||frame.lastHit.atMs===lastAt)continue;
   lastAt=frame.lastHit.atMs;enemySwings++;
   if(frame.lastHit.damage<=0)continue;
   damagingSwings++;
   if(frame.playerHp<=1||frame.enemyHp<=0)continue;
   const reflected=activeCombatHitProjection(candidate,at)!;
   ok(reflected.lastSkillEffects.some(e=>e.name==='Damage Retaliation'&&(e.amount??0)>0),'real surviving enemy HP loss triggers retaliation');
   ok(reflected.enemyHp<frame.enemyHp,'real retaliation removes additional enemy HP');
   longHunt=candidate;procAt=at;break;
  }
  diagnostic.push({region:def.regionName,preparation,enemySwings,damagingSwings,stopped});
  if(longHunt)break;
 }
 if(longHunt)break;
}
ok(longHunt&&procAt>0,'regional fixtures must contain a surviving damaging enemy swing: '+JSON.stringify(diagnostic));
if(!longHunt)throw Error('retaliation_fixture_missing');
const partialRetaliation=claimActivity(longHunt,procAt);
equal(partialRetaliation.reward.kills,0,'partial retaliation must not award an unfinished encounter');
ok((partialRetaliation.state.activity?.soloHuntRetaliationV2?.length??0)>0,'partial claim persists rolling retaliation budget');
const reloadedRetaliation=JSON.parse(JSON.stringify(partialRetaliation.state)) as typeof partialRetaliation.state;
const nextRetaliation=previewActivityReward(reloadedRetaliation,procAt+250);
const nextClaim=claimActivity(reloadedRetaliation,procAt+250);
equal(nextClaim.reward.endHp,nextRetaliation.endHp,'reloaded retaliation settlement matches forecast');
equal(nextClaim.reward.nextCombatEnemyHp,nextRetaliation.nextCombatEnemyHp,'reloaded retaliation preserves actual enemy HP');
// Reproduce a live queue goal edit after an actual partial Retaliation hit.
// This must not change the combat seed, ordinal, enemy HP or rolling budget.
const retGoalAt=procAt;
const retGoal=executeGameCommand(reloadedRetaliation,{type:'queue_set_goal',args:{id:reloadedRetaliation.activity!.targetId,goal:{kind:'duration_seconds',value:14400}}},retGoalAt).state;
equal(retGoal.activity!.startedAtMs,reloadedRetaliation.activity!.startedAtMs,'queue goal edit preserves hunt identity');
equal(retGoal.activity!.sessionKills,reloadedRetaliation.activity!.sessionKills,'queue goal edit preserves kill ordinal');
equal(retGoal.activity!.queueGoalStartedAtMs,retGoalAt,'queue timer starts at confirmation');
equal(retGoal.activity!.queueGoalKillsAtStart,reloadedRetaliation.activity!.sessionKills??0,'queue kills start at baseline');
equal(JSON.stringify(retGoal.activity!.soloHuntRetaliationV2),JSON.stringify(reloadedRetaliation.activity!.soloHuntRetaliationV2),'queue goal edit preserves existing retaliation history');
const retGoalReload=JSON.parse(JSON.stringify(retGoal)) as GameState;
const retGoalClaim=claimActivity(retGoalReload,procAt+250);
equal(retGoalClaim.reward.endHp,nextClaim.reward.endHp,'queued partial claim preserves player HP');
equal(retGoalClaim.reward.nextCombatEnemyHp,nextClaim.reward.nextCombatEnemyHp,'queued partial claim preserves enemy HP');
equal(retGoalClaim.reward.kills,nextClaim.reward.kills,'queued partial claim preserves reward count');
// Finishing the final queue goal with no queued successor must keep the actual
// settled partial encounter, not revive the source's enemy HP or proc budget.
let finalGoalSeconds=0,controlFinal:ReturnType<typeof claimActivity>|undefined;
for(const seconds of [1,2,3,4,5,6,8,10]){
 const control=claimActivity(reloadedRetaliation,procAt+seconds*1000);
 if(control.state.activity?.kind==='combat'&&(control.state.activity.combatEnemyHp!==reloadedRetaliation.activity!.combatEnemyHp||JSON.stringify(control.state.activity.soloHuntRetaliationV2)!==JSON.stringify(reloadedRetaliation.activity!.soloHuntRetaliationV2))){
  finalGoalSeconds=seconds;controlFinal=control;break;
 }
}
ok(controlFinal&&finalGoalSeconds>0,'final-goal fixture must settle a changed combat checkpoint');
if(!controlFinal)throw Error('missing_queue_completion_fixture');
const finalGoalEnd=procAt+finalGoalSeconds*1000;
const finalGoal=executeGameCommand(reloadedRetaliation,{type:'queue_set_goal',args:{id:reloadedRetaliation.activity!.targetId,goal:{kind:'duration_seconds',value:finalGoalSeconds}}},procAt).state;
const completedGoal=claimActivity(finalGoal,finalGoalEnd);
ok(completedGoal.state.activity?.kind==='combat','completed final queue goal keeps the ordinary hunt running');
equal(completedGoal.state.activity!.queueGoalCompletedAtMs,finalGoalEnd,'final queue goal is marked once at its actual boundary');
equal(completedGoal.state.activity!.combatEnemyHp,controlFinal.state.activity!.combatEnemyHp,'completion keeps settled enemy HP');
equal(completedGoal.state.activity!.progressFraction,controlFinal.state.activity!.progressFraction,'completion keeps settled progress');
equal(completedGoal.state.activity!.soloHuntRetaliationV2,controlFinal.state.activity!.soloHuntRetaliationV2,'completion keeps settled retaliation budget');
equal(completedGoal.state.activity!.sessionKills,controlFinal.state.activity!.sessionKills,'completion keeps settled kill ordinal');
equal(completedGoal.state.character!.currentHp,controlFinal.state.character!.currentHp,'completion keeps settled player HP');
equal(completedGoal.reward.xp,controlFinal.reward.xp,'completion awards exactly the ordinary claim XP');
equal(completedGoal.reward.gold,controlFinal.reward.gold,'completion awards exactly the ordinary claim gold');
const afterCompletedGoal=claimActivity(JSON.parse(JSON.stringify(completedGoal.state)),finalGoalEnd+250);
const afterControlGoal=claimActivity(controlFinal.state,finalGoalEnd+250);
equal(afterCompletedGoal.state.activity!.combatEnemyHp,afterControlGoal.state.activity!.combatEnemyHp,'reloaded final-goal claim continues from the actual enemy');
equal(afterCompletedGoal.state.character!.currentHp,afterControlGoal.state.character!.currentHp,'reloaded final-goal claim keeps player HP parity');
equal(afterCompletedGoal.reward.xp,afterControlGoal.reward.xp,'reloaded final-goal claim grants only new rewards');
console.log('PASS actual solo retaliation, five-second caps, partial-claim history, queue goal edit, final queue completion and replay feedback');

 // Server-side recovery must not bypass strict combat invariants or duplicate
 // already committed HP, food, currency, kill count, cooldowns or timers.
 const recoveryState:GameState={...reloadedRetaliation,activity:{
  ...reloadedRetaliation.activity!,progressFraction:.513,combatEnemyHp:144,
  guardCheckpointReviewV2:undefined,nativeSoloDefenseCheckpointV2:undefined,
  nativeSoloSupportCheckpointV2:undefined,nativeSustenanceCheckpointV2:undefined,
 }};
 const recoveryBefore=JSON.stringify(recoveryState);
 const recoveryEvents:string[]=[];
 const fakeResult=(input:GameState)=>({state:input,activity:input.activity,contributions:[]});
 let recoveryCalls=0;
 const recovered=executeWithPartialHuntRecovery(recoveryState,'claim',input=>{
  recoveryCalls++;
  if(recoveryCalls===1)throw Error('solo_retaliation_incomplete_encounter');
  equal(input.activity!.progressFraction,0,'retry begins a fresh unfinished encounter');
  equal(input.activity!.combatEnemyHp,undefined,'enemy HP is derived by engine from the original seed');
  equal(input.activity!.lastClaimAtMs,recoveryState.activity!.lastClaimAtMs,'no elapsed time dropped or replayed before claim cursor');
  equal(JSON.stringify(input.character),JSON.stringify(recoveryState.character),'player HP, food configuration, gear and progression preserved');
  equal(JSON.stringify(input.inventory),JSON.stringify(recoveryState.inventory),'no inventory or food refund');
  equal(JSON.stringify(input.account),JSON.stringify(recoveryState.account),'no account reward mutation');
  equal(JSON.stringify(input.activity!.soloHuntRetaliationV2),JSON.stringify(recoveryState.activity!.soloHuntRetaliationV2),'rolling budget preserved');
  equal(input.activity!.sessionKills,recoveryState.activity!.sessionKills,'kill index remains stable');
  return fakeResult(input);
 },event=>recoveryEvents.push(event));
 equal(recoveryCalls,2,'exactly one retry');
 equal(recoveryEvents.join(','),'attempt,simulated','successful retry diagnostic');
 equal(JSON.stringify(recoveryState),recoveryBefore,'original authoritative snapshot unchanged');
 ok(recovered.message?.includes('Previously saved rewards'),'player gets recovery notice');
 let normalCalls=0;
 const normal=fakeResult(recoveryState);
 equal(executeWithPartialHuntRecovery(recoveryState,'claim',()=>{normalCalls++;return normal;}),normal,'successful ordinary claim unchanged');
 equal(normalCalls,1,'no retry after normal success');
 for(const [command,reason] of [['claim','invalid_solo_retaliation_history'],['claim','unrelated_error'],['start','solo_retaliation_incomplete_encounter'],['settings','solo_retaliation_incomplete_encounter']]){
  let calls=0,caught='';
  try{executeWithPartialHuntRecovery(recoveryState,command,()=>{calls++;throw Error(reason);});}catch(error){caught=(error as Error).message;}
  equal(caught,reason,'noneligible errors unchanged');
  equal(calls,1,'noneligible errors never retry');
 }
 for(const change of [{progressFraction:0},{progressFraction:1},{combatEnemyHp:undefined},{combatEnemyHp:0},{soloHuntTreeV2:undefined},{queueGoalCompletedAtMs:procAt}]){
  let calls=0;
  try{executeWithPartialHuntRecovery({...recoveryState,activity:{...recoveryState.activity!,...change}},'stop',()=>{calls++;throw Error('solo_retaliation_incomplete_encounter');});}catch{}
  equal(calls,1,'ineligible checkpoint never retried');
 }
 let failedCalls=0,failedReason='';
 const failedEvents:string[]=[];
 try{executeWithPartialHuntRecovery(recoveryState,'stop',()=>{failedCalls++;throw Error(failedCalls===1?'solo_retaliation_incomplete_encounter':'retry_failure');},event=>failedEvents.push(event));}catch(error){failedReason=(error as Error).message;}
 equal(failedCalls,2,'failed retry never loops');
 equal(failedReason,'solo_retaliation_incomplete_encounter','failed recovery preserves definitive rejection');
 equal(failedEvents.join(','),'attempt,failed','failed retry diagnostic');
 equal(JSON.stringify(recoveryState),recoveryBefore,'failed retry never mutates snapshot');
 console.log('PASS server partial hunt recovery scope, reward custody, strict rejection and single retry');

 // Exercise the real strict simulator, not just the callback contract. A
 // late checkpoint with the entire monster HP restored models an incompatible
 // partial-plan save. Use the existing multi-strike retaliation fixture.
 const originalActivity=longHunt.activity!;
 const fullEnemyHp=MONSTERS.find(m=>m.id===originalActivity.targetId)!.hp;
 const mismatched:GameState={...longHunt,character:{...longHunt.character!,currentHp:soloHuntEffectiveStats(longHunt).hp},activity:{
  ...originalActivity,lastClaimAtMs:procAt,progressFraction:.999999,combatEnemyHp:fullEnemyHp,
  soloHuntRetaliationV2:[],guardCheckpointReviewV2:undefined,
  nativeSoloDefenseCheckpointV2:undefined,nativeSoloSupportCheckpointV2:undefined,nativeSustenanceCheckpointV2:undefined,
 }};
 const recoveryAt=procAt+1000;
 const simulateRecovery=(input:GameState)=>{
  const claim=claimActivity(input,recoveryAt);
  return {...claim,activity:claim.state.activity,contributions:[]};
 };
 // The engine lowers saved enemy HP to what the current plan can still finish,
 // so this save settles by itself. It pays only the encounter it had nearly
 // finished: the same reward as the save whose enemy HP matches the plan.
 const simulatedOnce=simulateRecovery(mismatched);
 const settledEvents:string[]=[];
 const settledOnce=executeWithPartialHuntRecovery(mismatched,'claim',simulateRecovery,event=>settledEvents.push(event));
 equal(settledEvents.length,0,'real engine settles a mismatched unfinished checkpoint without recovery');
 equal(JSON.stringify(settledOnce.state),JSON.stringify(simulatedOnce.state),'settlement without recovery is unchanged by the wrapper');
 const matching=simulateRecovery({...mismatched,activity:{...mismatched.activity!,combatEnemyHp:1}});
 equal(simulatedOnce.reward.kills,matching.reward.kills,'mismatched enemy HP never adds a kill');
 equal(simulatedOnce.reward.xp,matching.reward.xp,'mismatched enemy HP never adds XP');
 equal(simulatedOnce.reward.gold,matching.reward.gold,'mismatched enemy HP never adds Gold');
 // The server retry stays as a safety net for a save the engine still refuses.
 const freshActivity={...mismatched.activity!,progressFraction:0};
 delete freshActivity.combatEnemyHp;
 const expectedRecovery=simulateRecovery({...mismatched,activity:freshActivity});
 const realRecoveryEvents:string[]=[];
 const refuseCheckpoint=(input:GameState)=>{if(input.activity?.progressFraction)throw Error('solo_retaliation_incomplete_encounter');return simulateRecovery(input);};
 const realRecovered=executeWithPartialHuntRecovery(mismatched,'claim',refuseCheckpoint,event=>realRecoveryEvents.push(event));
 equal(realRecoveryEvents.join(','),'attempt,simulated','real engine takes bounded recovery path');
 equal(JSON.stringify(realRecovered.state),JSON.stringify(expectedRecovery.state),'recovered state equals normal fresh-encounter simulation');
 equal(JSON.stringify(realRecovered.reward),JSON.stringify(expectedRecovery.reward),'no invented rewards from failed checkpoint');
 console.log('PASS real simulator settles mismatched partial HP and server retry matches fresh-encounter settlement');


// Split an unfinished compact fight at a real hit without changing the saved
// build or encounter seed. Subsequent HP and reward accounting must agree.
const compactReplay:GameState={...longHunt,activity:{...longHunt.activity!,soloHuntTreeV2:{...longHunt.activity!.soloHuntTreeV2!,effects:{maxHpFlat:500},compactSkills:focusProfile}}};
const startMs=compactReplay.activity!.lastClaimAtMs;
let splitAt=0,throughAt=0;
for(let at=startMs+100;at<=startMs+60000;at+=100){
 const frame=activeCombatHitProjection(compactReplay,at)!;
 if(frame.stoppedReason||(frame.cursor.projected.activity?.sessionKills??0)>0)break;
 if(frame.lastHit?.actor==='enemy'&&frame.lastHit.damage>0&&frame.playerHp>1&&frame.enemyHp>0){splitAt=at;throughAt=at+100;break;}
}
if(splitAt===0)throw Error('compact replay fixture missing actual enemy damage');
const whole=claimActivity(compactReplay,throughAt);
const split=claimActivity(compactReplay,splitAt);
const resumed=claimActivity(JSON.parse(JSON.stringify(split.state)) as GameState,throughAt);
equal(split.reward.kills+resumed.reward.kills,whole.reward.kills,'split compact settlement cannot duplicate encounter rewards');
ok(Math.abs((resumed.reward.endHp??0)-(whole.reward.endHp??0))<1e-6,'split compact settlement preserves incoming HP damage');
ok(Math.abs((resumed.reward.nextCombatEnemyHp??0)-(whole.reward.nextCombatEnemyHp??0))<1e-6,'split compact settlement preserves enemy HP');
console.log('PASS compact encounter pressure and partial-claim replay');
// Prove actual HP restoration, not merely an authored descriptor, across a
// saved/reloaded partial claim at the first cast of a real Knife Dancer hunt.
const knifeBase=createCharacter(newGame(0),'KNIFE_DANCER','Heal Fixture');
knifeBase.account.longTermAccountScopeId='knife-heal-owner';
const knifeEffects={maxHpFlat:500};
const knifeProfile:CompactSkillProfileV2={...rhythmProfile,direct:[{...rhythmProfile.direct[0],selfHealCoeff:.28}]};
const knifeHp=effectiveStats(knifeBase,knifeEffects).hp;
const injuredKnife:GameState={...knifeBase,character:{...knifeBase.character!,currentHp:Math.floor(knifeHp*.5)},activity:{kind:'combat',targetId:'MOSS_RAT',startedAtMs:1000,lastClaimAtMs:1000,sessionKills:0,soloHuntTreeV2:{accountId:'knife-heal-owner',characterId:knifeBase.character!.id,buildRevision:1,effects:knifeEffects,compactSkills:knifeProfile}}};
let healAt=0;
for(let at=1100;at<25000;at+=100){
 const frame=activeCombatHitProjection(injuredKnife,at)!;
 if(frame.lastSkillEffects.some(e=>e.name==='Selected Shot'&&e.kind==='heal'&&(e.amount??0)>0)){healAt=at;break;}
}
ok(healAt>0,'actual direct cast restores missing HP');
const healWhole=claimActivity(injuredKnife,healAt+250);
const healBefore=claimActivity(injuredKnife,healAt-100);
const healAfter=claimActivity(JSON.parse(JSON.stringify(healBefore.state)),healAt+250);
ok(Math.abs((healAfter.reward.endHp??0)-(healWhole.reward.endHp??0))<1e-6,'direct healing is not duplicated or lost after reload');
equal(healBefore.reward.kills+healAfter.reward.kills,healWhole.reward.kills,'mixed heal does not duplicate reward claims');
console.log('PASS Knife Dancer mixed damage and effective self-healing settlement');
// Lifesteal is terminal original HP loss, never attempted damage or a new
// effective-heal proc. The input caps and real hunt replay are both exercised.
equal(compactLifestealRecoveryV2(.12,{hp:20,maxHp:100,actualDamage:50}),6,'authored Blood Rend rate');
equal(compactLifestealRecoveryV2(.12,{hp:20,maxHp:100,actualDamage:50,companionDamage:10}),4.8,'exclude companion portion');
equal(compactLifestealRecoveryV2(.12,{hp:99,maxHp:100,actualDamage:50}),1,'missing HP cap');
equal(compactLifestealRecoveryV2(.12,{hp:20,maxHp:100,actualDamage:0}),0,'miss or absorbed damage never heals');
equal(compactLifestealRecoveryV2(.12,{hp:0,maxHp:100,actualDamage:50}),0,'no revival');
equal(compactLifestealRecoveryV2(.21,{hp:20,maxHp:100,actualDamage:50}),0,'untrusted rate fails closed');
const bloodProfile:CompactSkillProfileV2={...directProfile,classId:'DREADGUARD',direct:[{...directProfile.direct[0],name:'Soul Rend',lifestealPct:.12}]};
for(const lane of ['hunt','story'] as const)assertCompactRuntimeSupportV2(bloodProfile,lane);
const bloodPlan=regionalHuntPlan({...huntOptions,hitChance:.55,monsterHp:1000,compactSkills:bloodProfile});
ok(bloodPlan.strikes.some(x=>x.lifesteal&&x.damage>0),'landed direct selected ability has recovery metadata');
ok(!bloodPlan.strikes.some(x=>x.lifesteal&&(x.missed||x.damage<=0||x.actor!=='player')),'miss and nonplayer damage cannot attach recovery');
const bloodBase=createCharacter(newGame(0),'DREADGUARD','Blood Rend Fixture');
bloodBase.account.longTermAccountScopeId='blood-rend-owner';
const bloodEffects={maxHpFlat:500};
const bloodHp=effectiveStats(bloodBase,bloodEffects).hp;
const injuredBlood:GameState={...bloodBase,character:{...bloodBase.character!,currentHp:Math.floor(bloodHp*.5)},activity:{kind:'combat',targetId:'MOSS_RAT',startedAtMs:1000,lastClaimAtMs:1000,sessionKills:0,soloHuntTreeV2:{accountId:'blood-rend-owner',characterId:bloodBase.character!.id,buildRevision:1,effects:bloodEffects,compactSkills:bloodProfile}}};
let bloodAt=0,bloodAmount=0;
for(let at=1100;at<25000;at+=100){
 const frame=activeCombatHitProjection(injuredBlood,at)!;
 const restored=frame.lastSkillEffects.find(e=>e.name==='Soul Rend'&&e.kind==='heal'&&(e.amount??0)>0);
 if(restored){bloodAt=at;bloodAmount=restored.amount??0;break;}
}
ok(bloodAt>0&&bloodAmount>0,'actual Blood Rend hunt restores HP');
const bloodWhole=claimActivity(injuredBlood,bloodAt+250);
const bloodBefore=claimActivity(injuredBlood,bloodAt-100);
const bloodAfter=claimActivity(JSON.parse(JSON.stringify(bloodBefore.state)),bloodAt+250);
ok(Math.abs((bloodAfter.reward.endHp??0)-(bloodWhole.reward.endHp??0))<1e-6,'lifesteal survives split claim exactly once');
equal(bloodBefore.reward.kills+bloodAfter.reward.kills,bloodWhole.reward.kills,'lifesteal does not duplicate encounter rewards');
equal(bloodAfter.reward.nextCombatEnemyHp,bloodWhole.reward.nextCombatEnemyHp,'lifesteal does not change enemy HP');
const noBlood:GameState={...injuredBlood,activity:{...injuredBlood.activity!,soloHuntTreeV2:{...injuredBlood.activity!.soloHuntTreeV2!,compactSkills:{...bloodProfile,direct:[{...bloodProfile.direct[0],lifestealPct:undefined}]}}}};
const noBloodClaim=claimActivity(noBlood,bloodAt+250);
ok((bloodWhole.reward.endHp??0)>(noBloodClaim.reward.endHp??0),'actual settlement gains HP from Blood Rend');
equal(bloodWhole.reward.kills,noBloodClaim.reward.kills,'matched surviving hunt keeps kill cadence');
console.log('PASS actual Blood Rend lifesteal, caps, miss and companion exclusion, split-claim replay');
// Use real regional HP settlement, not a standalone shield estimate. The
// reflecting enemy may die early; the original planned reward boundary stays.
let ironShieldHunt:GameState|undefined,ironReflectAt=0;
for(const def of REGIONAL_COMBAT_FIXTURES.slice(1,7)){
 const base=regionalCombatFixture(def,'underprepared','IRONWARDEN');
 base.account.longTermAccountScopeId='iron-shield-owner';
 const effects={maxHpFlat:500};
 const candidate:GameState={...base,character:{...base.character!,equipment:{},currentHp:Math.floor(effectiveStats({...base,character:{...base.character!,equipment:{}}},effects).hp*.4)},activity:{kind:'combat',targetId:def.monsterId,startedAtMs:1000,lastClaimAtMs:1000,sessionKills:0,soloHuntTreeV2:{accountId:'iron-shield-owner',characterId:base.character!.id,buildRevision:1,effects,compactSkills:shieldReflectProfile}}};
 for(let at=1100;at<61000;at+=200){
  const frame=activeCombatHitProjection(candidate,at)!;
  if(frame.stoppedReason||(frame.cursor.projected.activity?.sessionKills??0)>0)break;
  if(frame.lastSkillEffects.some(e=>e.name==='Reflective Oath'&&e.kind==='damage'&&(e.amount??0)>0)){
   ironShieldHunt=candidate;ironReflectAt=at;break;
  }
 }
 if(ironShieldHunt)break;
}
if(!ironShieldHunt)throw Error('iron_shield_reflection_fixture_missing');
const shieldWhole=claimActivity(ironShieldHunt,ironReflectAt+200);
const shieldFirst=claimActivity(ironShieldHunt,ironReflectAt);
ok((shieldFirst.state.activity?.compactTimedSupportV2?.resource?.stacks??0)>0,'actual absorbed damage persists Guard Marks');
const shieldResumed=claimActivity(JSON.parse(JSON.stringify(shieldFirst.state)),ironReflectAt+200);
equal(shieldFirst.reward.kills+shieldResumed.reward.kills,shieldWhole.reward.kills,'shield reflection cannot duplicate reward claims');
ok(Math.abs((shieldResumed.reward.endHp??0)-(shieldWhole.reward.endHp??0))<1e-6,'shield settlement retains actual HP across reload');
ok(Math.abs((shieldResumed.reward.nextCombatEnemyHp??0)-(shieldWhole.reward.nextCombatEnemyHp??0))<1e-6,'reflection damage is not repeated on replay');
console.log('PASS Ironwarden shield-only hunt reflection and Guard Mark persistence');

// Production-shaped but synthetic legacy-level Dreadguard checkpoint: the
// support recovery receipts showed a near-complete Frostwolf fight with a
// mixed physical/shadow/periodic/heal profile and 1440 raw retaliation bps.
// Never copy a player's identity, inventory, timestamps or actual save here.
const frostProfile:CompactSkillProfileV2={version:COMPACT_SKILL_VERSION_V2,classId:'DREADGUARD',selectedIds:['DG_CHALLENGE:v2:1','DG_SUSTAIN:v2:0','DG_BIND:v2:1'],direct:[
 {id:'DG_CHALLENGE:v2:1',name:'Dread Challenge',damage:[{coeff:.75,channel:'physical'}],priority:95,cooldownMs:9000},
 {id:'DG_BIND:v2:1',name:'Binding Chain',damage:[{coeff:.95,channel:'shadow'}],dots:[{coeff:.12,channel:'physical',tickMs:2000,durationMs:4000}],priority:70,cooldownMs:6500}
],support:[{id:'DG_SUSTAIN:v2:0',name:'Grim Resolve',effects:[{kind:'heal',bonus:.25,coeff:4.0176,belowHpPct:.4}],priority:90,condition:'below50',cooldownMs:7500}],timedSupport:true,statBonus:{hp:.05,speed:0,attack:0,defense:0,healing:0,accuracy:0,critChance:0,critMultiplier:0},unresolved:[],passiveRanks:{}};
assertCompactRuntimeSupportV2(frostProfile,'hunt');
const frostEffects={hasteBps:600,maxHpFlat:15,attackFlat:10,accuracyBps:600,defenseFlat:-2,critChanceBps:25,retaliationBps:1440,shadowDamageBps:1800,healingPowerFlat:-2,damageReductionBps:350};
const frostBase=regionalCombatFixture({regionId:'THAWGATE',regionName:'Frostmarch',monsterId:'FROSTWOLF',level:63,tier:'T5',foodId:'FROSTED_ICEFIN'},'prepared','DREADGUARD');
frostBase.account.longTermAccountScopeId='synthetic-frost-retaliation';
frostBase.character!.currentHp=effectiveStats(frostBase,frostEffects,frostProfile).hp;
frostBase.inventory.stacks=[{itemId:'FROSTED_ICEFIN',quantity:1000}];
const frostStart=1000000;
const frostHunt:GameState={...frostBase,activity:{kind:'combat',targetId:'FROSTWOLF',startedAtMs:frostStart,lastClaimAtMs:frostStart,sessionKills:0,combatTacticId:'balanced',soloHuntRetaliationV2:[],soloHuntTreeV2:{accountId:'synthetic-frost-retaliation',characterId:frostBase.character!.id,buildRevision:1,effects:frostEffects,compactSkills:frostProfile}}};
let frostPartialAt=0;
for(let i=1;i<=180;i++){
 const at=frostStart+i*1000,reward=previewActivityReward(frostHunt,at);
 if(reward.stoppedReason||reward.kills>0)break;
 if((reward.nextProgressFraction??0)>.8&&(reward.nextCombatEnemyHp??0)>0)frostPartialAt=at;
}
ok(frostPartialAt>frostStart,'Frostwolf retaliation resume fixture reaches a late living partial enemy');
const frostPartial=claimActivity(frostHunt,frostPartialAt);
equal(frostPartial.reward.kills,0,'Late partial encounter never awards an early kill');
const frostReload=JSON.parse(JSON.stringify(frostPartial.state)) as GameState;
const frostSaved=JSON.stringify(frostReload);
const frostEnd=frostPartialAt+3*3600000;
const frostOfflinePreview=previewActivityReward(frostReload,frostEnd);
equal(JSON.stringify(frostReload),frostSaved,'Offline reward preview must not modify the saved checkpoint');
const frostOfflineClaim=claimActivity(frostReload,frostEnd);
ok(frostOfflineClaim.reward.kills>0,'Resumed Frostwolf checkpoint can settle subsequent kills');
equal(frostOfflineClaim.reward.kills,frostOfflinePreview.kills,'Reloaded mixed Dreadguard profile: preview and settlement kills');
equal(frostOfflineClaim.reward.xp,frostOfflinePreview.xp,'Reloaded mixed Dreadguard profile: preview and settlement XP');
equal(frostOfflineClaim.reward.gold,frostOfflinePreview.gold,'Reloaded mixed Dreadguard profile: preview and settlement Gold');
equal(frostOfflineClaim.reward.nextCombatEnemyHp,frostOfflinePreview.nextCombatEnemyHp,'Reloaded mixed Dreadguard profile: enemy HP');
const badFrost={...frostReload,activity:{...frostReload.activity!,soloHuntRetaliationV2:[{atMs:frostPartialAt+60000,amount:1}]}};
let invalidHistory=false;try{claimActivity(badFrost,frostPartialAt+1000);}catch(e){invalidHistory=e instanceof Error&&e.message==='invalid_solo_retaliation_history';}
// A saved hunt may never lock its player out, so an unreadable history settles.
// It counts as a budget that was just spent, never as fresh retaliation damage.
ok(!invalidHistory,'An unreadable retaliation history never blocks a settlement');
const frostSettled=claimActivity(badFrost,frostEnd).reward;
ok(frostSettled.kills<=frostOfflineClaim.reward.kills&&frostSettled.xp<=frostOfflineClaim.reward.xp&&frostSettled.gold<=frostOfflineClaim.reward.gold,'Repaired retaliation history never pays more than the readable save');
console.log('PASS production-shaped synthetic Frostwolf retaliation checkpoint, offline replay and safe history repair');
