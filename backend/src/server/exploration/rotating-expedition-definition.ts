import type {CompanionMissionDefinition} from '../companions/domain';
import type {ExpeditionTemplate} from './rotating-expedition-catalogue-review';
import {generatedRoleAffinityRequirements} from '../companions/content';
export function rotatingExpeditionDefinition(t:ExpeditionTemplate):CompanionMissionDefinition{
 return {id:t.id,name:t.name,originId:t.originId,missionVersion:1,durationMs:t.minutes*60000,
 minCompanions:t.minimumCompanions,maxCompanions:t.maximumCompanions,minimumLevel:t.minimumCompanionLevel,minimumPenLevel:t.minimumCampLevel,
 recommendedPower:Math.round(t.minimumCompanions*(450+t.minimumCompanionLevel*100)),
 ...(t.requiredRole?{requiredRoles:{[t.requiredRole]:1}}:{}),
 // Contracts add seeded role/affinity slots; the authored required role is not repeated.
 requirements:generatedRoleAffinityRequirements({seed:t.id,durationMs:t.minutes*60000,minCompanions:t.minimumCompanions,elite:t.difficulty==='elite'||t.difficulty==='legendary',excludeRoles:t.requiredRole?[t.requiredRole]:undefined}),
 ...(t.bonusRegionalAffinity?{bonusOriginId:t.originId}:{}),
 costs:{gold:t.goldCost},baseRewards:{gold:t.rewards.gold,companionEssence:t.rewards.essence,companionXp:t.rewards.companionXp,bondXp:t.rewards.bondXp,materials:{...t.rewards.materials}},
 bondstoneEligible:t.difficulty==='elite'||t.difficulty==='legendary'};
}
