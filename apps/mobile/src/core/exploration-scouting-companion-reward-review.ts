import {scoutingCompanionXp} from '../../../../backend/src/server/exploration/scouting-xp-policy';
/** Hidden adapter around the existing companion reward engine.
 * Trusted secret seed and owned roster are supplied at reservation, never by a player.
 * No live dispatch, storage or reward grants. */
import {claimCompanionDefinitionAssignment} from '../../../../backend/src/server/companions/assignments';
import {companionMission} from '../../../../backend/src/server/companions/content';
import {companionTrialWeekKey} from '../../../../backend/src/server/companions/trial-season';
import {awardCompanionXpServer,awardCompanionBondXpServer} from '../../../../backend/src/server/companions/progression-v2';
import type {CompanionAssignment,CompanionAssignmentReward,CompanionMissionDefinition,OwnedCompanionSnapshot,CompanionOverflowState} from '../../../../backend/src/server/companions/domain';
import {companionMasteryCompanionXp} from './companion-mastery';
import {companionHousingTier,companionHousingTrainingXpMultiplier} from './companion-housing';
import type {GameState} from './types';
import {executeCompanionActivity} from './companion-runtime';
export const SCOUT_COMPANION_REWARD_RELEASED=false as const;
export type FrozenScoutReward={missionId:string;missionVersion:number;companionIds:readonly string[];grade:'C'|'B'|'A'|'S';reward:CompanionAssignmentReward;missionTerms?:{durationMs:number;originId?:string;name?:string}};
export function freezeScoutCompanionReward(input:{missionId:string;assignmentId:string;companionIds:readonly string[];owned:Record<string,OwnedCompanionSnapshot>;startedAt:number;endsAt:number;serverSeed:string},trustedDefinition?:CompanionMissionDefinition):FrozenScoutReward{
 const m=trustedDefinition??companionMission(input.missionId);
 if(!m||m.id!==input.missionId||!input.serverSeed||input.serverSeed.length<32||!Number.isSafeInteger(input.startedAt)||!Number.isSafeInteger(input.endsAt)||input.endsAt<=input.startedAt||input.companionIds.length===0||new Set(input.companionIds).size!==input.companionIds.length||input.companionIds.some(id=>!input.owned[id]))throw Error('invalid_reward_reservation');
 const assignment:CompanionAssignment={assignmentId:input.assignmentId,missionId:m.id,missionVersion:m.missionVersion,companionIds:[...input.companionIds],startedAt:new Date(input.startedAt).toISOString(),endsAt:new Date(input.endsAt).toISOString(),seed:input.serverSeed,status:'completed'};
 // Evaluate grade, regional requirements, specialty multipliers and random
 // eligibility at reservation against a frozen roster. Do not expose the seed
 // or random results before completion; cap rare reward at actual claim week.
 const result=claimCompanionDefinitionAssignment(m,{assignment,owned:input.owned,serverNowMs:input.endsAt,bondstonesClaimedThisWeek:0});
 const reward=structuredClone(result.reward);
 reward.companionXp=scoutingCompanionXp(reward.companionXp);
 if(reward.companionXpById)reward.companionXpById=Object.fromEntries(Object.entries(reward.companionXpById).map(([id,xp])=>[id,scoutingCompanionXp(xp)]));
 return {missionId:m.id,missionVersion:m.missionVersion,companionIds:[...input.companionIds],grade:result.assignment.performanceGrade!,reward,...(trustedDefinition?{missionTerms:{durationMs:m.durationMs,originId:m.originId,name:m.name}}:{})};
}
// 2.0: two guaranteed Bondstones per account/week through qualifying scouting,
// plus at most one bonus from the original rare roll. Legacy assignments retain
// their old claim rules and must share the authoritative account/week counter.
export const SCOUT_BONDSTONE_WEEKLY_GUARANTEE=2;
export const SCOUT_BONDSTONE_WEEKLY_CAP=3;
export const SCOUT_BONDSTONE_MIN_DURATION_MS=2*3600_000;
export type ScoutBondstoneWeek={week:string;used:number};
export function settleScoutRareReward(frozen:FrozenScoutReward,previous:ScoutBondstoneWeek|undefined,now:number){
 const week=companionTrialWeekKey(now),used=previous?.week===week?Math.max(0,Math.floor(previous.used)):0;
 const mission=companionMission(frozen.missionId);
 const qualifies=frozen.missionTerms?frozen.missionTerms.durationMs>=SCOUT_BONDSTONE_MIN_DURATION_MS:!!mission&&mission.missionVersion===frozen.missionVersion&&mission.durationMs>=SCOUT_BONDSTONE_MIN_DURATION_MS;
 const guaranteed=qualifies&&used<SCOUT_BONDSTONE_WEEKLY_GUARANTEE?1:0;
 const rare=Math.min(1,Math.max(0,frozen.reward.bondstones));
 const amount=Math.max(0,Math.min(SCOUT_BONDSTONE_WEEKLY_CAP-used,guaranteed+rare));
 const reward=structuredClone(frozen.reward);
 // Keep the legacy inventory identifier so stored materials remain spendable.
 // Grant one material per settled Bondstone, including rare bonuses; a lucky
 // early roll must not reduce the weekly material budget.
 if(amount>0)reward.materials={...reward.materials,TRIAL_SANCTUARY_MATERIAL:(reward.materials.TRIAL_SANCTUARY_MATERIAL??0)+amount};
 return {reward:{...reward,bondstones:amount},weekly:{week,used:used+amount}};
}
export function applyScoutCompanionProgress(input:{owned:Record<string,OwnedCompanionSnapshot>;reward:CompanionAssignmentReward;companionIds:readonly string[];essence:number;overflow?:CompanionOverflowState;masteryXp?:number;housingTiers?:GameState['account']['companionHousingTiers'];bondHallLevel?:number;now:number}){
 const owned={...input.owned};let essence=input.essence+input.reward.companionEssence,overflow=input.overflow;
 for(const id of input.companionIds){
  if(!owned[id])throw Error('companion_not_owned');
  const baseXp=input.reward.companionXpById?.[id]??0,baseBond=input.reward.bondXpById?.[id]??0;
  const xp=Math.round(companionMasteryCompanionXp(baseXp,input.masteryXp)*companionHousingTrainingXpMultiplier(companionHousingTier(id,input.housingTiers)));
  const bond=Math.round(baseBond*(1+Math.max(0,Math.min(3,input.bondHallLevel??0))*.05));
  const r=awardCompanionXpServer({progress:owned[id],amount:xp,companionEssence:essence,overflow,serverNowMs:input.now});
  owned[id]=awardCompanionBondXpServer(r.progress,bond);essence=r.companionEssence;overflow=r.overflow;
 }
 return {owned,essence,overflow};
}
/** Existing expeditions retain their original version, seed, times and reward
 * rules. Reuse the original claim path; no new Exploration XP or cost debit.
 * Caller must load authoritative account state and serialize its transaction. */
export function claimLegacyScoutingReport(input:GameState,assignmentId:string,now:number):GameState{
 if(!input.character||!assignmentId||!Number.isSafeInteger(now)||now<0)throw Error('invalid_legacy_claim');
 const a=input.account.companionAssignments?.find(x=>x.assignmentId===assignmentId);
 if(!a)throw Error('legacy_assignment_missing');
 if(a.status==='claimed')return input;
 if(a.status==='cancelled'||!Number.isFinite(Date.parse(a.endsAt))||now<Date.parse(a.endsAt))throw Error('legacy_assignment_not_ready');
 return executeCompanionActivity(input,'companion_assignment_claim',{id:assignmentId},now);
}
