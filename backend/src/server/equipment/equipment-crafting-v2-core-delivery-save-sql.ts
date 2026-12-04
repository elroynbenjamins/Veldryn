/** Disposable catalogue-compatible delivery only. Completed copy is never
 * rerolled. Full storage retains non-expiring deferred custody, NOT Overflow.
 */
import {coreDigest,CORE_ASSEMBLY_VERSION,type CoreCatalogue} from './equipment-crafting-v2-core-catalogue';
import {CORE_ROLL_VERSION,SIMPLIFIED_CORE_ROLL_VERSION} from './equipment-crafting-v2-core-roll-policy';
import {deriveCoreAssemblyResult,type Job,type Result} from './equipment-crafting-v2-core-assembly-sql';
import {lockSaveTrainingOwner,readSaveTrainingSnapshot,queueAccess,assertNoSaveAssembly,write} from './equipment-crafting-v2-training-save-sql';
import type {StarterSqlDatabase,StarterSqlTransaction} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
export const SAVE_EQUIPMENT_DELIVERY_RELEASED=false as const;
type Json=Record<string,unknown>;
type Location='deferred'|'inventory'|'equipment_pouch';
type Copy={candidate_id:string;account_id:string;character_id:string;assembly_request_id:string;item_id:string;exact_text:string;exact_digest:string;location:Location};
export type SaveEquipmentDeliveryReceipt={candidateId:string;itemId:string;location:Location;revision:number;expectedRevision:number;stagingOnly:true;mayEquip:false;mayTrade:false;expiresAtMs:null};
type Receipt=SaveEquipmentDeliveryReceipt;
const fail=(s:string):never=>{throw Error('eq2_save_equipment_delivery_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const obj=(x:unknown):Json=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Json:fail('invalid_save');
const one=<T>(rows:T[],reason:string):T=>rows.length===1?rows[0]:fail(reason);
function storage(raw:unknown,cap:boolean){
 const s=obj(raw);if(!Array.isArray(s.stacks))return fail('invalid_storage');
 const rows=s.stacks.map(obj);
 for(const r of rows)if(typeof r.itemId!=='string'||!int(r.quantity)||r.quantity<1||(r.instanceId!==undefined&&(typeof r.instanceId!=='string'||r.quantity!==1)))return fail('invalid_stack');
 if(cap&&(!int(s.capacity)||rows.length>s.capacity))return fail('invalid_capacity');
 return {s,rows,space:cap&&int(s.capacity)&&rows.length<s.capacity};
}
export function physicalIds(state:Json){
 const ids:string[]=[];
 const stacks=(x:unknown,cap:boolean)=>{for(const r of storage(x,cap).rows)if(typeof r.instanceId==='string')ids.push(r.instanceId);};
 const character=(x:unknown)=>{const c=obj(x);if(c.equipmentPouch!=null)stacks(c.equipmentPouch,true);if(c.equipmentInstanceIds!=null)for(const v of Object.values(obj(c.equipmentInstanceIds)))if(typeof v==='string')ids.push(v);};
 character(state.character);stacks(state.inventory,true);stacks(state.bank,true);stacks(state.overflow,false);
 if(state.otherCharacters!==undefined){if(!Array.isArray(state.otherCharacters))return fail('invalid_characters');for(const raw of state.otherCharacters){const r=obj(raw);character(r.character);stacks(r.inventory,true);stacks(r.overflow,false);}}
 const account=obj(state.account);
 if(account.craftedGearInstances!==undefined){if(!Array.isArray(account.craftedGearInstances))return fail('invalid_instances');for(const raw of account.craftedGearInstances){const r=obj(raw);if(typeof r.id!=='string')return fail('invalid_instance');ids.push(r.id);}}
 return ids;
}
export function exactCopy(job:Job,result:Result){
  if(result.roll.version!==job.contract.rollVersion)return fail('roll_version_mismatch');
  const exact={version:CORE_ASSEMBLY_VERSION,rollVersion:job.contract.rollVersion,identity:job.contract.identity,template:job.contract.template.template,wearLevelCandidate:job.contract.terms.wearLevelCandidate,roll:result.roll,baseStats:result.baseStats,innate:result.innate,gemSlots:[],enhancementRank:0,mayEquip:false,mayTrade:false};
  const text=JSON.stringify(exact),digest=coreDigest(exact),candidateId=result.candidateId,itemId=result.roll.pieceId;
 return {text,digest,candidateId,itemId};
}
function placeCopy(state:Json,candidateId:string,itemId:string):Location{
  if(physicalIds(state).includes(candidateId))return fail('instance_collision');
  const character=obj(state.character),inventory=storage(state.inventory,true),pouch=character.equipmentPouch==null?null:storage(character.equipmentPouch,true);
  const location:Location=pouch?.space?'equipment_pouch':inventory.space?'inventory':'deferred';
  const stack={itemId,instanceId:candidateId,quantity:1};
  if(location==='equipment_pouch'&&pouch)state.character={...character,equipmentPouch:{...pouch.s,stacks:[...pouch.rows,stack]}};
  if(location==='inventory')state.inventory={...inventory.s,stacks:[...inventory.rows,stack]};
 return location;
}
/** Internal-only claim transaction helper. Caller holds the account lock,
 * has verified the accepted job and derived the result on this connection.
 * Does not write a second save revision or award any XP.
 */
export async function stageClaimEquipmentCopyQA(sql:StarterSqlTransaction,p:StarterPrincipal,job:Job,result:Result,state:Json,expectedRevision:number):Promise<Receipt>{
 if(job.accountId!==p.accountId||job.characterId!==p.characterId||result.ownerCharacterId!==p.characterId)return fail('owner_mismatch');
 const {text,digest,candidateId,itemId}=exactCopy(job,result);
 const location=placeCopy(state,candidateId,itemId);
 const revision=expectedRevision+1;if(!int(revision))return fail('revision_overflow');
 one((await sql.query('insert into eq2_save_qa.equipment_copies values($1,$2,$3,$4,$5,$6,$7,$8) returning candidate_id',[candidateId,p.accountId,p.characterId,job.requestId,itemId,text,digest,location])).rows,'copy_conflict');
 return {candidateId,itemId,location,revision,expectedRevision,stagingOnly:true,mayEquip:false,mayTrade:false,expiresAtMs:null};
}
/** Original receipt replay is immutable. Recovery uses a new request ID
 * and current saved revision after space is made. Original crafter only.
 */
export async function deliverSaveEquipmentQA(db:StarterSqlDatabase,catalogue:CoreCatalogue,p:StarterPrincipal,request:{assemblyRequestId:string;requestId:string;expectedRevision:number},key:string){
 if(!id(p.accountId)||!id(p.characterId)||!id(request.assemblyRequestId)||!id(request.requestId)||!int(request.expectedRevision)||typeof key!=='string'||key.length<32||Object.keys(request).sort().join(',')!=='assemblyRequestId,expectedRevision,requestId')return fail('invalid_request');
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=(await sql.query<{character_id:string;expected_revision:string;receipt_text:string;assembly_request_id:string}>('select r.character_id,r.expected_revision::text,r.receipt_text,c.assembly_request_id from eq2_save_qa.equipment_delivery_receipts r join eq2_save_qa.equipment_copies c on c.candidate_id=r.candidate_id where r.account_id=$1 and r.request_id=$2 for update of r,c',[p.accountId,request.requestId])).rows[0];
  if(old){if(old.character_id!==p.characterId||old.expected_revision!==String(request.expectedRevision)||old.assembly_request_id!==request.assemblyRequestId)return fail('request_collision');return {replayed:true,receipt:JSON.parse(old.receipt_text) as Receipt};}
  const row=one((await sql.query<{character_id:string;job_text:string;job_digest:string;status:string;result_text:string|null;candidate_id:string|null}>('select character_id,job_text,job_digest,status,result_text,candidate_id from eq2_save_qa.assembly_jobs where account_id=$1 and request_id=$2 for update',[p.accountId,request.assemblyRequestId])).rows,'missing_assembly');
  if(row.character_id!==p.characterId||row.status!=='completed'||!row.result_text||!row.candidate_id)return fail('assembly_not_completed');
  const job=JSON.parse(row.job_text) as Job,stored=JSON.parse(row.result_text) as Result;
  if(coreDigest(job)!==row.job_digest||job.accountId!==p.accountId||job.characterId!==p.characterId||job.requestId!==request.assemblyRequestId||job.contract.version!==CORE_ASSEMBLY_VERSION||(job.contract.rollVersion!==CORE_ROLL_VERSION&&job.contract.rollVersion!==SIMPLIFIED_CORE_ROLL_VERSION))return fail('invalid_contract');
  const canonical=catalogue.lookup(job.contract.terms.recipeId);
  if(!canonical||coreDigest(canonical)!==coreDigest(job.contract))return fail('catalogue_mismatch');
  if(job.entropyKeyDigest!==coreDigest(key))return fail('entropy_key_mismatch');
  const result=deriveCoreAssemblyResult(key,job);
  if(coreDigest(stored)!==coreDigest(result)||row.candidate_id!==result.candidateId)return fail('result_mismatch');
  const {text,digest,candidateId,itemId}=exactCopy(job,result);
  const prior=(await sql.query<Copy>('select * from eq2_save_qa.equipment_copies where candidate_id=$1 for update',[candidateId])).rows[0];
  if(prior&&(prior.account_id!==p.accountId||prior.character_id!==p.characterId||prior.assembly_request_id!==request.assemblyRequestId||prior.item_id!==itemId||prior.exact_digest!==digest||prior.exact_text!==text))return fail('copy_mismatch');
  if(prior&&prior.location!=='deferred')return fail('already_delivered');
  await queueAccess(sql,p,false);await assertNoSaveAssembly(sql,p);
  if((await sql.query("select 1 from eq2_save_qa.jobs where character_id=$1 and terminal is null union all select 1 from eq2_save_qa.gather_runs where character_id=$1 and status='active'",[p.characterId])).rows.length)return fail('active_activity');
  const v=await readSaveTrainingSnapshot(sql,p);if(v.revision!==request.expectedRevision)return fail('stale_revision');
  const state=JSON.parse(JSON.stringify(v.state)) as Json;
  const location=placeCopy(state,candidateId,itemId);
  if(prior&&location==='deferred')return fail('storage_full');
  const revision=await write(sql,p,v,state,v.gold,v.smithingXp,v.tailoringXp,v.overallXp);
  if(prior)one((await sql.query("update eq2_save_qa.equipment_copies set location=$2 where candidate_id=$1 and location='deferred' returning candidate_id",[candidateId,location])).rows,'copy_conflict');
  else one((await sql.query('insert into eq2_save_qa.equipment_copies values($1,$2,$3,$4,$5,$6,$7,$8) returning candidate_id',[candidateId,p.accountId,p.characterId,request.assemblyRequestId,itemId,text,digest,location])).rows,'copy_conflict');
  const receipt:Receipt={candidateId,itemId,location,revision,expectedRevision:request.expectedRevision,stagingOnly:true,mayEquip:false,mayTrade:false,expiresAtMs:null};
  one((await sql.query('insert into eq2_save_qa.equipment_delivery_receipts values($1,$2,$3,$4,$5,$6) returning request_id',[p.accountId,request.requestId,candidateId,p.characterId,request.expectedRevision,JSON.stringify(receipt)])).rows,'receipt_write');
  return {replayed:false,receipt};
 });
}
