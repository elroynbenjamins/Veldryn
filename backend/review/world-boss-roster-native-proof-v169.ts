/** Transaction-local native reward equivalence, not a second grant engine.
 * Keep shared fractional counters and escrow exact; fail closed on unknown
 * shared mutations. All proof simulations run on discarded copies. */
import type {GameState,RewardBundle} from '../../apps/mobile/src/core/types';
import type {GameCommandResult} from '../../apps/mobile/src/core/game-commands';
import {claimActivity,soloHuntEffectiveStats} from '../../apps/mobile/src/core/game';
import {MONSTERS} from '../../apps/mobile/src/content/monsters';
import {isWinterHearthLightRecipe} from '../../apps/mobile/src/core/winter-hearth-2026';
import {affinityXpRemainderKey} from '../../apps/mobile/src/core/class-skill-affinities';
import {professionMasteryMultipliers} from '../../apps/mobile/src/core/profession-mastery-v40';
import {characterPermanentMultipliers} from '../../apps/mobile/src/core/permanent-boosts';
import {companionCombatContribution} from '../../apps/mobile/src/core/combat-companions';
import {monsterMasteryCombatBonuses} from '../../apps/mobile/src/core/monster-mastery';
import {offlineCapSeconds} from '../../apps/mobile/src/core/offline-cap';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import type {Snapshot} from './world-boss-gathering-settlement-v126';
import {assertFaithCustodyV170} from './world-boss-faith-custody-v170';
import type {GatheringRewardProofV168} from './world-boss-roster-reward-proof-v168';
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const digest=(v:unknown)=>enemyV2SnapshotDigest(v??null);
type Mode='combat'|'alchemy'|'processing'|'faith';
const LOCAL=new Set(['character','inventory','overflow','activity','outOfCombatSinceMs','outOfCombatRegenRemainder','currentRegionId','quests','unlockedMonsterIds','exploredRouteIds','defeatedBossIds','skills','otherCharacters','account','rewardRemainders']);
const counters=['longTermMetrics','monsterMasteryPoints','familyMasteryPoints'] as const;
const safeAccount=(s:GameState)=>Object.fromEntries(Object.entries(s.account).filter(([k])=>k!=='professionMasteryByAction'&&!(counters as readonly string[]).includes(k)));
const safeShared=(s:GameState)=>Object.fromEntries(Object.entries(s).filter(([k])=>!LOCAL.has(k)));
function supported(s:GameState):{mode:Mode;keys:string[];recipeId?:string}|undefined{
 const a=s.activity,c=s.character;
 if(!a||!c||a.guardCheckpointReviewV2||a.queueManaged||a.queueGoal||a.queueGoalCompletedAtMs!==undefined||a.huntGoal||c.activityQueue?.length||c.activityQueueCombatRecovery||c.activeIdleRuleIdV40||c.classTraining||c.activeMealBuff||s.account.equipmentCraftingQueue?.length)return;
 if(a.kind==='faith'&&s.account.faithProgress?.version===1&&a.faithPractice){assertFaithCustodyV170(s);return {mode:'faith',keys:['xp:faith:seasonal:'+c.id]};}
 if(a.kind==='combat'&&MONSTERS.some(m=>m.id===a.targetId&&!m.boss))return {mode:'combat',keys:['combat:base-xp-fraction','combat:base-gold-fraction','combat:passive-exploration-xp-tenths']};
 if(a.kind==='alchemy'&&a.brew&&a.brew.recipeId===a.targetId&&Number.isSafeInteger(a.brew.remainingBatches)&&a.brew.remainingBatches>0)return {mode:'alchemy',recipeId:a.brew.recipeId,keys:[a.skillAffinity?affinityXpRemainderKey(c.id,'alchemy'):'xp:alchemy',`mastery:alchemy:${a.brew.recipeId}:yield`]};
 if(a.kind==='processing'&&a.processing&&a.processing.recipeId===a.targetId&&!isWinterHearthLightRecipe(a.processing.recipeId)&&Number.isSafeInteger(a.processing.remainingBatches)&&a.processing.remainingBatches>0)return {mode:'processing',recipeId:a.processing.recipeId,keys:[a.skillAffinity?affinityXpRemainderKey(c.id,a.processing.skillId):`xp:processing:${a.processing.skillId}`,`mastery:processing:${a.processing.recipeId}:yield`]};
}
function remainders(v:Record<string,number>|undefined,keys:readonly string[]){return keys.map(k=>[k,v?.[k]??0]);}
function remainderDelta(before:GameState,after:Record<string,number>|undefined,keys:readonly string[]){
 if(after===undefined)return null;
 const old=before.rewardRemainders??{};
 for(const k of new Set([...Object.keys(old),...Object.keys(after)])){
  if(!keys.includes(k)&&(old[k]??0)!==(after[k]??0))return fail('roster_native_remainder_scope_changed');
 }
 return remainders(after,keys);
}
function rewardView(s:GameState,r:RewardBundle,keys:readonly string[]){
 const {nextRewardRemainders,...rest}=r;
 if(r.activityResults?.length)return fail('roster_native_segments_unsupported');
 return {...rest,nextRewardRemainders:remainderDelta(s,nextRewardRemainders,keys)};
}
function rateView(s:GameState,info:NonNullable<ReturnType<typeof supported>>){
 const base={offline:offlineCapSeconds(s),permanent:characterPermanentMultipliers(s)};
 if(info.mode==='combat'){
  const m=monsterMasteryCombatBonuses(s,s.activity!.targetId);
  return {...base,damageMultiplier:m.damageMultiplier,materialBonus:m.materialBonus,companion:companionCombatContribution(s),stats:soloHuntEffectiveStats(s)};
 }
 if(info.mode==='faith')return {...base,faithProgress:s.account.faithProgress};
 return {...base,mastery:professionMasteryMultipliers(info.recipeId!,s.account.professionMasteryByAction?.[info.recipeId!])};
}
function monotonic(before:Record<string,number>|undefined,after:Record<string,number>|undefined){
 return Object.entries(before??{}).every(([k,n])=>Number.isSafeInteger(n)&&n>=0&&Number.isSafeInteger(after?.[k])&&after![k]>=n)&&Object.values(after??{}).every(n=>Number.isSafeInteger(n)&&n>=0);
}
function masteryMonotonic(a:GameState,b:GameState){
 const old=a.account.professionMasteryByAction??{},next=b.account.professionMasteryByAction??{};
 return Object.entries(next).every(([id,r])=>r.actionId===id&&Number.isSafeInteger(r.points)&&r.points>=0&&Number.isSafeInteger(r.updatedAtMs)&&r.updatedAtMs>=0)&&Object.entries(old).every(([id,r])=>!!next[id]&&next[id].points>=r.points&&next[id].updatedAtMs>=r.updatedAtMs);
}
function laneOutcome(s:GameState,keys:readonly string[]){
 const c=s.character;
 if(!c)return fail('roster_native_lane_missing');
 return {id:c.id,xp:c.xp,level:c.level,gold:c.gold,hp:c.currentHp,activity:s.activity,skills:s.skills,inventory:s.inventory,overflow:s.overflow,bank:s.bank,food:c.equippedFoodId,preparation:c.preparation,classSkills:c.classSkills,classSkillRemainders:c.classSkillRemainders,equippedCombatCompanionId:c.equippedCombatCompanionId,remainders:remainders(s.rewardRemainders,keys),masteryMaterialRemainders:s.account.masteryMaterialRemainders,faith:c.faith,faithProgress:s.account.faithProgress};
}
export type NativeRewardProofV169=Readonly<{mode:Mode;accountId:string;characterId:string;now:number;activityDigest:string;keys:readonly string[];rateDigest:string;rewardDigest:string;outcomeDigest:string}>;
export type RosterRewardProofV169=GatheringRewardProofV168|NativeRewardProofV169;
export function captureNativeRewardProofV169(s:GameState,snapshot:Snapshot|null,now:number,allowFaith=false):NativeRewardProofV169|undefined{
 const info=supported(s),c=s.character,a=s.activity,accountId=s.account.longTermAccountScopeId;
 if(!info||!c||!a||!accountId||info.mode==='faith'&&!allowFaith)return;
 if(snapshot||!Number.isSafeInteger(now)||now<a.lastClaimAtMs)return fail('roster_native_proof_scope');
 const claim=claimActivity(structuredClone(s),now);
 if(claim.reward.activityResults?.length)return;
 return Object.freeze({mode:info.mode,accountId,characterId:c.id,now,activityDigest:digest(a),keys:Object.freeze(info.keys),rateDigest:digest(rateView(s,info)),rewardDigest:digest(rewardView(s,claim.reward,info.keys)),outcomeDigest:digest(laneOutcome(claim.state,info.keys))});
}
export function assertNativeSharedInputsV169(proof:NativeRewardProofV169,before:GameState,after:GameState){
 const a=supported(before),b=supported(after);
 if(!a||!b||a.mode!==proof.mode||b.mode!==proof.mode||before.character?.id!==proof.characterId||after.character?.id!==proof.characterId||before.account.longTermAccountScopeId!==proof.accountId||after.account.longTermAccountScopeId!==proof.accountId||digest(before.activity)!==proof.activityDigest||digest(after.activity)!==proof.activityDigest||
 digest(safeShared(before))!==digest(safeShared(after))||digest(safeAccount(before))!==digest(safeAccount(after))||!masteryMonotonic(before,after)||counters.some(k=>!monotonic(before.account[k],after.account[k]))||
 digest(remainders(before.rewardRemainders,proof.keys))!==digest(remainders(after.rewardRemainders,proof.keys))||digest(rateView(before,a))!==digest(rateView(after,b)))return fail('roster_native_shared_inputs_changed');
}
export function assertNativeRewardProofV169(proof:NativeRewardProofV169,s:GameState,snapshot:Snapshot|null,now:number,result?:GameCommandResult){
 const info=supported(s);
 if(!info||snapshot||now!==proof.now||info.mode!==proof.mode||digest(info.keys)!==digest(proof.keys)||s.character?.id!==proof.characterId||s.account.longTermAccountScopeId!==proof.accountId||digest(s.activity)!==proof.activityDigest||digest(rateView(s,info))!==proof.rateDigest)return fail('roster_native_proof_scope_changed');
 const claim=result??claimActivity(structuredClone(s),now);
 if(proof.mode==='faith')assertFaithCustodyV170(claim.state);
 if(!claim.reward||digest(rewardView(s,claim.reward,proof.keys))!==proof.rewardDigest||digest(laneOutcome(claim.state,proof.keys))!==proof.outcomeDigest)return fail('roster_native_reward_changed');
 remainderDelta(s,claim.state.rewardRemainders,proof.keys);
}
