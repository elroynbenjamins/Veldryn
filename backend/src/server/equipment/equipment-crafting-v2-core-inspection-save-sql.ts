/** Read-only QA inspection of exact saved equipment. No live route or
 * combat projection: percentage points and relative percentages stay separate.
 * Service supplies the archived entropy key; clients supply instance IDs only.
 */
import {coreDigest,CORE_ASSEMBLY_VERSION} from './equipment-crafting-v2-core-catalogue';
import {CORE_ROLL_VERSION} from './equipment-crafting-v2-core-roll-policy';
import {deriveCoreAssemblyResult,type Job,type Result} from './equipment-crafting-v2-core-assembly-sql';
import {exactCopy,physicalIds} from './equipment-crafting-v2-core-delivery-save-sql';
import {lockSaveTrainingOwner,readSaveTrainingSnapshot} from './equipment-crafting-v2-training-save-sql';
import type {StarterSqlDatabase} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
export const SAVE_EQUIPMENT_INSPECTION_RELEASED=false as const;
type Json=Record<string,unknown>;
type Location='inventory'|'equipment_pouch'|'deferred';
type Row={candidate_id:string;account_id:string;character_id:string;assembly_request_id:string;item_id:string;exact_text:string;exact_digest:string;location:Location;job_text:string;job_digest:string;status:string;result_text:string|null;assembly_candidate_id:string|null};
const fail=(s:string):never=>{throw Error('eq2_save_equipment_inspection_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const instance=(s:unknown):s is string=>typeof s==='string'&&/^qa:[a-f0-9]{64}$/.test(s);
const obj=(x:unknown):Json=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Json:fail('invalid_save');
const rows=(x:unknown):Json[]=>{const s=obj(x);if(!Array.isArray(s.stacks))return fail('invalid_storage');return s.stacks.map(obj);};
function project(row:Row,p:StarterPrincipal,state:Json,allIds:readonly string[],key:string){
 const job=JSON.parse(row.job_text) as Job;
 if(row.account_id!==p.accountId||row.character_id!==p.characterId||job.accountId!==p.accountId||job.characterId!==p.characterId||job.requestId!==row.assembly_request_id||row.status!=='completed'||!row.result_text||row.assembly_candidate_id!==row.candidate_id||coreDigest(job)!==row.job_digest||job.contract.version!==CORE_ASSEMBLY_VERSION||job.contract.rollVersion!==CORE_ROLL_VERSION)return fail('invalid_provenance');
 if(job.entropyKeyDigest!==coreDigest(key))return fail('entropy_key_mismatch');
 const result=deriveCoreAssemblyResult(key,job);
 const exact=exactCopy(job,result);
 if(coreDigest(JSON.parse(row.result_text) as Result)!==coreDigest(result)||row.candidate_id!==exact.candidateId||row.item_id!==exact.itemId||row.exact_text!==exact.text||row.exact_digest!==exact.digest)return fail('exact_copy_mismatch');
 const occurrences=allIds.filter(x=>x===row.candidate_id).length;
 if(row.location==='deferred'){if(occurrences!==0)return fail('custody_mismatch');}
 else{
  const c=obj(state.character),store=row.location==='inventory'?state.inventory:row.location==='equipment_pouch'?c.equipmentPouch:fail('invalid_location');
  if(occurrences!==1||rows(store).filter(r=>r.instanceId===row.candidate_id&&r.itemId===row.item_id&&r.quantity===1).length!==1)return fail('custody_mismatch');
 }
 const t=job.contract.template.template;
 return {instanceId:row.candidate_id,itemId:row.item_id,name:t.name,tier:t.tier,slot:t.slot,role:t.role,material:t.material,setId:t.setId??null,classRestriction:t.classRestriction??null,hands:t.hands??null,wearLevel:job.contract.terms.wearLevelCandidate,rarity:result.roll.rarity,quality:result.roll.quality,baseStats:result.baseStats,affixes:result.roll.affixes,innate:result.innate,location:row.location,expiresAtMs:null,mayEquip:false as const,mayTrade:false as const,stagingOnly:true as const};
}
type View=ReturnType<typeof project>;
const delta=(a:number,b:number)=>Math.round((a-b)*100)/100;
function compare(candidate:View,current:View){
 if(candidate.slot!==current.slot)return {comparable:false as const,reason:'different_slot' as const};
 const baseStats=(['attack','defense','hp'] as const).map(stat=>({stat,before:current.baseStats[stat],after:candidate.baseStats[stat],delta:delta(candidate.baseStats[stat],current.baseStats[stat])}));
 // Never sum innate bonuses into rolled affixes, or mix incompatible units.
 const changes=(after:readonly {stat:string;unit:string;value:number}[],before:readonly {stat:string;unit:string;value:number}[])=>{
  const a=new Map(after.map(r=>[r.stat+':'+r.unit,r])),b=new Map(before.map(r=>[r.stat+':'+r.unit,r]));
  return [...new Set([...a.keys(),...b.keys()])].sort().map(k=>{const x=a.get(k),y=b.get(k),v=x??y!;return {stat:v.stat,unit:v.unit,before:y?.value??0,after:x?.value??0,delta:delta(x?.value??0,y?.value??0)};});
 };
 const affixes=changes(candidate.affixes.map(a=>({stat:a.id,unit:a.unit,value:a.percent})),current.affixes.map(a=>({stat:a.id,unit:a.unit,value:a.percent})));
 return {comparable:true as const,baseStats,affixes,innate:changes(candidate.innate,current.innate),handConfigurationChanged:candidate.hands!==current.hands,setChanged:candidate.setId!==current.setId,combatPowerDelta:null,effectiveStatsCalculated:false as const};
}
/** Batch 1–2 exact copies in one consistent account snapshot. No save write,
 * RNG draw exposed to caller, whole inventory payload, or legacy CP guess.
 */
export async function inspectSaveEquipmentQA(db:StarterSqlDatabase,p:StarterPrincipal,instanceIds:readonly string[],key:string){
 if(!id(p.accountId)||!id(p.characterId)||!Array.isArray(instanceIds)||instanceIds.length<1||instanceIds.length>2||instanceIds.some(x=>!instance(x))||new Set(instanceIds).size!==instanceIds.length||typeof key!=='string'||key.length<32)return fail('invalid_request');
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const v=await readSaveTrainingSnapshot(sql,p),allIds=physicalIds(v.state);
  const found=(await sql.query<Row>(`select c.*,j.job_text,j.job_digest,j.status,j.result_text,j.candidate_id as assembly_candidate_id
   from eq2_save_qa.equipment_copies c join eq2_save_qa.assembly_jobs j on j.account_id=c.account_id and j.request_id=c.assembly_request_id
   where c.account_id=$1 and c.character_id=$2 and c.candidate_id=any($3::text[]) for update of c,j`,[p.accountId,p.characterId,[...instanceIds]])).rows;
  if(found.length!==instanceIds.length)return fail('copy_not_owned');
  const items=instanceIds.map(x=>{const row=found.find(r=>r.candidate_id===x);if(!row)return fail('copy_not_owned');return project(row,p,v.state,allIds,key);});
  return {revision:v.revision,items,comparison:items.length===2?compare(items[0],items[1]):null,released:false as const};
 });
}
