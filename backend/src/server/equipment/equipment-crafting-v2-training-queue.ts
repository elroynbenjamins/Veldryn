/** Hidden duration-only activity queue pilot. One transaction across handoffs.
 * Only the trusted service supplies principal, clock, entitlement capacity
 * and RNG key. Not a public route or production activity scheduler.
 */
import {createHash} from 'node:crypto';
import {lockOwner,reserveTrainingPilot,claimTrainingPilot,cancelTrainingPilot} from './equipment-crafting-v2-training-sql';
import {TRAINING_GATHER_SOURCES,beginTrainingGather,claimTrainingGather} from './equipment-crafting-v2-training-gathering';
import {processingRecipe} from './equipment-crafting-v2-training-catalogue';
import type {StarterSqlDatabase,StarterSqlTransaction} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
export const TRAINING_QUEUE_RELEASED=false as const;
export const TRAINING_QUEUE_PRESETS=Object.freeze([7200,14400,28800]);
export const TRAINING_QUEUE_MAX_SECONDS=108000;
export const TRAINING_QUEUE_OFFLINE_MS=86400000;
export type QueueEntry=Readonly<{id:string;kind:'gathering'|'processing';targetId:string;durationSeconds:number}>;
type Active=Readonly<{entry:QueueEntry;startedAtMs:number;endsAtMs:number;runId:string;revision:number}>;
type State={pending:QueueEntry[];active:Active|null;lastAdvancedAtMs:number;revision:number;blocked:string|null};
type Receipt={state:State;completed:string[];discardedMs:number};
const fail=(s:string):never=>{throw Error('eq2_training_queue_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(s);
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
function validate(entry:QueueEntry){
 if(!entry||!id(entry.id)||!id(entry.targetId)||!int(entry.durationSeconds)||entry.durationSeconds<1||entry.durationSeconds>TRAINING_QUEUE_MAX_SECONDS)fail('invalid_entry');
 if(entry.kind==='gathering'){if(!TRAINING_GATHER_SOURCES.some(s=>s.nodeId===entry.targetId))fail('unknown_node');}
 else if(entry.kind==='processing'){const r=processingRecipe(entry.targetId);if(!r||entry.durationSeconds<r.seconds)fail('invalid_recipe_duration');}
 else fail('invalid_kind');
}
const scoped=(sql:StarterSqlTransaction):StarterSqlDatabase=>({transaction:fn=>fn(sql)});
const childId=(p:StarterPrincipal,entry:QueueEntry)=>'q:'+createHash('sha256').update(JSON.stringify([p.accountId,p.characterId,entry.id])).digest('hex');
async function load(sql:StarterSqlTransaction,p:StarterPrincipal,now:number):Promise<State>{
 await lockOwner(sql,p,now);
 return (await sql.query<{state:State}>('select state from eq2_starter_qa.training_queues where character_id=$1 for update',[p.characterId])).rows[0]?.state??{pending:[],active:null,lastAdvancedAtMs:now,revision:0,blocked:null};
}
async function save(sql:StarterSqlTransaction,p:StarterPrincipal,state:State){
 await sql.query('insert into eq2_starter_qa.training_queues(character_id,state) values($1,$2::jsonb) on conflict(character_id) do update set state=excluded.state',[p.characterId,JSON.stringify(state)]);
}
/** Queue entries are prospective; no inputs reserved until activation.
 * A used entry ID can never be reused, even after completion.
 */
export async function enqueueTrainingActivity(db:StarterSqlDatabase,p:StarterPrincipal,entry:QueueEntry,capacity:number,now:number){
 validate(entry);
 if(capacity!==2&&capacity!==3)fail('invalid_capacity');
 return db.transaction(async sql=>{
  const s=await load(sql,p,now);
  if(!int(now+entry.durationSeconds*1000))fail('invalid_duration');
  const old=(await sql.query<{entry:QueueEntry}>('select entry from eq2_starter_qa.training_queue_entries where character_id=$1 and entry_id=$2',[p.characterId,entry.id])).rows[0];
  if(old){if(old.entry.kind!==entry.kind||old.entry.targetId!==entry.targetId||old.entry.durationSeconds!==entry.durationSeconds)fail('entry_collision');return {replayed:true,state:s};}
  if(now<s.lastAdvancedAtMs)fail('clock_regression');
  // Do not backdate a newly submitted queue entry into already elapsed work.
  if((s.active||s.pending.length)&&now>s.lastAdvancedAtMs)fail('advance_required');
  if(s.pending.length>=capacity)fail('queue_full');
  await sql.query('insert into eq2_starter_qa.training_queue_entries(character_id,entry_id,entry) values($1,$2,$3::jsonb)',[p.characterId,entry.id,JSON.stringify(entry)]);
  s.pending.push({id:entry.id,kind:entry.kind,targetId:entry.targetId,durationSeconds:entry.durationSeconds});s.revision++;
  // Appending behind a blocked head must not erase its no-backdating fence.
  if(!s.active)s.lastAdvancedAtMs=now;
  await save(sql,p,s);return {replayed:false,state:s};
 });
}
const readiness=new Set(['eq2_training_gather_route_unavailable','eq2_training_gather_profession_level','eq2_training_profession_level','eq2_training_insufficient_material','eq2_training_insufficient_gold','eq2_training_gather_active_processing','eq2_training_gather_active_gathering','eq2_training_active_job','eq2_training_active_gathering']);
async function activate(sql:StarterSqlTransaction,p:StarterPrincipal,entry:QueueEntry,now:number,key:string):Promise<Active>{
 const db=scoped(sql),runId=childId(p,entry);
 if(!int(now+entry.durationSeconds*1000))return fail('invalid_duration');
 if(entry.kind==='gathering'){
  const started=await beginTrainingGather(db,p,runId,entry.targetId,now,key);
  if(started.replayed||started.status!=='active')return fail('child_conflict');
  return {entry,runId,startedAtMs:now,endsAtMs:now+entry.durationSeconds*1000,revision:0};
 }
 const recipe=processingRecipe(entry.targetId)!;
 const wallet=(await sql.query<{gold:string}>('select gold::text from eq2_starter_qa.training_wallets where character_id=$1',[p.characterId])).rows[0];
 if(!wallet)return fail('missing_wallet');
 let affordable=Infinity;
 for(const i of recipe.inputs){
  const row=(await sql.query<{quantity:string}>('select quantity::text from eq2_starter_qa.balances where character_id=$1 and material_id=$2',[p.characterId,i.id])).rows[0];
  affordable=Math.min(affordable,Math.floor(Number(row?.quantity??0)/i.quantity));
 }
 const batches=Math.min(Math.floor(entry.durationSeconds/recipe.seconds),affordable,Math.floor(Number(wallet.gold)/recipe.gold));
 if(batches<1)return fail(affordable<1?'insufficient_material':'insufficient_gold');
 // Duration is the user-facing target; the actual accepted job can finish
 // earlier due to stock. Allow up to 30 hours of whole batches in this pilot.
 const result=await reserveTrainingPilot(db,p,{recipeId:recipe.id,batches,requestId:runId},now);
 if(result.replayed||result.status!=='reserved')return fail('child_conflict');
 return {entry,runId,startedAtMs:now,endsAtMs:result.job.finishesAtMs,revision:0};
}
/** Atomically advance all eligible tasks in chronological order. A blocked
 * head remains queued, prior completed work commits, and no elapsed time
 * is credited to a task that could not start.
 */
export async function advanceTrainingQueue(db:StarterSqlDatabase,p:StarterPrincipal,requestId:string,expectedRevision:number,now:number,key:string){
 if(!id(requestId)||!int(expectedRevision))fail('invalid_request');
 return db.transaction(async sql=>{
  const s=await load(sql,p,now);
  const old=(await sql.query<{receipt:Receipt;expected_revision:string}>('select receipt,expected_revision::text from eq2_starter_qa.training_queue_receipts where character_id=$1 and request_id=$2',[p.characterId,requestId])).rows[0];
  if(old){if(Number(old.expected_revision)!==expectedRevision)fail('request_collision');return {replayed:true,receipt:old.receipt};}
  if(s.revision!==expectedRevision)fail('stale_revision');
  if(now<s.lastAdvancedAtMs)fail('clock_regression');
  const end=Math.min(now,s.lastAdvancedAtMs+TRAINING_QUEUE_OFFLINE_MS),discardedMs=now-end;
  // A previously blocked head has no verified historical start time. Retry
  // only at the trusted current observation, never from its old cursor.
  const previousBlock=s.blocked;
  let cursor=previousBlock&&!s.active?now:s.lastAdvancedAtMs;const completed:string[]=[];
  s.blocked=null;
  for(let i=0;i<5;i++){
   if(!s.active){
    if(!s.pending.length)break;
    // Never start a fresh task beyond the eligible window, or reserve and
    // immediately cancel its inputs at an exhausted offline boundary.
    if(cursor>end||(discardedMs>0&&cursor===end)){s.blocked=previousBlock;break;}
    // A savepoint protects prior settlements if this queued start fails.
    await sql.query('savepoint eq2_queue_start');
    try{
     s.active=await activate(sql,p,s.pending[0],cursor,key);
     await sql.query('release savepoint eq2_queue_start');s.pending.shift();
    }catch(error){
     await sql.query('rollback to savepoint eq2_queue_start');await sql.query('release savepoint eq2_queue_start');
     const reason=error instanceof Error?error.message:String(error);
     if(!readiness.has(reason)&&!['eq2_training_queue_insufficient_material','eq2_training_queue_insufficient_gold'].includes(reason))throw error;
     s.blocked=reason;break;
    }
   }
   const a=s.active;if(!a)return fail('missing_active');
   if(a.endsAtMs>end){
    if(a.entry.kind==='gathering'&&end>cursor){
     const result=await claimTrainingGather(scoped(sql),p,a.runId,a.revision,false,end,key);
     s.active={...a,revision:result.receipt.next.revision};
    }
    break;
   }
   if(a.entry.kind==='gathering')await claimTrainingGather(scoped(sql),p,a.runId,a.revision,true,a.endsAtMs,key);
   else await claimTrainingPilot(scoped(sql),p,a.runId,a.endsAtMs);
   cursor=a.endsAtMs;completed.push(a.entry.id);s.active=null;
  }
  // Excess offline time is consumed, not re-credited on a later call.
  // Stop/settle the active job at the eligible boundary, refund unfinished
  // processing, and leave the pending tail available for a later start.
  if(discardedMs>0&&s.active){
   const a=s.active;
   if(a.entry.kind==='gathering')await claimTrainingGather(scoped(sql),p,a.runId,a.revision,true,end,key);
   else await cancelTrainingPilot(scoped(sql),p,a.runId,end);
   completed.push(a.entry.id);s.active=null;
  }
  s.lastAdvancedAtMs=now;s.revision++;
  const receipt:Receipt={state:s,completed,discardedMs};
  await save(sql,p,s);
  await sql.query('insert into eq2_starter_qa.training_queue_receipts(character_id,request_id,expected_revision,receipt) values($1,$2,$3,$4::jsonb)',[p.characterId,requestId,expectedRevision,JSON.stringify(receipt)]);
  return {replayed:false,receipt};
 });
}
