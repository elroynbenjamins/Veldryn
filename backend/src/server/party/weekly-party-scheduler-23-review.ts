/** Disabled-by-default private Party Events scheduler, one bounded tick.
 * No signing secrets here. The caller schedules separate trusted compiler
 * and issuer processes; every tick re-reads durable state. No synthetic
 * victory, automatic enrollment, payout or early freezing of loadouts.
 */
import type {ChestPoolV70,ChestSqlV70} from '../loot/chest-postgres-store-v70';
import {PARTY_EVENT_CALENDAR_EPOCH_MS,PARTY_EVENT_CADENCE_WEEKS,partyEventCadenceAt} from './weekly-party-events-v2';
import {materializeEnrolledPartyStage23} from '../../../online/party-event-enrollment-23-review';
import {preparePartySettlement23} from './weekly-party-cutoff-worker-23-review';
import {finalizeCertifiedPartyWeek23,createPartyCertificateFinalizerPorts23} from './weekly-party-terminal-certificate-23-review';
import {decidePartyDeadline23} from './weekly-party-deadline-seal-23-review';
import {enqueuePartyDispatch23} from './weekly-party-dispatch-23-review';
export const PARTY_SCHEDULER_23_RELEASED=false;
type Scope={partyId:string;weekStartMs:number};
type Ports=Parameters<typeof createPartyCertificateFinalizerPorts23>[0];
const DAY=86400000;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function fail(reason:string):never{throw Error('party_scheduler_23_'+reason);}
function check(qa:boolean){if(!qa||PARTY_SCHEDULER_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');}
function validScope(s:Scope){return !!s&&uuid.test(s.partyId)&&Number.isSafeInteger(s.weekStartMs)&&s.weekStartMs>=PARTY_EVENT_CALENDAR_EPOCH_MS&&
 (s.weekStartMs-PARTY_EVENT_CALENDAR_EPOCH_MS)%(PARTY_EVENT_CADENCE_WEEKS*7*DAY)===0&&s.weekStartMs<1e13;}
const decode=(v:unknown)=>typeof v==='string'?JSON.parse(v):v;
async function transaction<T>(pool:ChestPoolV70,ports:Ports,work:(tx:ChestSqlV70)=>Promise<T>){
 const tx=await pool.connect();let began=false;
 try{
  await tx.query('BEGIN ISOLATION LEVEL READ COMMITTED');began=true;
  await tx.query("SET LOCAL lock_timeout='3s'");
  await tx.query("SET LOCAL statement_timeout='15s'");
  await tx.query("SET LOCAL timezone='UTC'");
  if(await ports.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
  const result=await work(tx);
  await tx.query('COMMIT');began=false;return result;
 }catch(error){if(began)await tx.query('ROLLBACK');throw error;}finally{tx.release();}
}
interface Week extends Record<string,unknown>{status:string;active_stage:number;now_ms:string;end_ms:string;sealed:boolean;reserved:boolean;certified:boolean;completed:boolean}
const weekSql="SELECT w.status,w.active_stage,floor(extract(epoch from clock_timestamp())*1000)::bigint::text AS now_ms,floor(extract(epoch from w.event_ends_at)*1000)::bigint::text AS end_ms,"+
 "EXISTS(SELECT 1 FROM private.party_event_finale_seals_v18 f WHERE f.party_id=w.party_id AND f.event_starts_at=w.event_starts_at) AS sealed,"+
 "EXISTS(SELECT 1 FROM private.party_event_day8_reservations_v18 r WHERE r.party_id=w.party_id AND r.event_starts_at=w.event_starts_at) AS reserved,"+
 "EXISTS(SELECT 1 FROM private.party_event_terminal_certificates_23_review c WHERE c.party_id=w.party_id AND c.event_starts_at=w.event_starts_at) AS certified,"+
 "EXISTS(SELECT 1 FROM private.party_event_scheduler_completion_23_review c JOIN private.party_event_finalized_weeks_23_review f ON f.id=c.settlement_id AND f.party_id=c.party_id AND f.event_starts_at=c.event_starts_at AND f.roster_size=c.member_count WHERE c.party_id=w.party_id AND c.event_starts_at=w.event_starts_at) AS completed "+
 "FROM private.party_event_weeks_v11 w WHERE w.party_id=$1::uuid AND w.event_starts_at=$2::timestamptz";
function params(s:Scope){return [s.partyId,new Date(s.weekStartMs).toISOString()] as const;}
async function week(tx:ChestSqlV70,s:Scope){
 const rows=(await tx.query<Week>(weekSql+' FOR UPDATE OF w',params(s))).rows;
 if(rows.length!==1||!['active','closed','settled'].includes(rows[0].status)||
  ![1,2,3].includes(rows[0].active_stage)||Number(rows[0].end_ms)!==s.weekStartMs+7*DAY||
  !Number.isSafeInteger(Number(rows[0].now_ms)))fail('invalid_week');
 return rows[0];
}
async function invoke(tx:ChestSqlV70,sql:string,args:readonly unknown[]){
 const rows=(await tx.query<{result:unknown}>(sql,args)).rows;
 const value=decode(rows[0]?.result);
 if(rows.length!==1||!value||typeof value!=='object'||Array.isArray(value))fail('invalid_ledger_response');
 return value as Record<string,unknown>;
}
async function preparationTick(tx:ChestSqlV70,s:Scope,w:Week){
 const stage=w.active_stage,now=Number(w.now_ms);
 if(w.status!=='active'||now<s.weekStartMs||now>=Number(w.end_ms))fail('preparation_window_closed');
 if(stage===2||stage===3){
  const votes=(await tx.query<{locked:boolean;due:boolean;majority:boolean}>(
   "SELECT t.vote_locked_at IS NOT NULL AS locked,clock_timestamp()>=t.opened_at+interval '6 hours' AS due,"+
   "EXISTS(SELECT 1 FROM private.party_event_ballots_v17 b WHERE b.party_id=t.party_id AND b.event_starts_at=t.event_starts_at AND b.stage=t.stage GROUP BY b.choice HAVING count(*)>(SELECT count(*) FROM private.party_event_roster_v11 m WHERE m.party_id=t.party_id AND m.event_starts_at=t.event_starts_at)/2.0) AS majority "+
   "FROM private.party_event_stages_v11 t WHERE t.party_id=$1::uuid AND t.event_starts_at=$2::timestamptz AND t.stage=$3 FOR UPDATE OF t",[...params(s),stage])).rows;
  if(votes.length!==1)fail('missing_current_vote');
  if(!votes[0].locked&&(votes[0].due||votes[0].majority)){
   const result=await invoke(tx,'SELECT private.resolve_party_event_ballot_v17($1::uuid,$2::timestamptz,$3::integer) AS result',[...params(s),stage]);
   if(typeof result.choice!=='string')fail('vote_readback_failed');
  }
 }
 const readiness=await invoke(tx,'SELECT private.party_event_stage_readiness_v17($1::uuid,$2::timestamptz) AS result',params(s));
 if((stage===1||stage===2)&&readiness.stageReadyToAdvance===true){
  const result=await invoke(tx,'SELECT private.advance_party_event_stage_v17($1::uuid,$2::timestamptz,$3::integer,$4) AS result',
   [...params(s),stage,'pe23:auto-advance:'+s.partyId+':'+s.weekStartMs+':'+stage]);
  const next=stage===1?2:3;
  if(result.fromStage!==stage||result.toStage!==next)fail('stage_transition_readback_failed');
  await materializeEnrolledPartyStage23(tx,s.partyId,s.weekStartMs,next);
  return {state:'stage_advanced' as const,stage:next};
 }
 // Do not call V18 seal while members can still replace loadouts.
 return {state:'preparing' as const,stage,readiness:readiness.status};
}
/** Each call processes one scope; no week lock crosses a worker boundary.
 * Terminal issuer jobs are persisted as advisory work, not certificates. */
export async function tickPartyEvent23(pool:ChestPoolV70,ports:Ports,s:Scope,qaEnabled=false){
 check(qaEnabled);if(!validScope(s))fail('invalid_scope');
 const first=await transaction(pool,ports,async tx=>{
  const w=await week(tx,s),now=Number(w.now_ms),end=Number(w.end_ms);
  if(w.completed){if(w.status!=='settled'||!w.certified)fail('invalid_completion');return {state:'entitlements_recorded' as const};}
  if(w.certified||w.status==='settled')return {state:'finalize' as const};
  if(now<end)return preparationTick(tx,s,w);
  if(now<end+3600000)return {state:'grace' as const,readyAtMs:end+3600000};
  return {state:'reconcile' as const};
 });
 if(first.state==='stage_advanced'||first.state==='preparing'||first.state==='grace'||first.state==='entitlements_recorded')return {...first,...s,payoutPerformed:false as const};
 if(first.state==='finalize'){
  const result=await finalizeCertifiedPartyWeek23(pool,ports,s,true);
  if(result.allMembersRecorded){
   // The finalizer commits the week and each member's verified earned
   // records first. The marker is only a scheduling optimization.
   // A crash before it commits merely causes an idempotent retry.
   if(result.recorded.length!==result.receipt.memberCount||
    new Set(result.recorded.map(r=>r.accountId)).size!==result.receipt.memberCount||
    result.receipt.tiers.some(t=>!result.recorded.some(r=>r.accountId===t.accountId)))fail('incomplete_member_readback');
   await transaction(pool,ports,async tx=>{
    const w=await week(tx,s);
    if(w.status!=='settled'||!w.certified)fail('completion_without_settlement');
    const f=(await tx.query<{id:string;roster_size:number}>('SELECT id::text AS id,roster_size FROM private.party_event_finalized_weeks_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz FOR SHARE',params(s))).rows;
    if(f.length!==1||f[0].id!==result.receipt.settlementId||f[0].roster_size!==result.receipt.memberCount)fail('completion_scope_mismatch');
    await tx.query('INSERT INTO private.party_event_scheduler_completion_23_review(party_id,event_starts_at,settlement_id,member_count) VALUES($1::uuid,$2::timestamptz,$3::uuid,$4) ON CONFLICT(party_id,event_starts_at) DO NOTHING',[...params(s),f[0].id,f[0].roster_size]);
    if(!(await week(tx,s)).completed)fail('completion_readback_failed');
   });
  }
  return {...s,state:result.allMembersRecorded?'entitlements_recorded' as const:'retry_entitlements' as const,
   failedAccountIds:result.failedAccountIds,payoutPerformed:false as const};
 }
 const prepared=await preparePartySettlement23(pool,ports,s,true);
 if(prepared.alreadyCertified||prepared.alreadySettled)return {...s,state:'finalize_next_tick' as const,payoutPerformed:false as const};
 if(!prepared.activityReadyForCertification)return {...s,state:'waiting_activity_drain' as const,issues:prepared.audit.issues,payoutPerformed:false as const};
 const next=await transaction(pool,ports,async tx=>{
  const w=await week(tx,s);
  if(w.certified||w.status==='settled')return {state:'finalize_next_tick' as const};
  if(w.status!=='closed')fail('missing_source_cutoff');
  const decision=await decidePartyDeadline23(tx,s,true);
  if(decision.outcome==='incomplete'){
   if(w.sealed||w.reserved)fail('incomplete_finale_conflict');
   return {state:'issue_no_finale' as const,reason:decision.reason};
  }
  if(!decision.finale_hash)fail('missing_deadline_seal');
  if(!w.reserved){
   const result=await invoke(tx,'SELECT private.reserve_party_event_day_eight_v18($1::uuid,$2::timestamptz,$3) AS result',
    [...params(s),'pe23:auto-finale:'+s.partyId+':'+s.weekStartMs]);
   if(typeof result.bossAttemptId!=='string'||!uuid.test(result.bossAttemptId)||result.rewardsGranted!==false)fail('reservation_readback_failed');
   return {state:'finale_reserved' as const,reservationId:result.bossAttemptId};
  }
  const execution=(await tx.query<{tier:number;outcome:string;input_ready:boolean}>(
   'SELECT x.tier,x.outcome,false AS input_ready FROM private.party_event_combat_executions_23_review x WHERE x.party_id=$1::uuid AND x.event_starts_at=$2::timestamptz ORDER BY x.tier',params(s))).rows;
  if(execution.length>12||execution.some((x,i)=>x.tier!==i+1||(i<execution.length-1&&x.outcome!=='victory')))fail('invalid_ladder');
  if(execution.length===12||execution.length&&execution[execution.length-1].outcome!=='victory')return {state:'issue_terminal' as const};
  const tier=execution.length+1;
  const inputs=(await tx.query<{exists:boolean}>('SELECT EXISTS(SELECT 1 FROM private.party_event_compiled_combat_inputs_23_review i WHERE i.party_id=$1::uuid AND i.event_starts_at=$2::timestamptz AND i.tier=$3) AS exists',[...params(s),tier])).rows;
  if(inputs.length!==1)fail('invalid_compiler_state');
  return {state:inputs[0].exists?'execute_tier' as const:'compile_tier' as const,tier};
 });
 // Commit the week transaction before enqueueing. If the scheduler
 // crashes here, the next scan derives the identical logical job.
 if(next.state==='compile_tier'||next.state==='execute_tier'||next.state==='issue_terminal'||next.state==='issue_no_finale'){
  const job=await enqueuePartyDispatch23(pool,ports,{...s,kind:next.state,tier:'tier' in next?next.tier??0:0},true);
  return {...s,...next,dispatchState:job.state,payoutPerformed:false as const};
 }
 return {...s,...next,payoutPerformed:false as const};
}
/** Bounded keyset discovery. Caller persists the cursor between ticks and
 * wraps to null at end of scan. Exclude only settled weeks with an
 * exact matching completion receipt. No automatic enrollment.
 * Database clock determines current rotation; no client-supplied now. */
export async function discoverPartyEventWork23(pool:ChestPoolV70,ports:Ports,after:Scope|null,limit=8,qaEnabled=false){
 check(qaEnabled);if(after&&!validScope(after)||!Number.isSafeInteger(limit)||limit<1||limit>20)fail('invalid_scan');
 return transaction(pool,ports,async tx=>{
  const clock=(await tx.query<{now_ms:string}>('SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint::text AS now_ms')).rows;
  if(clock.length!==1||!Number.isSafeInteger(Number(clock[0].now_ms)))fail('invalid_clock');
  const rows=(await tx.query<{party_id:string;week_ms:string}>(
   "SELECT w.party_id::text AS party_id,floor(extract(epoch from w.event_starts_at)*1000)::bigint::text AS week_ms "+
   "FROM private.party_event_weeks_v11 w JOIN private.party_event_enrollment_plans_23_review p USING(party_id,event_starts_at) "+
   "WHERE w.event_starts_at<=clock_timestamp() AND ($1::timestamptz IS NULL OR (w.event_starts_at,w.party_id)>($1::timestamptz,$2::uuid)) "+
   "AND NOT (w.status='settled' AND EXISTS(SELECT 1 FROM private.party_event_scheduler_completion_23_review c JOIN private.party_event_finalized_weeks_23_review f ON f.id=c.settlement_id AND f.party_id=c.party_id AND f.event_starts_at=c.event_starts_at AND f.roster_size=c.member_count WHERE c.party_id=w.party_id AND c.event_starts_at=w.event_starts_at)) "+
   "ORDER BY w.event_starts_at,w.party_id LIMIT $3",[after?new Date(after.weekStartMs).toISOString():null,after?.partyId??null,limit])).rows;
  const scopes=rows.map(r=>({partyId:r.party_id,weekStartMs:Number(r.week_ms)}));
  if(scopes.some(s=>!validScope(s)))fail('invalid_discovered_scope');
  return {cadence:partyEventCadenceAt(Number(clock[0].now_ms)),scopes,nextCursor:scopes.length===limit?scopes[scopes.length-1]:null,reviewOnly:true as const};
 });
}

/** A small sequential scan: one faulty party never blocks the next.
 * External QA host owns frequency/cursor and the isolated worker processes;
 * this worker does not start timers or automatically open chests. */
export async function sweepPartyEventWork23(pool:ChestPoolV70,ports:Ports,after:Scope|null,limit=8,qaEnabled=false){
 check(qaEnabled);
 const discovered=await discoverPartyEventWork23(pool,ports,after,limit,qaEnabled);
 const processed:Awaited<ReturnType<typeof tickPartyEvent23>>[]=[];
 const failed:Scope[]=[];
 for(const scope of discovered.scopes){
  try{processed.push(await tickPartyEvent23(pool,ports,scope,qaEnabled));}
  catch{failed.push(scope);}
 }
 return {...discovered,processed,failed,payoutPerformed:false as const};
}
