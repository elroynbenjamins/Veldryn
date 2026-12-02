import type {RemembranceKind} from './remembrance-policy';

export type ChronicleMetricKey='monstersDefeated'|'foodEaten'|'oreMined'|'woodCollected'|'fishCaught'|'herbsGathered'|'itemsCrafted'|'professionActions'|'estimatedOnlineSeconds'|'activitySeconds'|'activeDays'|'charactersCreated';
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
