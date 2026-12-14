/** Candidate adapter: the new board shares canonical companion validation but
 * does not add its definitions to legacy weekly missions or grant live rewards.
 */
import type {CompanionMissionDefinition} from '../companions/domain';
import {validateCompanionMissionDefinitionTeam} from '../companions/assignments';
import {ROTATING_EXPEDITION_TEMPLATES,type ExpeditionTemplate} from './rotating-expedition-catalogue-review';
import {consumeExpeditionOffer,rollExpeditionRareDiscovery,type ExpeditionBoard} from './rotating-expedition-board-review';
import {scoutingRepeatXp} from './scouting-xp-policy';
type TeamContext=Omit<Parameters<typeof validateCompanionMissionDefinitionTeam>[1],'companionIds'>;
export function rotatingExpeditionDefinition(t:ExpeditionTemplate):CompanionMissionDefinition{
 return {id:t.id,name:t.name,originId:t.originId,missionVersion:1,durationMs:t.minutes*60000,
 minCompanions:t.minimumCompanions,maxCompanions:t.maximumCompanions,minimumLevel:t.minimumCompanionLevel,minimumPenLevel:t.minimumCampLevel,
 recommendedPower:Math.round(t.minimumCompanions*(450+t.minimumCompanionLevel*100)),
 ...(t.requiredRole?{requiredRoles:{[t.requiredRole]:1}}:{}),
 ...(t.bonusRegionalAffinity?{bonusOriginId:t.originId}:{}),
 costs:{gold:t.goldCost},baseRewards:{gold:t.rewards.gold,companionEssence:t.rewards.essence,companionXp:t.rewards.companionXp,bondXp:t.rewards.bondXp,materials:{...t.rewards.materials}},
 bondstoneEligible:t.difficulty==='elite'||t.difficulty==='legendary'};
}
export function eligibleRotatingExpeditionTemplates(input:TeamContext&{releasedDiscoveredRoutes:readonly string[];explorationLevel:number}):string[]{
 const routes=new Set(input.releasedDiscoveredRoutes);
 const ids=Object.keys(input.owned);
 return ROTATING_EXPEDITION_TEMPLATES.filter(t=>{
  if(!routes.has(t.routeId)||input.explorationLevel<t.minimumExplorationLevel||(input.expeditionPensLevel??0)<t.minimumCampLevel)return false;
  const mission=rotatingExpeditionDefinition(t);
  const candidates=ids.filter(id=>input.owned[id].level>=t.minimumCompanionLevel&&!input.equippedCompanionIds.has(id)&&!input.unavailableCompanionIds?.has(id)&&!input.lockedTrialCompanionIds?.has(id));
  function visit(start:number,team:string[]):boolean{
   if(team.length>=mission.minCompanions&&validateCompanionMissionDefinitionTeam(mission,{...input,companionIds:team}).ok)return true;
   if(team.length>=mission.maxCompanions)return false;
   for(let i=start;i<candidates.length;i++)if(visit(i+1,[...team,candidates[i]]))return true;
   return false;
  }
  return visit(0,[]);
 }).map(t=>t.id);
}
/** Pure reservation candidate. Must be called under the authoritative account
 * transaction, with wallet, custody, capacity and XP slot checked by caller.
 * Persist the board and private receipt together, or neither. No I/O here.
 */
export function prepareRotatingExpeditionReservation(board:ExpeditionBoard,input:TeamContext&{accountId:string;offerId:string;assignmentId:string;companionIds:string[];now:number;secret:string;earnExplorationXp:boolean;releasedDiscoveredRoutes:readonly string[];explorationLevel:number}){
 const offer=board.offers.find(o=>o.offerId===input.offerId);
 if(!offer||offer.startedAssignmentId)throw Error('expedition_offer_unavailable');
 const t=offer.template;
 if(!input.releasedDiscoveredRoutes.includes(t.routeId)||input.explorationLevel<t.minimumExplorationLevel)throw Error('expedition_route_unavailable');
 const mission=rotatingExpeditionDefinition(t);
 const check=validateCompanionMissionDefinitionTeam(mission,input);
 if(!check.ok)throw Error(check.reason);
 const next=consumeExpeditionOffer(board,input);
 const privateRareDiscovery=rollExpeditionRareDiscovery({accountId:input.accountId,assignmentId:input.assignmentId,offer,secret:input.secret});
 return {board:next,privateReceipt:{assignmentId:input.assignmentId,offerId:offer.offerId,mission:structuredClone(mission),companionIds:[...input.companionIds],grade:check.grade,bonusRequirementMet:check.bonusRequirementMet,explorationXp:input.earnExplorationXp?scoutingRepeatXp(t.routeId,t.minutes,'camp'):0,privateRareDiscovery}};
}
