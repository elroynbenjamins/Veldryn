/** Review-only boundary for the actual persisted global activity controller.
 * Never normalize away unknown goals, active reservations, or pending rows.
 * The legacy controller must continue owning existing work until drained.
 * No global route registration, save rewrite, queue import, or reward grants.
 */
import type {QueuedActivity,ActivityQueueGoal} from '../../../../apps/mobile/src/core/types';
import {TRAINING_GATHER_SOURCES} from './equipment-crafting-v2-training-gathering';
import {processingRecipe} from './equipment-crafting-v2-training-catalogue';
import {TRAINING_QUEUE_MAX_SECONDS} from './equipment-crafting-v2-training-queue';
type Json=Record<string,unknown>;
const obj=(x:unknown):Json|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Json:null;
const kinds:ReadonlySet<QueuedActivity['kind']>=new Set(['combat','gathering','faith','exploration','alchemy','processing']);
const goals:ReadonlySet<ActivityQueueGoal['kind']>=new Set(['duration_seconds','item_quantity','skill_level','session_kills']);
type PendingReview={index:number;kind:string|null;targetId:string|null;durationSeconds:number|null;disposition:'duration_candidate'|'legacy_only'|'invalid'};
export function reviewGlobalActivityBoundary(state:unknown){
 const s=obj(state),c=obj(s?.character);
 if(!s||!c)throw Error('eq2_global_boundary_invalid_save');
 const reasons:string[]=[],pending:PendingReview[]=[];
 if(s.activity!==null)reasons.push('legacy_activity_not_drained');
 const faith=obj(c.faith);
 if(faith?.practice!==undefined&&faith.practice!==null)reasons.push('legacy_faith_reservation');
 if(c.classTraining!==undefined&&c.classTraining!==null)reasons.push('legacy_class_training');
 if(c.activityQueueCombatRecovery!==undefined&&c.activityQueueCombatRecovery!==null)reasons.push('legacy_combat_recovery');
 if(c.activityQueuePausedReason!==undefined&&c.activityQueuePausedReason!==null&&c.activityQueuePausedReason!=='')reasons.push('legacy_queue_paused');
 const queue=c.activityQueue;
 if(queue!==undefined){
  if(!Array.isArray(queue))reasons.push('legacy_queue_invalid');
  else{
   if(queue.length)reasons.push('legacy_queue_not_drained');
   // Do not truncate to the new capacity; even excess rows need preservation.
   for(let index=0;index<queue.length;index++){
    const entry=obj(queue[index]),g=obj(entry?.goal);
    const kind=typeof entry?.kind==='string'?entry.kind:null,targetId=typeof entry?.targetId==='string'?entry.targetId:null;
    const validKind=kind!==null&&kinds.has(kind as QueuedActivity['kind']);
    const validGoal=entry?.goal===undefined||(g!==null&&goals.has(g.kind as ActivityQueueGoal['kind'])&&typeof g.value==='number'&&Number.isSafeInteger(g.value)&&g.value>0);
    let disposition:PendingReview['disposition']='legacy_only',durationSeconds:number|null=null;
    if(!entry||!validKind||!targetId||!validGoal)disposition='invalid';
    else if(g?.kind==='duration_seconds'&&typeof g.value==='number'&&g.value<=TRAINING_QUEUE_MAX_SECONDS){
     durationSeconds=g.value;
     // Keep unknown modifiers and unsupported goal/target shapes on legacy.
     const exact=Object.keys(entry).every(k=>['kind','targetId','goal'].includes(k))&&Object.keys(g).every(k=>['kind','value'].includes(k));
     const recipe=kind==='processing'?processingRecipe(targetId):undefined;
     if(exact&&(kind==='gathering'&&TRAINING_GATHER_SOURCES.some(x=>x.nodeId===targetId)||recipe&&g.value>=recipe.seconds))disposition='duration_candidate';
    }
    pending.push({index,kind,targetId,durationSeconds,disposition});
   }
  }
 }
 return {owner:reasons.length?'legacy':'idle_unassigned',reasons,pending,canStartRehearsal:reasons.length===0,authorizesGlobalMount:false as const,releaseEnabled:false as const};
}
