/** Hidden read model: display only; no command or route registration. */
import {SCOUT_ROUTES,scoutingAvailability,scoutingPrerequisiteMet,type ScoutState,type ScoutAuthority,type ScoutReceipt} from './exploration-scouting-review';
import {SCOUT_OPTIONAL_MISSIONS} from './exploration-scouting-missions-review';
import {scoutingCampOverview} from './exploration-scouting-economy-review';
import {explorationGatheringSpeedBonus,explorationScoutingSpeedMultiplier} from '../content/exploration';
import {explorationDiscoveryCollection} from './exploration-discovery-review';
import type {AccountExploration} from './exploration-account-review';
import {SCOUTING_ELITES,scoutingEliteAccessReview,type EliteDiscoveryEvidence,type EliteCharacterAccess} from '../../../../backend/src/server/exploration/scouting-elite-review';
import {SPECIAL_SCOUTING_MISSIONS,specialScoutingCollection,specialScoutingMilestones,type LandmarkEvidence} from '../../../../backend/src/server/exploration/scouting-special-missions-review';
export const SCOUT_BOARD_RELEASED=false as const;
export function scoutingBoardReview(state:ScoutState,authority:ScoutAuthority,receipts:readonly ScoutReceipt[],pensLevel:number,now:number,account?:AccountExploration,claimedCollectionIds:readonly string[]=[],eliteEvidence:readonly EliteDiscoveryEvidence[]=[],eliteAccess?:EliteCharacterAccess,landmarkEvidence:readonly LandmarkEvidence[]=[]){
 const camp=scoutingCampOverview(state,authority,receipts,pensLevel,now);
 const routes=SCOUT_ROUTES.filter(r=>r.released).map(r=>{
  const discovered=state.discoveredRouteIds.includes(r.legacyId),retained=!discovered&&scoutingPrerequisiteMet(state,r.legacyId);
  const discovery=scoutingAvailability(state,r,'route'),practice=scoutingAvailability(state,r,'practice');
  return {id:r.id,name:r.name,region:r.zoneId,requiredLevel:r.requiredExplorationLevel,launchAreaLevel:r.launchAreaLevel,discovered,retained,discovery,practice,baseSeconds:r.seconds,xp:r.xp};
 });
 const missions=SCOUT_OPTIONAL_MISSIONS.map(m=>{
  const r=routes.find(r=>r.id===m.routeId);
  const mapped=r?.discovered===true;
  const requirement=!mapped?'discover_route_first':state.explorationLevel<m.requiredExplorationLevel?'exploration_level':pensLevel<m.minimumPenLevel?'camp_level':camp.free===0?'camp_full':'choose_team';
  return {id:m.missionId,name:m.name,region:r?.region??'',requiredLevel:m.requiredExplorationLevel,durationMs:m.durationMs,minimumCamp:m.minimumPenLevel,requirement,baseGold:m.base.costs.gold,baseEssence:m.base.baseRewards.companionEssence};
 });
 const active=receipts.filter(r=>r.accountId===state.accountId&&r.status==='active').map(r=>({id:r.requestId,name:routes.find(x=>x.id===r.routeId)?.name??r.routeId,remainingMs:Math.max(0,r.endsAt-now),claimable:r.endsAt<=now&&r.characterId===state.characterId,otherCharacter:r.characterId!==state.characterId,kind:'training' as const}));
 const campActive=(authority.campAssignments??[]).filter(a=>a.accountId===state.accountId&&a.status==='active').map(a=>({id:a.assignmentId,name:missions.find(m=>m.id===a.missionId)?.name??SPECIAL_SCOUTING_MISSIONS.find(m=>m.id===a.missionId)?.name??a.missionId,remainingMs:Math.max(0,a.endsAt-now),claimable:a.endsAt<=now&&a.characterId===state.characterId,otherCharacter:a.characterId!==state.characterId,kind:'camp' as const}));
 const collection=account?.accountId===state.accountId?explorationDiscoveryCollection(account,claimedCollectionIds):undefined;
 const elites=SCOUTING_ELITES.map(e=>{const access=scoutingEliteAccessReview(e.id,state.accountId,state.characterId,eliteEvidence,eliteAccess);return {id:e.id,region:e.region,zoneId:e.zoneId,routeId:e.routeId,requiredExplorationLevel:e.explorationLevel,requiredCombatLevel:e.combatLevel,name:access.status==='undiscovered'?null:e.name,location:access.status==='undiscovered'?null:e.location,status:access.status,mayEnter:access.mayEnter};});
 const specialMissions=SPECIAL_SCOUTING_MISSIONS.map(m=>{
  const mapped=routes.some(r=>r.id==='scout2:'+m.routeId&&r.discovered);
  const known=landmarkEvidence.some(e=>e.accountId===state.accountId&&e.missionId===m.id&&e.landmarkId===m.landmark.id&&e.settled===true&&e.discovered===true&&/^[A-Za-z0-9:_-]{1,128}$/.test(e.completionId)&&!!e.characterId);
  const started=(authority.campAssignments??[]).some(a=>a.accountId===state.accountId&&a.missionId===m.id&&a.status==='active');
  const requirement=known?'already_discovered':started?'mission_active':!mapped?'discover_route_first':state.explorationLevel<m.level?'exploration_level':pensLevel<m.camp?'camp_level':camp.free===0?'camp_full':'preview_only';
  return {id:m.id,name:m.name,region:m.zoneId,requiredLevel:m.level,durationMs:m.minutes*60000,minimumCamp:m.camp,goldCost:m.gold,bonusExplorationXp:m.bonusExplorationXp,materials:m.materials,requirement,canDispatch:false as const};
 });
 const landmarks=specialScoutingCollection(state.accountId,landmarkEvidence);
 return {specialMissions,landmarks,landmarkMilestones:specialScoutingMilestones(state.accountId,landmarkEvidence,claimedCollectionIds),elites,collection,released:SCOUT_BOARD_RELEASED,level:state.explorationLevel,xp:state.explorationXp,gatheringBonus:explorationGatheringSpeedBonus(state.explorationLevel),speedBonus:explorationScoutingSpeedMultiplier(state.explorationLevel)-1,camp,routes,missions,active:[...active,...campActive]};
}
export type ScoutingBoardReview=ReturnType<typeof scoutingBoardReview>;

