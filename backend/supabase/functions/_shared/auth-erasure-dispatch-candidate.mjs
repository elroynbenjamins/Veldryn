// Review-only server module; not mounted or deployed.
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
function validLease(l, reconcile=false) {
 return uuid(l?.accountId)&&uuid(l?.requestId)&&Number.isSafeInteger(l.revision)&&l.revision>=0&&l.step==='delete_auth'&&l.operationKey===`${l.accountId}:${l.requestId}:delete_auth`&&(reconcile?l.token===null:uuid(l.token));
}

export async function runAuthErasureStage({lease,store,admin,reconcile=false}) {
 // Trusted internal caller only; never accept lease or collaborators from HTTP.
 const review=()=>({status:'review_required'});
 if(!validLease(lease,reconcile))return review();
 const l=Object.freeze({...lease});
 const validReservation=x=>x?.accountId===l.accountId&&x.requestId===l.requestId&&uuid(x.handoffId)&&typeof x.reserved==='boolean';
 let reservation;
 try {
  // reserveCommitted MUST be an autocommitted DB transaction. It must not
  // report success before the durable denial marker and FK release commit.
  reservation=reconcile?await store.readCommittedHandoff(l):await store.reserveCommitted(l);
 } catch {return review();}
 if(!validReservation(reservation))return review();
 if(reconcile&&reservation.reserved!==false)return review();
 if(!reconcile&&reservation.reserved===true){
  try {
   // Recheck the committed attempt and authority before dispatch. A failure
   // consumes the reservation; never re-dispatch automatically.
   if(await store.verifyDispatchAuthority(l,reservation.handoffId)!==true)return review();
   // Hard delete, using a trusted server-only Supabase Auth admin instance.
   // Return values/errors are NOT deletion proof. Never log provider payloads.
   await admin.deleteUser(l.accountId,false);
  } catch {
   // Lost acknowledgement may still mean deletion succeeded.
  }
 }
 try {
  // Independent authoritative DB observation, not HTTP response, JWT,
  // client metadata, or a provider error message. Bind to the same marker.
  const observed=await store.observe(l,reservation.handoffId);
  if(observed?.accountId!==l.accountId||observed.requestId!==l.requestId||observed.handoffId!==reservation.handoffId||
   observed.authAbsent!==true||observed.sessionsAbsent!==true||observed.serialGateAbsent!==true)return review();
  // This port commits the actual worker transition and repeats its checks.
  // Never claim completion on a lost DB acknowledgment.
  if(await store.recordVerified(l,reservation.handoffId,reconcile?'verified_effect':'verified')!==true)return review();
  return {status:'auth_absence_recorded'};
 } catch {return review();}
}

