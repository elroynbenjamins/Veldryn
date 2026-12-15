/** Private 2.3 certificate consumer, not a certificate issuer.
 * A separately controlled worker must certify the independently executed
 * frozen ladder and drained activity outbox. Only pinned Ed25519 PUBLIC
 * keys belong here. QA replay hashes alone are never accepted.
 * Call with a consistent caller-owned transaction. */
import {createPublicKey,verify} from 'node:crypto';
import type {ChestPoolV70,ChestSqlV70} from '../loot/chest-postgres-store-v70';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import {finalizeAndRecordPartyEarnedWeek23,type CertifiedPartyFinalizationSource23,type PartyFinalizerPorts23} from './weekly-party-finalizer-23-review';
export const PARTY_TERMINAL_CERTIFICATE_23_RELEASED=false;
const version='party-terminal-certificate-23-review' as const;
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const keyId=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(x);
const whole=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const decode=(x:unknown):unknown=>typeof x==='string'?JSON.parse(x):x;
const digest=(x:unknown)=>enemyV2SnapshotDigest(x);
function fail(reason:string):never{throw Error('party_terminal_certificate_23_'+reason);}
type Scope={readonly partyId:string;readonly weekStartMs:number};
function gate(qaEnabled:boolean){
 if(!qaEnabled||PARTY_TERMINAL_CERTIFICATE_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
}
function checkedScope(s:Scope){
 if(!uuid(s?.partyId)||!whole(s.weekStartMs,1e12,9999999999999)||
  s.weekStartMs%86400000||new Date(s.weekStartMs).getUTCDay()!==1)fail('invalid_scope');
}
interface FrozenRow extends Record<string,unknown>{
 plan_digest:string;active_stage:number;status:string;end_ms:string;
 now_ms:string;family:string;difficulty:string;
 finale_hash:string|null;loadout_hash:string|null;reservation_id:string|null;
 reservation_hash:string|null;reservation_ms:string|null;sealed_ms:string|null;
 deadline_outcome:string|null;deadline_hash:string|null;effective_ms:string|null;decision_ms:string|null;
}
interface LevelRow extends Record<string,unknown>{account_id:string;character_id:string;character_level:number;captured_ms:string;joined_ms:string}
interface LedgerRow extends Record<string,unknown>{activity_hash:string;progress_hash:string;special_hash:string;order_hash:string;burn_hash:string;stage_hash:string;roster_hash:string;plan_hash:string;source_hash:string;objective_hash:string;transition_hash:string;ballot_hash:string;loadout_row_hash:string;finale_seal_hash:string;reservation_hash:string}
const emptyHashSql="encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(to_jsonb(x)::text,'UTF8')),'hex'),'|' ORDER BY to_jsonb(x)::text COLLATE \"C\"),''),'UTF8')),'hex')";
/** Timestamp JSON is generated in UTC. Hash each row then aggregate a
 * deterministic sorted list, avoiding the combat digest's array limits.
 * Include the immutable V14/V15 activity records and actual V16 burns,
 * not merely the cached counters. No live character level or balance. */
const ledgerSql='SELECT '+[
 ['activity_hash','party_event_activity_credits_v14'],
 ['progress_hash','party_event_member_progress_v14'],
 ['special_hash','party_event_special_credits_v15'],
 ['order_hash','party_event_supply_orders_v16'],
 ['burn_hash','party_event_supply_donations_v16'],
 ['stage_hash','party_event_stages_v11'],
 ['roster_hash','party_event_roster_v11'],
 ['plan_hash','party_event_stage_seals_v17'],
 ['source_hash','party_event_sources_v11'],
 ['objective_hash','party_event_receipts_v11'],
 ['transition_hash','party_event_stage_transitions_v17'],
 ['ballot_hash','party_event_ballots_v17'],
 ['loadout_row_hash','party_event_boss_loadouts_v18'],
 ['frozen_eq2_hash','party_event_frozen_eq2_23_review'],
 ['finale_seal_hash','party_event_finale_seals_v18'],
 ['reservation_hash','party_event_day8_reservations_v18'],
 ['source_cutoff_hash','party_event_source_cutoffs_23_review'],
 ['source_fences_hash','party_event_source_fences_23_review'],
 ['deadline_vote_hash','party_event_deadline_votes_23_review'],
 ['deadline_decision_hash','party_event_deadline_decisions_23_review'],
].map(([alias,table])=>' (SELECT '+emptyHashSql+' FROM private.'+table+
 ' x WHERE x.party_id=$1::uuid AND x.event_starts_at=$2::timestamptz) AS '+alias).join(',');
/** Private helper also usable by the future independent signer. The signer
 * must independently verify these sources and reproduce combat; obtaining
 * this fingerprint alone does not establish a terminal result. */
export async function readPartyCertificateScope23(tx:ChestSqlV70,scope:Scope,qaEnabled=false){
 gate(qaEnabled);checkedScope(scope);
 const when=new Date(scope.weekStartMs).toISOString(),params=[scope.partyId,when] as const;
 await tx.query("SET LOCAL timezone='UTC'");
 const rows=(await tx.query<FrozenRow>(
  'SELECT p.plan_digest,w.active_stage,w.status,w.family,w.difficulty,'+
  'floor(extract(epoch from w.event_ends_at)*1000)::bigint::text AS end_ms,'+
  'floor(extract(epoch from clock_timestamp())*1000)::bigint::text AS now_ms,'+
  'f.finale_hash,f.loadout_hash,r.id::text AS reservation_id,r.finale_hash AS reservation_hash,'+
  'floor(extract(epoch from r.opened_at)*1000)::bigint::text AS reservation_ms,'+
  'floor(extract(epoch from f.sealed_at)*1000)::bigint::text AS sealed_ms,'+
  'd.outcome AS deadline_outcome,d.finale_hash AS deadline_hash,floor(extract(epoch from d.effective_frozen_at)*1000)::bigint::text AS effective_ms,'+
  'floor(extract(epoch from d.recorded_at)*1000)::bigint::text AS decision_ms '+
  'FROM private.party_event_weeks_v11 w JOIN private.party_event_enrollment_plans_23_review p ON p.party_id=w.party_id AND p.event_starts_at=w.event_starts_at '+
  'LEFT JOIN private.party_event_finale_seals_v18 f ON f.party_id=w.party_id AND f.event_starts_at=w.event_starts_at '+
  'LEFT JOIN private.party_event_day8_reservations_v18 r ON r.party_id=w.party_id AND r.event_starts_at=w.event_starts_at '+
  'LEFT JOIN private.party_event_deadline_decisions_23_review d ON d.party_id=w.party_id AND d.event_starts_at=w.event_starts_at '+
  'WHERE w.party_id=$1::uuid AND w.event_starts_at=$2::timestamptz FOR SHARE OF w,p',params)).rows;
 const w=rows[0],end=scope.weekStartMs+604800000;
 if(rows.length!==1||!sha(w.plan_digest)||Number(w.end_ms)!==end||
  !whole(Number(w.now_ms),end+3600000,Number.MAX_SAFE_INTEGER)||
  !whole(w.active_stage,1,3)||!['active','closed','settled'].includes(w.status))fail('week_not_terminal_ready');
 if(!whole(Number(w.decision_ms),end+3600000,Number(w.now_ms))||!['finale_ready','incomplete'].includes(w.deadline_outcome??''))fail('missing_deadline_decision');
 if(w.deadline_outcome==='finale_ready'){
  if(!sha(w.finale_hash)||!sha(w.loadout_hash)||w.deadline_hash!==w.finale_hash||w.active_stage!==3||
   !whole(Number(w.sealed_ms),scope.weekStartMs,Number(w.decision_ms))||
   !whole(Number(w.effective_ms),scope.weekStartMs,end-1)||
   (Number(w.sealed_ms)<end?Number(w.effective_ms)!==Number(w.sealed_ms):Number(w.effective_ms)!==end-1))
   fail('invalid_deadline_finale_seal');
 }else if(w.finale_hash!==null||w.loadout_hash!==null||w.reservation_id!==null||w.deadline_hash!==null||w.effective_ms!==null)
  fail('incomplete_decision_conflict');
 if(w.reservation_id!==null&&(!uuid(w.reservation_id)||w.reservation_hash!==w.finale_hash||
  !sha(w.finale_hash)||!whole(Number(w.reservation_ms),end+3600000,Number(w.now_ms))))fail('invalid_reservation');
 const levels=(await tx.query<LevelRow>(
  'SELECT m.account_id::text AS account_id,m.character_id::text AS character_id,l.character_level,'+
  'floor(extract(epoch from l.captured_at)*1000)::bigint::text AS captured_ms,'+
  'floor(extract(epoch from m.joined_at)*1000)::bigint::text AS joined_ms '+
  'FROM private.party_event_roster_v11 m LEFT JOIN private.party_event_enrollment_levels_23_review l '+
  'ON l.party_id=m.party_id AND l.event_starts_at=m.event_starts_at AND l.account_id=m.account_id AND l.character_id=m.character_id '+
  'WHERE m.party_id=$1::uuid AND m.event_starts_at=$2::timestamptz ORDER BY m.account_id FOR SHARE OF m',params)).rows;
 if(levels.length<2||levels.length>4||new Set(levels.map(l=>l.account_id)).size!==levels.length||
  new Set(levels.map(l=>l.character_id)).size!==levels.length||levels.some(l=>!uuid(l.account_id)||!uuid(l.character_id)||
   !whole(l.character_level,1,100)||!whole(Number(l.captured_ms),scope.weekStartMs,end-1)||l.captured_ms!==l.joined_ms))
  fail('missing_enrollment_level_snapshot');
 const frozenLevels=levels.map(l=>{
  const body={accountId:l.account_id,characterId:l.character_id,characterLevel:l.character_level,capturedAtMs:Number(l.captured_ms)};
  return {...body,tierSnapshotDigest:digest({version:'party-enrollment-level-23-review',...scope,...body})};
 });
 const cutoff=(await tx.query<{verified:boolean}>(
  'SELECT private.verify_party_event_source_cutoff_23_review($1::uuid,$2::timestamptz) AS verified',params)).rows;
 if(cutoff.length!==1||cutoff[0].verified!==true)fail('source_cutoff_not_verified');
 const ledger=(await tx.query<LedgerRow>(ledgerSql,params)).rows;
 if(ledger.length!==1||Object.values(ledger[0]).some(x=>!sha(x)))fail('invalid_ledger_fingerprint');
 return {scope,planDigest:w.plan_digest,ledgerDigest:digest(ledger[0]),levelDigest:digest(frozenLevels),
  frozenLevels,family:w.family,difficulty:w.difficulty,stage:w.active_stage,
  reservationId:w.reservation_id,finaleHash:w.finale_hash,loadoutHash:w.loadout_hash,
  sealedAtMs:w.sealed_ms===null?null:Number(w.sealed_ms),effectiveFrozenAtMs:w.effective_ms===null?null:Number(w.effective_ms),reservationAtMs:w.reservation_ms===null?null:Number(w.reservation_ms),nowMs:Number(w.now_ms)};
}
type Tier={tier:number;encounterId:string;inputDigest:string;resultDigest:string;outcome:'victory'|'wipe'|'timeout'};
export type Certificate={
 version:typeof version;certificateId:string;keyId:string;partyId:string;weekStartMs:number;
 planDigest:string;ledgerDigest:string;levelDigest:string;family:string;difficulty:string;
 reservationId:string|null;finaleHash:string|null;loadoutHash:string|null;
 certifiedAtMs:number;activityDrained:true;outcome:'not_attempted'|'defeat'|'victory';
 combatRuleset:'party-event-canonical-finale-23'|null;tiers:Tier[];
};
export function parseCertificate(x:unknown):Certificate{
 if(!record(x)||Object.keys(x).sort().join(',')!==[
  'version','certificateId','keyId','partyId','weekStartMs','planDigest','ledgerDigest','levelDigest','family','difficulty',
  'reservationId','finaleHash','loadoutHash','certifiedAtMs','activityDrained','outcome','combatRuleset','tiers',
 ].sort().join(',')||x.version!==version||!uuid(x.certificateId)||!keyId(x.keyId)||!uuid(x.partyId)||
  !whole(x.weekStartMs,1e12,9999999999999)||!sha(x.planDigest)||!sha(x.ledgerDigest)||!sha(x.levelDigest)||
  typeof x.family!=='string'||typeof x.difficulty!=='string'||!whole(x.certifiedAtMs,0,Number.MAX_SAFE_INTEGER)||
  x.activityDrained!==true||(typeof x.outcome!=='string'||!['not_attempted','defeat','victory'].includes(x.outcome))||
  !Array.isArray(x.tiers)||x.tiers.length>12)fail('invalid_certificate_shape');
 if(x.outcome==='not_attempted'){
  // A sealed finale remains runnable. Absence of a result is not defeat
  // or permission to skip it. Require no seal AND no reservation.
  if(x.reservationId!==null||x.finaleHash!==null||x.loadoutHash!==null||x.combatRuleset!==null||x.tiers.length)
   fail('invalid_no_finale_disposition');
 }else{
  if(!uuid(x.reservationId)||!sha(x.finaleHash)||!sha(x.loadoutHash)||x.combatRuleset!=='party-event-canonical-finale-23'||!x.tiers.length)
   fail('invalid_finale_certificate');
  const ids=new Set<string>();
  for(let i=0;i<x.tiers.length;i++){
   const t=x.tiers[i];
   if(!record(t)||Object.keys(t).length!==5||t.tier!==i+1||!uuid(t.encounterId)||ids.has(t.encounterId)||
    !sha(t.inputDigest)||!sha(t.resultDigest)||(typeof t.outcome!=='string'||!['victory','wipe','timeout'].includes(t.outcome))||
    (i<x.tiers.length-1&&t.outcome!=='victory'))fail('invalid_tier_sequence');
   ids.add(t.encounterId);
  }
  const last=x.tiers[x.tiers.length-1];
  if(x.outcome==='victory'?(x.tiers.length!==12||last.outcome!=='victory'):last.outcome==='victory')
   fail('invalid_terminal_outcome');
 }
 return x as unknown as Certificate;
}
/** Domain-separated signing bytes for the independently controlled worker.
 * This only defines serialization; it cannot issue authority or a signature. */
export function partyTerminalSigningBytes23(payload:unknown):Buffer{
 const certificate=parseCertificate(payload);
 return Buffer.from(version+':'+digest(certificate),'utf8');
}
/** Pinned keyring from deployment configuration, never the request/DB row.
 * No signing secret or arbitrary verification callback. A valid signature
 * proves the trusted worker signed this exact body, not that SQL executed
 * combat. Key approval and the actual independent issuer remain mandatory. */
export function createPartyCertificateFinalizerPorts23(config:{
 verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>;
 publicKeys:Readonly<Record<string,string>>;
},qaEnabled=false):PartyFinalizerPorts23{
 gate(qaEnabled);
 if(typeof config?.verifyDisposableFixture!=='function'||!record(config.publicKeys))fail('missing_keyring');
 const keys=new Map(Object.entries(config.publicKeys).map(([id,pem])=>{
  if(!keyId(id)||typeof pem!=='string'||pem.length>2048||!pem.includes('BEGIN PUBLIC KEY')||pem.includes('PRIVATE KEY'))fail('invalid_public_key');
  const key=createPublicKey(pem);if(key.asymmetricKeyType!=='ed25519')fail('wrong_key_algorithm');
  return [id,key] as const;
 }));
 if(keys.size<1||keys.size>16)fail('invalid_keyring');
 return {
  verifyDisposableFixture:tx=>config.verifyDisposableFixture(tx),
  async readCertifiedFinalization(tx,scope):Promise<CertifiedPartyFinalizationSource23|null>{
   gate(qaEnabled);checkedScope(scope);
   if(await config.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
   const when=new Date(scope.weekStartMs).toISOString();
   const rows=(await tx.query<{id:string;key_id:string;signed_payload:unknown;signature_hex:string;recorded_ms:string}>(
    'SELECT id::text AS id,key_id,signed_payload,signature_hex,floor(extract(epoch from recorded_at)*1000)::bigint::text AS recorded_ms '+
    'FROM private.party_event_terminal_certificates_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz FOR SHARE',
    [scope.partyId,when])).rows;
   if(!rows.length)return null;
   if(rows.length!==1)fail('ambiguous_certificate');
   const r=rows[0],c=parseCertificate(decode(r.signed_payload)),key=keys.get(r.key_id);
   if(!key||c.keyId!==r.key_id||c.certificateId!==r.id||c.partyId!==scope.partyId||c.weekStartMs!==scope.weekStartMs||
    !/^[a-f0-9]{128}$/.test(r.signature_hex)||
    !verify(null,partyTerminalSigningBytes23(c),key,Buffer.from(r.signature_hex,'hex')))
    fail('unverified_signature');
   const actual=await readPartyCertificateScope23(tx,scope,true);
   const end=scope.weekStartMs+604800000;
   if(c.planDigest!==actual.planDigest||c.ledgerDigest!==actual.ledgerDigest||c.levelDigest!==actual.levelDigest||
    c.family!==actual.family||c.difficulty!==actual.difficulty||c.reservationId!==actual.reservationId||
    c.finaleHash!==actual.finaleHash||c.loadoutHash!==actual.loadoutHash||
    !whole(c.certifiedAtMs,Math.max(end+3600000,actual.reservationAtMs??0),actual.nowMs)||
    !whole(Number(r.recorded_ms),c.certifiedAtMs,actual.nowMs)||
    (c.outcome!=='not_attempted'&&actual.stage!==3))fail('certificate_source_changed');
   return {source:'independent-party-finalization-authority-23',...scope,planDigest:c.planDigest,
    family:actual.family as CertifiedPartyFinalizationSource23['family'],certifiedAtMs:c.certifiedAtMs,activityDrained:true,outcome:c.outcome,
    canonicalFinaleReceiptId:c.outcome==='not_attempted'?null:c.certificateId,
    canonicalFinaleDigest:c.outcome==='not_attempted'?null:digest(c),
    canonicalFinaleRuleset:c.combatRuleset,frozenLevels:actual.frozenLevels};
  },
 };
}

/** Private worker entrypoint shares the exact same public-key verification
 * as the reward runtime. No generic trusted-result callback, public route,
 * schedule, secret signing key or automatic promotion of a QA replay. */
export async function finalizeCertifiedPartyWeek23(
 pool:ChestPoolV70,config:Parameters<typeof createPartyCertificateFinalizerPorts23>[0],
 scope:Scope,qaEnabled=false,
){
 gate(qaEnabled);
 return finalizeAndRecordPartyEarnedWeek23(pool,
  createPartyCertificateFinalizerPorts23(config,qaEnabled),scope,qaEnabled);
}
