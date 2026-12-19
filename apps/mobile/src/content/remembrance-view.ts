import type {RemembranceKind} from './remembrance-policy';

export const CHRONICLE_DURATION_KEYS=["duration_combat","duration_mining","duration_woodcutting","duration_fishing","duration_herbalism","duration_smithing","duration_cooking","duration_tailoring","duration_enchanting","duration_alchemy","duration_faith","duration_training","duration_exploration"] as const;
export const CHRONICLE_SNAPSHOT_KEYS=["charactersOwned","highestCombatLevel","petsOwned","companionsOwned","uniqueBossesDefeated","uniqueMonstersUnlocked","highestSkillLevel","totalSkillLevels"] as const;
export type ChronicleMetricKey='monstersDefeated'|'foodEaten'|'oreMined'|'woodCollected'|'fishCaught'|'herbsGathered'|'itemsCrafted'|'professionActions'|'estimatedOnlineSeconds'|'activitySeconds'|'activeDays'|'recordedActiveDays'|'longestActiveStreak'|'charactersCreated'|'craftingActions'|'scoutingClaims'|'explorationRoutesCompleted'|'explorationSurveysCompleted'|'companionMissionsCompleted'|'companionTrainingCompleted'|'dungeonCompletions'|'charactersOwned'|'highestCombatLevel'|'petsOwned'|'companionsOwned'|'uniqueBossesDefeated'|'uniqueMonstersUnlocked'|'highestSkillLevel'|'totalSkillLevels'|typeof CHRONICLE_DURATION_KEYS[number];
export interface ChronicleMetric{key:ChronicleMetricKey;value:number;coverage:'complete'|'partial'|'snapshot';trackedSinceMs:number}
export type ChronicleView=
 | {status:'closed'}
 | {status:'sealed';revealsAtMs:number;serverNowMs:number}
 | {status:'pending';revealsAtMs:number}
 | {status:'not_applicable'}
 | {status:'ready';year:number;cutoffAtMs:number;accountCreatedAtMs:number;metrics:readonly ChronicleMetric[]};
export interface RemembranceShopRow{rewardId:string;status:'available'|'owned'|'spent'|'closed'|'ineligible'}
export interface RemembranceFestivalView{
 /** Verified authenticated response, scoped by the caller to the current account. */
 accountId:string;year:2026;phase:'festival'|'claiming';serverNowMs:number;claimsEndAtMs:number;
 remaining:Readonly<Record<RemembranceKind,number>>;
 offers:readonly RemembranceShopRow[];
 chronicle:ChronicleView;
}
