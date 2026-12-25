import {companionMissionForRoster,companionMissionRequirementSatisfied} from '../../../../backend/src/server/companions/assignments';
import type {CompanionMissionDefinition,CompanionMissionRequirement,OwnedCompanionSnapshot} from '../../../../backend/src/server/companions/domain';
export type ExpeditionSlot=Extract<CompanionMissionRequirement,{type:'role_count'|'affinity_count'}>;
type Owned=Record<string,OwnedCompanionSnapshot>;
/** The roles and affinities a team needs for this mission, exactly as the server checks them. */
export function expeditionSlots(mission:CompanionMissionDefinition,owned:Owned):ExpeditionSlot[]{
 const resolved=companionMissionForRoster(mission,owned);
 const roles=Object.entries(resolved.requiredRoles??{}).flatMap(([role,count]):ExpeditionSlot[]=>count?[{type:'role_count',role:role as 'tank'|'damage'|'support',count}]:[]);
 return [...roles,...(resolved.requirements??[]).filter((r):r is ExpeditionSlot=>r.type==='role_count'||r.type==='affinity_count')];
}
export const slotFilledBy=(slot:ExpeditionSlot,ids:readonly string[],owned:Owned)=>companionMissionRequirementSatisfied(slot,ids,owned);