export function createAuthErasurePostgresStore({autocommitPool,newEvidenceId}) {
 // Dedicated trusted autocommit pool; never pass a transaction client.
 // No public RPC, credentials or scheduler. Full writer/Storage drain and
 // approved prior-stage evidence remain operational prerequisites.
 if(typeof autocommitPool?.query!=='function'||typeof newEvidenceId!=='function')throw Error('AUTH_ERASURE_STORE_UNAVAILABLE');
 const read=async(sql,args)=>{
  const result=await autocommitPool.query(sql,args);
  if(!Array.isArray(result?.rows)||result.rows.length>1)throw Error('AUTH_ERASURE_STORE_UNAVAILABLE');
  return result.rows[0]??null;
 };
 const guard=(l,reconcile=false)=>{if(!validLease(l,reconcile))throw Error('AUTH_ERASURE_LEASE_INVALID');};
 const ids=l=>[l.accountId,l.requestId];
 return Object.freeze({
  async reserveCommitted(l){
   guard(l);
   const row=await read('select private.erasure_reserve_auth_handoff_candidate($1::uuid,$2::uuid,$3::bigint,$4::uuid) as reservation',[...ids(l),l.revision,l.token]);
   const v=row?.reservation;
   // The SQL function returns exactly reserved and handoffId. Reject malformed
   // or unexpected identity-bearing envelopes instead of overwriting them.
   if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!=='handoffId,reserved'||!uuid(v.handoffId)||typeof v.reserved!=='boolean')return null;
   return {handoffId:v.handoffId,reserved:v.reserved,accountId:l.accountId,requestId:l.requestId};
  },
  async readCommittedHandoff(l){
   guard(l,true);
   const row=await read(`select h.handoff_id::text as "handoffId",false as reserved,h.account_id::text as "accountId",h.request_id::text as "requestId"
    from private.account_erasure_handoff_candidate h join private.account_erasure_jobs_candidate j using(account_id,request_id)
    where h.account_id=$1::uuid and h.request_id=$2::uuid and j.revision=$3::bigint and j.step_index=6 and j.state='reconcile'`,[...ids(l),l.revision]);
   return row;
  },
  async verifyDispatchAuthority(l,h){
   guard(l);
   const row=await read(`select exists(select 1 from private.account_erasure_handoff_candidate h
    join private.account_erasure_jobs_candidate j using(account_id,request_id)
    join private.account_erasure_write_fence_candidate f on f.account_id=h.account_id
    where h.account_id=$1::uuid and h.request_id=$2::uuid and h.handoff_id=$3::uuid
    and h.reservation_revision=$4::bigint and h.reservation_token=$5::uuid
    and j.revision=$4::bigint and j.lease_token=$5::uuid and j.state='leased' and j.step_index=6
    and j.lease_until>clock_timestamp() and f.fenced
    and exists(select 1 from auth.users u where u.id=h.account_id)
    and not exists(select 1 from auth.sessions s where s.user_id=h.account_id)
    and not exists(select 1 from private.account_erasure_serial_gate_candidate g where g.account_id=h.account_id)) as authorized`,[...ids(l),h,l.revision,l.token]);
   return row?.authorized===true;
  },
  async observe(l,h){
   guard(l,l.token===null);
   return read(`select h.account_id::text as "accountId",h.request_id::text as "requestId",h.handoff_id::text as "handoffId",
    not exists(select 1 from auth.users u where u.id=h.account_id) as "authAbsent",
    not exists(select 1 from auth.sessions s where s.user_id=h.account_id) as "sessionsAbsent",
    not exists(select 1 from private.account_erasure_serial_gate_candidate g where g.account_id=h.account_id) as "serialGateAbsent"
    from private.account_erasure_handoff_candidate h where h.account_id=$1::uuid and h.request_id=$2::uuid and h.handoff_id=$3::uuid`,[...ids(l),h]);
  },
  async recordVerified(l,h,decision){
   guard(l,l.token===null);
   if(decision!==(l.token===null?'verified_effect':'verified'))throw Error('AUTH_ERASURE_DECISION_INVALID');
   const eid=newEvidenceId();
   if(!uuid(eid))throw Error('AUTH_ERASURE_EVIDENCE_INVALID');
   // Worker independently checks Auth/session absence, the bound attempt
   // and marker. The WHERE predicate binds the observed marker identifier.
   const row=await read(`select private.erasure_record_candidate($1::uuid,$2::uuid,$3::bigint,$4::uuid,$5::text,$6::uuid,$7::jsonb) as recorded
    where exists(select 1 from private.account_erasure_handoff_candidate h where h.account_id=$1::uuid and h.request_id=$2::uuid and h.handoff_id=$8::uuid)`,[...ids(l),l.revision,l.token,decision,eid,JSON.stringify({serverVerified:true,authAccountAbsent:true,operationKey:l.operationKey,revision:l.revision}),h]);
   // PostgreSQL returns a void field, not a boolean success value. The
   // exact SELECT alias must be present in a single committed result row.
   return row!==null&&Object.hasOwn(row,'recorded')&&(row.recorded===null||row.recorded==='');
  }
 });
}
