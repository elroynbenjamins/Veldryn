/** Disposable QA only. A checkpoint advances a bounded activity segment in
 * each nonterminal lane, not a caller-selected clock interval. All state
 * and receipts originate from the server engine under the source fence. */
import {randomUUID} from 'node:crypto';
import type {ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import {partyEventSaveDigest23 as digest} from './party-event-save-digest-23';
const version='party-mixed-checkpoint-23-review-v7-settlement-journal' as const;
const MAX_STEPS=600,MAX_RECORD=2*1024*1024,MAX_CHAIN=32*1024*1024;
type Scope={accountId:string;characterId:string;expectedRevision:number;requestId:string};
export type PartyMixedPartition23='standard'|'offset';
export type PartyMixedCheckpointRequest23=Scope&({kind:'begin';durationMs:number;partition?:PartyMixedPartition23}|{kind:'status'}|{kind:'advance';expectedSequence:number;expectedDigest:string});
type Authority={sourceDigest:string;equipmentDigest:string;buildDigest:string;startedAtMs:number;now:number;maxDurationMs:number};
type Frozen={version:typeof version;scope:Scope;sourceDigest:string;equipmentDigest:string;buildDigest:string;startedAtMs:number;endMs:number;partition:PartyMixedPartition23};
type Pair={baseline:unknown;projected:unknown};
type Session={id:string;character_id:string;source_revision:string;started_ms:string;end_ms:string;snapshot:unknown;snapshot_digest:string}&Record<string,unknown>;
type Step={sequence:number;prior_digest:string|null;projection:unknown;checkpoint_digest:string}&Record<string,unknown>;
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const int=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const decode=<T>(x:unknown):T=>(typeof x==='string'?JSON.parse(x):x) as T;
function fail(reason:string):never{throw Error('party_mixed_checkpoint_23_'+reason);}
function pack(value:unknown){
 const json=JSON.stringify(value);
 if(typeof json!=='string'||Buffer.byteLength(json,'utf8')>MAX_RECORD)fail('record_budget');
 return json;
}
export async function runPartyMixedCheckpoint23<P extends Pair,E>(tx:ChestSqlV70,request:PartyMixedCheckpointRequest23,authority:Authority,engine:{
 begin(endMs:number):P;advance(previous:P,endMs:number,partition:PartyMixedPartition23):Promise<P>;
 partitionMark(value:P):unknown;
 journal(previous:P|undefined,next:P):{baseline:E|null;projected:E|null};
 validate(value:P,endMs:number):void;validateTransition(previous:P,next:P,endMs:number):void;completed(value:P):boolean;
 encode(value:P,previous?:P):unknown;decode(record:unknown,previous?:P):P;
}){
 if(process.env.NODE_ENV==='production')fail('unreleased');
 if(!request||!uuid(request.accountId)||!uuid(request.characterId)||!int(request.expectedRevision,1,Number.MAX_SAFE_INTEGER)||
  typeof request.requestId!=='string'||!/^[A-Za-z0-9:_-]{8,128}$/.test(request.requestId)||
  !sha(authority.sourceDigest)||!sha(authority.equipmentDigest)||!sha(authority.buildDigest)||
  !int(authority.startedAtMs,0,Number.MAX_SAFE_INTEGER)||!int(authority.now,authority.startedAtMs+1000,Number.MAX_SAFE_INTEGER)||
  !int(authority.maxDurationMs,1000,108000000)||
  (request.kind==='begin'?(!int(request.durationMs,1000,authority.maxDurationMs)||(request.partition!==undefined&&request.partition!=='standard'&&request.partition!=='offset')):
   request.kind==='status'?false:request.kind!=='advance'||!int(request.expectedSequence,0,MAX_STEPS-1)||!sha(request.expectedDigest)))fail('scope');
 const serialize=(value:P,prior?:P)=>{
  const json=pack(engine.encode(value,prior));
  if(digest(engine.decode(JSON.parse(json),prior))!==digest(value))fail('codec_roundtrip');
  return json;
 };
 const scope:Scope={accountId:request.accountId,characterId:request.characterId,expectedRevision:request.expectedRevision,requestId:request.requestId};
 const readSession=()=>tx.query<Session>('SELECT id::text AS id,character_id::text AS character_id,source_revision::text AS source_revision,started_ms::text AS started_ms,end_ms::text AS end_ms,snapshot,snapshot_digest FROM private.party_event_mixed_review_sessions_23 WHERE account_id=$1::uuid AND request_id=$2 FOR UPDATE',[scope.accountId,scope.requestId]);
 let sessions=(await readSession()).rows,created=false,wrote=false;
 if(sessions.length>1)fail('ambiguous_session');
 if(!sessions.length){
  if(request.kind!=='begin')fail('missing_session');
  const endMs=authority.startedAtMs+request.durationMs;
  if(endMs>authority.now)fail('future_horizon');
  const f:Frozen={version,scope,sourceDigest:authority.sourceDigest,equipmentDigest:authority.equipmentDigest,buildDigest:authority.buildDigest,startedAtMs:authority.startedAtMs,endMs,partition:request.partition??'standard'};
  const id=randomUUID(),hash=digest(f),initial=engine.begin(endMs);engine.validate(initial,endMs);
  const json=serialize(initial);
  const checkpoint=digest({id,source:hash,sequence:0,prior:null,projection:JSON.parse(json)});
  await tx.query('INSERT INTO private.party_event_mixed_review_sessions_23(id,account_id,character_id,request_id,source_revision,started_ms,end_ms,snapshot,snapshot_digest) VALUES($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7,$8::jsonb,$9)',[id,scope.accountId,scope.characterId,scope.requestId,scope.expectedRevision,f.startedAtMs,endMs,pack(f),hash]);
  await tx.query('INSERT INTO private.party_event_mixed_review_steps_23(session_id,sequence,prior_digest,projection,checkpoint_digest) VALUES($1::uuid,0,NULL,$2::jsonb,$3)',[id,json,checkpoint]);
  sessions=(await readSession()).rows;
  if(sessions.length!==1||sessions[0].id!==id||sessions[0].snapshot_digest!==hash)fail('session_readback');
  created=wrote=true;
 }
 const s=sessions[0],f=decode<Frozen>(s.snapshot);
 if(!uuid(s.id)||!f||f.version!==version||digest(f)!==s.snapshot_digest||digest(f.scope)!==digest(scope)||
  s.character_id!==scope.characterId||Number(s.source_revision)!==scope.expectedRevision||Number(s.started_ms)!==f.startedAtMs||Number(s.end_ms)!==f.endMs||
  f.sourceDigest!==authority.sourceDigest||f.equipmentDigest!==authority.equipmentDigest||f.buildDigest!==authority.buildDigest||
  f.startedAtMs!==authority.startedAtMs||!int(f.endMs-f.startedAtMs,1000,authority.maxDurationMs)||f.endMs>authority.now||
  (f.partition!=='standard'&&f.partition!=='offset')||
  (request.kind==='begin'&&(request.durationMs!==f.endMs-f.startedAtMs||(request.partition??'standard')!==f.partition)))fail('session_conflict');
 const meta=(await tx.query<{sequence:number;prior_digest:string|null;checkpoint_digest:string;bytes:string}>(
  'SELECT sequence,prior_digest,checkpoint_digest,octet_length(projection::text)::text AS bytes FROM private.party_event_mixed_review_steps_23 WHERE session_id=$1::uuid ORDER BY sequence LIMIT 602',[s.id])).rows;
 if(meta.length<1||meta.length>MAX_STEPS+1||meta.some((row,i)=>row.sequence!==i||!sha(row.checkpoint_digest)||
  row.prior_digest!==(i?meta[i-1].checkpoint_digest:null)||!int(Number(row.bytes),1,MAX_RECORD+65536))||
  meta.reduce((sum,row)=>sum+Number(row.bytes),0)>MAX_CHAIN)fail('chain_metadata');
 type Verified={row:Step;projection:P};
 const verify=(row:Step,sequence:number,prior?:Verified):Verified=>{
  const record=decode<unknown>(row.projection);
  if(row.sequence!==sequence||row.prior_digest!==(prior?.row.checkpoint_digest??null)||
   digest({id:s.id,source:s.snapshot_digest,sequence,prior:row.prior_digest,projection:record})!==row.checkpoint_digest)fail('step_digest');
  pack(record);
  const projection=engine.decode(record,prior?.projection);
  // Records are authenticated one by one. Only the selected cursors need
  // full semantic validation; historical transitions were checked at write.
  return {row,projection};
 };
 let head:Verified|undefined,initial:Verified|undefined,retryPrior:Verified|undefined,retryResult:Verified|undefined;
 const marks:unknown[]=[];
 const journal:{baseline:{sequence:number;segment:E}[];projected:{sequence:number;segment:E}[]}={baseline:[],projected:[]};
 const appendJournal=(sequence:number,previous:P|undefined,next:P)=>{
  const entries=engine.journal(previous,next);
  for(const key of ['baseline','projected'] as const){const segment=entries[key];if(segment!==null)journal[key].push({sequence,segment});}
 };
 const PAGE=8;
 for(let offset=0;offset<meta.length;offset+=PAGE){
  const count=Math.min(PAGE,meta.length-offset);
  const rows=(await tx.query<Step>('SELECT sequence,prior_digest,projection,checkpoint_digest FROM private.party_event_mixed_review_steps_23 WHERE session_id=$1::uuid AND sequence >= $2 ORDER BY sequence LIMIT $3',[s.id,offset,count])).rows;
  if(rows.length!==count)fail('missing_page');
  for(let j=0;j<count;j++){
   const sequence=offset+j;
   const previous=head?.projection;
   head=verify(rows[j],sequence,head);
   appendJournal(sequence,previous,head.projection);
   if(head.row.checkpoint_digest!==meta[sequence].checkpoint_digest)fail('metadata_digest');
   marks.push(engine.partitionMark(head.projection));
   if(sequence===0)initial=head;
   if(request.kind==='advance'){
    if(sequence===request.expectedSequence)retryPrior=head;
    if(sequence===request.expectedSequence+1)retryResult=head;
   }
  }
 }
 if(!head||!initial)fail('missing_chain');
 engine.validate(head.projection,f.endMs);
 let selected=head;
 if(request.kind==='begin'){
  selected=initial;engine.validate(selected.projection,f.endMs);
  if(digest(selected.projection)!==digest(engine.begin(f.endMs)))fail('initial_diverged');
 }else if(request.kind==='advance'){
  const prior=retryPrior;
  if(!prior||prior.row.checkpoint_digest!==request.expectedDigest)fail('stale_checkpoint');
  engine.validate(prior.projection,f.endMs);
  if(request.expectedSequence<meta.length-1){
   if(!retryResult)fail('missing_retry');
   selected=retryResult;engine.validate(selected.projection,f.endMs);
   engine.validateTransition(prior.projection,selected.projection,f.endMs);
  }else{
   if(engine.completed(prior.projection))fail('already_completed');
   const previousHash=digest(prior.projection),next=await engine.advance(prior.projection,f.endMs,f.partition);
   if(digest(prior.projection)!==previousHash)fail('mutated_prior');
   engine.validate(next,f.endMs);engine.validateTransition(prior.projection,next,f.endMs);
   const sequence=request.expectedSequence+1,json=serialize(next,prior.projection);
   if(meta.reduce((sum,row)=>sum+Number(row.bytes),0)+Buffer.byteLength(json,'utf8')+65536>MAX_CHAIN)fail('chain_budget');
   const hash=digest({id:s.id,source:s.snapshot_digest,sequence,prior:request.expectedDigest,projection:JSON.parse(json)});
   await tx.query('INSERT INTO private.party_event_mixed_review_steps_23(session_id,sequence,prior_digest,projection,checkpoint_digest) VALUES($1::uuid,$2,$3,$4::jsonb,$5)',[s.id,sequence,request.expectedDigest,json,hash]);
   const rows=(await tx.query<Step>('SELECT sequence,prior_digest,projection,checkpoint_digest FROM private.party_event_mixed_review_steps_23 WHERE session_id=$1::uuid AND sequence=$2',[s.id,sequence])).rows;
   if(rows.length!==1)fail('missing_readback');
   selected=verify(rows[0],sequence,prior);engine.validate(selected.projection,f.endMs);
   if(selected.row.checkpoint_digest!==hash||digest(selected.projection)!==digest(next))fail('readback');
   marks.push(engine.partitionMark(selected.projection));
   appendJournal(sequence,prior.projection,selected.projection);
   wrote=true;
  }
 }
 const selectedJournal={baseline:journal.baseline.filter(row=>row.sequence<=selected.row.sequence).map(row=>row.segment),projected:journal.projected.filter(row=>row.sequence<=selected.row.sequence).map(row=>row.segment)};
 return {projection:selected.projection,journal:selectedJournal,wrote,metadata:{version,sessionId:s.id,sequence:selected.row.sequence,checkpointDigest:selected.row.checkpoint_digest,
  endMs:f.endMs,partition:f.partition,partitionDigest:digest(marks.slice(0,selected.row.sequence+1)),completed:engine.completed(selected.projection),replayed:!wrote,created,reviewOnly:true as const,rewardsGranted:false as const}};
}
