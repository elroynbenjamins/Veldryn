/** Isolated review-only combat issuer. Execute one tier per invocation,
 * from a separately signed immutable compiler input, never a QA result
 * envelope. Two fresh V92 executions must agree. Each tier receipt is
 * signed and persisted before the next tier can start. No payout or route.
 * The independent exact-copy compiler/signing worker is NOT provided here.
 */
import {createPrivateKey,createPublicKey,randomUUID,sign,verify,type KeyObject} from 'node:crypto';
import type {ChestPoolV70,ChestSqlV70} from '../loot/chest-postgres-store-v70';
import type {CombatInput} from '../combat/types';
import type {PartyReactiveSetSource23} from './weekly-party-set-runtime-23-review';
import {readFrozenPartyEq2Roster23} from './weekly-party-frozen-eq2-23-review';
import type {VerifiedV2EquipmentEffectSource} from '../combat/v2/equipment-trait-engine-authority';
import {enemyV2SnapshotDigest as digest} from '../combat/v2/enemy-engine-authority';
import {simulateFrozenPartyEventEquipmentV92,type FrozenPartyEventV92Witness} from './weekly-party-event-eq2-traits-v92';
import {reviewPartyEventCombatResultV95} from './weekly-party-event-result-audit-v95';
import {auditPartyActivityDrain23} from './weekly-party-activity-drain-audit-23-review';
import {createPartyCertificateFinalizerPorts23,readPartyCertificateScope23,partyTerminalSigningBytes23,parseCertificate,type Certificate} from './weekly-party-terminal-certificate-23-review';
export const PARTY_COMBAT_ISSUER_23_RELEASED=false;
const INPUT='party-compiled-combat-input-23-review' as const;
const EXECUTION='party-certified-tier-execution-23-review' as const;
type Scope={readonly partyId:string;readonly weekStartMs:number};
type TerminalScope=Awaited<ReturnType<typeof readPartyCertificateScope23>>;
type Binding={accountId:string;characterId:string;loadoutId:string;revision:number;snapshotHash:string};
type CompiledInput={
 version:typeof INPUT;keyId:string;partyId:string;weekStartMs:number;
 reservationId:string;encounterId:string;tier:number;planDigest:string;ledgerDigest:string;
 finaleHash:string;loadoutHash:string;bindings:Binding[];
 witness:FrozenPartyEventV92Witness;combat:CombatInput;sources:VerifiedV2EquipmentEffectSource[];reactiveSets:PartyReactiveSetSource23[];
};
type Executed={tier:number;encounterId:string;inputDigest:string;resultDigest:string;
 frozenActorDigest:string;outcome:'victory'|'wipe'|'timeout';durationMs:number};
