import type {CompanionMissionDefinition,CompanionMissionRequirement,OwnedCompanionSnapshot} from '../companions/domain';
import type {ExpeditionTemplate} from './rotating-expedition-catalogue-review';
import {generatedRoleAffinityRequirements} from '../companions/content';
import {companionMissionForRoster} from '../companions/assignments';
export function rotatingExpeditionDefinition(t:ExpeditionTemplate):CompanionMissionDefinition{
 return {id:t.id,name:t.name,originId:t.originId,missionVersion:1,durationMs:t.minutes*60000,
 minCompanions:t.minimumCompanions,maxCompanions:t.maximumCompanions,minimumLevel:t.minimumCompanionLevel,minimumPenLevel:t.minimumCampLevel,
 recommendedPower:Math.round(t.minimumCompanions*(450+t.minimumCompanionLevel*100)),
 ...(t.requiredRole?{requiredRoles:{[t.requiredRole]:1}}:{}),
 // Only what the server froze into the offer counts, so the app and the server always check the same slots.
 ...(t.requirements?.length?{requirements:t.requirements}:{}),
 ...(t.bonusRegionalAffinity?{bonusOriginId:t.originId}:{}),
 costs:{gold:t.goldCost},baseRewards:{gold:t.rewards.gold,companionEssence:t.rewards.essence,companionXp:t.rewards.companionXp,bondXp:t.rewards.bondXp,materials:{...t.rewards.materials}},
 bondstoneEligible:t.difficulty==='elite'||t.difficulty==='legendary'};
}
/** The seeded role and affinity slots of a contract. Its authored required role is not repeated. */
export function rolledExpeditionRequirements(t:ExpeditionTemplate):CompanionMissionRequirement[]{
 return generatedRoleAffinityRequirements({seed:t.id,durationMs:t.minutes*60000,minCompanions:t.minimumCompanions,elite:t.difficulty==='elite'||t.difficulty==='legendary',excludeRoles:t.requiredRole?[t.requiredRole]:undefined});
}
/** The slots this player gets, as far as the owned companions can fill them. */
export function expeditionRequirementsForRoster(t:ExpeditionTemplate,owned:Record<string,OwnedCompanionSnapshot>):CompanionMissionRequirement[]{
 return companionMissionForRoster({...rotatingExpeditionDefinition({...t,requirements:undefined}),generatedRequirements:rolledExpeditionRequirements(t)},owned).requirements??[];
}
