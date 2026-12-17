import type {GameState,QueuedActivity,ActiveActivity,ActivityQueueGoal} from './types';
import {activityQueueCapacity,activityQueueGoalCurrentValue,activityQueueHandoffStatus,normalizeActivityQueue,queuedActivityReadiness} from './activity-queue';
import {GATHERING} from '../content/skills';
import {HERB_NODES} from '../content/herbalism';
import {MONSTERS} from '../content/monsters';
import {FAITH_TIERS} from '../content/faith';
import {alchemyRecipeDef} from '../content/alchemy';
import {processingRecipeDef} from './processing';
import {characterTargetEta,combatBaselineProjection,gatheringBalanceProjection,skillTargetEta} from './balance-projection';
import {professionActionPace} from './profession-action-pace';
import {mealSpeedFactor} from './meal-buffs';
import {dailySupplySpeedMultiplier} from './daily-supplies';
import {combatSustainProjection} from './game';

export interface QueueTimeEstimate {currentSeconds?:number;entrySeconds:Array<number|undefined>;totalSeconds?:number;conditional:boolean;manualHandoff:boolean}
function finite(seconds:number|undefined){return seconds!==undefined&&Number.isFinite(seconds)&&seconds>=0?seconds:undefined;}
function goalSeconds(state:GameState,entry:QueuedActivity,goal:ActivityQueueGoal,active?:ActiveActivity,nowMs=Date.now()):number|undefined{
 if(goal.kind==='duration_seconds')return active?Math.max(0,goal.value-(nowMs-(active.queueGoalStartedAtMs??active.startedAtMs))/1000):goal.value;
 if(entry.kind==='combat'){
  const monster=MONSTERS.find(row=>row.id===entry.targetId);if(!monster)return undefined;
  const hunt=!monster.boss?combatSustainProjection(state,monster.id,1,{nowMs,tacticId:entry.combatTacticId,freshHunt:!active}):undefined;
  const pace=hunt?{cycleSeconds:hunt.killCycleSeconds,xpPerHour:hunt.xpPerHour}:combatBaselineProjection(monster);
  if(goal.kind==='next_cycle')return pace.cycleSeconds;
  if(goal.kind==='session_kills')return Math.max(0,goal.value-Math.max(0,(active?.sessionKills??0)-(active?.queueGoalKillsAtStart??0)))*pace.cycleSeconds;
  if(goal.kind==='character_level')return characterTargetEta(state,goal.value,pace.xpPerHour).etaSeconds;
 }
 if(entry.kind==='gathering'){
  const node=[...GATHERING,...HERB_NODES].find(row=>row.id===entry.targetId);if(!node)return undefined;
  const pace=gatheringBalanceProjection(state,node,0,nowMs);
  if(goal.kind==='next_cycle')return pace.cycleSeconds;
  if(goal.kind==='skill_level')return skillTargetEta(state,node.skillId,goal.value,pace.xpPerHour).etaSeconds;
  if(goal.kind==='item_quantity'){
   const stored=activityQueueGoalCurrentValue(state,{...entry,goal});
   if(stored===undefined||pace.runtimeItemsPerHour<=0)return undefined;
   return Math.max(0,goal.value-stored)*3600/pace.runtimeItemsPerHour;
  }
 }
 return undefined;
}
function plannedSeconds(state:GameState,entry:QueuedActivity,nowMs:number){
 if(entry.goal)return goalSeconds(state,entry,entry.goal,undefined,nowMs);
 if(entry.kind==='alchemy'||entry.kind==='processing'){
  const recipe=entry.kind==='alchemy'?alchemyRecipeDef(entry.targetId):processingRecipeDef(entry.targetId);
  return recipe&&entry.craftBatchCount!==undefined?entry.craftBatchCount*professionActionPace(state,recipe,'batch').cycleSeconds/dailySupplySpeedMultiplier(state,'crafting_speed',0):undefined;
 }
 if(entry.kind==='faith'&&typeof entry.faithPracticeCount==='number'){
  const tier=FAITH_TIERS.find(row=>row.id===entry.targetId);return tier?entry.faithPracticeCount*tier.seconds/mealSpeedFactor(state.character,'noncombat'):undefined;
 }
 return undefined;
}
function currentSeconds(state:GameState,active:ActiveActivity,nowMs:number):number|undefined{
 const batch=active.processing??active.brew;
 if(batch)return Math.max(0,batch.remainingBatches-(active.progressFraction??0))*batch.cycleSeconds/dailySupplySpeedMultiplier(state,'crafting_speed',0);
 if(active.faithPractice){
  const tier=FAITH_TIERS.find(row=>row.id===active.faithPractice?.tierId);
  return tier?Math.max(0,active.faithPractice.remainingPractices-active.faithPractice.progressFraction)*tier.seconds/mealSpeedFactor(state.character,'noncombat'):undefined;
 }
 const entry:QueuedActivity={kind:active.kind==='combat'?'combat':active.kind==='exploration'?'exploration':'gathering',targetId:active.targetId};
 if(active.queueGoal&&active.queueGoalCompletedAtMs===undefined)return goalSeconds(state,entry,active.queueGoal,active,nowMs);
 const hunt=active.huntGoal;
 if(hunt&&active.queueGoalCompletedAtMs===undefined&&(hunt.kind==='duration_seconds'||hunt.kind==='session_kills'))return goalSeconds(state,entry,{kind:hunt.kind,value:hunt.value},active,nowMs);
 return undefined;
}
/** Read-only projection. Does not spend resources, simulate future rewards or promise a wall-clock finish.
 * All non-duration rates use today's snapshot. Missing/unknown goals remain unknown rather than becoming zero. */
export function estimateActivityQueue(state:GameState,nowMs=Date.now()):QueueTimeEstimate{
 const queue=normalizeActivityQueue(state.character?.activityQueue,activityQueueCapacity(state)),active=state.activity;
 const handoff=activityQueueHandoffStatus(state,nowMs);
 const current=active?finite(currentSeconds(state,active,nowMs)):0;
 const entrySeconds=queue.map(entry=>finite(plannedSeconds(state,entry,nowMs)));
 const manualHandoff=!!active&&queue.length>0&&!handoff.armed;
 const conditional=queue.some(entry=>!queuedActivityReadiness(state,entry,true,nowMs).ready||entry.goal?.kind!=='duration_seconds')||!!active||!!state.character?.activityQueuePausedReason;
 const allKnown=current!==undefined&&entrySeconds.every((seconds):seconds is number=>seconds!==undefined);
 return {currentSeconds:current,entrySeconds,totalSeconds:!manualHandoff&&allKnown?current+entrySeconds.reduce<number>((total,seconds)=>total+(seconds??0),0):undefined,conditional,manualHandoff};
}
