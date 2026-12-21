import type {ActiveActivity,RewardBundle} from './types';
import type {WelcomeBackProgressReport} from './welcome-back-v46';
import {skillXpForNextLevel,gatheringSkillXpForNextLevel,totalXpAtLevel,gatheringTotalXpAtLevel} from './progression';
import {PROFESSION_MASTERY_MAX_RANK,masteryPointsForRank,professionMasteryRank} from './profession-mastery-v40';

const SKILL_MAX_LEVEL=100;
const clamp01=(value:number)=>Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;

/**
 * Progress inside the level reached after the away session. `gainedFrom` is
 * where this session's gain starts inside that same level: 0 when the skill
 * levelled up, otherwise the pre-session position.
 */
export interface WelcomeBackProgressBar{level:number;next?:number;fraction:number;gainedFrom:number;maxed:boolean}

const GATHERING_SKILL_IDS=new Set(['mining','woodcutting','fishing','herbalism']);
export function skillProgressBar(row:WelcomeBackProgressReport['skillChanges'][number]):WelcomeBackProgressBar{
 const level=row.afterLevel;
 if(level>=SKILL_MAX_LEVEL)return {level,fraction:1,gainedFrom:row.beforeLevel>=SKILL_MAX_LEVEL?1:0,maxed:true};
 const isGathering=GATHERING_SKILL_IDS.has(row.skillId);
 const floor=isGathering?gatheringTotalXpAtLevel(level):totalXpAtLevel(level),need=Math.max(1,isGathering?gatheringSkillXpForNextLevel(level):skillXpForNextLevel(level));
 const afterXp=row.afterXp??floor,beforeXp=row.beforeXp??Math.max(floor,afterXp-row.xpGained);
 const fraction=clamp01((afterXp-floor)/need);
 const gainedFrom=row.beforeLevel<level?0:Math.min(fraction,clamp01((beforeXp-floor)/need));
 return {level,next:level+1,fraction,gainedFrom,maxed:false};
}

export function masteryProgressBar(row:WelcomeBackProgressReport['masteryChanges'][number]):WelcomeBackProgressBar{
 const afterPoints=row.afterPoints??masteryPointsForRank(row.afterRank),rank=professionMasteryRank(afterPoints);
 if(rank>=PROFESSION_MASTERY_MAX_RANK)return {level:rank,fraction:1,gainedFrom:row.beforeRank>=PROFESSION_MASTERY_MAX_RANK?1:0,maxed:true};
 const floor=masteryPointsForRank(rank),need=Math.max(1,masteryPointsForRank(rank+1)-floor);
 const beforePoints=row.beforePoints??Math.max(floor,afterPoints-row.pointsGained);
 const fraction=clamp01((afterPoints-floor)/need);
 const gainedFrom=row.beforeRank<rank?0:Math.min(fraction,clamp01((beforePoints-floor)/need));
 return {level:rank,next:rank+1,fraction,gainedFrom,maxed:false};
}

export type WelcomeBackStatusTone='good'|'warning';
export interface WelcomeBackStatus{
 tone:WelcomeBackStatusTone;
 /** Which sentence to show; the UI owns localisation. */
 kind:'running'|'queue_running'|'queue_goals_done'|'queue_paused'|'queue_waiting'|'stopped'|'finished';
 reason?:string;
 /** The kind of the activity still running after a queue, for "Still {activity}". */
 continuingKind?:string;
}

/**
 * One headline status for the away session, worst news first: a paused queue
 * or a stopped activity matters more than "still running".
 */
export function welcomeBackStatus(reward:RewardBundle,activity:ActiveActivity|null,report?:WelcomeBackProgressReport):WelcomeBackStatus{
 const current=reward.continuingActivity;
 if(reward.activityResults){
  if(reward.queuePausedReason)return {tone:'warning',kind:current?'queue_waiting':'queue_paused',reason:reward.queuePausedReason};
  if(current)return {tone:'good',kind:current.queueGoalsCompleted?'queue_goals_done':'queue_running',continuingKind:current.kind};
  const lastStop=[...reward.activityResults].reverse().find(row=>row.reward.stoppedReason)?.reward.stoppedReason;
  return lastStop?{tone:'warning',kind:'stopped',reason:lastStop}:{tone:'good',kind:'finished'};
 }
 const stop=reward.stoppedReason??report?.stopReason;
 if(stop)return {tone:'warning',kind:'stopped',reason:stop};
 if(reward.goalReached)return {tone:'good',kind:'finished'};
 return {tone:'good',kind:activity?'running':'finished'};
}

/** Whole XP per hour of settled time; undefined when the session is too short to be meaningful. */
export function welcomeBackXpPerHour(reward:RewardBundle):number|undefined{
 const seconds=reward.qualifyingActivitySeconds??reward.elapsedSeconds;
 if(!Number.isFinite(seconds)||seconds<300||!Number.isFinite(reward.xp)||reward.xp<=0)return undefined;
 return Math.round(reward.xp/(seconds/3600));
}

/** Share of the away time each queued segment took, for the timeline strip. Sums to 1 when any time passed. */
export function queueSegmentShares(reward:RewardBundle):number[]{
 const rows=reward.activityResults??[],total=rows.reduce((sum,row)=>sum+Math.max(0,row.reward.elapsedSeconds||0),0);
 if(total<=0)return rows.map(()=>rows.length?1/rows.length:0);
 return rows.map(row=>Math.max(0,row.reward.elapsedSeconds||0)/total);
}
