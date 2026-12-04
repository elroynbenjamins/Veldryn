/** Disabled save-backed assembly rehearsal. No live route or gear mint.
 * The saved inventory and wallet are the only spendable balances. */
import {professionLevelFromXpV2} from '../progression/v2/character-progression';
import {coreDigest,CORE_ASSEMBLY_VERSION,type CoreCatalogue} from './equipment-crafting-v2-core-catalogue';
import {hasLearnedSaveBlueprintQA} from './equipment-crafting-v2-core-blueprint-save-sql';
import {stageClaimEquipmentCopyQA,type SaveEquipmentDeliveryReceipt} from './equipment-crafting-v2-core-delivery-save-sql';
import {CORE_ROLL_VERSION,SIMPLIFIED_CORE_ROLL_VERSION} from './equipment-crafting-v2-core-roll-policy';
import {deriveCoreAssemblyResult,type Job,type Result} from './equipment-crafting-v2-core-assembly-sql';
import {lockSaveTrainingOwner,readSaveTrainingSnapshot,take,credit,write,queueAccess,assertNoSaveAssembly} from './equipment-crafting-v2-training-save-sql';
import type {StarterSqlDatabase,StarterSqlTransaction} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
export const SAVE_ASSEMBLY_RELEASED=false as const;
type Funding={itemId:string;inventory:number;bank:number};
type Accepted=Job&{sourceRevision:number;funding:Funding[];queueManaged?:boolean};
type Row={job_text:string;job_digest:string;status:'reserved'|'completed'|'cancelled';result_text:string|null;claim_revision:string|null;cancel_text:string|null;delivery_text:string|null};
const fail=(s:string):never=>{throw Error('eq2_save_assembly_'+s);};
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const add=(a:number,b:number)=>{const n=a+b;if(!int(n))return fail('overflow');return n;};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const obj=(x:unknown):Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:fail('invalid_save');
const one=(rows:unknown[],reason:string)=>{if(rows.length!==1)fail(reason);};
function validate(p:StarterPrincipal,requestId:string,revision:number,now:number,key:string){
 if(!id(p.accountId)||!id(p.characterId)||!id(requestId)||!int(revision)||!int(now)||typeof key!=='string'||key.length<32)fail('invalid_request');
}
function count(state:Record<string,unknown>,store:'inventory'|'bank',itemId:string){
 const s=obj(state[store]);if(!Array.isArray(s.stacks)||!int(s.capacity)||s.stacks.length>s.capacity)return fail('invalid_storage');
 let n=0;for(const raw of s.stacks){const r=obj(raw);if(!id(r.itemId)||!int(r.quantity)||r.quantity<1)return fail('invalid_stack');if(r.itemId===itemId&&r.instanceId===undefined)n=add(n,r.quantity);}
 return n;
}
async function load(sql:StarterSqlTransaction,p:StarterPrincipal,requestId:string){
 const row=(await sql.query<Row>('select job_text,job_digest,status,result_text,claim_revision::text,cancel_text,delivery_text from eq2_save_qa.assembly_jobs where account_id=$1 and request_id=$2 for update',[p.accountId,requestId])).rows[0];
 if(!row)return null;
 const job=JSON.parse(row.job_text) as Accepted;
 if(coreDigest(job)!==row.job_digest||job.accountId!==p.accountId||job.characterId!==p.characterId||job.requestId!==requestId||job.contract.version!==CORE_ASSEMBLY_VERSION||(job.contract.rollVersion!==CORE_ROLL_VERSION&&job.contract.rollVersion!==SIMPLIFIED_CORE_ROLL_VERSION))return fail('invalid_accepted_contract');
 return {row,job};
}
export async function reserveSaveAssemblyQA(db:StarterSqlDatabase,catalogue:CoreCatalogue,p:StarterPrincipal,request:{recipeId:string;requestId:string;expectedRevision:number},now:number,key:string,queueManaged=false){
 validate(p,request.requestId,request.expectedRevision,now,key);
 if(!id(request.recipeId)||Object.keys(request).sort().join(',')!=='expectedRevision,recipeId,requestId')return fail('invalid_request');
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=await load(sql,p,request.requestId);
  if(old){if(old.job.contract.terms.recipeId!==request.recipeId||old.job.sourceRevision!==request.expectedRevision||Boolean(old.job.queueManaged)!==queueManaged)return fail('request_collision');return {replayed:true,job:old.job};}
  await queueAccess(sql,p,queueManaged);await assertNoSaveAssembly(sql,p);
  const v=await readSaveTrainingSnapshot(sql,p);if(v.revision!==request.expectedRevision)return fail('stale_revision');
  if((await sql.query("select 1 from eq2_save_qa.jobs where character_id=$1 and terminal is null union all select 1 from eq2_save_qa.gather_runs where character_id=$1 and status='active'",[p.characterId])).rows.length)return fail('active_activity');
  const contract=catalogue.lookup(request.recipeId);if(!contract)return fail('unknown_recipe');
  const t=contract.terms;if(t.recipeId!==request.recipeId||contract.version!==CORE_ASSEMBLY_VERSION||(contract.rollVersion!==CORE_ROLL_VERSION&&contract.rollVersion!==SIMPLIFIED_CORE_ROLL_VERSION))return fail('invalid_contract');
  if(professionLevelFromXpV2(t.profession==='smithing'?v.smithingXp:v.tailoringXp)<t.professionLevel)return fail('profession_level');
  if(t.blueprintId&&!await hasLearnedSaveBlueprintQA(sql,p.accountId,t.blueprintId))return fail('blueprint_not_owned');
  if(v.gold<t.gold)return fail('insufficient_gold');
  const state=JSON.parse(JSON.stringify(v.state)) as Record<string,unknown>,funding:Funding[]=[];
  for(const i of t.inputs){
   one((await sql.query('select 1 from eq2_save_qa.assembly_materials where id=$1',[i.itemId])).rows,'unregistered_material');
   const inventory=Math.min(count(state,'inventory',i.itemId),i.quantity),bank=i.quantity-inventory;
   if(count(state,'bank',i.itemId)<bank)return fail('insufficient_material');
   take(state,'inventory',i.itemId,inventory);take(state,'bank',i.itemId,bank);funding.push({itemId:i.itemId,inventory,bank});
  }
  const job:Accepted={...p,requestId:request.requestId,sourceRevision:v.revision,contract,funding,queueManaged,startedAtMs:now,finishesAtMs:add(now,t.seconds*1000),entropyKeyDigest:coreDigest(key)};
  await write(sql,p,v,state,v.gold-t.gold,v.smithingXp,v.tailoringXp,v.overallXp);
  one((await sql.query("insert into eq2_save_qa.assembly_jobs(account_id,character_id,request_id,job_text,job_digest,status) values($1,$2,$3,$4,$5,'reserved') returning request_id",[p.accountId,p.characterId,request.requestId,JSON.stringify(job),coreDigest(job)])).rows,'reservation_conflict');
  return {replayed:false,job};
 });
}
export async function claimSaveAssemblyQA(db:StarterSqlDatabase,p:StarterPrincipal,requestId:string,expectedRevision:number,now:number,key:string,queueManaged=false){
 validate(p,requestId,expectedRevision,now,key);
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=await load(sql,p,requestId);if(!old)return fail('unknown_job');
  const {row,job}=old;
  if(Boolean(job.queueManaged)!==queueManaged)return fail('queue_managed');
  if(row.status==='cancelled')return fail('terminal_collision');
  if(row.status==='completed'){if(!row.result_text||!row.delivery_text||row.claim_revision!==String(expectedRevision))return fail('claim_collision');return {replayed:true,result:JSON.parse(row.result_text) as Result,delivery:JSON.parse(row.delivery_text) as SaveEquipmentDeliveryReceipt};}
  await queueAccess(sql,p,queueManaged);
  const v=await readSaveTrainingSnapshot(sql,p);if(v.revision!==expectedRevision)return fail('stale_revision');
  if(now<job.finishesAtMs)return fail('job_not_finished');
  if(job.entropyKeyDigest!==coreDigest(key))return fail('entropy_key_mismatch');
  const result=deriveCoreAssemblyResult(key,job),t=job.contract.terms;
  const state=JSON.parse(JSON.stringify(v.state)) as Record<string,unknown>;
  const delivery=await stageClaimEquipmentCopyQA(sql,p,job,result,state,expectedRevision);
  await write(sql,p,v,state,v.gold,add(v.smithingXp,t.profession==='smithing'?t.xp:0),add(v.tailoringXp,t.profession==='tailoring'?t.xp:0),v.overallXp);
  one((await sql.query("update eq2_save_qa.assembly_jobs set status='completed',result_text=$3,claim_revision=$4,candidate_id=$5,delivery_text=$6 where account_id=$1 and request_id=$2 and status='reserved' returning request_id",[p.accountId,requestId,JSON.stringify(result),expectedRevision,result.candidateId,JSON.stringify(delivery)])).rows,'claim_conflict');
  return {replayed:false,result,delivery};
 });
}

