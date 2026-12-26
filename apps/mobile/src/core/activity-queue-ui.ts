/** Presentation-only hours planner. The shared queue runtime remains backward-compatible with already persisted goals. */
import type {ActivityQueueGoal,GameState,GatheringSkillId,QueuedActivity} from './types';
import {GATHERING} from '../content/skills';
import {HERB_NODES} from '../content/herbalism';
import {MONSTERS} from '../content/monsters';
import {activityQueueAvailableRegions,activityQueueCapacity,currentActivityNeedsQueueHandoff,normalizeActivityQueue,normalizeActivityQueueGoal,queuedActivityReadiness} from './activity-queue';
export const QUEUE_HOUR_PRESETS=[2,4,6] as const;
export type HoursQueueKind='combat'|'gathering';
export type HoursQueueSkill='all'|GatheringSkillId;
export const HOURS_QUEUE_SKILLS=['all','mining','woodcutting','fishing','herbalism'] as const;
export type HoursQueueCandidate={entry:QueuedActivity;name:string;level:number;skillId?:GatheringSkillId;itemId?:string};
export function hoursQueueGoal(raw:string|number):ActivityQueueGoal|undefined{
 const str=String(raw).trim().replace(',','.');if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(str))return undefined;
 const hours=Number(str);return hours>=.01&&hours<=30?normalizeActivityQueueGoal({kind:'duration_seconds',value:Math.round(hours*3600)}):undefined;
}
export function newHoursQueueJob(entry:QueuedActivity,raw:string|number):QueuedActivity|undefined{
 const goal=hoursQueueGoal(raw);if(!goal||(entry.kind!=='combat'&&entry.kind!=='gathering'))return undefined;
 return {kind:entry.kind,targetId:entry.targetId,goal,...(entry.kind==='combat'?{huntGoalId:'open' as const,...(entry.combatTacticId?{combatTacticId:entry.combatTacticId}:{})}:{})};
}
/** Use actual unlocked region set; entitlement permits planning, not automatic travel or skill/enemy unlocks. */
export function hoursQueueGroups(state:GameState,kind:HoursQueueKind,skill:HoursQueueSkill='all'){
 const available=activityQueueAvailableRegions(state),regions=[...available.filter(z=>z.id===state.currentRegionId),...available.filter(z=>z.id!==state.currentRegionId)];
 return regions.map(region=>({region,rows:(kind==='combat'?MONSTERS.filter(m=>!m.boss&&m.zone===region.name&&state.unlockedMonsterIds.includes(m.id)).map(m=>({entry:{kind:'combat',targetId:m.id},name:m.name,level:m.level} as HoursQueueCandidate)):[...GATHERING,...HERB_NODES].filter(n=>n.zoneId===region.id&&(skill==='all'||n.skillId===skill)&&(state.skills.find(s=>s.skillId===n.skillId)?.level??1)>=n.unlockLevel).map(n=>({entry:{kind:'gathering',targetId:n.id},name:n.name,level:n.unlockLevel,skillId:n.skillId as GatheringSkillId,itemId:n.itemId} as HoursQueueCandidate)))})).filter(group=>group.rows.length>0);
}
export type QueueCurrentHandoff={targetId:string;goal?:ActivityQueueGoal;keepCurrentRunning?:true};
export function needsHoursHandoff(state:GameState){return currentActivityNeedsQueueHandoff(state)&&!!state.activity&&!state.activity.queueGoal&&!state.activity.huntGoal&&state.activity.queueGoalCompletedAtMs===undefined;}
export function canSetHoursHandoff(state:GameState){return !!state.activity&&['combat','mining','woodcutting','fishing','herbalism'].includes(state.activity.kind)&&!state.activity.queueGoal&&!state.activity.huntGoal&&state.activity.queueGoalCompletedAtMs===undefined;}
export function hoursQueueHandoff(state:GameState,choice:'stop'|'keep',raw:string|number):QueueCurrentHandoff|undefined{
 if(!needsHoursHandoff(state)||!state.activity)return undefined;
 if(choice==='keep'||!canSetHoursHandoff(state))return {targetId:state.activity.targetId,keepCurrentRunning:true};
 const goal=hoursQueueGoal(raw);return goal?{targetId:state.activity.targetId,goal}:undefined;
}
export function canStartHoursQueueNow(state:GameState,job:QueuedActivity){return !state.activity&&!state.character?.classTraining&&!normalizeActivityQueue(state.character?.activityQueue,activityQueueCapacity(state)).length&&queuedActivityReadiness(state,job,false).ready;}
/** Recheck after the separate add receipt; do not use queue_start to replace another activity or skip another job. */
export function canStartSavedHoursJob(state:GameState,job:QueuedActivity){
 const rows=normalizeActivityQueue(state.character?.activityQueue,activityQueueCapacity(state));return !state.activity&&!state.character?.classTraining&&rows.length===1&&rows[0].kind===job.kind&&rows[0].targetId===job.targetId&&rows[0].goal?.kind==='duration_seconds'&&rows[0].goal?.value===job.goal?.value&&rows[0].combatTacticId===job.combatTacticId&&rows[0].huntGoalId===job.huntGoalId&&queuedActivityReadiness(state,rows[0],false).ready;
}