/** Tutorial navigation only. An unavailable target must never produce a dispatch or claim command. */
export const SCOUT_BOARD_TABS=['Routes','Missions','Reports','Collection'] as const;
export type ScoutBoardTab=typeof SCOUT_BOARD_TABS[number];
export function scoutingBoardTutorialTarget(board:ScoutingBoardReview,guide:{beacon:string;routeId?:string}):{tab:ScoutBoardTab;routeId?:string}|undefined{
 switch(guide.beacon){
 case 'scouting-overview':case 'scouting-team':return {tab:'Routes'};
 case 'scouting-dispatch':case 'scouting-practice':case 'scouting-survey':{
  const route=board.routes.find(r=>r.id===guide.routeId);
  if(!route||board.camp.xpSlotBusy)return;
  if(guide.beacon==='scouting-dispatch'&&route.discovery!=='available')return;
  if(guide.beacon==='scouting-practice'&&route.practice!=='available')return;
  if(guide.beacon==='scouting-survey'&&(!route.discovered||route.requiredLevel>board.level))return;
  return {tab:'Routes',routeId:route.id};
 }
 case 'scouting-active':case 'scouting-claim':
  if(!board.active.some(a=>a.kind==='training'&&!a.otherCharacter&&(guide.beacon==='scouting-active'||a.claimable)))return;
  return {tab:'Reports'};
 case 'scouting-collection':
  if(!board.elites.some(e=>e.name!==null))return;
  return {tab:'Collection'};
 default:return;
 }
}
