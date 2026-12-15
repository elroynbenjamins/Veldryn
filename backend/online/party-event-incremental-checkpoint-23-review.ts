/** Private disposable QA ledger for incremental combat continuation.
 * Stores only server-generated cursors, never a client-provided combat state.
 * Rewards remain cumulative and nonpaying. Caller holds the account fence,
 * source save lock and independently recertifies equipment/build.
 */
import {randomUUID} from 'node:crypto';
import type {ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import type {PartyHuntSettlementSet23} from '../../apps/mobile/src/core/game';
import {partyEventSaveDigest23 as digest} from './party-event-save-digest-23';
import {PARTY_INCREMENTAL_MAX_MS23,PARTY_INCREMENTAL_MAX_STEP_MS23,PARTY_INCREMENTAL_MAX_STEPS23,partyIncrementalMinStepMs23,partyIncrementalMaxSteps23} from '../../apps/mobile/src/core/party-hunt-incremental-limits-23';
const version='party-incremental-checkpoint-23-review' as const;
type Scope={accountId:string;characterId:string;expectedRevision:number;requestId:string};
export type PartyIncrementalCheckpointRequest23=Scope&(
 {kind:'begin';durationMs:number}|
 {kind:'status'}|
 {kind:'advance';expectedSequence:number;expectedDigest:string;throughMs:number});
// Bump whenever frozen combat/cursor semantics change; old review sessions
// must not silently resume against a different runtime contract.
export const PARTY_INCREMENTAL_ENGINE_REVISION23='frozen-clock-v3-packed-30m' as const;
type Authority={setId:PartyHuntSettlementSet23;sourceDigest:string;equipmentDigest:string;startedAtMs:number;now:number};
type Frozen=Omit<Authority,'now'>&{version:typeof version;engineRevision:typeof PARTY_INCREMENTAL_ENGINE_REVISION23;scope:Scope;endMs:number};
interface Session extends Record<string,unknown>{id:string;character_id:string;source_revision:string;started_ms:string;end_ms:string;snapshot:unknown;snapshot_digest:string}
interface Step extends Record<string,unknown>{sequence:number;prior_digest:string|null;through_ms:string;projection:unknown;checkpoint_digest:string}
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const int=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const decode=<T>(x:unknown):T=>(typeof x==='string'?JSON.parse(x):x) as T;
function fail(reason:string):never{throw Error('party_incremental_checkpoint_23_'+reason);}
function bounded(value:unknown){
 const json=JSON.stringify(value);
 if(typeof json!=='string'||Buffer.byteLength(json,'utf8')>1024*1024)fail('oversize_projection');
 return json;
}
export async function runPartyIncrementalCheckpoint23<P extends {baseline:unknown;projected:unknown}>(
 tx:ChestSqlV70,request:PartyIncrementalCheckpointRequest23,authority:Authority,engine:{
 begin(endMs:number):P;
 advance(previous:P,throughMs:number,endMs:number):P;
 validate(projection:P,throughMs:number,endMs:number):void;
 validateTransition(previous:P,next:P):void;
 encode(projection:P):unknown;
 decode(raw:unknown):P;
 verifyTerminal(projection:P,throughMs:number,endMs:number):void;
 }){
 if(process.env.NODE_ENV==='production')fail('unreleased');
 if(!request||!uuid(request.accountId)||!uuid(request.characterId)||!int(request.expectedRevision,1,Number.MAX_SAFE_INTEGER)||
  typeof request.requestId!=='string'||!/^[A-Za-z0-9:_-]{8,128}$/.test(request.requestId)||
  !sha(authority.sourceDigest)||!sha(authority.equipmentDigest)||!int(authority.startedAtMs,0,Number.MAX_SAFE_INTEGER)||
  !int(authority.now,authority.startedAtMs+1000,Number.MAX_SAFE_INTEGER)||
  (request.kind==='begin'?!int(request.durationMs,1000,PARTY_INCREMENTAL_MAX_MS23):
   request.kind==='status'?false:request.kind!=='advance'||!int(request.expectedSequence,0,PARTY_INCREMENTAL_MAX_STEPS23-1)||
   !sha(request.expectedDigest)||!int(request.throughMs,0,Number.MAX_SAFE_INTEGER)))fail('invalid_request');
 const serialize=(projection:P)=>{
  const encoded=engine.encode(projection),json=bounded(encoded),roundTrip=engine.decode(JSON.parse(json));
  if(digest(roundTrip)!==digest(projection))fail('cursor_serialization_diverged');
  return json;
 };
 const scope:Scope={accountId:request.accountId,characterId:request.characterId,expectedRevision:request.expectedRevision,requestId:request.requestId};
 const readSession=async()=> (await tx.query<Session>('SELECT id::text AS id,character_id::text AS character_id,source_revision::text AS source_revision,started_ms::text AS started_ms,end_ms::text AS end_ms,snapshot,snapshot_digest FROM private.party_event_incremental_review_sessions_23 WHERE account_id=$1::uuid AND request_id=$2 FOR UPDATE',[scope.accountId,scope.requestId])).rows;
 let rows=await readSession(),created=false,initialExpectedDigest:string|undefined;
 if(rows.length>1)fail('ambiguous_session');
 if(!rows.length){
  if(request.kind!=='begin')fail('missing_session');
  const endMs=authority.startedAtMs+request.durationMs;
  // Never simulate past authoritative server time. Freeze the entire horizon
  // once so future checkpoints cannot select different daily-supply speed.
  if(!int(endMs,authority.startedAtMs+1000,authority.now))fail('future_horizon');
  const f:Frozen={version,engineRevision:PARTY_INCREMENTAL_ENGINE_REVISION23,scope,setId:authority.setId,sourceDigest:authority.sourceDigest,equipmentDigest:authority.equipmentDigest,startedAtMs:authority.startedAtMs,endMs};
  const id=randomUUID(),hash=digest(f),throughMs=f.startedAtMs;
  const projection=engine.begin(endMs);
  engine.validate(projection,throughMs,endMs);
  const checkpointDigest=digest({sessionId:id,source:hash,sequence:0,prior:null,throughMs,projection});
  await tx.query('INSERT INTO private.party_event_incremental_review_sessions_23(id,account_id,character_id,request_id,source_revision,started_ms,end_ms,snapshot,snapshot_digest) VALUES($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7,$8::jsonb,$9)',[id,scope.accountId,scope.characterId,scope.requestId,scope.expectedRevision,f.startedAtMs,endMs,bounded(f),hash]);
  await tx.query('INSERT INTO private.party_event_incremental_review_steps_23(session_id,sequence,prior_digest,through_ms,projection,checkpoint_digest) VALUES($1::uuid,0,NULL,$2,$3::jsonb,$4)',[id,throughMs,serialize(projection),checkpointDigest]);
  rows=await readSession();
  if(rows.length!==1||rows[0].id!==id||rows[0].snapshot_digest!==hash)fail('session_readback_failed');
  created=true;initialExpectedDigest=checkpointDigest;
 }
 const s=rows[0],f=decode<Frozen>(s.snapshot);
 if(!uuid(s.id)||!f||f.version!==version||f.engineRevision!==PARTY_INCREMENTAL_ENGINE_REVISION23||!sha(s.snapshot_digest)||digest(f)!==s.snapshot_digest||
  digest(f.scope)!==digest(scope)||s.character_id!==scope.characterId||Number(s.source_revision)!==scope.expectedRevision||
  f.sourceDigest!==authority.sourceDigest||f.equipmentDigest!==authority.equipmentDigest||f.setId!==authority.setId||
  f.startedAtMs!==authority.startedAtMs||Number(s.started_ms)!==f.startedAtMs||Number(s.end_ms)!==f.endMs||
  !int(f.endMs-f.startedAtMs,1000,PARTY_INCREMENTAL_MAX_MS23)||f.endMs>authority.now||
  (request.kind==='begin'&&request.durationMs!==f.endMs-f.startedAtMs))fail('session_scope_conflict');
 const firstMs=f.startedAtMs,horizonMs=f.endMs-f.startedAtMs;
 const minStepMs=partyIncrementalMinStepMs23(horizonMs),maxSteps=partyIncrementalMaxSteps23(horizonMs);
 const stepSql='SELECT sequence,prior_digest,through_ms::text AS through_ms,projection,checkpoint_digest FROM private.party_event_incremental_review_steps_23 WHERE session_id=$1::uuid';
 const readStep=async(sequence:number)=>{
  const found=(await tx.query<Step>(stepSql+' AND sequence=$2',[s.id,sequence])).rows;
  if(found.length!==1)fail('missing_step');
  return found[0];
 };
 function check(step:Step){
  const at=Number(step.through_ms),raw=decode<unknown>(step.projection),projection=engine.decode(raw);
  if(!int(step.sequence,0,maxSteps)||!int(at,firstMs,f.endMs)||!sha(step.checkpoint_digest)||
   (step.sequence===0?(step.prior_digest!==null||at!==firstMs):!sha(step.prior_digest))||
   !projection||!projection.baseline||!projection.projected||
   digest({sessionId:s.id,source:s.snapshot_digest,sequence:step.sequence,prior:step.prior_digest,throughMs:at,projection})!==step.checkpoint_digest)fail('invalid_checkpoint');
  bounded(raw);
  if(digest(engine.encode(projection))!==digest(raw))fail('noncanonical_cursor_encoding');
  engine.validate(projection,at,f.endMs);
  if(step.sequence===0&&digest(engine.begin(f.endMs))!==digest(projection))fail('initial_cursor_diverged');
  return projection;
 }
 async function checkedLink(step:Step){
  const projection=check(step);
  if(step.sequence>0){
   const prior=await readStep(step.sequence-1);
   const previous=check(prior);
   engine.validateTransition(previous,projection);
   const delta=Number(step.through_ms)-Number(prior.through_ms);
   if(step.prior_digest!==prior.checkpoint_digest||delta<=0||delta>PARTY_INCREMENTAL_MAX_STEP_MS23||
    (delta<minStepMs&&Number(step.through_ms)!==f.endMs))fail('invalid_chain_link');
  }
  return projection;
 }
 // Verify the whole bounded chain's metadata without loading up to 300
 // large projection JSON blobs. Selected projections are separately hashed.
 const chain=(await tx.query<{sequence:number;prior_digest:string|null;through_ms:string;checkpoint_digest:string}>(
  'SELECT sequence,prior_digest,through_ms::text AS through_ms,checkpoint_digest FROM private.party_event_incremental_review_steps_23 WHERE session_id=$1::uuid ORDER BY sequence LIMIT 302',[s.id])).rows;
 if(chain.length<1||chain.length>maxSteps+1)fail('invalid_chain_length');
 for(let i=0;i<chain.length;i++){
  const row=chain[i],at=Number(row.through_ms),prior=i?chain[i-1]:undefined;
  const delta=prior?at-Number(prior.through_ms):0;
  if(row.sequence!==i||!sha(row.checkpoint_digest)||!int(at,firstMs,f.endMs)||
   (prior?(row.prior_digest!==prior.checkpoint_digest||delta<=0||delta>PARTY_INCREMENTAL_MAX_STEP_MS23||
    (delta<minStepMs&&at!==f.endMs)):(row.prior_digest!==null||at!==firstMs)))fail('invalid_chain_metadata');
 }
 if(initialExpectedDigest&&chain[0].checkpoint_digest!==initialExpectedDigest)fail('initial_readback_failed');
 const latest=(await tx.query<Step>(stepSql+' ORDER BY sequence DESC LIMIT 1',[s.id])).rows;
 if(latest.length!==1||latest[0].sequence!==chain.length-1||latest[0].checkpoint_digest!==chain[chain.length-1].checkpoint_digest)fail('missing_latest');
 let step=latest[0],projection=await checkedLink(step),replayed=!created;
 if(request.kind==='begin'){
  // Identical begin requests return their original result, not a moving head.
  step=await readStep(0);projection=check(step);
 }else if(request.kind==='advance'){
  const target=request.throughMs,from=Number(step.through_ms);
  if(!int(target,firstMs+1,f.endMs))fail('invalid_target');
  if(step.sequence===request.expectedSequence&&step.checkpoint_digest===request.expectedDigest){
   if(step.sequence>=maxSteps||target<=from||target-from>PARTY_INCREMENTAL_MAX_STEP_MS23||(target-from<minStepMs&&target!==f.endMs))fail('invalid_step_window');
   // Resume from the stored, digest-checked cursor, not the original
   // combat history. A final uninterrupted comparison is a QA gate only.
   const previousDigest=digest(projection);
   const next=engine.advance(projection,target,f.endMs),sequence=step.sequence+1,prior=step.checkpoint_digest;
   if(digest(projection)!==previousDigest)fail('previous_cursor_mutated');
   engine.validate(next,target,f.endMs);
   engine.validateTransition(projection,next);
   // Validate the representation that the next worker will actually read.
   const serialized=serialize(next),roundTrip=engine.decode(JSON.parse(serialized));
   engine.validate(roundTrip,target,f.endMs);
   if(target===f.endMs)engine.verifyTerminal(next,target,f.endMs);
   const hash=digest({sessionId:s.id,source:s.snapshot_digest,sequence,prior,throughMs:target,projection:next});
   await tx.query('INSERT INTO private.party_event_incremental_review_steps_23(session_id,sequence,prior_digest,through_ms,projection,checkpoint_digest) VALUES($1::uuid,$2,$3,$4,$5::jsonb,$6)',[s.id,sequence,prior,target,serialized,hash]);
   step=await readStep(sequence);projection=await checkedLink(step);
   if(step.checkpoint_digest!==hash)fail('step_readback_failed');
   replayed=false;
  }else{
   const prior=await readStep(request.expectedSequence),retry=await readStep(request.expectedSequence+1);
   await checkedLink(prior);
   if(prior.checkpoint_digest!==request.expectedDigest||retry.prior_digest!==request.expectedDigest||
    Number(retry.through_ms)!==target)fail('stale_or_conflicting_checkpoint');
   step=retry;projection=await checkedLink(step);replayed=true;
  }
 }
 const throughMs=Number(step.through_ms);
 return {throughMs,projection,metadata:{version,sessionId:s.id,sequence:step.sequence,checkpointDigest:step.checkpoint_digest,
  endMs:f.endMs,minStepMs,maxStepMs:PARTY_INCREMENTAL_MAX_STEP_MS23,maxSteps,completed:throughMs===f.endMs,replayed,mode:'persisted_incremental_cursor' as const,engineRevision:PARTY_INCREMENTAL_ENGINE_REVISION23,
  storageEncoding:'completion_deltas_v1' as const,cumulativeNotAdditive:true as const,reviewOnly:true as const,rewardsGranted:false as const}};
}
