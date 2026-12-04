/** Disposable duration-only coordinator over the saved stock lifecycle.
 * No global command mount; service owns time, principal, RNG and capacity.
 */
import {createHash} from 'node:crypto';
import {normalizePersonalSeasonalState,normalizePersonalSeasonalClaimLedger} from '../../../../apps/mobile/src/core/personal-seasonal-state';
import type {CoreCatalogue} from './equipment-crafting-v2-core-catalogue';
import {reserveSaveAssemblyQA,claimSaveAssemblyQA,cancelSaveAssemblyQA} from './equipment-crafting-v2-core-assembly-save-sql';
import {assertNoSaveAssembly,isParkedSaveQueueQA,lockSaveTrainingOwner,readSaveTrainingSnapshot,reviewSaveCharacterSwitchQA,saveTrainingAffordableBatches,reserveSaveProcessing,settleSaveProcessing,beginSaveGather,claimSaveGather} from './equipment-crafting-v2-training-save-sql';
import {TRAINING_GATHER_SOURCES,trainingGatherKeyDigest} from './equipment-crafting-v2-training-gathering';
import {processingRecipe} from './equipment-crafting-v2-training-catalogue';
import {TRAINING_QUEUE_PRESETS,TRAINING_QUEUE_MAX_SECONDS,TRAINING_QUEUE_OFFLINE_MS,type QueueEntry as LegacyQueueEntry} from './equipment-crafting-v2-training-queue';
import type {StarterSqlDatabase,StarterSqlTransaction} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
export const SAVE_QUEUE_RELEASED=false as const;
export const SAVE_QUEUE_PRESETS=TRAINING_QUEUE_PRESETS;
export type QueueEntry=LegacyQueueEntry|Readonly<{id:string;kind:'assembly';targetId:string;durationSeconds:number}>;
type Active={entry:QueueEntry;runId:string;endsAtMs:number;runRevision:number};
type State={pending:QueueEntry[];active:Active|null;revision:number;lastAdvancedAtMs:number;blocked:string|null;parkedAtMs?:number};
type Receipt={state:State;completed:string[];interrupted:string[];discardedMs:number;saveRevision:number};
const fail=(s:string):never=>{throw Error('eq2_save_queue_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const one=<T>(r:T[],s:string)=>r.length===1?r[0]:fail(s);
const scoped=(sql:StarterSqlTransaction):StarterSqlDatabase=>({transaction:fn=>fn(sql)});
function validate(p:StarterPrincipal,requestId:string,revision:number,now:number){
 if(!id(p.accountId)||!id(p.characterId)||!id(requestId)||!int(revision)||!int(now))fail('invalid_request');
}
function validateEntry(e:QueueEntry,catalogue?:CoreCatalogue){
 if(!e||!id(e.id)||!id(e.targetId)||!int(e.durationSeconds)||e.durationSeconds<1||e.durationSeconds>TRAINING_QUEUE_MAX_SECONDS)fail('invalid_entry');
 if(e.kind==='gathering'){if(!TRAINING_GATHER_SOURCES.some(s=>s.nodeId===e.targetId))fail('unknown_node');}
 else if(e.kind==='processing'){const r=processingRecipe(e.targetId);if(!r||e.durationSeconds<r.seconds)fail('invalid_recipe_duration');}
 else if(e.kind==='assembly'){const r=catalogue?.lookup(e.targetId);if(!r||e.durationSeconds!==r.terms.seconds)fail('invalid_assembly_duration');}
 else fail('invalid_kind');
}
async function load(sql:StarterSqlTransaction,p:StarterPrincipal,now:number){
 await lockSaveTrainingOwner(sql,p);
 const v=await readSaveTrainingSnapshot(sql,p);
 const s=(await sql.query<{state:State}>('select state from eq2_save_qa.activity_queues where character_id=$1 for update',[p.characterId])).rows[0]?.state??{pending:[],active:null,revision:0,lastAdvancedAtMs:now,blocked:null};
 if(s.parkedAtMs!==undefined)return fail('queue_parked');
 return {s,v};
}
async function persist(sql:StarterSqlTransaction,p:StarterPrincipal,s:State){
 one((await sql.query('insert into eq2_save_qa.activity_queues(character_id,state) values($1,$2::jsonb) on conflict(character_id) do update set state=excluded.state returning character_id',[p.characterId,JSON.stringify(s)])).rows,'write_failed');
}
async function ensureNoManualActivity(sql:StarterSqlTransaction,p:StarterPrincipal){
 await assertNoSaveAssembly(sql,p);
 if((await sql.query("select 1 from eq2_save_qa.jobs where character_id=$1 and terminal is null union all select 1 from eq2_save_qa.gather_runs where character_id=$1 and status='active'",[p.characterId])).rows.length)fail('manual_activity_active');
}
/** Entitlement capacity is read from the locked fixture account, never the request. */
export async function enqueueSaveActivity(db:StarterSqlDatabase,p:StarterPrincipal,entry:QueueEntry,expectedRevision:number,now:number,catalogue?:CoreCatalogue){
 validateEntry(entry,catalogue);validate(p,entry.id,expectedRevision,now);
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
const readiness=new Set(['eq2_save_processing_route_unavailable','eq2_save_processing_profession_level','eq2_save_processing_tool_conversion_required','eq2_save_processing_rare_tool_authority_required','eq2_save_processing_insufficient_material','eq2_save_processing_insufficient_gold','eq2_owned_stock_profession_level','eq2_owned_stock_insufficient_gold','eq2_owned_stock_insufficient_material','eq2_save_assembly_profession_level','eq2_save_assembly_blueprint_not_owned','eq2_save_assembly_insufficient_gold','eq2_save_assembly_insufficient_material','eq2_save_assembly_unregistered_material','eq2_save_queue_assembly_catalogue_required','eq2_save_queue_invalid_assembly_duration']);
async function activate(sql:StarterSqlTransaction,p:StarterPrincipal,e:QueueEntry,now:number,key:string,catalogue?:CoreCatalogue){
 const v=await readSaveTrainingSnapshot(sql,p),runId='q-'+createHash('sha256').update(JSON.stringify([p.accountId,p.characterId,e.id])).digest('hex');
 if(e.kind==='gathering'){
  await beginSaveGather(scoped(sql),p,{activityId:runId,nodeId:e.targetId,expectedRevision:v.revision},now,key,true);
  const endsAtMs=now+e.durationSeconds*1000;if(!int(endsAtMs))fail('invalid_duration');
  return {entry:e,runId,endsAtMs,runRevision:0};
 }
 if(e.kind==='assembly'){
  if(!catalogue)return fail('assembly_catalogue_required');
  validateEntry(e,catalogue);
  const r=await reserveSaveAssemblyQA(scoped(sql),catalogue,p,{requestId:runId,recipeId:e.targetId,expectedRevision:v.revision},now,key,true);
  return {entry:e,runId,endsAtMs:r.job.finishesAtMs,runRevision:0};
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
 if(a.entry.kind==='assembly'){
  if(stop){
   if(at>=a.endsAtMs)await claimSaveAssemblyQA(scoped(sql),p,a.runId,v.revision,at,key,true);
   else await cancelSaveAssemblyQA(scoped(sql),p,a.runId,v.revision,at,key,true);
  }
  return a;
 }
 if(stop)await settleSaveProcessing(scoped(sql),p,a.runId,at>=a.endsAtMs?'claim':'cancel',v.revision,at,true);
 return a;
}
/** Single 24h budget across children. No retroactive work for blocked heads.
 * At cap, settle eligible work and refund unfinished processing; tail remains.
 */
export async function advanceSaveQueue(db:StarterSqlDatabase,p:StarterPrincipal,requestId:string,expectedRevision:number,now:number,key:string,catalogue?:CoreCatalogue){
 validate(p,requestId,expectedRevision,now);trainingGatherKeyDigest(key);
 return db.transaction(async sql=>{
  const {s}=await load(sql,p,now);
  const old=(await sql.query<{receipt:Receipt;expected_revision:string;operation:string}>('select receipt,expected_revision::text,operation from eq2_save_qa.activity_queue_receipts where character_id=$1 and request_id=$2',[p.characterId,requestId])).rows[0];
  if(old){if(old.operation!=='advance'||Number(old.expected_revision)!==expectedRevision)fail('request_collision');return {replayed:true,receipt:old.receipt};}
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
     s.active=await activate(sql,p,s.pending[0],cursor,key,catalogue);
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

/** Pending entries never hold resources. Their original entry ID remains
 * consumed forever, even if removed or resized. Active terms are immutable. */
export type SaveQueueEdit=
 |{kind:'remove';entryId:string}
 |{kind:'duration';entryId:string;durationSeconds:number}
 |{kind:'reorder';entryIds:readonly string[]}
 |{kind:'cancel-active';entryId:string};
type EditReceipt=Receipt&{edit:SaveQueueEdit;removed:string[];cancelled:string[]};
function canonicalEdit(edit:SaveQueueEdit):SaveQueueEdit{
 if(!edit||typeof edit!=='object')return fail('invalid_edit');
 if(edit.kind==='reorder'){
  if(!Array.isArray(edit.entryIds)||edit.entryIds.length>3||edit.entryIds.some(x=>!id(x))||new Set(edit.entryIds).size!==edit.entryIds.length)return fail('invalid_order');
  return {kind:'reorder',entryIds:[...edit.entryIds]};
 }
 if(!id(edit.entryId))return fail('invalid_edit');
 if(edit.kind==='duration'){
  if(!int(edit.durationSeconds)||edit.durationSeconds<1||edit.durationSeconds>TRAINING_QUEUE_MAX_SECONDS)return fail('invalid_duration');
  return {kind:'duration',entryId:edit.entryId,durationSeconds:edit.durationSeconds};
 }
 if(edit.kind==='remove'||edit.kind==='cancel-active')return {kind:edit.kind,entryId:edit.entryId};
 return fail('invalid_edit');
}
/** Edit pending tasks only at a settled clock boundary. Cancellation settles
 * exactly the selected active child up to the trusted clock/offline cap, and
 * never starts the tail implicitly. Completed-at-boundary work is a claim,
 * not a refund. Keep the queue edit receipt and all child writes atomic. */
export async function editSaveQueue(db:StarterSqlDatabase,p:StarterPrincipal,requestId:string,expectedRevision:number,rawEdit:SaveQueueEdit,now:number,key:string,catalogue?:CoreCatalogue){
 validate(p,requestId,expectedRevision,now);trainingGatherKeyDigest(key);
 const edit=canonicalEdit(rawEdit),fingerprint=JSON.stringify(edit);
 return db.transaction(async sql=>{
  const {s}=await load(sql,p,now);
  const old=(await sql.query<{receipt:EditReceipt;expected_revision:string;operation:string;fingerprint:string|null}>('select receipt,expected_revision::text,operation,fingerprint from eq2_save_qa.activity_queue_receipts where character_id=$1 and request_id=$2',[p.characterId,requestId])).rows[0];
  if(old){if(old.operation!=='edit'||old.fingerprint!==fingerprint||Number(old.expected_revision)!==expectedRevision)fail('request_collision');return {replayed:true,receipt:old.receipt};}
  if(s.revision!==expectedRevision)fail('stale_revision');
  if(now<s.lastAdvancedAtMs)fail('clock_regression');
  const removed:string[]=[],cancelled:string[]=[],completed:string[]=[],interrupted:string[]=[];
  let discardedMs=0;
  if(edit.kind==='cancel-active'){
   const a=s.active;
   if(!a||a.entry.id!==edit.entryId)return fail('active_entry_mismatch');
   const end=Math.min(now,s.lastAdvancedAtMs+TRAINING_QUEUE_OFFLINE_MS);
   discardedMs=now-end;
   const at=Math.min(end,a.endsAtMs);
   await settle(sql,p,a,at,true,key);
   if(at===a.endsAtMs)completed.push(a.entry.id);
   else {cancelled.push(a.entry.id);if(discardedMs>0)interrupted.push(a.entry.id);}
   s.active=null;s.blocked=null;s.lastAdvancedAtMs=now;
  }else{
   if((s.active||s.pending.length)&&now!==s.lastAdvancedAtMs)fail('advance_required');
   if(!s.active)await ensureNoManualActivity(sql,p);
   const previousHead=s.pending[0]?.id;
   if(edit.kind==='reorder'){
    const byId=new Map(s.pending.map(e=>[e.id,e]));
    if(edit.entryIds.length!==s.pending.length||edit.entryIds.some(x=>!byId.has(x)))fail('invalid_order');
    s.pending=edit.entryIds.map(x=>byId.get(x)!);
   }else{
    const i=s.pending.findIndex(e=>e.id===edit.entryId);
    if(i<0)fail('pending_entry_not_found');
    if(edit.kind==='remove'){removed.push(edit.entryId);s.pending.splice(i,1);}
    else if(edit.kind==='duration'){
     const entry={...s.pending[i],durationSeconds:edit.durationSeconds};validateEntry(entry,catalogue);
     if(!int(now+entry.durationSeconds*1000))fail('invalid_duration');
     s.pending[i]=entry;
    }
   }
   if(s.pending[0]?.id!==previousHead||!s.pending.length||edit.kind==='duration'&&edit.entryId===previousHead)s.blocked=null;
   s.lastAdvancedAtMs=now;
  }
  if(!int(s.revision+1))fail('revision_overflow');
  s.revision++;
  const v=await readSaveTrainingSnapshot(sql,p);
  const receipt:EditReceipt={state:s,completed,interrupted,discardedMs,saveRevision:v.revision,edit,removed,cancelled};
  await persist(sql,p,s);
  one((await sql.query("insert into eq2_save_qa.activity_queue_receipts(character_id,request_id,expected_revision,receipt,operation,fingerprint) values($1,$2,$3,$4::jsonb,'edit',$5) returning request_id",[p.characterId,requestId,expectedRevision,JSON.stringify(receipt),fingerprint])).rows,'receipt_write');
  return {replayed:false,receipt};
 });
}

/** Explicit stop-and-settle preparation, NOT a character switch. Only the
 * outgoing manual lane can be drained. Queued work, parked work and legacy
 * ownership remain untouched; the actual switch writer must recheck.
 * Caller owns clock/key and has obtained explicit stop confirmation.
 */
export async function prepareSaveCharacterSwitchQA(db:StarterSqlDatabase,p:StarterPrincipal,request:{requestId:string;targetCharacterId:string;expectedRevision:number;confirmStop:true},now:number,key:string){
 validate(p,request.requestId,request.expectedRevision,now);
 if(request.confirmStop!==true||!id(request.targetCharacterId)||request.targetCharacterId===p.characterId)return fail('invalid_switch_request');
 const keyDigest=trainingGatherKeyDigest(key);
 const fingerprint=JSON.stringify([p.characterId,request.targetCharacterId,request.expectedRevision,keyDigest]);
 type SwitchReceipt={fromCharacterId:string;toCharacterId:string;sourceRevision:number;saveRevision:number;settled:{lane:string;runId:string;outcome:string}|null;activityDrained:true;authorizesSwitch:false;releaseEnabled:false};
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=(await sql.query<{fingerprint:string;receipt:SwitchReceipt}>('select fingerprint,receipt from eq2_save_qa.switch_prepare_receipts where account_id=$1 and request_id=$2',[p.accountId,request.requestId])).rows[0];
  if(old){if(old.fingerprint!==fingerprint)return fail('switch_request_collision');return {replayed:true,receipt:old.receipt};}
  const before=await reviewSaveCharacterSwitchQA(sql,p,request.targetCharacterId,request.expectedRevision);
  if(before.blockers.some(b=>b.characterId!==p.characterId||b.lane==='legacy'||b.lane==='queue'))return fail('switch_ownership_blocked');
  if(before.blockers.length>1)return fail('switch_multiple_lanes');
  let settled:SwitchReceipt['settled']=null;
  const lane=before.blockers[0]?.lane;
  const v=await readSaveTrainingSnapshot(sql,p);
  if(lane==='processing'){
   const row=one((await sql.query<{request_id:string;job:{endsAtMs:number;startedAtMs:number}}>('select request_id,job from eq2_save_qa.jobs where account_id=$1 and character_id=$2 and terminal is null',[p.accountId,p.characterId])).rows,'switch_lane_missing');
   if(!int(row.job.startedAtMs)||!int(row.job.endsAtMs)||row.job.endsAtMs<row.job.startedAtMs||now<row.job.startedAtMs)return fail('switch_invalid_clock');
   const outcome=now>=row.job.endsAtMs?'claim':'cancel';
   await settleSaveProcessing(scoped(sql),p,row.request_id,outcome,v.revision,now);
   settled={lane,runId:row.request_id,outcome};
  }else if(lane==='gathering'){
   const row=one((await sql.query<{activity_id:string;run:{revision:number}}>("select activity_id,run from eq2_save_qa.gather_runs where account_id=$1 and character_id=$2 and status='active'",[p.accountId,p.characterId])).rows,'switch_lane_missing');
   await claimSaveGather(scoped(sql),p,row.activity_id,v.revision,row.run.revision,true,now,key);
   settled={lane,runId:row.activity_id,outcome:'stop_and_claim'};
  }else if(lane==='assembly'){
   const row=one((await sql.query<{request_id:string;job_text:string}>("select request_id,job_text from eq2_save_qa.assembly_jobs where account_id=$1 and character_id=$2 and status='reserved'",[p.accountId,p.characterId])).rows,'switch_lane_missing');
   const job=JSON.parse(row.job_text) as {finishesAtMs:number;startedAtMs:number};
   if(!int(job.startedAtMs)||!int(job.finishesAtMs)||job.finishesAtMs<job.startedAtMs||now<job.startedAtMs)return fail('switch_invalid_clock');
   const outcome=now>=job.finishesAtMs?'claim':'cancel';
   if(outcome==='claim')await claimSaveAssemblyQA(scoped(sql),p,row.request_id,v.revision,now,key);
   else await cancelSaveAssemblyQA(scoped(sql),p,row.request_id,v.revision,now,key);
   settled={lane,runId:row.request_id,outcome};
  }else if(lane!==undefined)return fail('switch_unknown_lane');
  const after=await readSaveTrainingSnapshot(sql,p);
  const verified=await reviewSaveCharacterSwitchQA(sql,p,request.targetCharacterId,after.revision);
  if(!verified.activityDrained)return fail('switch_not_drained');
  const receipt:SwitchReceipt={fromCharacterId:p.characterId,toCharacterId:request.targetCharacterId,sourceRevision:request.expectedRevision,saveRevision:after.revision,settled,activityDrained:true,authorizesSwitch:false,releaseEnabled:false};
  one((await sql.query('insert into eq2_save_qa.switch_prepare_receipts(account_id,request_id,fingerprint,receipt) values($1,$2,$3,$4::jsonb) returning request_id',[p.accountId,request.requestId,fingerprint,JSON.stringify(receipt)])).rows,'switch_receipt_write');
  return {replayed:false,receipt};
 });
}

/** Exact snapshot exchange using the persisted roster field ownership.
 * No legacy normalization, travel unlock, or public route. Unsupported
 * or incomplete snapshots fail rather than losing unknown parked fields.
 */
const switchRequiredFields=['character','inventory','overflow','activity','skills','quests','currentRegionId','unlockedMonsterIds','exploredRouteIds','defeatedBossIds'] as const;
const switchOptionalFields=['outOfCombatSinceMs','outOfCombatRegenRemainder'] as const;
const switchFields=[...switchRequiredFields,...switchOptionalFields];
function switchObject(value:unknown):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value))return fail('switch_invalid_snapshot');
 return value as Record<string,unknown>;
}
function switchSnapshot(value:unknown,parked:boolean){
 const row=switchObject(value);
 if(switchRequiredFields.some(k=>!Object.prototype.hasOwnProperty.call(row,k))||parked&&Object.keys(row).some(k=>!switchFields.some(f=>f===k)))return fail('switch_incomplete_snapshot');
 const character=switchObject(row.character),inventory=switchObject(row.inventory),overflow=switchObject(row.overflow);
 if(!id(character.id)||!int(character.gold)||!int(inventory.capacity)||!Array.isArray(inventory.stacks)||inventory.stacks.length>inventory.capacity||!Array.isArray(overflow.stacks)||row.activity!==null||!id(row.currentRegionId)||!Array.isArray(row.skills)||!Array.isArray(row.quests))return fail('switch_invalid_snapshot');
 for(const k of ['unlockedMonsterIds','exploredRouteIds','defeatedBossIds'] as const)if(!Array.isArray(row[k])||!(row[k] as unknown[]).every(id))return fail('switch_invalid_snapshot');
 return Object.fromEntries(switchFields.filter(k=>Object.prototype.hasOwnProperty.call(row,k)).map(k=>[k,row[k]]));
}
/** Compare persisted JSON semantically, without treating key order as
 * corruption. Refuse any lossy normalization on the switch path. */
function seasonalCanonical(value:unknown):string{
 if(Array.isArray(value))return '['+value.map(seasonalCanonical).join(',')+']';
 if(value!==null&&typeof value==='object')return '{'+Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>JSON.stringify(k)+':'+seasonalCanonical(v)).join(',')+'}';
 return JSON.stringify(value)??'undefined';
}
function seasonalEqual(a:unknown,b:unknown){return seasonalCanonical(a)===seasonalCanonical(b);}
function switchSeasonalProjection(account:Record<string,unknown>,outgoing:Record<string,unknown>,incoming:Record<string,unknown>,others:Record<string,unknown>[]){
 const keys=['seasonalContractProgress','seasonalContractClaimIds','seasonalContractRewardChoices','personalSeasonalClaimLedger'];
 const characters=[outgoing,incoming,...others].map(e=>switchObject(e.character));
 if(!keys.some(k=>Object.prototype.hasOwnProperty.call(account,k))&&!characters.some(c=>Object.prototype.hasOwnProperty.call(c,'personalSeasonal')))return account;
 const personal=characters.map((c,i)=>{
  const raw=c.personalSeasonal??(i===0?{progress:account.seasonalContractProgress??{},claimIds:account.seasonalContractClaimIds??[],rewardChoices:account.seasonalContractRewardChoices??{}}:{progress:{},claimIds:[],rewardChoices:{}});
  const data=normalizePersonalSeasonalState(raw);
  if(!seasonalEqual(raw,data))return fail('switch_seasonal_invalid_snapshot');
  return data;
 });
 const mirrorKeys=['seasonalContractProgress','seasonalContractClaimIds','seasonalContractRewardChoices'] as const;
 const outgoingValues=[personal[0].progress,personal[0].claimIds,personal[0].rewardChoices];
 for(let i=0;i<mirrorKeys.length;i++)if(Object.prototype.hasOwnProperty.call(account,mirrorKeys[i])&&!seasonalEqual(account[mirrorKeys[i]],outgoingValues[i]))return fail('switch_seasonal_mirror_drift');
 let ledger:Record<string,string[]>;
 if(Object.prototype.hasOwnProperty.call(account,'personalSeasonalClaimLedger')){
  ledger=normalizePersonalSeasonalClaimLedger(account.personalSeasonalClaimLedger);
  if(!seasonalEqual(ledger,account.personalSeasonalClaimLedger))return fail('switch_seasonal_invalid_ledger');
 }else{
  // Legacy account-level claims belong only to the outgoing character.
  // Never invent an authoritative receipt for a parked character.
  if(personal.slice(1).some(data=>data.claimIds.length))return fail('switch_seasonal_missing_ledger');
  ledger=Object.fromEntries(personal[0].claimIds.map(claim=>[claim,[String(characters[0].id)]]));
 }
 for(let i=0;i<characters.length;i++){
  const characterId=String(characters[i].id);
  if(personal[i].claimIds.some(claim=>!ledger[claim]?.includes(characterId)))return fail('switch_seasonal_claim_owner_drift');
 }
 outgoing.character={...characters[0],personalSeasonal:personal[0]};
 incoming.character={...characters[1],personalSeasonal:personal[1]};
 return {...account,personalSeasonalClaimLedger:ledger,seasonalContractProgress:personal[1].progress,seasonalContractClaimIds:personal[1].claimIds,seasonalContractRewardChoices:personal[1].rewardChoices};
}
function swapSwitchSnapshot(state:Record<string,unknown>,target:string){
 const outgoing=switchSnapshot(state,false);
 if(!Array.isArray(state.otherCharacters))return fail('switch_invalid_snapshot');
 const index=state.otherCharacters.findIndex(e=>switchObject(switchObject(e).character).id===target);
 if(index<0)return fail('switch_invalid_snapshot');
 const incoming=switchSnapshot(state.otherCharacters[index],true);
 const account=switchSeasonalProjection(switchObject(state.account),outgoing,incoming,state.otherCharacters.filter((_,i)=>i!==index).map(e=>switchObject(e)));
 const next:Record<string,unknown>={...state,account};
 for(const k of switchFields)delete next[k];
 Object.assign(next,incoming);
 const rest=state.otherCharacters.slice();rest[index]=outgoing;
 next.otherCharacters=rest;
 return next;
}
/** Park only the existing, verified queue. Do not start its pending tail.
 * Active child settlement and the roster write share one transaction.
 */
async function parkSwitchQueue(sql:StarterSqlTransaction,p:StarterPrincipal,target:string,revision:number,now:number,key:string){
 const before=await reviewSaveCharacterSwitchQA(sql,p,target,revision);
 if(before.blockers.some(b=>b.characterId!==p.characterId||b.lane==='legacy'||b.reason==='invalid_queue'))return fail('switch_ownership_blocked');
 const {s,v}=await load(sql,p,now);
 if(!s.active&&!s.pending.length)return {revision:v.revision,parked:[] as string[],settled:null as {lane:string;runId:string;outcome:string}|null};
 if(!int(s.lastAdvancedAtMs)||!int(s.revision)||now<s.lastAdvancedAtMs||!int(s.revision+1))return fail('switch_invalid_clock');
 const lanes=before.blockers.filter(b=>b.lane!=='queue');
 let settled:{lane:string;runId:string;outcome:string}|null=null;
 if(s.active){
  const a=s.active;
  if(lanes.length!==1||lanes[0].lane!==a.entry.kind||!id(a.runId)||!int(a.endsAtMs)||!int(a.runRevision))return fail('switch_queue_lane_mismatch');
  const owned=(await sql.query<{run_id:string}>("select request_id as run_id from eq2_save_qa.jobs where account_id=$1 and character_id=$2 and terminal is null union all select activity_id as run_id from eq2_save_qa.gather_runs where account_id=$1 and character_id=$2 and status='active' union all select request_id as run_id from eq2_save_qa.assembly_jobs where account_id=$1 and character_id=$2 and status='reserved'",[p.accountId,p.characterId])).rows;
  if(owned.length!==1||owned[0].run_id!==a.runId)return fail('switch_queue_lane_mismatch');
  const at=Math.min(now,s.lastAdvancedAtMs+TRAINING_QUEUE_OFFLINE_MS,a.endsAtMs);
  await settle(sql,p,a,at,true,key);
  settled={lane:a.entry.kind,runId:a.runId,outcome:at===a.endsAtMs?'claim':'stop_and_settle'};
  s.active=null;
 }else if(lanes.length)return fail('switch_queue_lane_mismatch');
 s.lastAdvancedAtMs=now;s.revision++;
 if(s.pending.length){
  s.parkedAtMs=now;
  if(!isParkedSaveQueueQA(s))return fail('switch_invalid_pending_queue');
 }else s.blocked=null;
 await persist(sql,p,s);
 const after=await readSaveTrainingSnapshot(sql,p);
 return {revision:after.revision,parked:s.pending.map(e=>e.id),settled};
}
async function resumeSwitchQueue(sql:StarterSqlTransaction,p:StarterPrincipal,now:number){
 const row=(await sql.query<{state:State}>('select state from eq2_save_qa.activity_queues where character_id=$1 for update',[p.characterId])).rows[0];
 if(!row||row.state.parkedAtMs===undefined)return [] as string[];
 const s=row.state;
 if(!isParkedSaveQueueQA(s)||now<s.parkedAtMs!||!int(s.revision+1))return fail('switch_invalid_parked_queue');
 delete s.parkedAtMs;
 s.lastAdvancedAtMs=now;s.revision++;
 // A fresh advance starts at its current clock, not the parked interval.
 s.blocked=s.blocked??'character_resume';
 await persist(sql,p,s);
 return s.pending.map(e=>e.id);
}
/** Single transaction for stop/claim, exact roster exchange and replay.
 * Source and target wallets remain character-owned. No live save mount.
 */
export async function executeSaveCharacterSwitchQA(db:StarterSqlDatabase,p:StarterPrincipal,request:{requestId:string;targetCharacterId:string;expectedRevision:number;confirmStop:true},now:number,key:string){
 validate(p,request.requestId,request.expectedRevision,now);
 if(request.confirmStop!==true||!id(request.targetCharacterId)||request.targetCharacterId===p.characterId)return fail('invalid_switch_request');
 const fingerprint=JSON.stringify([p.characterId,request.targetCharacterId,request.expectedRevision,trainingGatherKeyDigest(key)]);
 type Receipt={fromCharacterId:string;toCharacterId:string;sourceRevision:number;saveRevision:number;settled:unknown;parkedQueueIds:string[];resumedQueueIds:string[];releaseEnabled:false};
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=(await sql.query<{fingerprint:string;receipt:Receipt}>('select fingerprint,receipt from eq2_save_qa.switch_execute_receipts where account_id=$1 and request_id=$2',[p.accountId,request.requestId])).rows[0];
  if(old){if(old.fingerprint!==fingerprint)return fail('switch_request_collision');return {replayed:true,receipt:old.receipt};}
  const preparationId='switch-'+createHash('sha256').update(JSON.stringify([p.accountId,request.requestId])).digest('hex');
  const queue=await parkSwitchQueue(sql,p,request.targetCharacterId,request.expectedRevision,now,key);
  const prepared=await prepareSaveCharacterSwitchQA(scoped(sql),p,{...request,expectedRevision:queue.revision,requestId:preparationId},now,key);
  const v=await readSaveTrainingSnapshot(sql,p);
  if(v.revision!==prepared.receipt.saveRevision)return fail('stale_revision');
  const verified=await reviewSaveCharacterSwitchQA(sql,p,request.targetCharacterId,v.revision);
  if(!verified.activityDrained)return fail('switch_not_drained');
  const next=swapSwitchSnapshot(v.state,request.targetCharacterId);
  const targetGold=switchObject(next.character).gold;
  const targetWallet=one((await sql.query<{gold:string}>('select gold::text from eq2_save_qa.wallets where character_id=$1 for update',[request.targetCharacterId])).rows,'switch_target_wallet_missing');
  if(!int(targetGold)||targetWallet.gold!==String(targetGold))return fail('switch_target_wallet_drift');
  const revision=v.revision+1;if(!int(revision))return fail('revision_overflow');
  one((await sql.query('update eq2_save_qa.saves set character_id=$3,state=$4::jsonb,revision=$5 where account_id=$1 and character_id=$2 and revision=$6 returning account_id',[p.accountId,p.characterId,request.targetCharacterId,JSON.stringify(next),revision,v.revision])).rows,'switch_write_failed');
  const resumedQueueIds=await resumeSwitchQueue(sql,{accountId:p.accountId,characterId:request.targetCharacterId},now);
  const receipt:Receipt={fromCharacterId:p.characterId,toCharacterId:request.targetCharacterId,sourceRevision:request.expectedRevision,saveRevision:revision,settled:queue.settled??prepared.receipt.settled,parkedQueueIds:queue.parked,resumedQueueIds,releaseEnabled:false};
  one((await sql.query('insert into eq2_save_qa.switch_execute_receipts(account_id,request_id,fingerprint,receipt) values($1,$2,$3,$4::jsonb) returning request_id',[p.accountId,request.requestId,fingerprint,JSON.stringify(receipt)])).rows,'switch_receipt_write');
  return {replayed:false,receipt};
 });
}