interface InputRow extends Record<string,unknown>{tier:number;encounter_id:string;reservation_id:string;key_id:string;signed_payload:unknown;signature_hex:string}
interface ExecutionRow extends Record<string,unknown>{tier:number;encounter_id:string;input_digest:string;result_digest:string;frozen_actor_digest:string;outcome:Executed['outcome'];duration_ms:number;execution_key_id:string;execution_signature_hex:string}
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const kid=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(x);
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const integer=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const decode=(x:unknown):unknown=>typeof x==='string'?JSON.parse(x):x;
const bytes=(domain:string,value:unknown)=>Buffer.from(domain+':'+digest(value),'utf8');
function fail(reason:string):never{throw Error('party_combat_issuer_23_'+reason);}
function gate(qa:boolean){if(!qa||PARTY_COMBAT_ISSUER_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');}
function keyring(raw:Readonly<Record<string,string>>){
 if(!object(raw))fail('missing_keyring');
 const entries=Object.entries(raw);
 if(!entries.length||entries.length>16)fail('invalid_keyring');
 return new Map(entries.map(([id,pem])=>{
  if(!kid(id)||typeof pem!=='string'||pem.length>2048||!pem.includes('BEGIN PUBLIC KEY')||pem.includes('PRIVATE KEY'))fail('invalid_public_key');
  const key=createPublicKey(pem);if(key.asymmetricKeyType!=='ed25519')fail('wrong_key_algorithm');return [id,key] as const;
 }));
}
const fingerprint=(k:KeyObject)=>k.export({format:'der',type:'spki'}).toString('hex');
function signed(keys:Map<string,KeyObject>,id:string,signature:string,domain:string,body:unknown){
 const key=keys.get(id);
 return !!key&&/^[a-f0-9]{128}$/.test(signature)&&verify(null,bytes(domain,body),key,Buffer.from(signature,'hex'));
}
/** Shared deterministic encounter identity and seed for the independent
 * compiler. No selecting a favorable RNG seed or rerolling a tier. */
export function partyCertifiedTierIdentity23(reservationId:string,tier:number){
 if(!uuid(reservationId)||!integer(tier,1,12))fail('invalid_tier_identity');
 const hex=digest({version:INPUT,reservationId,tier});
 const id=hex.slice(0,8)+'-'+hex.slice(8,12)+'-5'+hex.slice(13,16)+'-8'+hex.slice(17,20)+'-'+hex.slice(20,32);
 return {encounterId:id,seed:'party-cert-23:'+reservationId+':'+tier};
}
async function readBindings(tx:ChestSqlV70,scope:Scope,s:TerminalScope):Promise<Binding[]>{
 const rows=(await tx.query<{account_id:string;character_id:string;loadout_id:string;revision:string;snapshot_hash:string}>(
  'SELECT l.account_id::text AS account_id,l.character_id::text AS character_id,l.loadout_id,l.revision::text AS revision,l.snapshot_hash '+
  'FROM private.party_event_boss_loadouts_v18 l JOIN private.party_event_roster_v11 m ON m.party_id=l.party_id AND m.event_starts_at=l.event_starts_at AND m.account_id=l.account_id AND m.character_id=l.character_id '+
  'WHERE l.party_id=$1::uuid AND l.event_starts_at=$2::timestamptz ORDER BY l.account_id FOR SHARE OF l,m',
  [scope.partyId,new Date(scope.weekStartMs).toISOString()])).rows;
 if(rows.length!==s.frozenLevels.length||rows.some((r,i)=>r.account_id!==s.frozenLevels[i].accountId||
  r.character_id!==s.frozenLevels[i].characterId||!sha(r.snapshot_hash)||!integer(Number(r.revision),1,Number.MAX_SAFE_INTEGER)||
  typeof r.loadout_id!=='string'||!r.loadout_id.length||r.loadout_id.length>128))fail('frozen_loadout_mismatch');
 return rows.map(r=>({accountId:r.account_id,characterId:r.character_id,loadoutId:r.loadout_id,revision:Number(r.revision),snapshotHash:r.snapshot_hash}));
}
function verifiedInput(r:InputRow,s:TerminalScope,bindings:Binding[],keys:Map<string,KeyObject>){
 const raw=decode(r.signed_payload);
 if(!object(raw)||raw.version!==INPUT||raw.keyId!==r.key_id||raw.partyId!==s.scope.partyId||raw.weekStartMs!==s.scope.weekStartMs||
  raw.reservationId!==s.reservationId||r.reservation_id!==s.reservationId||raw.encounterId!==r.encounter_id||raw.tier!==r.tier||
  raw.planDigest!==s.planDigest||raw.ledgerDigest!==s.ledgerDigest||raw.finaleHash!==s.finaleHash||raw.loadoutHash!==s.loadoutHash||
  !Array.isArray(raw.bindings)||digest(raw.bindings)!==digest(bindings)||!object(raw.witness)||!object(raw.combat)||!Array.isArray(raw.sources)||!Array.isArray(raw.reactiveSets)||raw.reactiveSets.length>bindings.length||
  !signed(keys,r.key_id,r.signature_hex,INPUT,raw))fail('unverified_compiled_input');
 const c=raw as unknown as CompiledInput,w=c.witness;
 const expected=partyCertifiedTierIdentity23(c.reservationId,c.tier);
 if(w.encounterId!==expected.encounterId||w.encounterId!==r.encounter_id||w.seed!==expected.seed||
  w.eventId!==c.reservationId||w.partyId!==c.partyId||w.weekStartsAtMs!==c.weekStartMs||w.weekEndsAtMs!==c.weekStartMs+604800000||
  w.family!==s.family||w.difficulty!==s.difficulty||w.tier!==c.tier||w.frozenAtMs!==s.effectiveFrozenAtMs||w.settlementAtMs!==s.reservationAtMs||
  !Array.isArray(w.roster)||w.roster.length!==bindings.length||w.roster.some((m,i)=>m.accountId!==bindings[i].accountId||m.characterId!==bindings[i].characterId)||
  !Array.isArray(c.combat.players)||c.combat.players.length!==bindings.length||c.sources.length!==bindings.length)fail('compiled_scope_mismatch');
 const frozenActorDigest=digest({players:c.combat.players,sources:c.sources,reactiveSets:c.reactiveSets,roster:w.roster,frozenAtMs:w.frozenAtMs,ruleset:w.ruleset,phaseKitVersion:w.phaseKitVersion});
 return {c,inputDigest:digest(c),frozenActorDigest};
}
function receiptBody(scope:Scope,s:TerminalScope,e:Executed){return {...scope,reservationId:s.reservationId,ledgerDigest:s.ledgerDigest,...e};}
function execution(r:ExecutionRow):Executed{
 if(!integer(r.tier,1,12)||!uuid(r.encounter_id)||!sha(r.input_digest)||!sha(r.result_digest)||!sha(r.frozen_actor_digest)||
  !['victory','wipe','timeout'].includes(r.outcome)||!integer(r.duration_ms,0,90000))fail('invalid_execution_receipt');
 return {tier:r.tier,encounterId:r.encounter_id,inputDigest:r.input_digest,resultDigest:r.result_digest,
  frozenActorDigest:r.frozen_actor_digest,outcome:r.outcome,durationMs:r.duration_ms};
}
export function createPartyCombatIssuer23(pool:ChestPoolV70,config:{
 readonly keyId:string;readonly privateKeyPem:string;
 readonly terminalPublicKeys:Readonly<Record<string,string>>;
 readonly compilerPublicKeys:Readonly<Record<string,string>>;
 verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>;
},qaEnabled=false){
 gate(qaEnabled);
 if(!config||!kid(config.keyId)||typeof config.privateKeyPem!=='string'||config.privateKeyPem.length>4096||
  typeof config.verifyDisposableFixture!=='function')fail('invalid_signer_configuration');
 const terminals=keyring(config.terminalPublicKeys),compilers=keyring(config.compilerPublicKeys);
 const id=config.keyId,key=createPrivateKey(config.privateKeyPem),approved=terminals.get(id);
 if(!approved||key.asymmetricKeyType!=='ed25519'||fingerprint(createPublicKey(key))!==fingerprint(approved)||
  [...compilers.values()].some(c=>[...terminals.values()].some(t=>fingerprint(c)===fingerprint(t))))fail('signing_authorities_not_separated');
 const authority=createPartyCertificateFinalizerPorts23({publicKeys:config.terminalPublicKeys,
  verifyDisposableFixture:tx=>config.verifyDisposableFixture(tx)},true);
 return async(scope:Scope,expectedTier?:number)=>{
  // 0 is terminal-only; a stale leased tier cannot execute its successor.
  if(expectedTier!==undefined&&!integer(expectedTier,0,12))fail('invalid_expected_tier');
  gate(qaEnabled);
  if(!uuid(scope?.partyId)||!integer(scope.weekStartMs,1e12,9999999999999)||
   scope.weekStartMs%86400000||new Date(scope.weekStartMs).getUTCDay()!==1)fail('invalid_scope');
  const params=[scope.partyId,new Date(scope.weekStartMs).toISOString()] as const;
  const tx=await pool.connect();let began=false;
  try{
   await tx.query('BEGIN ISOLATION LEVEL SERIALIZABLE');began=true;
   await tx.query("SET LOCAL lock_timeout='5s'");
   await tx.query("SET LOCAL statement_timeout='15s'");
   if(await config.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
   const week=(await tx.query<{status:string}>('SELECT status FROM private.party_event_weeks_v11 WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz FOR UPDATE',params)).rows;
   if(week.length!==1)fail('missing_week');
   const prior=await authority.readCertifiedFinalization(tx,scope);
   if(prior){
    if(prior.outcome==='not_attempted')fail('no_finale_certificate_exists');
    await tx.query('COMMIT');began=false;return {status:'certified' as const,certificateId:prior.canonicalFinaleReceiptId,replayed:true,rewardsGranted:false as const};
   }
   if(week[0].status!=='closed')fail('week_not_closed');
   const s=await readPartyCertificateScope23(tx,scope,true);
   if(!uuid(s.reservationId)||!sha(s.finaleHash)||!sha(s.loadoutHash)||s.stage!==3)fail('missing_finale_reservation');
   const audit=await auditPartyActivityDrain23(tx,scope,true);
   if(!audit.drained||audit.memberCount!==s.frozenLevels.length||audit.stageCount!==3)fail('activity_reconciliation_required');
   const bindings=await readBindings(tx,scope,s);
   const frozen=await readFrozenPartyEq2Roster23(tx,scope,true);
   const expectedSources=frozen.map(m=>m.equipmentSource);
   const expectedSets=frozen.flatMap(m=>m.reactiveSetSource===null?[]:[m.reactiveSetSource]);
   const verifyFrozenSources=(c:CompiledInput)=>{
    if(digest(c.sources)!==digest(expectedSources)||digest(c.reactiveSets)!==digest(expectedSets))fail('signed_set_source_mismatch');
   };
   const inputs=(await tx.query<InputRow>('SELECT tier,encounter_id::text AS encounter_id,reservation_id::text AS reservation_id,key_id,signed_payload,signature_hex FROM private.party_event_compiled_combat_inputs_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz ORDER BY tier FOR SHARE',params)).rows;
   const rows=(await tx.query<ExecutionRow>('SELECT tier,encounter_id::text AS encounter_id,input_digest,result_digest,frozen_actor_digest,outcome,duration_ms,execution_key_id,execution_signature_hex FROM private.party_event_combat_executions_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz ORDER BY tier FOR SHARE',params)).rows;
   if(inputs.length>12||rows.length>12||rows.some((r,i)=>r.tier!==i+1||(i<rows.length-1&&r.outcome!=='victory')))fail('noncontiguous_execution_history');
   const executed:Executed[]=[];
   for(const r of rows){
    const e=execution(r),source=inputs.find(x=>x.tier===e.tier);
    if(!source)fail('missing_historical_compiled_input');
    const checked=verifiedInput(source,s,bindings,compilers);
    verifyFrozenSources(checked.c);
    if(e.encounterId!==source.encounter_id||e.inputDigest!==checked.inputDigest||e.frozenActorDigest!==checked.frozenActorDigest||
     (executed.length&&e.frozenActorDigest!==executed[0].frozenActorDigest)||
     !signed(terminals,r.execution_key_id,r.execution_signature_hex,EXECUTION,receiptBody(scope,s,e)))fail('execution_history_mismatch');
    executed.push(e);
   }
   const done=()=>executed.length===12||!!executed.length&&executed[executed.length-1].outcome!=='victory';
   if(!done()){
    const tier=executed.length+1;
    if(expectedTier!==undefined&&expectedTier!==tier)fail('stale_execution_job');
    const source=inputs.find(x=>x.tier===tier);
    if(!source)fail('awaiting_independently_compiled_input');
    const {c,inputDigest,frozenActorDigest}=verifiedInput(source,s,bindings,compilers);
    verifyFrozenSources(c);
    if(executed.length&&frozenActorDigest!==executed[0].frozenActorDigest)fail('frozen_actors_changed');
    // Signed exact input, not a caller verifier. Independently recompute
    // both actual simulations with the existing V92 canonical boss checks.
    const expected=digest({witness:c.witness,combatDigest:digest(c.combat),sources:c.sources});
    const input={witness:c.witness,combat:c.combat,sources:c.sources,ports:{
     verifyPersisted(w:FrozenPartyEventV92Witness,src:readonly VerifiedV2EquipmentEffectSource[],full:string){
      return full===expected&&digest(w)===digest(c.witness)&&digest(src)===digest(c.sources)&&digest(c)===inputDigest;
     },
    }};
    const setDigest=digest({version:'party-reactive-set-23-review',inputDigest:digest(c.combat),equipmentDigest:digest(c.sources),sources:c.reactiveSets});
    const reactive=c.reactiveSets.length?{sources:c.reactiveSets,
     verifyPersisted(w:FrozenPartyEventV92Witness,hash:string){
      return digest(w)===digest(c.witness)&&hash===digest({witness:c.witness,witnessDigest:expected,reactiveSetDigest:setDigest})&&
       digest(c.reactiveSets)===digest(expectedSets)&&digest(c)===inputDigest;
     }}:undefined;
    const a=reviewPartyEventCombatResultV95({...input,result:simulateFrozenPartyEventEquipmentV92(input,true,undefined,reactive)},true);
    const b=reviewPartyEventCombatResultV95({...input,result:simulateFrozenPartyEventEquipmentV92(input,true,undefined,reactive)},true);
    if(a.resultDigest!==b.resultDigest||a.reviewDigest!==b.reviewDigest||a.reason!==b.reason||digest(c)!==inputDigest)
     fail('independent_replay_diverged');
    const e:Executed={tier,encounterId:c.encounterId,inputDigest,resultDigest:a.resultDigest,frozenActorDigest,outcome:a.reason,durationMs:a.durationMs};
    const signature=sign(null,bytes(EXECUTION,receiptBody(scope,s,e)),key).toString('hex');
    await tx.query('INSERT INTO private.party_event_combat_executions_23_review(party_id,event_starts_at,tier,encounter_id,input_digest,result_digest,frozen_actor_digest,outcome,duration_ms,execution_key_id,execution_signature_hex) VALUES($1::uuid,$2::timestamptz,$3,$4::uuid,$5,$6,$7,$8,$9,$10,$11)',
     [...params,e.tier,e.encounterId,e.inputDigest,e.resultDigest,e.frozenActorDigest,e.outcome,e.durationMs,id,signature]);
    const readback=(await tx.query<ExecutionRow>('SELECT tier,encounter_id::text AS encounter_id,input_digest,result_digest,frozen_actor_digest,outcome,duration_ms,execution_key_id,execution_signature_hex FROM private.party_event_combat_executions_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz AND tier=$3', [...params,tier])).rows;
    if(readback.length!==1||digest(execution(readback[0]))!==digest(e)||readback[0].execution_key_id!==id||readback[0].execution_signature_hex!==signature)fail('execution_readback_failed');
    executed.push(e);
   }
   if(!done()){
    await tx.query('COMMIT');began=false;return {status:'tier_recorded' as const,tiersAttempted:executed.length,nextTier:executed.length+1,rewardsGranted:false as const};
   }
   const checked=await readPartyCertificateScope23(tx,scope,true);
   const {nowMs:originalTime,...original}=s,{nowMs,...current}=checked;
   if(nowMs<originalTime||digest(original)!==digest(current))fail('terminal_scope_changed');
   const certificate:Certificate={version:'party-terminal-certificate-23-review',certificateId:randomUUID(),keyId:id,...scope,
    planDigest:s.planDigest,ledgerDigest:s.ledgerDigest,levelDigest:s.levelDigest,family:s.family,difficulty:s.difficulty,
    reservationId:s.reservationId,finaleHash:s.finaleHash,loadoutHash:s.loadoutHash,certifiedAtMs:nowMs,activityDrained:true,
    outcome:executed.length===12&&executed.every(e=>e.outcome==='victory')?'victory':'defeat',
    combatRuleset:'party-event-canonical-finale-23',tiers:executed.map(({tier,encounterId,inputDigest,resultDigest,outcome})=>({tier,encounterId,inputDigest,resultDigest,outcome}))};
   parseCertificate(certificate);
   const signature=sign(null,partyTerminalSigningBytes23(certificate),key).toString('hex');
   await tx.query('INSERT INTO private.party_event_terminal_certificates_23_review(id,party_id,event_starts_at,key_id,signed_payload,signature_hex) VALUES($1::uuid,$2::uuid,$3::timestamptz,$4,$5::jsonb,$6)',
    [certificate.certificateId,...params,id,JSON.stringify(certificate),signature]);
   const final=await authority.readCertifiedFinalization(tx,scope);
   if(!final||final.canonicalFinaleReceiptId!==certificate.certificateId||final.outcome!==certificate.outcome)fail('terminal_readback_failed');
   await tx.query('COMMIT');began=false;
   return {status:'certified' as const,certificateId:certificate.certificateId,outcome:certificate.outcome,tiersAttempted:executed.length,replayed:false,rewardsGranted:false as const};
  }catch(error){if(began)await tx.query('ROLLBACK');throw error;}finally{tx.release();}
 };
}
