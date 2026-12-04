/** Disposable external activity ownership handshake. No gameplay start,
 * reward issuance, real completion proof producer or live route.
 * Services must own canonical activity IDs and hold the shared account lock.
 */
import {lockSaveTrainingOwner,readSaveTrainingSnapshot,queueAccess,assertNoSaveAssembly,write} from './equipment-crafting-v2-training-save-sql';
import type {StarterSqlDatabase} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
export const EXTERNAL_ACTIVITY_RELEASED=false as const;
type Lane='combat'|'faith'|'exploration';
type Lease={activity_id:string;account_id:string;character_id:string;lane:Lane;status:'active'|'closed';source_revision:string;start_revision:string;started_at_ms:string;completion_id:string|null;close_revision:string|null};
type Proof={completion_id:string;activity_id:string;account_id:string;character_id:string;lane:Lane;completed_at_ms:string;outcome:'completed'|'cancelled'};
const cols='activity_id,account_id,character_id,lane,status,source_revision::text,start_revision::text,started_at_ms::text,completion_id,close_revision::text';
const fail=(s:string):never=>{throw Error('eq2_external_activity_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const one=<T>(rows:T[],reason:string)=>rows.length===1?rows[0]:fail(reason);
function valid(p:StarterPrincipal,activityId:string,revision:number,now:number){
 if(!id(p.accountId)||!id(p.characterId)||!id(activityId)||!int(revision)||!int(now))fail('invalid_request');
}
function owner(r:Lease,p:StarterPrincipal){if(r.account_id!==p.accountId||r.character_id!==p.characterId)fail('owner_mismatch');}
export async function beginExternalActivityQA(db:StarterSqlDatabase,p:StarterPrincipal,activityId:string,lane:Lane,expectedRevision:number,now:number){
 valid(p,activityId,expectedRevision,now);
 if(!['combat','faith','exploration'].includes(lane))return fail('invalid_lane');
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=(await sql.query<Lease>('select '+cols+' from eq2_save_qa.external_activity_leases where activity_id=$1 for update',[activityId])).rows[0];
  if(old){owner(old,p);if(old.lane!==lane||old.source_revision!==String(expectedRevision))return fail('start_collision');return {replayed:true,lease:old,releaseEnabled:false as const};}
  const v=await readSaveTrainingSnapshot(sql,p);
  if(v.revision!==expectedRevision)return fail('stale_revision');
  await queueAccess(sql,p,false);await assertNoSaveAssembly(sql,p);
  if((await sql.query("select 1 from eq2_save_qa.jobs where account_id=$1 and terminal is null union all select 1 from eq2_save_qa.gather_runs where account_id=$1 and status='active'",[p.accountId])).rows.length)return fail('other_activity_active');
  const revision=await write(sql,p,v,v.state,v.gold,v.smithingXp,v.tailoringXp,v.overallXp);
  const lease=one((await sql.query<Lease>("insert into eq2_save_qa.external_activity_leases(activity_id,account_id,character_id,lane,status,source_revision,start_revision,started_at_ms) values($1,$2,$3,$4,'active',$5,$6,$7) returning "+cols,[activityId,p.accountId,p.characterId,lane,expectedRevision,revision,now])).rows,'start_write');
  return {replayed:false,lease,releaseEnabled:false as const};
 });
}
/** A completed source proof must already be persisted by a trusted issuer
 * in the same disposable ledger. Merely requesting stop is not proof.
 * Closing the lease alone grants no XP, items or currency.
 */
export async function closeExternalActivityQA(db:StarterSqlDatabase,p:StarterPrincipal,activityId:string,completionId:string,expectedRevision:number,now:number){
 valid(p,activityId,expectedRevision,now);if(!id(completionId))return fail('invalid_completion');
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const lease=one((await sql.query<Lease>('select '+cols+' from eq2_save_qa.external_activity_leases where activity_id=$1 for update',[activityId])).rows,'missing_lease');
  owner(lease,p);
  if(lease.status==='closed'){
   if(lease.completion_id!==completionId||lease.close_revision!==String(expectedRevision+1))return fail('close_collision');
   return {replayed:true,lease,releaseEnabled:false as const};
  }
  const proof=one((await sql.query<Proof>('select completion_id,activity_id,account_id,character_id,lane,completed_at_ms::text,outcome from eq2_save_qa.external_activity_completions where completion_id=$1 for update',[completionId])).rows,'missing_completion');
  const completed=Number(proof.completed_at_ms),started=Number(lease.started_at_ms);
  if(proof.activity_id!==activityId||proof.account_id!==p.accountId||proof.character_id!==p.characterId||proof.lane!==lease.lane||!int(completed)||!int(started)||completed<started||completed>now||!['completed','cancelled'].includes(proof.outcome))return fail('invalid_completion');
  if(!int(expectedRevision+1)||expectedRevision<Number(lease.start_revision))return fail('stale_revision');
  // Release inside the pinned transaction only. If revision checks or
  // receipt persistence fail, the original active ownership rolls back.
  const closed=one((await sql.query<Lease>("update eq2_save_qa.external_activity_leases set status='closed',completion_id=$2,close_revision=$3 where activity_id=$1 and status='active' returning "+cols,[activityId,completionId,expectedRevision+1])).rows,'close_write');
  const v=await readSaveTrainingSnapshot(sql,p);
  if(v.revision!==expectedRevision)return fail('stale_revision');
  await write(sql,p,v,v.state,v.gold,v.smithingXp,v.tailoringXp,v.overallXp);
  return {replayed:false,lease:closed,releaseEnabled:false as const};
 });
}
