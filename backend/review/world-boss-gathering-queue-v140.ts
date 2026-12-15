/** V140 gathering-only queue handoff preparation.
 * Unmounted: caller owns the same account/normal-save transaction, all-mode
 * custody proof and the final atomic snapshot commit. No DB reads in the
 * synchronous game reducer. Mixed queues and untracked starts fail closed.
 */
import {assertFaithCustodyV170,assertFaithLaunchV170} from './world-boss-faith-custody-v170';
import {isMixedQueueEntryV163,isMixedQueueActivityV163,verifyMixedQueueCombatV163,type MixedQueuePolicyV163} from './world-boss-mixed-queue-v163';
import type {GameState,ActiveActivity,QueuedActivity} from '../../apps/mobile/src/core/types';
import type {GatheringRateReview,QueueBoundaryReview} from '../../apps/mobile/src/core/game';
import {GATHERING} from '../../apps/mobile/src/content/skills';
import type {FrozenGatheringRateReview} from '../../apps/mobile/src/core/gathering-activity-snapshot-review';
import {worldBossGatheringRateHookV126} from '../../apps/mobile/src/core/world-boss-gathering-curve-v126';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import type {WorldBossGatheringSkillV64} from '../src/server/combat/world-boss-gathering-loot-v64';
import {freezeWorldBossGatheringRateV125} from './world-boss-gathering-rate-v125';
import {seal,type Snapshot} from './world-boss-gathering-settlement-v126';
export const WORLD_BOSS_GATHERING_QUEUE_V140_LIVE=false as const;
const SKILLS:readonly string[]=['mining','woodcutting','fishing'];
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const key=(kind:string,target:string,start:number)=>JSON.stringify([kind,target,start]);
function nodeFor(target:string){
 const node=GATHERING.find(n=>n.id===target&&SKILLS.includes(n.skillId));
 if(!node)return fail('gathering_queue_target_unsupported');
 return node;
}
function exactActivity(a:ActiveActivity,f:FrozenGatheringRateReview){
 return a.kind===f.skill&&a.targetId===f.targetId&&a.startedAtMs===f.startedAtMs&&
  Number.isSafeInteger(a.lastClaimAtMs)&&a.lastClaimAtMs>=a.startedAtMs;
}
export async function prepareWorldBossGatheringQueueV140(sql:WorldBossSqlV110,input:{
 accountId:string;characterId:string;state:GameState;previous:Snapshot|null;nowMs:number;
 /** Required: existing transaction-verified activity custody, including
  * current queue and all possible target skills. No generic idle default. */
 verifyQueueAuthority:()=>Promise<boolean>;
 mixed?:MixedQueuePolicyV163;
}){
 const {accountId,characterId,state,previous,nowMs,mixed}=input;
 if(state.character?.id!==characterId||!Number.isSafeInteger(nowMs)||nowMs<0||
  state.character.classTraining||!mixed&&state.character.activityQueueCombatRecovery||typeof input.verifyQueueAuthority!=='function')return fail('gathering_queue_unverified');
 await sql.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
 if(await input.verifyQueueAuthority()!==true)return fail('gathering_queue_unverified');
 if(mixed)assertFaithCustodyV170(state);
 const entries=state.character.activityQueue??[];
 if(!Array.isArray(entries)||entries.length>50||entries.some(e=>!e||(mixed?!isMixedQueueEntryV163(e):e.kind!=='gathering')))return fail('gathering_queue_mixed_unsupported');
 if(state.activity&&(!mixed||SKILLS.includes(state.activity.kind))){
  if(!previous||previous.frozen.accountId!==accountId||previous.frozen.characterId!==characterId||
   seal(previous.frozen).digest!==previous.digest||!exactActivity(state.activity,previous.frozen)||state.activity.lastClaimAtMs>nowMs)return fail('gathering_snapshot_required');
 }else if(previous)return fail('gathering_snapshot_changed');
 if(mixed&&state.activity&&(!isMixedQueueActivityV163(state.activity)||state.activity.lastClaimAtMs>nowMs))return fail('gathering_queue_activity_unverified');
 // Preload exact ownership for every distinct queued target before invoking
 // the reducer. Tools remain dynamic at each settled boundary; equipment
 // rates are not taken from a client or reused across different skills.
 const candidates=new Map<string,FrozenGatheringRateReview>();
 for(const targetId of [...new Set(entries.filter(e=>e.kind==='gathering'&&(!mixed||GATHERING.some(n=>n.id===e.targetId&&SKILLS.includes(n.skillId)))).map(e=>e.targetId))]){
  const n=nodeFor(targetId);
  const p=await freezeWorldBossGatheringRateV125(sql,{accountId,characterId,skill:n.skillId as WorldBossGatheringSkillV64,
   activityId:'wb140-preload:'+characterId+':'+targetId,targetId,startedAtMs:nowMs,
   baseActionSeconds:n.seconds,toolTimeMultiplier:1,existingRateMultiplier:1});
  candidates.set(targetId,p.frozen);
 }
 const bindings=new Map<string,FrozenGatheringRateReview>();
 if(previous)bindings.set(key(previous.frozen.skill,previous.frozen.targetId,previous.frozen.startedAtMs),previous.frozen);
 const launched:{targetId:string;startedAtMs:number;activityId:string}[]=[];
 const boundaryReview:QueueBoundaryReview=(settled:GameState,entry:QueuedActivity,atMs:number)=>{
  if(settled.character?.id!==characterId||settled.activity||settled.character.classTraining||!mixed&&settled.character.activityQueueCombatRecovery||
   (mixed?!isMixedQueueEntryV163(entry):entry.kind!=='gathering')||!Number.isSafeInteger(atMs)||atMs<0||atMs>nowMs)return fail('gathering_queue_boundary_unverified');
  if(mixed&&entry.kind==='faith')assertFaithLaunchV170(settled);
  const template=candidates.get(entry.targetId);
  if(mixed&&entry.kind==='combat'&&(!mixed.allowNewCombat||atMs<mixed.combatAuthorityFromMs))throw Error('Queued combat build is not ready. Refresh the build before continuing.');
  if(!template){if(mixed&&isMixedQueueEntryV163(entry))return settled;return fail('gathering_queue_boundary_unverified');}
  if(entry.kind!=='gathering')return fail('gathering_queue_boundary_unverified');
  const k=key(template.skill,entry.targetId,atMs);
  // A repeated boundary can be evaluated by the existing queue reducer.
  // Never bind one identity to two different gear receipts.
  const existing=bindings.get(k);
  if(existing){
   if(existing.equippedReceiptDigest!==template.equippedReceiptDigest)return fail('gathering_queue_boundary_conflict');
  }else{
   const activityId='wb140:'+characterId+':'+atMs+':'+enemyV2SnapshotDigest([template.skill,entry.targetId]).slice(0,20);
   const frozen={...template,activityId,startedAtMs:atMs};
   bindings.set(k,frozen);launched.push({targetId:entry.targetId,startedAtMs:atMs,activityId});
  }
  return settled;
 };
 boundaryReview.onOfflineRebase=(before,after,discardedMs)=>{
  if(mixed&&!SKILLS.includes(before.kind)){
   if(!isMixedQueueActivityV163(before)||after.kind!==before.kind||after.targetId!==before.targetId||after.startedAtMs!==before.startedAtMs+discardedMs||after.lastClaimAtMs!==nowMs||!Number.isSafeInteger(discardedMs)||discardedMs<=0)return fail('gathering_queue_rebase_unverified');
   return;
  }
  const prior=bindings.get(key(before.kind,before.targetId,before.startedAtMs));
  if(!prior||!exactActivity(before,prior)||!Number.isSafeInteger(discardedMs)||discardedMs<=0||
   after.kind!==before.kind||after.targetId!==before.targetId||after.startedAtMs!==before.startedAtMs+discardedMs||
   after.lastClaimAtMs!==nowMs||after.startedAtMs>after.lastClaimAtMs)return fail('gathering_queue_rebase_unverified');
  const next={...prior,startedAtMs:after.startedAtMs},k=key(after.kind,after.targetId,after.startedAtMs),existing=bindings.get(k);
  if(existing&&enemyV2SnapshotDigest(existing)!==enemyV2SnapshotDigest(next))return fail('gathering_queue_boundary_conflict');
  bindings.set(k,next);
 };
 if(mixed){
  boundaryReview.onStarted=(started,entry,atMs)=>{
   const a=started.activity;
   if(started.character?.id!==characterId||!a||!isMixedQueueActivityV163(a)||a.targetId!==entry.targetId||a.startedAtMs!==atMs||a.lastClaimAtMs!==atMs)return fail('gathering_queue_boundary_unverified');
   assertFaithCustodyV170(started);
   if(entry.kind==='combat')verifyMixedQueueCombatV163(started,atMs,mixed);
   else if(entry.kind==='gathering'?!['mining','woodcutting','fishing','herbalism'].includes(a.kind):a.kind!==entry.kind)return fail('gathering_queue_boundary_unverified');
  };
  boundaryReview.onGoalReset=(before,after,atMs)=>{
   if(atMs!==nowMs||before.lastClaimAtMs!==atMs||after.lastClaimAtMs!==atMs||after.startedAtMs!==atMs||before.kind!==after.kind||before.targetId!==after.targetId||!isMixedQueueActivityV163(before))return fail('gathering_queue_goal_boundary_unverified');
   if(!SKILLS.includes(before.kind))return;
   const prior=bindings.get(key(before.kind,before.targetId,before.startedAtMs));
   if(!prior||!exactActivity(before,prior))return fail('gathering_queue_goal_boundary_unverified');
   const rebased={...prior,startedAtMs:atMs},k=key(after.kind,after.targetId,atMs),existing=bindings.get(k);
   if(existing&&enemyV2SnapshotDigest(existing)!==enemyV2SnapshotDigest(rebased))return fail('gathering_queue_boundary_conflict');
   bindings.set(k,rebased);
  };
 }
 const binding=(s:GameState)=>{
  const a=s.activity;
  if(s.character?.id!==characterId||!a||!SKILLS.includes(a.kind)||s.character.classTraining||!mixed&&s.character.activityQueueCombatRecovery)return fail('gathering_queue_activity_unverified');
  const f=bindings.get(key(a.kind,a.targetId,a.startedAtMs));
  if(!f||!exactActivity(a,f)||a.lastClaimAtMs>nowMs)return fail('gathering_queue_activity_unverified');
  return f;
 };
 const rateReview:GatheringRateReview=s=>mixed&&s.activity?.kind==='herbalism'?{rateMultiplier:1,xpMultiplier:1,rareChanceMultiplier:1}:worldBossGatheringRateHookV126(binding(s),{verifiedQueueBoundary:true})(s);
 return {boundaryReview,rateReview,
  /** A boundary callback only proposes a launch. Persist only the actual
   * final reducer activity, not every attempted/failed readiness check.
   * Only the reducer's exact reported offline-cap rebase can change a
   * binding's start timestamp while retaining its original activity ID. */
  finalSnapshot(result:GameState):Snapshot|null{
   if(mixed)assertFaithCustodyV170(result);
   if(result.character?.id!==characterId||result.character.classTraining||!mixed&&result.character.activityQueueCombatRecovery||
    result.character.activityQueue?.some(e=>mixed?!isMixedQueueEntryV163(e):e.kind!=='gathering'||!GATHERING.some(n=>n.id===e.targetId&&SKILLS.includes(n.skillId))))return fail('gathering_queue_result_unverified');
   if(mixed&&result.activity&&!SKILLS.includes(result.activity.kind)){
    if(!isMixedQueueActivityV163(result.activity)||result.activity.lastClaimAtMs>nowMs)return fail('gathering_queue_result_unverified');
    return null;
   }
   return result.activity?seal(binding(result)):null;
  },
  readLaunches:()=>launched.map(l=>({...l}))
 };
}
