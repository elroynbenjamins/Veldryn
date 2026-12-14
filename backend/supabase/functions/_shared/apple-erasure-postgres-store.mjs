// Server-only PostgreSQL port for the reviewed Apple erasure grant vault.
// Not mounted, no credentials or client endpoint. The caller supplies a
// least-privilege owner-only pool plus trusted server-side identity/fence readers.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validUuid=x=>typeof x==='string'&&UUID.test(x);
const text=x=>typeof x==='string'&&x.length>0&&x.length<=512;
const fail=()=>{throw Error('ERASURE_VAULT_UNAVAILABLE')};
function guard(l){
 if(!validUuid(l?.accountId)||!validUuid(l?.requestId)||!validUuid(l?.leaseToken)||
  !Number.isSafeInteger(l.revision)||l.revision<0||
  l.operationKey!==l.accountId.toLowerCase()+':'+l.requestId.toLowerCase()+':revoke_provider')fail();
}
async function query(pool,sql,args){
 const result=await pool.query(sql,args);
 if(!Array.isArray(result?.rows)||result.rows.length>1)fail();
 return result.rows[0]??null;
}
const one=async(pool,sql,args)=>{
 const row=await query(pool,sql,args);
 if(!row)fail();
 return row;
};
const iso=x=>{
 const d=x instanceof Date?x:new Date(x);
 if(!Number.isFinite(d.getTime()))fail();
 return d.toISOString();
};
/** Read-side collaborators MUST derive identity from verified private
 * account inventory and writer coverage from a complete trusted RPC audit,
 * not session.user_metadata, client payload or a synthetic boolean.
 * No privilege escalation is performed here. */
export function createAppleErasurePostgresStore({pool,getIdentityInventory,verifyWriteCoverage,newReceiptId=()=>crypto.randomUUID()}){
 if(typeof pool?.query!=='function'||typeof getIdentityInventory!=='function'||
  typeof verifyWriteCoverage!=='function'||typeof newReceiptId!=='function')fail();
 return Object.freeze({
  async readJob(l){
   guard(l);
   const row=await query(pool,`select j.account_id::text as account_id,j.request_id::text as request_id,
    j.revision::text as revision,j.state,j.step_index,j.lease_token::text as lease_token,j.lease_until,
    coalesce(f.fenced,false) as fenced,
    not exists(select 1 from auth.sessions s where s.user_id=j.account_id) as sessions_absent
    from private.account_erasure_jobs_candidate j
    left join private.account_erasure_write_fence_candidate f on f.account_id=j.account_id
    where j.account_id=$1::uuid and j.request_id=$2::uuid`,[l.accountId,l.requestId]);
   if(!row)return null;
   // These additional observers must be independently server authenticated.
   const identity=await getIdentityInventory(l.accountId);
   const coverage=await verifyWriteCoverage(l.accountId);
   const revision=Number(row.revision);
   if(!Number.isSafeInteger(revision)||revision<0)fail();
   return {accountId:row.account_id,requestId:row.request_id,revision,
    state:row.state,step:row.step_index===3?'revoke_provider':'other',
    leaseToken:row.lease_token,leaseUntil:row.lease_until?iso(row.lease_until):null,
    writeFenced:row.fenced===true,sessionsAbsent:row.sessions_absent===true,
    identityInventoryVerified:identity?.accountId===l.accountId&&identity.complete===true&&
     identity.linkedApple===true&&text(identity.appleSubject),
    appleSubject:identity?.accountId===l.accountId?identity.appleSubject:null,
    staleJwtWritesDenied:coverage?.accountId===l.accountId&&coverage.allWritersFenced===true&&coverage.staleJwtWritesDenied===true};
  },
  async readGrant(l){
   guard(l);
   const row=await query(pool,
    'select private.apple_erasure_read_grant_candidate($1::uuid,$2::uuid) as grant',
    [l.accountId,l.requestId]);
   return row?.grant??null;
  },
  async readAck(l){
   guard(l);
   const row=await query(pool,
    'select private.apple_erasure_read_ack_candidate($1::uuid,$2::uuid) as ack',
    [l.accountId,l.requestId]);
   return row?.ack??null;
  },
  async reserveRevocation(l,subject){
   guard(l);if(!text(subject))fail();
   const row=await one(pool,
    'select private.apple_erasure_reserve_candidate($1::uuid,$2::uuid,$3::bigint,$4::uuid,$5::text) as reservation',
    [l.accountId,l.requestId,l.revision,l.leaseToken,subject]);
   if(row.reservation?.operationKey!==l.operationKey||typeof row.reservation.reserved!=='boolean')fail();
   return row.reservation;
  },
  async writeAck(l,observation){
   guard(l);
   if(!text(observation?.subject)||observation.operationKey!==l.operationKey||observation.disposition!=='revoked')fail();
   const id=newReceiptId();if(!validUuid(id))fail();
   // This function commits an acknowledgment observed by a trusted worker.
   // The DB cannot independently cryptographically verify Apple's HTTP reply.
   await one(pool,
    'select private.apple_erasure_record_ack_candidate($1::uuid,$2::uuid,$3::bigint,$4::uuid,$5::uuid) as recorded',
    [l.accountId,l.requestId,l.revision,l.leaseToken,id]);
  },
  async commitProviderProof(l,receiptId){
   guard(l);if(!validUuid(receiptId))fail();
   const row=await one(pool,'select private.apple_erasure_commit_capture_proof_candidate($1::uuid,$2::uuid,$3::bigint,$4::uuid,$5::uuid) as committed',[l.accountId,l.requestId,l.revision,l.leaseToken,receiptId]);
   if(!Object.hasOwn(row,'committed'))fail();
  },
  async readProviderProof(l,receiptId){
   guard(l);if(!validUuid(receiptId))fail();
   const row=await one(pool,'select private.apple_erasure_capture_proof_committed_candidate($1::uuid,$2::uuid,$3::bigint,$4::uuid,$5::uuid) as verified',[l.accountId,l.requestId,l.revision,l.leaseToken,receiptId]);
   if(typeof row.verified!=='boolean')fail();
   return row.verified;
  },
  async purgeGrant(l,receiptId){
   guard(l);if(!validUuid(receiptId))fail();
   await one(pool,
    'select private.apple_erasure_purge_candidate($1::uuid,$2::uuid,$3::bigint,$4::uuid,$5::uuid) as purged',
    [l.accountId,l.requestId,l.revision,l.leaseToken,receiptId]);
  },
 });
}

