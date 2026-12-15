/** Private 2.3 finalization transaction. No public endpoint, scheduler or
 * payout. Requires a separate certified terminal outcome and immutable
 * server-level snapshot source. QA replay/attestation is not a certificate.
 * The existing finalized proof reader rechecks each member before COMMIT. */
import {randomUUID} from 'node:crypto';
import type {ChestPoolV70,ChestSqlV70} from '../loot/chest-postgres-store-v70';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import {createPartyFinalizedProofReader23,recordFinalizedPartyEarnedWeek23,type FinalizedProofPorts23} from './weekly-party-finalized-proof-23-review';
import type {PartyEnrollmentPlan23} from './weekly-party-enrollment-23-review';

export const PARTY_FINALIZER_23_RELEASED=false;
import {partyGearTierAtLevel23,PARTY_GEAR_TIER_POLICY_23} from './weekly-party-gear-tier-policy-23';
import type {WeeklyPartyFamily} from './weekly-party-events-v2';
export {PARTY_GEAR_TIER_POLICY_23,PARTY_GEAR_TIER_FLOORS_23} from './weekly-party-gear-tier-policy-23';
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function fail(reason:string):never{throw Error('party_finalizer_23_'+reason);}
function whole(x:unknown,min:number,max:number):number{
 const n=typeof x==='string'&&/^\d+$/.test(x)?Number(x):x;
 if(typeof n!=='number'||!Number.isSafeInteger(n)||n<min||n>max)fail('invalid_integer');
 return n;
}
export function partyGearTierForFrozenLevel23(level:number,family:WeeklyPartyFamily):1|2|3|4|5{
 return partyGearTierAtLevel23(family,whole(level,1,100));
}
type Scope={readonly partyId:string;readonly weekStartMs:number};
type LevelWitness={
 readonly accountId:string;readonly characterId:string;readonly characterLevel:number;
 readonly capturedAtMs:number;readonly tierSnapshotDigest:string;
};
export interface CertifiedPartyFinalizationSource23 extends Scope{
 readonly source:'independent-party-finalization-authority-23';
 readonly planDigest:string;
 readonly family:WeeklyPartyFamily;
 readonly certifiedAtMs:number;
 /** Separate server worker must confirm the activity outbox has drained and
  * the week is terminal. Missing/incomplete sources are NOT no-finale. */
 readonly activityDrained:true;
 readonly outcome:'not_attempted'|'defeat'|'victory';
 readonly canonicalFinaleReceiptId:string|null;
 readonly canonicalFinaleDigest:string|null;
 readonly canonicalFinaleRuleset:string|null;
 readonly frozenLevels:readonly LevelWitness[];
}
export interface PartyFinalizerPorts23{
 verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>;
 /** Independent persisted source reader, NOT a result from V19/V23/V96/V97
  * or data supplied by the caller. Must validate terminal combat or a
  * certified no-finale disposition, drained activity, and level snapshots.
  * Must return the same immutable evidence on historical reads. Return null
  * until the independent authority actually exists. */
 readCertifiedFinalization(tx:ChestSqlV70,scope:Scope):Promise<CertifiedPartyFinalizationSource23|null>;
}
function gate(qaEnabled:boolean){
 if(!qaEnabled||PARTY_FINALIZER_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
}
function checkedScope(s:Scope){
 if(!s||!uuid(s.partyId)||!Number.isSafeInteger(s.weekStartMs)||s.weekStartMs<1e12||
  s.weekStartMs>9999999999999||s.weekStartMs%86400000||new Date(s.weekStartMs).getUTCDay()!==1)
  fail('invalid_scope');
}
function projectSource(s:CertifiedPartyFinalizationSource23|null,scope:Scope,settledAtMs:number){
 checkedScope(scope);
 const end=scope.weekStartMs+604800000;
 if(!s||s.source!=='independent-party-finalization-authority-23'||s.partyId!==scope.partyId||
  s.weekStartMs!==scope.weekStartMs||!sha(s.planDigest)||s.activityDrained!==true||
  whole(s.certifiedAtMs,end+3600000,settledAtMs)>settledAtMs||
  !['not_attempted','defeat','victory'].includes(s.outcome)||
  !Array.isArray(s.frozenLevels)||s.frozenLevels.length<2||s.frozenLevels.length>4)
  fail('missing_certified_terminal_source');
 if(s.outcome==='not_attempted'){
  if(s.canonicalFinaleReceiptId!==null||s.canonicalFinaleDigest!==null||s.canonicalFinaleRuleset!==null)
   fail('unexpected_finale_certificate');
 }else if(!uuid(s.canonicalFinaleReceiptId)||!sha(s.canonicalFinaleDigest)||
  s.canonicalFinaleRuleset!=='party-event-canonical-finale-23')fail('invalid_finale_certificate');
 const levels=s.frozenLevels;
 if(new Set(levels.map(x=>x.accountId)).size!==levels.length||
  new Set(levels.map(x=>x.characterId)).size!==levels.length||
  levels.some(x=>!uuid(x.accountId)||!uuid(x.characterId)||!sha(x.tierSnapshotDigest)))
  fail('invalid_level_witnesses');
 const tiers=levels.map(x=>({
  accountId:x.accountId,characterId:x.characterId,characterLevel:whole(x.characterLevel,1,100),
  eligibleGearTier:partyGearTierForFrozenLevel23(x.characterLevel,s.family),
  capturedAtMs:whole(x.capturedAtMs,scope.weekStartMs,end+3600000),tierSnapshotDigest:x.tierSnapshotDigest,
 })).sort((a,b)=>a.accountId.localeCompare(b.accountId));
 return {partyId:s.partyId,weekStartMs:s.weekStartMs,planDigest:s.planDigest,family:s.family,outcome:s.outcome,
  canonicalFinaleReceiptId:s.canonicalFinaleReceiptId,canonicalFinaleDigest:s.canonicalFinaleDigest,
  canonicalFinaleRuleset:s.canonicalFinaleRuleset,tiers};
}
/** Proof reads compare against independently persisted source evidence,
 * not simply against the finalized row they are trying to authorize. */
export function createPartyFinalizerProofPorts23(ports:PartyFinalizerPorts23,qaEnabled=false):FinalizedProofPorts23{
 gate(qaEnabled);
 if(typeof ports?.verifyDisposableFixture!=='function'||typeof ports.readCertifiedFinalization!=='function')
  fail('missing_authority_ports');
 return {
  verifyDisposableFixture:tx=>ports.verifyDisposableFixture(tx),
  async verifyCanonicalFinalization(tx,source){
   gate(qaEnabled);
   if(await ports.verifyDisposableFixture(tx)!==true)return false;
   const scope={partyId:source.partyId,weekStartMs:source.weekStartMs};
   const actual=projectSource(await ports.readCertifiedFinalization(tx,scope),scope,source.settledAtMs);
   const {settlementId,settledAtMs,...rest}=source;
   const expected={...rest,tiers:[...rest.tiers].sort((a,b)=>a.accountId.localeCompare(b.accountId))};
   return uuid(settlementId)&&enemyV2SnapshotDigest(actual)===enemyV2SnapshotDigest(expected);
  },
 };
}
interface WeekRow extends Record<string,unknown>{
 status:string;active_stage:number;end_ms:string;now_ms:string;plan:unknown;plan_digest:string;
}
interface MemberRow extends Record<string,unknown>{account_id:string;character_id:string;joined_ms:string}
interface ExistingRow extends Record<string,unknown>{id:string;settled_ms:string}
type Goal='reinforced'|'provisions'|'specialist';
const goals:readonly Goal[]=['reinforced','provisions','specialist'];
export async function finalizePartyWeek23(pool:ChestPoolV70,ports:PartyFinalizerPorts23,scope:Scope,qaEnabled=false){
 gate(qaEnabled);checkedScope(scope);
 const proofPorts=createPartyFinalizerProofPorts23(ports,qaEnabled);
 const reader=createPartyFinalizedProofReader23(proofPorts,true);
 const when=new Date(scope.weekStartMs).toISOString(),params=[scope.partyId,when] as const;
 const end=scope.weekStartMs+604800000,tx=await pool.connect();let began=false;
 try{
  await tx.query('BEGIN ISOLATION LEVEL SERIALIZABLE');began=true;
  await tx.query("SET LOCAL lock_timeout='5s'");
  await tx.query("SET LOCAL statement_timeout='15s'");
  if(await ports.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
  const weeks=(await tx.query<WeekRow>(
   'SELECT w.status,w.active_stage,floor(extract(epoch from w.event_ends_at)*1000)::bigint::text AS end_ms,'+
   'floor(extract(epoch from clock_timestamp())*1000)::bigint::text AS now_ms,p.plan,p.plan_digest '+
   'FROM private.party_event_weeks_v11 w JOIN private.party_event_enrollment_plans_23_review p '+
   'ON p.party_id=w.party_id AND p.event_starts_at=w.event_starts_at '+
   'WHERE w.party_id=$1::uuid AND w.event_starts_at=$2::timestamptz FOR UPDATE OF w FOR SHARE OF p',params)).rows;
  if(weeks.length!==1)fail('missing_enrolled_week');
  const w=weeks[0],now=whole(w.now_ms,end+3600000,Number.MAX_SAFE_INTEGER);
  whole(w.end_ms,end,end);
  if(!['active','closed','settled'].includes(w.status))fail('invalid_week_status');
  const stage=whole(w.active_stage,1,3);
  const plan=(typeof w.plan==='string'?JSON.parse(w.plan):w.plan) as PartyEnrollmentPlan23;
  if(!plan||plan.version!=='party-enrollment-23-review'||plan.partyId!==scope.partyId||
   plan.eventStartsAtMs!==scope.weekStartMs||plan.eventEndsAtMs!==end||
   !sha(w.plan_digest)||enemyV2SnapshotDigest(plan)!==w.plan_digest||
   !Array.isArray(plan.roster)||plan.roster.length<2||plan.roster.length>4||
   !Array.isArray(plan.orders)||!plan.orders.length||plan.orders.length>128)
   fail('invalid_enrollment_plan');
  const members=(await tx.query<MemberRow>(
   'SELECT account_id::text AS account_id,character_id::text AS character_id,'+
   'floor(extract(epoch from joined_at)*1000)::bigint::text AS joined_ms FROM private.party_event_roster_v11 '+
   'WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz ORDER BY account_id FOR SHARE',params)).rows;
  if(members.length!==plan.roster.length||new Set(members.map(m=>m.account_id)).size!==members.length||
   members.some(m=>!uuid(m.account_id)||!uuid(m.character_id)||!plan.roster.some(p=>p.accountId===m.account_id&&p.characterId===m.character_id&&
    p.joinedAtMs===whole(m.joined_ms,scope.weekStartMs,end-1))))fail('frozen_roster_mismatch');
  const existing=(await tx.query<ExistingRow>(
   'SELECT id::text AS id,floor(extract(epoch from settled_at)*1000)::bigint::text AS settled_ms '+
   'FROM private.party_event_finalized_weeks_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz FOR SHARE',params)).rows;
  if(existing.length>1||(w.status==='settled')!==(existing.length===1))fail('settlement_reconciliation_required');
  const settledAtMs=existing.length?whole(existing[0].settled_ms,end+3600000,now):now;
  const source=projectSource(await ports.readCertifiedFinalization(tx,scope),scope,settledAtMs);
  if(source.planDigest!==w.plan_digest||source.family!==plan.family||source.tiers.length!==members.length||
   source.tiers.some(t=>!members.some(m=>m.account_id===t.accountId&&m.character_id===t.characterId&&t.capturedAtMs>=Number(m.joined_ms)))||
   (source.outcome!=='not_attempted'&&stage!==3))fail('certified_scope_mismatch');
  const settlementId=existing[0]?.id??randomUUID();
  if(!uuid(settlementId))fail('invalid_settlement_id');
  if(!existing.length){
   // The existing plan supplies goal identities. Actual immutable V16
   // burns determine which groups were fully completed. The proof reader
   // independently verifies the full supply ledger before commit.
   const orders=(await tx.query<{stage:number;kind:string;item_id:string;target_quantity:number;donated_quantity:number;last_ms:string|null}>(
    'SELECT o.stage,o.kind,o.item_id,o.target_quantity,o.donated_quantity,'+
    '(SELECT floor(extract(epoch from max(d.created_at))*1000)::bigint::text FROM private.party_event_supply_donations_v16 d WHERE d.order_id=o.id) AS last_ms '+
    'FROM private.party_event_supply_orders_v16 o WHERE o.party_id=$1::uuid AND o.event_starts_at=$2::timestamptz FOR SHARE OF o',params)).rows;
   const complete:{preparation:Goal;completedAtMs:number}[]=[];
   for(const g of goals){
    const planned=plan.orders.filter(o=>o.kind==='optional'&&o.preparation===g);
    if(!planned.length)fail('missing_optional_plan');
    const actual=planned.map(p=>orders.find(o=>o.stage===p.stage&&o.kind===p.kind&&o.item_id===p.itemId&&o.target_quantity===p.quantity));
    if(actual.every(o=>o&&o.donated_quantity===o.target_quantity))
     complete.push({preparation:g,completedAtMs:Math.max(...actual.map(o=>whole(o!.last_ms,scope.weekStartMs,end-1)))});
   }
   await tx.query('INSERT INTO private.party_event_finalized_weeks_23_review '+
    '(id,party_id,event_starts_at,settled_at,roster_size,plan_digest,finale_outcome,canonical_finale_receipt_id,canonical_finale_digest,canonical_finale_ruleset) '+
    'VALUES($1::uuid,$2::uuid,$3::timestamptz,$4::timestamptz,$5,$6,$7,$8::uuid,$9,$10)',
    [settlementId,...params,new Date(settledAtMs).toISOString(),members.length,w.plan_digest,source.outcome,
     source.canonicalFinaleReceiptId,source.canonicalFinaleDigest,source.canonicalFinaleRuleset]);
   for(const t of source.tiers)await tx.query('INSERT INTO private.party_event_finalized_member_tiers_23_review '+
    '(settlement_id,party_id,event_starts_at,account_id,character_id,eligible_gear_tier,character_level,source_version,tier_snapshot_digest,captured_at,gear_tier_policy) '+
    "VALUES($1::uuid,$2::uuid,$3::timestamptz,$4::uuid,$5::uuid,$6,$7,'server_level_snapshot_v2',$8,$9::timestamptz,$10)",
    [settlementId,...params,t.accountId,t.characterId,t.eligibleGearTier,t.characterLevel,t.tierSnapshotDigest,new Date(t.capturedAtMs).toISOString(),PARTY_GEAR_TIER_POLICY_23]);
   for(const g of complete)await tx.query('INSERT INTO private.party_event_finalized_optional_goals_23_review '+
    '(settlement_id,party_id,event_starts_at,preparation,completed_at) VALUES($1::uuid,$2::uuid,$3::timestamptz,$4,$5::timestamptz)',
    [settlementId,...params,g.preparation,new Date(g.completedAtMs).toISOString()]);
   const changed=(await tx.query<{status:string}>(
    "UPDATE private.party_event_weeks_v11 SET status='settled' WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz AND status IN('active','closed') RETURNING status",params)).rows;
   if(changed.length!==1||changed[0].status!=='settled')fail('settlement_cas_failed');
  }
  // Re-read every V61 proof under the SAME transaction. Any disagreement
  // rolls back the header, tiers, goal receipts and week status together.
  const proofs=[];
  for(const m of members){
   const proof=await reader.readCanonicalProof(tx,m.account_id,scope.weekStartMs);
   if(proof.week.partyId!==scope.partyId||proof.week.settledAtUtcMs!==settledAtMs||
    proof.roster.frozenCharacterId!==m.character_id||proof.roster.rosterSize!==members.length)
    fail('finalized_readback_mismatch');
   proofs.push(proof);
  }
  const receipt={version:'party-finalization-23-review' as const,settlementId,...scope,
   settledAtMs,outcome:source.outcome,tiers:source.tiers,replayed:existing.length===1,
   memberCount:proofs.length,entitlementsCreated:false as const,rewardsGranted:false as const};
  await tx.query('COMMIT');began=false;return receipt;
 }catch(error){if(began)await tx.query('ROLLBACK');throw error;}finally{tx.release();}
}

/** Private worker orchestration. The week is committed FIRST, releasing
 * its lock before V80 acquires account fences in its own transactions.
 * Never take an account fence while holding the finalizer's week lock.
 * Failure in one member's entitlement batch cannot reopen the week or
 * undo other members' earned records. Re-running verifies the original
 * finalization and fills remaining entitlements, never opens a chest.
 * Caller must retry any failed batch; no scheduler or public command. */
export async function finalizeAndRecordPartyEarnedWeek23(
 pool:ChestPoolV70,ports:PartyFinalizerPorts23,scope:Scope,qaEnabled=false,
){
 gate(qaEnabled);
 const receipt=await finalizePartyWeek23(pool,ports,scope,qaEnabled);
 const proofPorts=createPartyFinalizerProofPorts23(ports,qaEnabled);
 const recorded:{accountId:string;earnedCount:number;entitlementCount:number;historicalReceiptCount:number}[]=[];
 const failedAccountIds:string[]=[];
 for(const tier of receipt.tiers){
  try{
   const result=await recordFinalizedPartyEarnedWeek23(pool,proofPorts,
    {authenticatedAccountId:tier.accountId,weekStartMs:scope.weekStartMs},qaEnabled);
   recorded.push({accountId:tier.accountId,earnedCount:result.earnedCount,
    entitlementCount:result.entitlements.length,historicalReceiptCount:result.historicalReceipts.length});
  }catch{
   // Caller receives a partial result and must retry. No fabricated zero
   // entitlement count for an unverified or failed account.
   failedAccountIds.push(tier.accountId);
  }
 }
 return {version:'party-finalization-batch-23-review' as const,receipt,recorded,failedAccountIds,
  allMembersRecorded:failedAccountIds.length===0,payoutPerformed:false as const};
}
