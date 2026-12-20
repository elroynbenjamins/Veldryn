import {accountExplorationLevelFromXp} from './progression';
import {SCOUT_ROUTES,scoutingAvailability,type ScoutState} from './exploration-scouting-review';
import {scoutingCampCapacitySources} from '../../../../backend/src/server/exploration/scouting-camp-capacity';
import type {ScoutingSnapshotProjection} from '../../../../backend/src/server/exploration/scouting-types';
export const SCOUTING_ONLINE_VIEW_RELEASED=false as const;
export function scoutingOnlineView(snapshot:ScoutingSnapshotProjection,characterId:string){
 if(!snapshot?.account||!snapshot.character||snapshot.character.characterId!==characterId)throw Error('scouting_snapshot_owner_mismatch');
 const assignments=snapshot.assignments.map(a=>({...a,otherCharacter:a.characterId!==characterId}));
 // Capacity is projected by the server; the breakdown is recomputed from the same
 // module so the screen can say which slots came from the camp and which were earned.
 const {facility:facilitySlots,milestones:milestoneSlots,nextMilestoneLevel}=scoutingCampCapacitySources(snapshot.camp.level,accountExplorationLevelFromXp(snapshot.account.xp));
 const campSources={facilitySlots,milestoneSlots,nextMilestoneLevel};
 return {
  source:'server' as const,
  account:{id:snapshot.account.accountId,level:accountExplorationLevelFromXp(snapshot.account.xp),xp:snapshot.account.xp,retainedSlots:snapshot.account.retainedSlots,discoveries:snapshot.account.creditedDiscoveryIds.length},
  character:{id:characterId,regions:[...snapshot.character.retainedRegionIds],areas:[...snapshot.character.retainedAreaIds],routes:[...snapshot.character.discoveredRouteIds]},
  camp:{...snapshot.camp,free:Math.max(0,snapshot.camp.capacity-snapshot.camp.active),...campSources},
  assignments,
  legacyReports:snapshot.legacyReports,
  characterSlotContribution:0 as const,
 };
}

/** Server projection only. Does not fabricate a receipt or grant a quest.
 * No prompts to start another XP assignment when any character owns the slot. */
export function scoutingOnlineTutorial(snapshot:ScoutingSnapshotProjection,accountId:string,characterId:string,nowMs:number,starterQuestActive:boolean){
 if(!accountId||snapshot.account.accountId!==accountId||snapshot.character.characterId!==characterId||!Number.isSafeInteger(nowMs)||nowMs<0)throw Error('scouting_snapshot_owner_mismatch');
 const active=snapshot.assignments.filter(a=>a.status==='active'||a.status==='completed');
 const training=active.find(a=>a.explorationXp>0);
 const routeName=(id?:string|null)=>SCOUT_ROUTES.find(r=>r.id===id)?.name;
 if(training){
  const label=routeName(training.routeId)??'Scouting assignment';
  if(training.characterId!==characterId)return {phase:'other_character',title:'Training on another character',body:'Switch to the character that sent the scout to collect its report. Only one XP assignment can run per account.',label,assignmentId:training.assignmentId} as const;
  const ends=Date.parse(training.endsAt);
  if(!Number.isFinite(ends))return {phase:'unavailable',title:'Refresh your report',body:'The assignment timer could not be verified.',label} as const;
  if(training.status==='completed'||ends<=nowMs)return {phase:'claim',title:'Your report is ready',body:'Collect the report in Exploration to record your discovery and XP.',label,assignmentId:training.assignmentId} as const;
  return {phase:'wait',title:'Your scout is exploring',body:'You can gather, craft or hunt while the scout is away.',label,assignmentId:training.assignmentId,remainingSeconds:Math.ceil((ends-nowMs)/1000)} as const;
 }
 if(!starterQuestActive)return undefined;
 if(snapshot.character.discoveredRouteIds.some(id=>id==='SCOUT_GREENFIELDS'||id==='SCOUT_IRONWOOD'))return {phase:'story',title:'First exploration complete',body:'Check your story objective in the Journal. Further discoveries, travel and combat access are separate.',label:'Asterfall Journal'} as const;
 const state:ScoutState={accountId,characterId,explorationLevel:accountExplorationLevelFromXp(snapshot.account.xp),explorationXp:snapshot.account.xp,discoveredRouteIds:snapshot.character.discoveredRouteIds,visitedZoneIds:snapshot.character.retainedRegionIds,retainedPrerequisiteRouteIds:snapshot.character.retainedPrerequisiteRouteIds??[]};
 const starter=SCOUT_ROUTES.filter(r=>r.legacyId==='SCOUT_GREENFIELDS');
 const next=starter.find(r=>scoutingAvailability(state,r,'route')==='available');
 if(next)return {phase:'route',title:'Map your next route',body:'Choose an available companion. First-time route mapping is guaranteed and no food is needed.',label:next.name,routeId:next.id} as const;
 return {phase:'unavailable',title:'Refresh Exploration',body:'Your next route could not be verified. No progress has been changed.',label:'Routes'} as const;
}