// Candidate capture port. Requires private standalone autocommit queries (not
// a transaction-bound client). The caller must first verify the live Auth
// session and perform request rate limiting; SQL rechecks ownership, approved
// session, job and Apple subject before each operation.
export function createAppleErasureCaptureStore({pool,newChallengeId=()=>crypto.randomUUID(),newNonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('')}){
 if(typeof pool?.query!=='function'||typeof newChallengeId!=='function'||typeof newNonce!=='function')fail();
 const sessionOk=(v)=>validUuid(v?.accountId)&&validUuid(v?.sessionId);
 return Object.freeze({
  async reserveAttempt(session,action){
   if(!sessionOk(session)||!['issue','capture','receipt'].includes(action))fail();
   const row=await one(pool,'select private.apple_erasure_reserve_attempt_candidate($1::uuid,$2::uuid,$3::text) as attempt',[session.accountId,session.sessionId,action]);
   if(!['allowed','limited','denied'].includes(row.attempt))fail();
   return row.attempt;
  },
  async issueChallenge(session){
   if(!sessionOk(session))fail();
   const c=newChallengeId(),n=newNonce();
   if(!validUuid(c)||typeof n!=='string'||!/^[a-f0-9]{64}$/.test(n))fail();
   const row=await one(pool,'select private.apple_erasure_issue_challenge_candidate($1::uuid,$2::uuid,$3::uuid,$4::text) as challenge',[session.accountId,session.sessionId,c,n]);
   if(row.challenge===null)return null;
   if(row.challenge?.challengeId!==c||row.challenge.rawNonce!==n)fail();
   return {challengeId:c,rawNonce:n,expiresAt:iso(row.challenge.expiresAt)};
  },
  async consumeChallenge(input){
   if(!sessionOk(input)||!validUuid(input.challengeId))fail();
   const row=await one(pool,'select private.apple_erasure_consume_challenge_candidate($1::uuid,$2::uuid,$3::uuid) as challenge',[input.accountId,input.sessionId,input.challengeId]);
   return row.challenge??null; // internal only, never HTTP response
  },
  async readCaptureReceipt(input){
   if(!sessionOk(input)||!validUuid(input.challengeId))fail();
   const row=await one(pool,'select private.apple_erasure_challenge_receipt_candidate($1::uuid,$2::uuid,$3::uuid) as receipt',[input.accountId,input.sessionId,input.challengeId]);
   const receipt=row.receipt;
   if(receipt===null)return null;
   if(receipt?.committed!==true||receipt.accountId!==input.accountId||receipt.challengeId!==input.challengeId||!validUuid(receipt.requestId))fail();
   return {committed:true,accountId:receipt.accountId,requestId:receipt.requestId,challengeId:receipt.challengeId};
  },
  async persistGrant(input){
   if(!sessionOk(input)||!validUuid(input.challengeId)||!validUuid(input.requestId)||
    !Number.isSafeInteger(input.revision)||input.revision<0||!text(input.subject)||input.envelope?.version!==1)fail();
   const row=await one(pool,'select private.apple_erasure_persist_challenge_grant_candidate($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::bigint,$6::text,$7::jsonb) as receipt',
    [input.accountId,input.sessionId,input.challengeId,input.requestId,input.revision,input.subject,JSON.stringify(input.envelope)]);
   return row.receipt??null;
  }
 });
}
