/** V133 private outbox drain. A host invokes one bounded batch; there is
 * no timer, route, deployment or scheduler in this module.
 * Delivery and its receipt remain atomic in the existing V120 writer. */
import type {WorldBossPgV110,WorldBossStorePgV110,WorldBossGrantDeliveryV120} from './world-boss-store-pg-v110';
export const WORLD_BOSS_REWARD_WORKER_V133_LIVE=false as const;
const S='world_boss_v110.';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EVENT=/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
type ErrorCategory='storage_full'|'account_unavailable'|'integration_pending'|'retry_required';
function category(error:unknown):ErrorCategory{
 const code=error instanceof Error?error.message:'';
 if(code==='world_boss_v110_reward_storage_full')return 'storage_full';
 if(['world_boss_v110_online_character_required','world_boss_v110_character_not_owned','world_boss_v110_account_erasure_blocked','world_boss_v110_account_temporarily_unavailable','world_boss_v110_erasure_authority_unverified'].includes(code))return 'account_unavailable';
 if(['world_boss_v110_collectible_delivery_pending','world_boss_v110_gathering_entitlement_missing','world_boss_v110_gold_projection_mismatch'].includes(code))return 'integration_pending';
 return 'retry_required';
}
export async function readWorldBossDeliveryStatusV133(pg:WorldBossPgV110,accountId:string,eventId:string){
 if(!UUID.test(accountId)||!EVENT.test(eventId))return fail('invalid_scope');
 const r=await pg.query<{grant_key:string;kind:string;delivered_at:unknown;last_failure:string|null;retry_at_ms:string}>(
 'select grant_key,grant_doc->>\'kind\' as kind,delivered_at,last_failure,floor(extract(epoch from next_attempt_at)*1000)::bigint::text as retry_at_ms from '+S+'grants where account_id=$1::uuid and event_id=$2 order by created_at,grant_key limit 100',[accountId,eventId]);
 return {eventId,grants:r.rows.map(x=>({key:x.grant_key,kind:x.kind,status:x.delivered_at!==null?'delivered':x.last_failure?'retrying':'pending',reason:x.delivered_at!==null?null:x.last_failure,retryAtMs:x.delivered_at!==null?null:Number(x.retry_at_ms)}))};
}
export function createWorldBossRewardWorkerV133(deps:{enabled:boolean;pg:WorldBossPgV110;store:Pick<WorldBossStorePgV110,'deliverGrant'>;delivery:WorldBossGrantDeliveryV120;pointEventsOnly?:boolean;requireErasureEligibility?:boolean;onFault?:(error:unknown)=>void}){
 if(deps.enabled!==true||typeof deps.delivery!=='function')return fail('reward_worker_disabled');
 let draining=false;
 return {async drain(limit=20){
  if(!Number.isSafeInteger(limit)||limit<1||limit>50)return fail('invalid_worker_limit');
  if(draining)return fail('reward_worker_busy');
  draining=true;
  try{
  // One due grant per account in each pass avoids one account monopolizing
  // a batch. Multiple workers can read the same key; deliverGrant serializes
  // via account lock + grant row lock and checks delivered_at.
  const due=await deps.pg.query<{grant_key:string;account_id:string}>(
   'select grant_key,account_id::text from (select distinct on(account_id) grant_key,account_id,next_attempt_at,created_at from '+S+'grants g where delivered_at is null and next_attempt_at<=clock_timestamp() '+
    (deps.pointEventsOnly?"and exists(select 1 from "+S+"events e where e.event_id=g.event_id and e.camp_recipe_version='wb_contribution_v121' and e.battle_starts_at_ms is not null) ":'')+
    (deps.requireErasureEligibility?'and '+S+'reward_account_eligible_v144(g.account_id) ':'')+
    'order by account_id,next_attempt_at,created_at,grant_key) q order by next_attempt_at,created_at,grant_key limit $1',[limit]);
  let delivered=0,repeated=0,deferred=0,blocked=0,metadataFailed=0,faultReportingFailed=0;
  const report=(error:unknown)=>{try{deps.onFault?.(error);}catch{faultReportingFailed++;}};
  for(const row of due.rows){
   try{
    if(await deps.store.deliverGrant(row.grant_key,row.account_id,deps.delivery))delivered++;else repeated++;
   }catch(error){
    const reason=category(error),code=error instanceof Error?error.message:'';
    // The erasure fence may close between selection and delivery. Never
    // bypass it to annotate the grant. Subsequent scans skip fenced accounts.
    if(deps.requireErasureEligibility&&['world_boss_v110_account_erasure_blocked','world_boss_v110_erasure_authority_unverified','world_boss_v110_account_temporarily_unavailable'].includes(code)){
     blocked++;if(code==='world_boss_v110_erasure_authority_unverified')report(error);continue;
    }
    // The failed writer transaction rolled back. Do not mark the reward
    // delivered or refund currency. Retry indefinitely, capped at one hour.
    // Concurrent successful delivery wins; concurrent failure does not
    // repeatedly advance the backoff for the same selected due row.
    try{
    const updated=await deps.pg.query<{grant_key:string}>(
     'update '+S+'grants set failure_count=least(failure_count+1,1000000),last_failure=$3,next_attempt_at=clock_timestamp()+make_interval(secs=>least(3600,30*power(2,least(failure_count,7)))::double precision) where grant_key=$1 and account_id=$2::uuid and delivered_at is null and next_attempt_at<=clock_timestamp() returning grant_key',
     [row.grant_key,row.account_id,reason]);
    if(updated.rows.length)deferred++;else repeated++;
    }catch(metadataError){
     // Failed retry bookkeeping must not stop unrelated accounts. The
     // original pending grant remains unchanged and is safe to retry.
     metadataFailed++;report(metadataError);
    }
    if(reason==='retry_required'||reason==='integration_pending')report(error);
   }
  }
  return {selected:due.rows.length,delivered,repeated,deferred,blocked,metadataFailed,faultReportingFailed};
  }finally{draining=false;}
 }};
}
