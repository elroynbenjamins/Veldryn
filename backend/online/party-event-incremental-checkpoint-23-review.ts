/** Private disposable QA ledger for incremental combat continuation.
 * Stores only server-generated cursors, never a client-provided combat state.
 * Rewards remain cumulative and nonpaying. Caller holds the account fence,
 * source save lock and independently recertifies equipment/build.
 */
import {randomUUID} from 'node:crypto';
import type {ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import type {PartyHuntSettlementSet23} from '../../apps/mobile/src/core/game';
import {partyEventSaveDigest23 as digest} from './party-event-save-digest-23';
import {PARTY_INCREMENTAL_MAX_MS23,PARTY_INCREMENTAL_UNINTERRUPTED_MAX_MS23,PARTY_INCREMENTAL_MAX_STEPS23,partyIncrementalMinStepMs23,partyIncrementalMaxStepMs23,partyIncrementalMaxSteps23} from '../../apps/mobile/src/core/party-hunt-incremental-limits-23';
const version='party-incremental-checkpoint-23-review' as const;
type Scope={accountId:string;characterId:string;expectedRevision:number;requestId:string};
export type PartyIncrementalCheckpointRequest23=Scope&(
 {kind:'begin';durationMs:number}|
 {kind:'status'}|
 {kind:'advance';expectedSequence:number;expectedDigest:string;throughMs:number});
// Bump whenever frozen combat/cursor semantics change; old review sessions
// must not silently resume against a different runtime contract.
export const PARTY_INCREMENTAL_ENGINE_REVISION23='frozen-clock-v10-append-30h-rebase-review' as const;
type Authority={setId:PartyHuntSettlementSet23;sourceDigest:string;equipmentDigest:string;startedAtMs:number;now:number};
type Frozen=Omit<Authority,'now'>&{version:typeof version;engineRevision:typeof PARTY_INCREMENTAL_ENGINE_REVISION23;scope:Scope;endMs:number};
interface Session extends Record<string,unknown>{id:string;character_id:string;source_revision:string;started_ms:string;end_ms:string;snapshot:unknown;snapshot_digest:string}
interface Step extends Record<string,unknown>{sequence:number;prior_digest:string|null;through_ms:string;projection:unknown;checkpoint_digest:string}
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const int=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const decode=<T>(x:unknown):T=>(typeof x==='string'?JSON.parse(x):x) as T;
function fail(reason:string):never{throw Error('party_incremental_checkpoint_23_'+reason);}
const MAX_RECORD_BYTES=48*1024;
const MAX_STORED_RECORD_BYTES=64*1024;
const MAX_CHAIN_BYTES=16*1024*1024;
const READ_PAGE_SIZE=32;
function bounded(value:unknown,maxBytes=MAX_RECORD_BYTES){
 const json=JSON.stringify(value);
 if(typeof json!=='string'||Buffer.byteLength(json,'utf8')>maxBytes)fail('oversize_projection');
 return json;
}
export async function runPartyIncrementalCheckpoint23<P extends {baseline:unknown;projected:unknown}>(
 tx:ChestSqlV70,request:PartyIncrementalCheckpointRequest23,authority:Authority,engine:{
 begin(endMs:number):P;
 advance(previous:P,throughMs:number,endMs:number):P;
 validate(projection:P,throughMs:number,endMs:number,verifiedPrefix?:P):void;
 validateTransition(previous:P,next:P,decodedAppend?:boolean):void;
 encode(projection:P,previous?:P):unknown;
 decode(raw:unknown,previous?:P):P;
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
 const serialize=(projection:P,previous?:P)=>{
  const encoded=engine.encode(projection,previous),json=bounded(encoded),roundTrip=engine.decode(JSON.parse(json),previous);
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
  const serialized=serialize(projection);
  const checkpointDigest=digest({sessionId:id,source:hash,sequence:0,prior:null,throughMs,record:JSON.parse(serialized)});
  await tx.query('INSERT INTO private.party_event_incremental_review_sessions_23(id,account_id,character_id,request_id,source_revision,started_ms,end_ms,snapshot,snapshot_digest) VALUES($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7,$8::jsonb,$9)',[id,scope.accountId,scope.characterId,scope.requestId,scope.expectedRevision,f.startedAtMs,endMs,bounded(f),hash]);
  await tx.query('INSERT INTO private.party_event_incremental_review_steps_23(session_id,sequence,prior_digest,through_ms,projection,checkpoint_digest) VALUES($1::uuid,0,NULL,$2,$3::jsonb,$4)',[id,throughMs,serialized,checkpointDigest]);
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
 const minStepMs=partyIncrementalMinStepMs23(horizonMs),maxStepMs=partyIncrementalMaxStepMs23(horizonMs),maxSteps=partyIncrementalMaxSteps23(horizonMs);
 const stepSql='SELECT sequence,prior_digest,through_ms::text AS through_ms,projection,checkpoint_digest FROM private.party_event_incremental_review_steps_23 WHERE session_id=$1::uuid';
 const readStep=async(sequence:number)=>{
  const found=(await tx.query<Step>(stepSql+' AND sequence=$2',[s.id,sequence])).rows;
  if(found.length!==1)fail('missing_step');
  return found[0];
 };
 function check(step:Step,previous?:{step:Step;projection:P}){
  const at=Number(step.through_ms),raw=decode<unknown>(step.projection);
  const delta=previous?at-Number(previous.step.through_ms):0;
  if(!int(step.sequence,0,maxSteps)||!int(at,firstMs,f.endMs)||!sha(step.checkpoint_digest)||
   (previous?(step.sequence!==previous.step.sequence+1||step.prior_digest!==previous.step.checkpoint_digest||
    delta<=0||delta>maxStepMs||(delta<minStepMs&&at!==f.endMs)):
    (step.sequence!==0||step.prior_digest!==null||at!==firstMs))||
   digest({sessionId:s.id,source:s.snapshot_digest,sequence:step.sequence,prior:step.prior_digest,throughMs:at,record:raw})!==step.checkpoint_digest)
   fail('invalid_checkpoint');
  bounded(raw);
  const projection=engine.decode(raw,previous?.projection);
  if(!projection||!projection.baseline||!projection.projected||digest(engine.encode(projection,previous?.projection))!==digest(raw))
   fail('noncanonical_cursor_encoding');
  // The canonical append decoder has already reconstructed and verified
  // the exact preceding history. Revalidate only newly decoded completions.
  // New simulation output still receives full validation before encoding.
  engine.validate(projection,at,f.endMs,previous?.projection);
  if(previous)engine.validateTransition(previous.projection,projection,true);
  else if(digest(engine.begin(f.endMs))!==digest(projection))fail('initial_cursor_diverged');
  return {step,projection};
 }
 // Read compact append records in order, verify the entire hash chain,
 // and retain only requested retry rows and the latest reconstructed state.
 // No earlier combat is simulated. Total stored history is linear.
 const stats=(await tx.query<{count:string;bytes:string;largest:string}>(
  'SELECT count(*)::text AS count,coalesce(sum(octet_length(projection::text)),0)::text AS bytes,coalesce(max(octet_length(projection::text)),0)::text AS largest FROM private.party_event_incremental_review_steps_23 WHERE session_id=$1::uuid',[s.id])).rows;
 if(stats.length!==1||!int(Number(stats[0].count),1,maxSteps+1)||!int(Number(stats[0].bytes),1,MAX_CHAIN_BYTES)||
  !int(Number(stats[0].largest),1,MAX_STORED_RECORD_BYTES))fail('chain_storage_budget');
 const count=Number(stats[0].count);
 if(count<1||count>maxSteps+1)fail('invalid_chain_length');
 type Verified={step:Step;projection:P};
 let current:Verified|undefined,initial:Verified|undefined,retryPrior:Verified|undefined,retryResult:Verified|undefined;
 const partition:number[]=[];
 // Page stored append rows to bound peak database-response memory. The
 // source/account and session locks cover every page in this transaction.
 for(let offset=0;offset<count;offset+=READ_PAGE_SIZE){
  const page=(await tx.query<Step>(stepSql+' AND sequence >= $2 ORDER BY sequence LIMIT $3',
   [s.id,offset,Math.min(READ_PAGE_SIZE,count-offset)])).rows;
  if(page.length!==Math.min(READ_PAGE_SIZE,count-offset))fail('incomplete_chain_page');
  for(let j=0;j<page.length;j++){
   const i=offset+j,row=page[j];
   if(row.sequence!==i)fail('invalid_chain_sequence');
   current=check(row,current);
   partition.push(Number(row.through_ms));
   if(i===0)initial=current;
   if(request.kind==='advance'){
    if(i===request.expectedSequence)retryPrior=current;
    if(i===request.expectedSequence+1)retryResult=current;
   }
  }
 }
 if(!initial||!current)fail('missing_latest');
 if(initialExpectedDigest&&initial.step.checkpoint_digest!==initialExpectedDigest)fail('initial_readback_failed');
 let {step,projection}=current,replayed=!created;
 if(request.kind==='begin'){
  ({step,projection}=initial);
 }else if(request.kind==='advance'){
  const target=request.throughMs,from=Number(step.through_ms);
  if(!int(target,firstMs+1,f.endMs))fail('invalid_target');
  if(step.sequence===request.expectedSequence&&step.checkpoint_digest===request.expectedDigest){
   if(step.sequence>=maxSteps||target<=from||target-from>maxStepMs||(target-from<minStepMs&&target!==f.endMs))fail('invalid_step_window');
   const previousDigest=digest(projection);
   const next=engine.advance(projection,target,f.endMs),sequence=step.sequence+1,prior=step.checkpoint_digest;
   if(digest(projection)!==previousDigest)fail('previous_cursor_mutated');
   engine.validate(next,target,f.endMs);
   engine.validateTransition(projection,next);
   const serialized=serialize(next,projection),record=JSON.parse(serialized);
   // Reserve for PostgreSQL JSONB whitespace expansion. The trigger checks
   // the exact serialized database byte count under the session row lock.
   if(Number(stats[0].bytes)+MAX_STORED_RECORD_BYTES>MAX_CHAIN_BYTES)fail('chain_storage_budget');
   if(target===f.endMs&&horizonMs<=PARTY_INCREMENTAL_UNINTERRUPTED_MAX_MS23)engine.verifyTerminal(next,target,f.endMs);
   const hash=digest({sessionId:s.id,source:s.snapshot_digest,sequence,prior,throughMs:target,record});
   await tx.query('INSERT INTO private.party_event_incremental_review_steps_23(session_id,sequence,prior_digest,through_ms,projection,checkpoint_digest) VALUES($1::uuid,$2,$3,$4,$5::jsonb,$6)',[s.id,sequence,prior,target,serialized,hash]);
   const stored=check(await readStep(sequence),{step,projection});
   if(stored.step.checkpoint_digest!==hash||digest(stored.projection)!==digest(next))fail('step_readback_failed');
   ({step,projection}=stored);partition.push(target);replayed=false;
  }else{
   if(!retryPrior||!retryResult||retryPrior.step.checkpoint_digest!==request.expectedDigest||
    retryResult.step.prior_digest!==request.expectedDigest||Number(retryResult.step.through_ms)!==target)
    fail('stale_or_conflicting_checkpoint');
   ({step,projection}=retryResult);replayed=true;
  }
 }
 const throughMs=Number(step.through_ms);
 return {throughMs,projection,metadata:{version,sessionId:s.id,sequence:step.sequence,checkpointDigest:step.checkpoint_digest,
  endMs:f.endMs,minStepMs,maxStepMs,maxSteps,completed:throughMs===f.endMs,replayed,
  partitionDigest:digest(partition.slice(0,step.sequence+1)),
  terminalComparisonPassed:throughMs===f.endMs&&horizonMs<=PARTY_INCREMENTAL_UNINTERRUPTED_MAX_MS23,
  peerComparisonRequired:horizonMs>PARTY_INCREMENTAL_UNINTERRUPTED_MAX_MS23,mode:'persisted_incremental_cursor' as const,engineRevision:PARTY_INCREMENTAL_ENGINE_REVISION23,
  storageEncoding:'completion_append_v2' as const,storageLimits:{recordBytes:MAX_STORED_RECORD_BYTES,chainBytes:MAX_CHAIN_BYTES},cumulativeNotAdditive:true as const,reviewOnly:true as const,rewardsGranted:false as const}};
}
