/** Disposable duration-only coordinator over the saved stock lifecycle.
 * No global command mount; service owns time, principal, RNG and capacity.
 */
import {createHash} from 'node:crypto';
import {lockSaveTrainingOwner,readSaveTrainingSnapshot,saveTrainingAffordableBatches,reserveSaveProcessing,settleSaveProcessing,beginSaveGather,claimSaveGather} from './equipment-crafting-v2-training-save-sql';
import {TRAINING_GATHER_SOURCES,trainingGatherKeyDigest} from './equipment-crafting-v2-training-gathering';
import {processingRecipe} from './equipment-crafting-v2-training-catalogue';
import {TRAINING_QUEUE_PRESETS,TRAINING_QUEUE_MAX_SECONDS,TRAINING_QUEUE_OFFLINE_MS,type QueueEntry} from './equipment-crafting-v2-training-queue';
import type {StarterSqlDatabase,StarterSqlTransaction} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
export const SAVE_QUEUE_RELEASED=false as const;
export const SAVE_QUEUE_PRESETS=TRAINING_QUEUE_PRESETS;
type Active={entry:QueueEntry;runId:string;endsAtMs:number;runRevision:number};
type State={pending:QueueEntry[];active:Active|null;revision:number;lastAdvancedAtMs:number;blocked:string|null};
type Receipt={state:State;completed:string[];interrupted:string[];discardedMs:number;saveRevision:number};
const fail=(s:string):never=>{throw Error('eq2_save_queue_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const one=<T>(r:T[],s:string)=>r.length===1?r[0]:fail(s);
const scoped=(sql:StarterSqlTransaction):StarterSqlDatabase=>({transaction:fn=>fn(sql)});
function validate(p:StarterPrincipal,requestId:string,revision:number,now:number){
 if(!id(p.accountId)||!id(p.characterId)||!id(requestId)||!int(revision)||!int(now))fail('invalid_request');
}
function validateEntry(e:QueueEntry){
 if(!e||!id(e.id)||!id(e.targetId)||!int(e.durationSeconds)||e.durationSeconds<1||e.durationSeconds>TRAINING_QUEUE_MAX_SECONDS)fail('invalid_entry');
 if(e.kind==='gathering'){if(!TRAINING_GATHER_SOURCES.some(s=>s.nodeId===e.targetId))fail('unknown_node');}
 else if(e.kind==='processing'){const r=processingRecipe(e.targetId);if(!r||e.durationSeconds<r.seconds)fail('invalid_recipe_duration');}
 else fail('invalid_kind');
}
async function load(sql:StarterSqlTransaction,p:StarterPrincipal,now:number){
 await lockSaveTrainingOwner(sql,p);
 const v=await readSaveTrainingSnapshot(sql,p);
 const s=(await sql.query<{state:State}>('select state from eq2_save_qa.activity_queues where character_id=$1 for update',[p.characterId])).rows[0]?.state??{pending:[],active:null,revision:0,lastAdvancedAtMs:now,blocked:null};
 return {s,v};
}
async function persist(sql:StarterSqlTransaction,p:StarterPrincipal,s:State){
 one((await sql.query('insert into eq2_save_qa.activity_queues(character_id,state) values($1,$2::jsonb) on conflict(character_id) do update set state=excluded.state returning character_id',[p.characterId,JSON.stringify(s)])).rows,'write_failed');
}
async function ensureNoManualActivity(sql:StarterSqlTransaction,p:StarterPrincipal){
 if((await sql.query("select 1 from eq2_save_qa.jobs where character_id=$1 and terminal is null union all select 1 from eq2_save_qa.gather_runs where character_id=$1 and status='active'",[p.characterId])).rows.length)fail('manual_activity_active');
}
/** Entitlement capacity is read from the locked fixture account, never the request. */
export async function enqueueSaveActivity(db:StarterSqlDatabase,p:StarterPrincipal,entry:QueueEntry,expectedRevision:number,now:number){
 validateEntry(entry);validate(p,entry.id,expectedRevision,now);
 return db.transaction(async sql=>{
  const {s}=await load(sql,p,now);
  const old=(await sql.query<{entry:QueueEntry;expected_revision:string}>('select entry,expected_revision::text from eq2_save_qa.activity_queue_entries where character_id=$1 and entry_id=$2',[p.characterId,entry.id])).rows[0];
  if(old){if(old.entry.kind!==entry.kind||old.entry.targetId!==entry.targetId||old.entry.durationSeconds!==entry.durationSeconds||Number(old.expected_revision)!==expectedRevision)fail('entry_collision');return {replayed:true,state:s};}
  if(s.revision!==expectedRevision)fail('stale_revision');
  if(now<s.lastAdvancedAtMs)fail('clock_regression');
  if((s.active||s.pending.length)&&now!==s.lastAdvancedAtMs)fail('advance_required');
  if(!s.active)await ensureNoManualActivity(sql,p);
  const capacity=one((await sql.query<{queue_capacity:number}>('select queue_capacity from eq2_save_qa.accounts where id=$1',[p.accountId])).rows,'missing_capacity').queue_capacity;
  if(capacity!==2&&capacity!==3)fail('invalid_capacity');
  if(s.pending.length>=capacity)fail('queue_full');
  if(!int(now+entry.durationSeconds*1000))fail('invalid_duration');
  const copy={id:entry.id,kind:entry.kind,targetId:entry.targetId,durationSeconds:entry.durationSeconds};
  one((await sql.query('insert into eq2_save_qa.activity_queue_entries(character_id,entry_id,expected_revision,entry) values($1,$2,$3,$4::jsonb) returning entry_id',[p.characterId,entry.id,expectedRevision,JSON.stringify(copy)])).rows,'entry_write');
  s.pending.push(copy);s.revision++;if(!s.active&&s.pending.length===1)s.lastAdvancedAtMs=now;
  await persist(sql,p,s);return {replayed:false,state:s};
 });
}
const readiness=new Set(['eq2_save_processing_route_unavailable','eq2_save_processing_profession_level','eq2_save_processing_tool_conversion_required','eq2_save_processing_insufficient_material','eq2_save_processing_insufficient_gold','eq2_owned_stock_profession_level','eq2_owned_stock_insufficient_gold','eq2_owned_stock_insufficient_material']);
async function activate(sql:StarterSqlTransaction,p:StarterPrincipal,e:QueueEntry,now:number,key:string){
 const v=await readSaveTrainingSnapshot(sql,p),runId='q-'+createHash('sha256').update(JSON.stringify([p.accountId,p.characterId,e.id])).digest('hex');
 if(e.kind==='gathering'){
  await beginSaveGather(scoped(sql),p,{activityId:runId,nodeId:e.targetId,expectedRevision:v.revision},now,key,true);
  const endsAtMs=now+e.durationSeconds*1000;if(!int(endsAtMs))fail('invalid_duration');
  return {entry:e,runId,endsAtMs,runRevision:0};
 }
 const batches=saveTrainingAffordableBatches(v,e.targetId,e.durationSeconds);
 const r=await reserveSaveProcessing(scoped(sql),p,{requestId:runId,recipeId:e.targetId,batches,expectedRevision:v.revision},now,true);
 return {entry:e,runId,endsAtMs:r.job.endsAtMs,runRevision:0};
}
async function settle(sql:StarterSqlTransaction,p:StarterPrincipal,a:Active,at:number,stop:boolean,key:string){
 const v=await readSaveTrainingSnapshot(sql,p);
 if(a.entry.kind==='gathering'){
  const r=await claimSaveGather(scoped(sql),p,a.runId,v.revision,a.runRevision,stop,at,key,true);
  return {...a,runRevision:r.receipt.result.next.revision};
 }
 if(stop)await settleSaveProcessing(scoped(sql),p,a.runId,at>=a.endsAtMs?'claim':'cancel',v.revision,at,true);
 return a;
}
/** Single 24h budget across children. No retroactive work for blocked heads.
 * At cap, settle eligible work and refund unfinished processing; tail remains.
 */
export async function advanceSaveQueue(db:StarterSqlDatabase,p:StarterPrincipal,requestId:string,expectedRevision:number,now:number,key:string){
 validate(p,requestId,expectedRevision,now);trainingGatherKeyDigest(key);
 return db.transaction(async sql=>{
  const {s}=await load(sql,p,now);
  const old=(await sql.query<{receipt:Receipt;expected_revision:string}>('select receipt,expected_revision::text from eq2_save_qa.activity_queue_receipts where character_id=$1 and request_id=$2',[p.characterId,requestId])).rows[0];
  if(old){if(Number(old.expected_revision)!==expectedRevision)fail('request_collision');return {replayed:true,receipt:old.receipt};}
  if(s.revision!==expectedRevision)fail('stale_revision');
  if(now<s.lastAdvancedAtMs)fail('clock_regression');
  if(!s.active)await ensureNoManualActivity(sql,p);
  const end=Math.min(now,s.lastAdvancedAtMs+TRAINING_QUEUE_OFFLINE_MS),discardedMs=now-end;
  // A blocked head only retries at current time, never an old time cursor.
  let cursor=s.blocked?now:s.lastAdvancedAtMs;
  const completed:string[]=[],interrupted:string[]=[];
  s.blocked=null;
  for(let i=0;i<5;i++){
   if(!s.active){
    if(!s.pending.length||cursor>end||(discardedMs>0&&cursor===end))break;
    await sql.query('savepoint eq2_save_queue_start');
    try{
     s.active=await activate(sql,p,s.pending[0],cursor,key);
     await sql.query('release savepoint eq2_save_queue_start');s.pending.shift();
    }catch(error){
     await sql.query('rollback to savepoint eq2_save_queue_start');await sql.query('release savepoint eq2_save_queue_start');
     const reason=error instanceof Error?error.message:String(error);
     if(!readiness.has(reason))throw error;
     s.blocked=reason;break;
    }
   }
   const a=s.active;if(!a)return fail('missing_active');
   if(a.endsAtMs<=end){
    await settle(sql,p,a,a.endsAtMs,true,key);cursor=a.endsAtMs;completed.push(a.entry.id);s.active=null;continue;
   }
   if(discardedMs>0){
    await settle(sql,p,a,end,true,key);interrupted.push(a.entry.id);s.active=null;
   }else if(a.entry.kind==='gathering'&&end>cursor)s.active=await settle(sql,p,a,end,false,key);
   break;
  }
  // If a blocked retry falls beyond the cap, retain its block marker so
  // a later request cannot backdate newly available stock.
  if(cursor>end&&s.pending.length&&!s.active)s.blocked='offline_retry_required';
  s.lastAdvancedAtMs=now;s.revision++;
  const v=await readSaveTrainingSnapshot(sql,p),receipt:Receipt={state:s,completed,interrupted,discardedMs,saveRevision:v.revision};
  await persist(sql,p,s);
  one((await sql.query('insert into eq2_save_qa.activity_queue_receipts(character_id,request_id,expected_revision,receipt) values($1,$2,$3,$4::jsonb) returning request_id',[p.characterId,requestId,expectedRevision,JSON.stringify(receipt)])).rows,'receipt_write');
  return {replayed:false,receipt};
 });
}