/** A single equipment craft is indivisible: before finish refund every
 * original allocation; at/after finish the caller must claim. QA only.
 * A full original store rejects the entire transaction, leaving escrow intact.
 */
type CancelReceipt={expectedRevision:number;revision:number;goldRefund:number;funding:Funding[]};
export async function cancelSaveAssemblyQA(db:StarterSqlDatabase,p:StarterPrincipal,requestId:string,expectedRevision:number,now:number,key:string,queueManaged=false){
 validate(p,requestId,expectedRevision,now,key);
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=await load(sql,p,requestId);if(!old)return fail('unknown_job');
  const {row,job}=old;
  if(Boolean(job.queueManaged)!==queueManaged)return fail('queue_managed');
  if(row.status==='completed')return fail('terminal_collision');
  if(row.status==='cancelled'){
   if(!row.cancel_text)return fail('missing_cancel_receipt');
   const receipt=JSON.parse(row.cancel_text) as CancelReceipt;
   if(receipt.expectedRevision!==expectedRevision)return fail('cancel_collision');
   return {replayed:true,receipt};
  }
  await queueAccess(sql,p,queueManaged);
  const v=await readSaveTrainingSnapshot(sql,p);if(v.revision!==expectedRevision)return fail('stale_revision');
  if(now<job.startedAtMs)return fail('clock_regression');
  if(now>=job.finishesAtMs)return fail('claim_required');
  if(job.entropyKeyDigest!==coreDigest(key))return fail('entropy_key_mismatch');
  const state=JSON.parse(JSON.stringify(v.state)) as Record<string,unknown>;
  for(const d of job.funding){credit(state,'inventory',d.itemId,d.inventory);credit(state,'bank',d.itemId,d.bank);}
  const goldRefund=job.contract.terms.gold;
  const revision=await write(sql,p,v,state,add(v.gold,goldRefund),v.smithingXp,v.tailoringXp,v.overallXp);
  const receipt:CancelReceipt={expectedRevision,revision,goldRefund,funding:job.funding};
  one((await sql.query("update eq2_save_qa.assembly_jobs set status='cancelled',cancel_text=$3 where account_id=$1 and request_id=$2 and status='reserved' returning request_id",[p.accountId,requestId,JSON.stringify(receipt)])).rows,'cancel_conflict');
  return {replayed:false,receipt};
 });
}
