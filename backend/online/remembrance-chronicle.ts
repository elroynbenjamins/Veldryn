import {REMEMBRANCE_2026 as season} from '../../apps/mobile/src/content/remembrance-policy';

import {CHRONICLE_DURATION_KEYS,CHRONICLE_SNAPSHOT_KEYS} from '../../apps/mobile/src/content/remembrance-view';
import type {ChronicleMetricKey,ChronicleMetric,ChronicleView} from '../../apps/mobile/src/content/remembrance-view';
export type {ChronicleMetricKey,ChronicleMetric,ChronicleView} from '../../apps/mobile/src/content/remembrance-view';
export interface ChronicleSnapshot {
 accountId:string;year:number;cutoffAtMs:number;accountCreatedAtMs:number;
 /** The actual capture may be delayed; source cutoff still must be exact. */
 capturedAtMs:number;
 metrics:readonly ChronicleMetric[];
}
const metricKeys=new Set<ChronicleMetricKey>(['monstersDefeated','foodEaten','oreMined','woodCollected','fishCaught','herbsGathered','itemsCrafted','professionActions','estimatedOnlineSeconds','activitySeconds','activeDays','recordedActiveDays','longestActiveStreak','charactersCreated','craftingActions','scoutingClaims','explorationRoutesCompleted','explorationSurveysCompleted','companionMissionsCompleted','companionTrainingCompleted','dungeonCompletions',...CHRONICLE_DURATION_KEYS,...CHRONICLE_SNAPSHOT_KEYS]);
const snapshotKeys=new Set<ChronicleMetricKey>(CHRONICLE_SNAPSHOT_KEYS);
function validTime(value:number){return Number.isSafeInteger(value)&&value>=0;}

/** Private repository contract. The caller must pass the authenticated account ID.
 * No implementation may build a snapshot from mutable live state after cutoff.
 * The snapshot writer must use an immutable, verified, cutoff-bounded source.
 */
export interface ChronicleRepository{
 readFrozen(accountId:string,year:number):Promise<ChronicleSnapshot|null>;
}

/** Server-only reveal projection. Before midnight the repository is not even read.
 * Account IDs and capture metadata are deliberately not returned to clients.
 */
export async function readRemembranceChronicle(input:{
 accountId:string;serverNowMs:number;accountCreatedAtMs:number;eventReleased:boolean;repository:ChronicleRepository;
}):Promise<ChronicleView>{
 const {accountId,serverNowMs,accountCreatedAtMs,eventReleased,repository}=input;
 if(!accountId||!validTime(serverNowMs)||!validTime(accountCreatedAtMs))throw Error('chronicle_invalid_context');
 if(!eventReleased||serverNowMs<season.startsAtMs)return {status:'closed'};
 if(serverNowMs<season.revealAtMs)return {status:'sealed',revealsAtMs:season.revealAtMs,serverNowMs};
 if(accountCreatedAtMs>=season.revealAtMs)return {status:'not_applicable'};
 const snapshot=await repository.readFrozen(accountId,season.year);
 if(!snapshot)return {status:'pending',revealsAtMs:season.revealAtMs};
 if(snapshot.accountId!==accountId||snapshot.year!==season.year||snapshot.cutoffAtMs!==season.revealAtMs||
   snapshot.accountCreatedAtMs!==accountCreatedAtMs||!validTime(snapshot.capturedAtMs)||
   snapshot.capturedAtMs<season.revealAtMs||snapshot.capturedAtMs>serverNowMs||
   !Array.isArray(snapshot.metrics))throw Error('chronicle_invalid_snapshot');
 const start=Math.max(Date.UTC(season.year,0,1),accountCreatedAtMs),seen=new Set<ChronicleMetricKey>();
 const metrics:ChronicleMetric[]=[];
 for(const metric of snapshot.metrics){
   if(!metric||!metricKeys.has(metric.key)||seen.has(metric.key)||!Number.isSafeInteger(metric.value)||metric.value<0||
     !validTime(metric.trackedSinceMs)||metric.trackedSinceMs<start||metric.trackedSinceMs>=season.revealAtMs||
     (metric.coverage!=='complete'&&metric.coverage!=='partial'&&metric.coverage!=='snapshot')||
     (snapshotKeys.has(metric.key)!==(metric.coverage==='snapshot'))||
     (metric.coverage==='complete'&&metric.trackedSinceMs!==start))throw Error('chronicle_invalid_metric');
   seen.add(metric.key);
   if(metric.key==='activeDays'&&!season.includeActiveDays)continue;
   metrics.push({key:metric.key,value:metric.value,coverage:metric.coverage,trackedSinceMs:metric.trackedSinceMs});
 }
 return {status:'ready',year:season.year,cutoffAtMs:season.revealAtMs,accountCreatedAtMs,metrics};
}
