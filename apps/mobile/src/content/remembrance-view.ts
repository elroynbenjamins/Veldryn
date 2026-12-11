import type {RemembranceKind} from './remembrance-policy';

export const CHRONICLE_POINT_METRICS=["charactersOwned","highestCombatLevel","petsOwned","companionsOwned","uniqueBossesDefeated","uniqueMonstersUnlocked","highestSkillLevel","totalSkillLevels"] as const;
export const CHRONICLE_ACTIVITY_METRICS=["combatSeconds","miningSeconds","woodcuttingSeconds","fishingSeconds","herbalismSeconds","smithingSeconds","cookingSeconds","tailoringSeconds","enchantingSeconds","alchemySeconds","faithSeconds","trainingSeconds","explorationSeconds"] as const;
export const CHRONICLE_METRIC_KEYS=[...["monstersDefeated","foodEaten","oreMined","woodCollected","fishCaught","herbsGathered","itemsCrafted","professionActions","estimatedOnlineSeconds","activitySeconds","activeDays","charactersCreated","craftingActions","explorationRoutesCompleted","explorationSurveysCompleted","companionMissionsCompleted","companionTrainingCompleted","dungeonRunsCompleted"],...CHRONICLE_POINT_METRICS,...CHRONICLE_ACTIVITY_METRICS] as const;
export type ChronicleMetricKey=typeof CHRONICLE_METRIC_KEYS[number];
export function isChroniclePointMetric(key:ChronicleMetricKey){return (CHRONICLE_POINT_METRICS as readonly ChronicleMetricKey[]).includes(key);}
export function isChronicleDurationMetric(key:ChronicleMetricKey){return key==='activitySeconds'||key==='estimatedOnlineSeconds'||(CHRONICLE_ACTIVITY_METRICS as readonly ChronicleMetricKey[]).includes(key);}
export interface ChronicleMetric{key:ChronicleMetricKey;value:number;coverage:'complete'|'partial';trackedSinceMs:number}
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
