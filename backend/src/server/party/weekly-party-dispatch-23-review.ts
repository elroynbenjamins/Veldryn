/** Private disposable queue. No signing material or generic result writer.
 * Lease -> run canonical worker outside queue transaction -> inspect durable
 * result -> CAS acknowledgement. Expired generations cannot ACK or fail a
 * successor. The queue is advisory only, never terminal reward authority.
 */
import type {ChestPoolV70,ChestSqlV70} from '../loot/chest-postgres-store-v70';
export const PARTY_DISPATCH_23_RELEASED=false;
type Scope={partyId:string;weekStartMs:number};
type Kind='compile_tier'|'execute_tier'|'issue_terminal'|'issue_no_finale';
export type PartyDispatchJob23=Scope&{kind:Kind;tier:number};
type Role='compiler'|'issuer';
type Ports={verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>};
interface Lease extends PartyDispatchJob23{generation:string;token:string;attempt:number}
interface Row extends Record<string,unknown>{party_id:string;week_ms:string;kind:Kind;tier:number;generation:string;lease_token:string;attempt_count:number}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const DAY=86400000,EPOCH=Date.UTC(2026,10,9);
function fail(reason:string):never{throw Error('party_dispatch_23_'+reason);}
function check(qa:boolean){if(!qa||PARTY_DISPATCH_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');}
function valid(j:PartyDispatchJob23){
 return !!j&&uuid.test(j.partyId)&&Number.isSafeInteger(j.weekStartMs)&&j.weekStartMs>=EPOCH&&j.weekStartMs<1e13&&(j.weekStartMs-EPOCH)%(21*DAY)===0&&
 ((j.kind==='compile_tier'||j.kind==='execute_tier')?Number.isInteger(j.tier)&&j.tier>=1&&j.tier<=12:
  (j.kind==='issue_terminal'||j.kind==='issue_no_finale')&&j.tier===0);
}
function args(j:PartyDispatchJob23){return [j.partyId,new Date(j.weekStartMs).toISOString(),j.kind,j.tier] as const;}
async function tx<T>(pool:ChestPoolV70,ports:Ports,work:(q:ChestSqlV70)=>Promise<T>){
 const q=await pool.connect();let began=false;
 try{
  await q.query('BEGIN ISOLATION LEVEL READ COMMITTED');began=true;
  await q.query("SET LOCAL lock_timeout='3s'");
  await q.query("SET LOCAL statement_timeout='10s'");
  if(await ports.verifyDisposableFixture(q)!==true)fail('disposable_fixture_required');
  const result=await work(q);await q.query('COMMIT');began=false;return result;
 }catch(e){if(began)await q.query('ROLLBACK');throw e;}finally{q.release();}
}
const table='private.party_event_dispatch_jobs_23_review';
const key='party_id=$1::uuid AND event_starts_at=$2::timestamptz AND kind=$3 AND tier=$4';
/** Duplicate scans cannot reset an existing lease, retry or blocked job. */
export async function enqueuePartyDispatch23(pool:ChestPoolV70,ports:Ports,j:PartyDispatchJob23,qaEnabled=false){
 check(qaEnabled);if(!valid(j))fail('invalid_job');
 return tx(pool,ports,async q=>{
  await q.query('INSERT INTO '+table+'(party_id,event_starts_at,kind,tier) VALUES($1::uuid,$2::timestamptz,$3,$4) ON CONFLICT DO NOTHING',args(j));
  const rows=(await q.query<{state:string}>('SELECT state FROM '+table+' WHERE '+key,args(j))).rows;
  if(rows.length!==1||!['pending','leased','complete','blocked'].includes(rows[0].state))fail('enqueue_readback_failed');
  return {state:rows[0].state};
 });
}
async function claim(pool:ChestPoolV70,ports:Ports,role:Role):Promise<Lease|null>{
 const kinds=role==='compiler'?['compile_tier']:['execute_tier','issue_terminal','issue_no_finale'];
 return tx(pool,ports,async q=>{
  // A crash on the final allowed attempt must become visible rather than
  // remain leased forever. Bounded cleanup, with no reset of attempt count.
  await q.query('WITH expired AS (SELECT party_id,event_starts_at,kind,tier FROM '+table+
   " WHERE kind=ANY($1::text[]) AND state='leased' AND lease_expires_at<=clock_timestamp() AND attempt_count>=12 ORDER BY lease_expires_at LIMIT 8 FOR UPDATE SKIP LOCKED) "+
   'UPDATE '+table+" j SET state='blocked',lease_token=NULL,lease_expires_at=NULL,last_error_code='lease_exhausted' FROM expired e "+
   'WHERE (j.party_id,j.event_starts_at,j.kind,j.tier)=(e.party_id,e.event_starts_at,e.kind,e.tier)',[kinds]);
  const rows=(await q.query<Row>('WITH due AS (SELECT party_id,event_starts_at,kind,tier FROM '+table+
   " WHERE kind=ANY($1::text[]) AND attempt_count<12 AND ((state='pending' AND next_attempt_at<=clock_timestamp()) OR (state='leased' AND lease_expires_at<=clock_timestamp())) "+
   'ORDER BY next_attempt_at,event_starts_at,party_id,tier,kind LIMIT 1 FOR UPDATE SKIP LOCKED) UPDATE '+table+
   " j SET state='leased',attempt_count=j.attempt_count+1,generation=j.generation+1,lease_token=gen_random_uuid(),lease_expires_at=clock_timestamp()+interval '2 minutes' FROM due d "+
   'WHERE (j.party_id,j.event_starts_at,j.kind,j.tier)=(d.party_id,d.event_starts_at,d.kind,d.tier) RETURNING j.party_id::text AS party_id,floor(extract(epoch from j.event_starts_at)*1000)::bigint::text AS week_ms,j.kind,j.tier,j.generation::text AS generation,j.lease_token::text AS lease_token,j.attempt_count',[kinds])).rows;
  if(rows.length>1)fail('ambiguous_lease');if(!rows.length)return null;
  const r=rows[0],job:Lease={partyId:r.party_id,weekStartMs:Number(r.week_ms),kind:r.kind,tier:r.tier,generation:r.generation,token:r.lease_token,attempt:r.attempt_count};
  if(!valid(job)||!kinds.includes(job.kind)||!uuid.test(job.token)||!/^\d+$/.test(job.generation)||!Number.isInteger(job.attempt)||job.attempt<1||job.attempt>12)fail('invalid_lease');
  return job;
 });
}
/** Only the matching durable artifact can complete a logical job.
 * These existence checks confer NO proof of combat or reward authority:
 * the canonical issuer/finalizer still verifies signatures and sources. */
async function hasResult(q:ChestSqlV70,j:PartyDispatchJob23){
 const source=j.kind==='compile_tier'?'party_event_compiled_combat_inputs_23_review':
  j.kind==='execute_tier'?'party_event_combat_executions_23_review':'party_event_terminal_certificates_23_review';
 const filter=j.tier>0?' AND tier=$3':j.kind==='issue_no_finale'?" AND signed_payload->>'outcome'='not_attempted'":" AND signed_payload->>'outcome' IN('victory','defeat')";
 const rows=(await q.query<{present:boolean}>('SELECT EXISTS(SELECT 1 FROM private.'+source+' WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz'+filter+') AS present',
  j.tier>0?[j.partyId,new Date(j.weekStartMs).toISOString(),j.tier]:[j.partyId,new Date(j.weekStartMs).toISOString()])).rows;
 if(rows.length!==1||typeof rows[0].present!=='boolean')fail('invalid_result_read');return rows[0].present;
}
function errorCode(e:unknown){
 const code=e&&typeof e==='object'&&'code' in e?String(e.code):'';
 if(code==='40001'||code==='40P01')return 'serialization_retry';
 if(code==='55P03'||code==='57014')return 'database_timeout';
 return 'canonical_worker_failed';
}
async function finish(pool:ChestPoolV70,ports:Ports,j:Lease,code:string){
 return tx(pool,ports,async q=>{
  const present=await hasResult(q,j);
  const state=present?'complete':j.attempt>=12?'blocked':'pending';
  // 15s, 30s, 60s ... capped at 15 min. The DB clock owns retries.
  const delay=Math.min(900,15*2**(j.attempt-1));
  const rows=(await q.query<{state:string}>('UPDATE '+table+
   " SET state=$7,lease_token=NULL,lease_expires_at=NULL,completed_at=CASE WHEN $7='complete' THEN clock_timestamp() ELSE NULL END,next_attempt_at=clock_timestamp()+$8::integer*interval '1 second',last_error_code=CASE WHEN $7='complete' THEN NULL ELSE $9 END "+
   'WHERE '+key+" AND state='leased' AND lease_token=$5::uuid AND generation=$6::bigint AND lease_expires_at>clock_timestamp() RETURNING state",
   [...args(j),j.token,j.generation,state,delay,code])).rows;
  if(rows.length>1)fail('ambiguous_ack');
  return rows.length?state:'lease_lost' as const;
 });
}
/** Trusted server process only. The callback can never acknowledge its
 * own success; the queue reads the exact durable artifact independently.
 * Canonical workers must accept the requested tier fence. */
export async function dispatchPartyJob23(pool:ChestPoolV70,ports:Ports,role:Role,
 run:(j:PartyDispatchJob23)=>Promise<unknown>,qaEnabled=false){
 check(qaEnabled);
 if(!['compiler','issuer'].includes(role)||typeof run!=='function')fail('invalid_dispatch_role');
 const lease=await claim(pool,ports,role);
 if(!lease)return {state:'idle' as const};
 const j:PartyDispatchJob23={partyId:lease.partyId,weekStartMs:lease.weekStartMs,kind:lease.kind,tier:lease.tier};
 let code='missing_durable_result';
 try{
  if(!await tx(pool,ports,q=>hasResult(q,j)))await run(j);
 }catch(e){code=errorCode(e);}
 const state=await finish(pool,ports,lease,code);
 return {job:j,state,attempt:lease.attempt,payoutPerformed:false as const};
}
