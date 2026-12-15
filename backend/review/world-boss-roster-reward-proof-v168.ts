/** Transaction-local per-lane reward proof. Never a replacement for the
 * canonical claim or an independent reward writer. */
import type {GameState,RewardBundle} from '../../apps/mobile/src/core/types';
import type {GameCommandResult} from '../../apps/mobile/src/core/game-commands';
import {claimActivity} from '../../apps/mobile/src/core/game';
import {GATHERING} from '../../apps/mobile/src/content/skills';
import {HERB_NODES} from '../../apps/mobile/src/content/herbalism';
import {gatheringActivityKind} from '../../apps/mobile/src/core/account-exploration-progress';
import {affinityXpRemainderKey} from '../../apps/mobile/src/core/class-skill-affinities';
import {professionMasteryMultipliers} from '../../apps/mobile/src/core/profession-mastery-v40';
import {characterPermanentMultipliers} from '../../apps/mobile/src/core/permanent-boosts';
import {offlineCapSeconds} from '../../apps/mobile/src/core/offline-cap';
import {worldBossGatheringRateHookV126} from '../../apps/mobile/src/core/world-boss-gathering-curve-v126';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import type {Snapshot} from './world-boss-gathering-settlement-v126';
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const digest=(v:unknown)=>enemyV2SnapshotDigest(v??null);
const LOCAL=new Set(['character','inventory','overflow','activity','outOfCombatSinceMs','outOfCombatRegenRemainder','currentRegionId','quests','unlockedMonsterIds','exploredRouteIds','defeatedBossIds','skills','otherCharacters','account','rewardRemainders']);
const accountShared=(s:GameState)=>Object.fromEntries(Object.entries(s.account).filter(([k])=>k!=='professionMasteryByAction'&&k!=='longTermMetrics'));
const saveShared=(s:GameState)=>Object.fromEntries(Object.entries(s).filter(([k])=>!LOCAL.has(k)));
function supported(s:GameState){
 const c=s.character,a=s.activity;
 if(!c||!a||!gatheringActivityKind(a.kind)||a.guardCheckpointReviewV2||a.queueManaged||a.queueGoal||a.queueGoalCompletedAtMs!==undefined||c.activityQueue?.length||c.activityQueueCombatRecovery||c.activeIdleRuleIdV40||c.classTraining||c.activeMealBuff||s.account.equipmentCraftingQueue?.length)return;
 return [...GATHERING,...HERB_NODES].find(n=>n.id===a.targetId&&n.skillId===a.kind);
}
function remainderValues(values:Record<string,number>|undefined,keys:readonly string[]){
 return keys.map(k=>[k,values?.[k]??0]);
}
function rewardView(reward:RewardBundle,keys:readonly string[]){
 const {nextRewardRemainders,...rest}=reward;
 // Plain gathering without queue/meal segmentation must not conceal a
 // different subclaim or an unexpected reward remainder mutation.
 if(reward.activityResults?.length)return fail('roster_reward_proof_segments_unsupported');
 return {...rest,nextRewardRemainders:remainderValues(nextRewardRemainders,keys)};
}
function rateInputs(s:GameState,targetId:string){
 return {offlineCap:offlineCapSeconds(s),permanent:characterPermanentMultipliers(s),mastery:professionMasteryMultipliers(targetId,s.account.professionMasteryByAction?.[targetId])};
}
function monotonicCounters(before:Record<string,number>|undefined,after:Record<string,number>|undefined){
 return Object.entries(before??{}).every(([k,n])=>Number.isSafeInteger(n)&&n>=0&&Number.isSafeInteger(after?.[k])&&after![k]>=n)&&Object.values(after??{}).every(n=>Number.isSafeInteger(n)&&n>=0);
}
function monotonicMastery(before:GameState,after:GameState){
 const a=before.account.professionMasteryByAction??{},b=after.account.professionMasteryByAction??{};
 return Object.entries(b).every(([k,r])=>r.actionId===k&&Number.isSafeInteger(r.points)&&r.points>=0&&Number.isSafeInteger(r.updatedAtMs)&&r.updatedAtMs>=0)&&
 Object.entries(a).every(([k,r])=>b[k]?.points>=r.points&&b[k].updatedAtMs>=r.updatedAtMs);
}
export type GatheringRewardProofV168=Readonly<{accountId:string;characterId:string;targetId:string;now:number;activityDigest:string;snapshotDigest:string|null;keys:readonly string[];rateDigest:string;rewardDigest:string}>;
export function captureGatheringRewardProofV168(s:GameState,snapshot:Snapshot|null,now:number):GatheringRewardProofV168|undefined{
 const node=supported(s),c=s.character,a=s.activity,accountId=s.account.longTermAccountScopeId;
 if(!node||!c||!a||!accountId)return;
 if(now<a.lastClaimAtMs||!Number.isSafeInteger(now)||!!snapshot!==(a.kind!=='herbalism'))return fail('roster_reward_proof_scope');
 if(snapshot&&(snapshot.frozen.accountId!==accountId||snapshot.frozen.characterId!==c.id||snapshot.frozen.targetId!==a.targetId||snapshot.frozen.skill!==a.kind||snapshot.frozen.startedAtMs!==a.startedAtMs))return fail('roster_reward_proof_scope');
 const keys=[node.itemId,affinityXpRemainderKey(c.id,node.skillId)];
 const result=claimActivity(structuredClone(s),now,undefined,snapshot?worldBossGatheringRateHookV126(snapshot.frozen):undefined);
 // The shadow claim is discarded. No mutation, account ledger or item
 // routing from this result is ever used in a real commit.
 if(result.reward.activityResults?.length)return;
 return Object.freeze({accountId,characterId:c.id,targetId:a.targetId,now,activityDigest:digest(a),snapshotDigest:snapshot?.digest??null,keys:Object.freeze(keys),rateDigest:digest(rateInputs(s,a.targetId)),rewardDigest:digest(rewardView(result.reward,keys))});
}
export function assertGatheringSharedInputsV168(proof:GatheringRewardProofV168,before:GameState,after:GameState){
 if(!supported(before)||!supported(after)||before.character?.id!==proof.characterId||after.character?.id!==proof.characterId||before.account.longTermAccountScopeId!==proof.accountId||after.account.longTermAccountScopeId!==proof.accountId||digest(before.activity)!==proof.activityDigest||digest(after.activity)!==proof.activityDigest||
 digest(saveShared(before))!==digest(saveShared(after))||digest(accountShared(before))!==digest(accountShared(after))||!monotonicMastery(before,after)||!monotonicCounters(before.account.longTermMetrics,after.account.longTermMetrics)||
 digest(remainderValues(before.rewardRemainders,proof.keys))!==digest(remainderValues(after.rewardRemainders,proof.keys))||
 digest(rateInputs(before,proof.targetId))!==digest(rateInputs(after,proof.targetId)))return fail('roster_reward_proof_shared_inputs_changed');
}
export function assertGatheringRewardProofV168(proof:GatheringRewardProofV168,s:GameState,snapshot:Snapshot|null,now:number,result?:GameCommandResult){
 if(now!==proof.now||!supported(s)||s.character?.id!==proof.characterId||s.account.longTermAccountScopeId!==proof.accountId||digest(s.activity)!==proof.activityDigest||(snapshot?.digest??null)!==proof.snapshotDigest||digest(rateInputs(s,proof.targetId))!==proof.rateDigest)return fail('roster_reward_proof_scope_changed');
 const reward=result?result.reward:claimActivity(structuredClone(s),now,undefined,snapshot?worldBossGatheringRateHookV126(snapshot.frozen):undefined).reward;
 if(!reward||digest(rewardView(reward,proof.keys))!==proof.rewardDigest)return fail('roster_reward_proof_reward_changed');
}
