/** Private 2.3 cutoff and reconciliation orchestration.
 * Two transactions deliberately separate producer closure from queue repair.
 * Neither transaction holds a source fence while waiting for queue dispatch.
 * No scheduler, signing key, payout, public route or production access. */
import type {ChestPoolV70,ChestSqlV70} from '../loot/chest-postgres-store-v70';
import {auditPartyActivityDrain23,recoverMissingPartyActivityQueues23,
 recoverMissingPartyObjectives23} from './weekly-party-activity-drain-audit-23-review';
export const PARTY_CUTOFF_WORKER_23_RELEASED=false;
type Scope={readonly partyId:string;readonly weekStartMs:number};
type Ports={verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function fail(reason:string):never{throw Error('party_cutoff_worker_23_'+reason);}
function check(scope:Scope,qaEnabled:boolean){
 if(!qaEnabled||PARTY_CUTOFF_WORKER_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!scope||!uuid.test(scope.partyId)||!Number.isSafeInteger(scope.weekStartMs)||
  scope.weekStartMs<Date.UTC(2026,10,9)||(scope.weekStartMs-Date.UTC(2026,10,9))%(21*86400000)!==0||
  scope.weekStartMs>9999999999999)fail('invalid_event_scope');
}
async function transaction<T>(pool:ChestPoolV70,ports:Ports,work:(tx:ChestSqlV70)=>Promise<T>){
 const tx=await pool.connect();let began=false;
 try{
  // Fresh snapshots after row-lock waits are intentional. The cutoff
  // function serializes on every roster character's producer fence.
  await tx.query('BEGIN ISOLATION LEVEL READ COMMITTED');began=true;
  await tx.query("SET LOCAL lock_timeout='5s'");
  await tx.query("SET LOCAL statement_timeout='15s'");
  if(await ports.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
  const result=await work(tx);
  await tx.query('COMMIT');began=false;return result;
 }catch(error){if(began)await tx.query('ROLLBACK');throw error;}finally{tx.release();}
}
export async function closePartySources23(pool:ChestPoolV70,ports:Ports,scope:Scope,qaEnabled=false){
 check(scope,qaEnabled);
 const params=[scope.partyId,new Date(scope.weekStartMs).toISOString()] as const;
 return transaction(pool,ports,async tx=>{
  const rows=(await tx.query<{result:unknown}>(
   'SELECT private.close_party_event_source_cutoff_23_review($1::uuid,$2::timestamptz) AS result',params)).rows;
  const raw=rows[0]?.result;
  const r:unknown=typeof raw==='string'?JSON.parse(raw):raw;
  if(rows.length!==1||!r||typeof r!=='object'||Array.isArray(r))fail('invalid_cutoff_result');
  const v=r as Record<string,unknown>,memberCount=v.memberCount;
  if(typeof memberCount!=='number'||!Number.isInteger(memberCount)||memberCount<2||memberCount>4||
   typeof v.replayed!=='boolean'||typeof v.closedAt!=='string')fail('invalid_cutoff_receipt');
  const closedAtMs=Date.parse(v.closedAt);
  if(!Number.isFinite(closedAtMs)||closedAtMs<scope.weekStartMs+608400000)fail('invalid_cutoff_time');
  const checked=(await tx.query<{verified:boolean}>(
   'SELECT private.verify_party_event_source_cutoff_23_review($1::uuid,$2::timestamptz) AS verified',params)).rows;
  if(checked.length!==1||checked[0].verified!==true)fail('cutoff_readback_failed');
  return {...scope,closedAtMs,memberCount,replayed:v.replayed,sourceProducersClosed:true as const};
 });
}
/** A caller can retry this bounded operation after the existing V47/V50
 * dispatchers commit their activity receipts. We never fake a queue ACK
 * or mark the event settled while missing credits remain. */
export async function preparePartySettlement23(pool:ChestPoolV70,ports:Ports,scope:Scope,qaEnabled=false){
 check(scope,qaEnabled);
 const cutoff=await closePartySources23(pool,ports,scope,qaEnabled);
 const params=[scope.partyId,new Date(scope.weekStartMs).toISOString()] as const;
 const recovery=await transaction(pool,ports,async tx=>{
  const weeks=(await tx.query<{status:string;certified:boolean}>(
   'SELECT w.status,EXISTS(SELECT 1 FROM private.party_event_terminal_certificates_23_review c '+
   'WHERE c.party_id=w.party_id AND c.event_starts_at=w.event_starts_at) AS certified '+
   'FROM private.party_event_weeks_v11 w WHERE w.party_id=$1::uuid AND w.event_starts_at=$2::timestamptz FOR UPDATE',params)).rows;
  if(weeks.length!==1||!['closed','settled'].includes(weeks[0].status))fail('cutoff_scope_changed');
  if(weeks[0].certified||weeks[0].status==='settled'){
   return {alreadyCertified:weeks[0].certified,alreadySettled:weeks[0].status==='settled',
    queueRecovery:null,objectiveRecovery:null,audit:await auditPartyActivityDrain23(tx,scope,true)};
  }
  const queueRecovery=await recoverMissingPartyActivityQueues23(tx,scope,25,true);
  const objectiveRecovery=await recoverMissingPartyObjectives23(tx,scope,16,true);
  const audit=await auditPartyActivityDrain23(tx,scope,true);
  return {alreadyCertified:false,alreadySettled:false,queueRecovery,objectiveRecovery,audit};
 });
 return {version:'party-settlement-preparation-23-review' as const,cutoff,...recovery,
  activityReadyForCertification:recovery.audit.drained&&!recovery.alreadyCertified&&!recovery.alreadySettled,
  rewardsGranted:false as const};
}
