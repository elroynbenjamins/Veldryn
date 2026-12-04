/** Private disposable QA only. No live route, grant, inventory or equip write.
 * All accepted terms and entropy identity are persisted as exact text rather
 * than JSONB (which changes key ordering and therefore byte-based digests).
 */
import {createHmac} from 'node:crypto';
import {professionLevelFromXpV2} from '../progression/v2/character-progression';
import {lockOwner} from './equipment-crafting-v2-training-sql';
import {coreDigest,CORE_ASSEMBLY_VERSION,type CoreCatalogue,type CoreContract} from './equipment-crafting-v2-core-catalogue';
import {CORE_ROLL_VERSION,SIMPLIFIED_CORE_ROLL_VERSION,previewCoreRoll,coreRollCandidateConsistent,type CoreRollCandidate,previewSimplifiedCoreRoll,simplifiedCoreRollCandidateConsistent,type SimplifiedCoreRollCandidate} from './equipment-crafting-v2-core-roll-policy';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
import type {StarterSqlDatabase} from './equipment-crafting-v2-starter-material-sql-adapter';
export const CORE_ASSEMBLY_RELEASED=false as const;
const fail=(s:string):never=>{throw Error('eq2_core_assembly_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(s);
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const one=(rows:unknown[],reason:string)=>{if(rows.length!==1)fail(reason);};
const xpColumn=(p:string)=>p==='smithing'?'smithing_xp':p==='tailoring'?'tailoring_xp':fail('invalid_profession');
export type Job={accountId:string;characterId:string;requestId:string;contract:CoreContract;startedAtMs:number;finishesAtMs:number;entropyKeyDigest:string};
export type Result={candidateId:string;ownerCharacterId:string;roll:CoreRollCandidate|SimplifiedCoreRollCandidate;baseStats:{attack:number;defense:number;hp:number};innate:CoreContract['template']['innate'];xpAwarded:number;mayMint:false;mayEquip:false};
type Row={job_text:string;job_digest:string;status:'reserved'|'completed';result_text:string|null};
function verifyJob(row:Row,p:StarterPrincipal,requestId:string){
 const j=JSON.parse(row.job_text) as Job;
 if(coreDigest(j)!==row.job_digest||j.accountId!==p.accountId||j.characterId!==p.characterId||j.requestId!==requestId||j.contract.version!==CORE_ASSEMBLY_VERSION||(j.contract.rollVersion!==CORE_ROLL_VERSION&&j.contract.rollVersion!==SIMPLIFIED_CORE_ROLL_VERSION))fail('invalid_accepted_contract');
 return j;
}
function validateRequest(p:StarterPrincipal,requestId:string,now:number,key:string){
 if(!id(p.accountId)||!id(p.characterId)||!id(requestId)||!int(now)||typeof key!=='string'||key.length<32)fail('invalid_request');
}
export function deterministicDraw(key:string,j:Job){
 // Uniform rejection sampling, bound to accepted account/character/job and
 // both contract hashes. Roll retries cannot change the accepted stream.
 let counter=0;
 const domain=JSON.stringify([j.contract.rollVersion===SIMPLIFIED_CORE_ROLL_VERSION?'eq2-core-assembly-roll-v2':'eq2-core-assembly-roll-v1',j.accountId,j.characterId,j.requestId,j.contract.identity,j.startedAtMs]);
 return (max:number)=>{
  if(!Number.isSafeInteger(max)||max<1||max>4294967296)return fail('invalid_rng_bound');
  const ceiling=Math.floor(4294967296/max)*max;
  for(let tries=0;tries<128;tries++){
   const n=createHmac('sha256',key).update(domain+':'+counter++).digest().readUInt32BE(0);
   if(n<ceiling)return n%max;
  }
  return fail('entropy_exhausted');
 };
}
/** Exact shared QA roll; no gear mint or equip authority. */
export function deriveCoreAssemblyResult(serviceKey:string,job:Job):Result{
 const p=job,requestId=job.requestId;
  const c=job.contract,t=c.terms;
  if(c.rollVersion!==CORE_ROLL_VERSION&&c.rollVersion!==SIMPLIFIED_CORE_ROLL_VERSION)fail('invalid_roll_version');
  const roll=c.rollVersion===SIMPLIFIED_CORE_ROLL_VERSION?previewSimplifiedCoreRoll(c.identity,deterministicDraw(serviceKey,job)):previewCoreRoll(c.identity,deterministicDraw(serviceKey,job));
  if(!(roll.version===SIMPLIFIED_CORE_ROLL_VERSION?simplifiedCoreRollCandidateConsistent(roll,c.identity):coreRollCandidateConsistent(roll,c.identity)))fail('invalid_roll');
  const round=(n:number)=>Math.round(n*100)/100;
  const result:Result={candidateId:'qa:'+coreDigest([p.accountId,p.characterId,requestId]),ownerCharacterId:p.characterId,roll,
   baseStats:{attack:round(c.template.baseStats.attack*roll.baseStatMultiplier),defense:round(c.template.baseStats.defense*roll.baseStatMultiplier),hp:round(c.template.baseStats.hp*roll.baseStatMultiplier)},innate:c.template.innate,xpAwarded:t.xp,mayMint:false,mayEquip:false};
 return result;
}
export async function reserveCoreAssemblyQA(db:StarterSqlDatabase,catalogue:CoreCatalogue,p:StarterPrincipal,request:{recipeId:string;requestId:string},now:number,serviceKey:string){
 validateRequest(p,request.requestId,now,serviceKey);
 if(!id(request.recipeId)||Object.keys(request).sort().join(',')!=='recipeId,requestId')fail('invalid_request');
 return db.transaction(async sql=>{
  await lockOwner(sql,p,now);
  const old=(await sql.query<Row>('select job_text,job_digest,status,result_text from eq2_starter_qa.core_assembly_jobs where account_id=$1 and request_id=$2 for update',[p.accountId,request.requestId])).rows[0];
  if(old){const job=verifyJob(old,p,request.requestId);if(job.contract.terms.recipeId!==request.recipeId)fail('request_collision');return {replayed:true,finishesAtMs:job.finishesAtMs};}
  const contract=catalogue.lookup(request.recipeId);
  if(!contract)return fail('unknown_recipe');
  const t=contract.terms,column=xpColumn(t.profession);
  if(t.recipeId!==request.recipeId||contract.version!==CORE_ASSEMBLY_VERSION||(contract.rollVersion!==CORE_ROLL_VERSION&&contract.rollVersion!==SIMPLIFIED_CORE_ROLL_VERSION))fail('invalid_contract');
  const wallet=(await sql.query<{skill_xp:string}>('select '+column+'::text as skill_xp from eq2_starter_qa.training_wallets where character_id=$1 for update',[p.characterId])).rows[0];
  if(!wallet||professionLevelFromXpV2(Number(wallet.skill_xp))<t.professionLevel)fail('profession_level');
  if(t.blueprintId){
   const b=await sql.query('select 1 from eq2_starter_qa.core_learned_blueprints where account_id=$1 and blueprint_id=$2 and revoked=false for update',[p.accountId,t.blueprintId]);
   if(b.rows.length!==1)fail('blueprint_not_owned');
  }
  // Existing shared material ledger is authoritative only within this fixture.
  // Never auto-register an ingredient merely because a recipe mentions it.
  for(const i of t.inputs){
   const registered=await sql.query('select 1 from eq2_starter_qa.materials where id=$1',[i.itemId]);
   if(registered.rows.length!==1)fail('unregistered_material');
   one((await sql.query('update eq2_starter_qa.balances set quantity=quantity-$3::bigint where character_id=$1 and material_id=$2 and quantity >= $3::bigint returning material_id',[p.characterId,i.itemId,i.quantity])).rows,'insufficient_material');
  }
  one((await sql.query('update eq2_starter_qa.training_wallets set gold=gold-$2::bigint where character_id=$1 and gold >= $2::bigint returning character_id',[p.characterId,t.gold])).rows,'insufficient_gold');
  const job:Job={accountId:p.accountId,characterId:p.characterId,requestId:request.requestId,contract,startedAtMs:now,finishesAtMs:now+t.seconds*1000,entropyKeyDigest:coreDigest(serviceKey)};
  if(!int(job.finishesAtMs))fail('invalid_duration');
  one((await sql.query('insert into eq2_starter_qa.core_assembly_jobs(account_id,character_id,request_id,job_text,job_digest,status) values($1,$2,$3,$4,$5,\'reserved\') returning request_id',[p.accountId,p.characterId,request.requestId,JSON.stringify(job),coreDigest(job)])).rows,'reservation_failed');
  return {replayed:false,finishesAtMs:job.finishesAtMs};
 });
}
export async function claimCoreAssemblyQA(db:StarterSqlDatabase,p:StarterPrincipal,requestId:string,now:number,serviceKey:string){
 validateRequest(p,requestId,now,serviceKey);
 return db.transaction(async sql=>{
  await lockOwner(sql,p,now);
  const row=(await sql.query<Row>('select job_text,job_digest,status,result_text from eq2_starter_qa.core_assembly_jobs where account_id=$1 and request_id=$2 for update',[p.accountId,requestId])).rows[0];
  if(!row)return fail('unknown_job');
  const job=verifyJob(row,p,requestId);
  if(row.status==='completed'){if(!row.result_text)return fail('missing_result');return {replayed:true,result:JSON.parse(row.result_text) as Result};}
  if(now<job.finishesAtMs)fail('job_not_finished');
  if(job.entropyKeyDigest!==coreDigest(serviceKey))fail('entropy_key_mismatch');
  const t=job.contract.terms,result=deriveCoreAssemblyResult(serviceKey,job);
  const column=xpColumn(t.profession);
  one((await sql.query('update eq2_starter_qa.training_wallets set '+column+'='+column+'+$2::bigint where character_id=$1 and '+column+'<=9007199254740991-$2::bigint returning character_id',[p.characterId,t.xp])).rows,'xp_overflow');
  one((await sql.query('insert into eq2_starter_qa.core_assembly_results(account_id,character_id,request_id,candidate_id,result_text) values($1,$2,$3,$4,$5) returning candidate_id',[p.accountId,p.characterId,requestId,result.candidateId,JSON.stringify(result)])).rows,'result_failed');
  one((await sql.query("update eq2_starter_qa.core_assembly_jobs set status='completed',result_text=$3 where account_id=$1 and request_id=$2 and status='reserved' returning request_id",[p.accountId,requestId,JSON.stringify(result)])).rows,'claim_failed');
  return {replayed:false,result};
 });
}
