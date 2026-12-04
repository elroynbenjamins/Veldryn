/** Read-only QA inspection of exact saved equipment. No live route or
 * combat projection: percentage points and relative percentages stay separate.
 * Service supplies the archived entropy key; clients supply instance IDs only.
 */
import {coreDigest,CORE_ASSEMBLY_VERSION} from './equipment-crafting-v2-core-catalogue';
import {CORE_ROLL_VERSION,SIMPLIFIED_CORE_ROLL_VERSION} from './equipment-crafting-v2-core-roll-policy';
import {deriveCoreAssemblyResult,type Job,type Result} from './equipment-crafting-v2-core-assembly-sql';
import {exactCopy,physicalIds} from './equipment-crafting-v2-core-delivery-save-sql';
import {lockSaveTrainingOwner,readSaveTrainingSnapshot} from './equipment-crafting-v2-training-save-sql';
import type {StarterSqlDatabase,StarterSqlTransaction} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
export const SAVE_EQUIPMENT_INSPECTION_RELEASED=false as const;
type Json=Record<string,unknown>;
type Location='inventory'|'equipment_pouch'|'deferred'|'equipped';
type Row={candidate_id:string;account_id:string;character_id:string;assembly_request_id:string;item_id:string;exact_text:string;exact_digest:string;location:Location;job_text:string;job_digest:string;status:string;result_text:string|null;assembly_candidate_id:string|null};
const fail=(s:string):never=>{throw Error('eq2_save_equipment_inspection_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const instance=(s:unknown):s is string=>typeof s==='string'&&/^qa:[a-f0-9]{64}$/.test(s);
const obj=(x:unknown):Json=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Json:fail('invalid_save');
const rows=(x:unknown):Json[]=>{const s=obj(x);if(!Array.isArray(s.stacks))return fail('invalid_storage');return s.stacks.map(obj);};
function project(row:Row,p:StarterPrincipal,state:Json,allIds:readonly string[],key:string){
 const job=JSON.parse(row.job_text) as Job;
 if(row.account_id!==p.accountId||row.character_id!==p.characterId||job.accountId!==p.accountId||job.characterId!==p.characterId||job.requestId!==row.assembly_request_id||row.status!=='completed'||!row.result_text||row.assembly_candidate_id!==row.candidate_id||coreDigest(job)!==row.job_digest||job.contract.version!==CORE_ASSEMBLY_VERSION||(job.contract.rollVersion!==CORE_ROLL_VERSION&&job.contract.rollVersion!==SIMPLIFIED_CORE_ROLL_VERSION))return fail('invalid_provenance');
 if(job.entropyKeyDigest!==coreDigest(key))return fail('entropy_key_mismatch');
 const result=deriveCoreAssemblyResult(key,job);
 const exact=exactCopy(job,result);
 if(coreDigest(JSON.parse(row.result_text) as Result)!==coreDigest(result)||row.candidate_id!==exact.candidateId||row.item_id!==exact.itemId||row.exact_text!==exact.text||row.exact_digest!==exact.digest)return fail('exact_copy_mismatch');
 const occurrences=allIds.filter(x=>x===row.candidate_id).length;
 if(row.location==='deferred'){if(occurrences!==0)return fail('custody_mismatch');}
 else if(row.location==='equipped'){
  const c=obj(state.character),slot=job.contract.template.template.slot;
  if(occurrences!==1||obj(c.equipmentInstanceIds)[slot]!==row.candidate_id||obj(c.equipment)[slot]!==row.item_id)return fail('custody_mismatch');
 }else{
  const c=obj(state.character),store=row.location==='inventory'?state.inventory:row.location==='equipment_pouch'?c.equipmentPouch:fail('invalid_location');
  if(occurrences!==1||rows(store).filter(r=>r.instanceId===row.candidate_id&&r.itemId===row.item_id&&r.quantity===1).length!==1)return fail('custody_mismatch');
 }
 const t=job.contract.template.template;
 return {contract:job.contract,roll:result.roll,view:{instanceId:row.candidate_id,itemId:row.item_id,name:t.name,tier:t.tier,slot:t.slot,role:t.role,material:t.material,setId:t.setId??null,classRestriction:t.classRestriction??null,hands:t.hands??null,wearLevel:job.contract.terms.wearLevelCandidate,rarity:result.roll.rarity,quality:result.roll.quality,baseStats:result.baseStats,affixes:result.roll.affixes,innate:result.innate,location:row.location,expiresAtMs:null,mayEquip:false as const,mayTrade:false as const,stagingOnly:true as const}};
}
export type SaveEquipmentInspectionView=ReturnType<typeof project>['view'];
type View=SaveEquipmentInspectionView;
const delta=(a:number,b:number)=>Math.round((a-b)*100)/100;
export function compareSaveEquipmentCopiesQA(candidate:View,current:View){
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
  const v=await readSaveTrainingSnapshot(sql,p);
  const items=await readExactEquipmentCopiesQA(sql,p,v.state,instanceIds,key);
  return {revision:v.revision,items,comparison:items.length===2?compareSaveEquipmentCopiesQA(items[0],items[1]):null,released:false as const};
 });
}
/** Caller must hold the account lock and use the same save snapshot. */
export async function readExactEquipmentEvidenceQA(sql:StarterSqlTransaction,p:StarterPrincipal,state:Json,instanceIds:readonly string[],key:string){
 if(instanceIds.length<1||instanceIds.length>11||instanceIds.some(x=>!instance(x))||new Set(instanceIds).size!==instanceIds.length)return fail('invalid_request');
 const allIds=physicalIds(state);
 const found=(await sql.query<Row>(`select c.*,j.job_text,j.job_digest,j.status,j.result_text,j.candidate_id as assembly_candidate_id
   from eq2_save_qa.equipment_copies c join eq2_save_qa.assembly_jobs j on j.account_id=c.account_id and j.request_id=c.assembly_request_id
   where c.account_id=$1 and c.character_id=$2 and c.candidate_id=any($3::text[]) for update of c,j`,[p.accountId,p.characterId,[...instanceIds]])).rows;
 if(found.length!==instanceIds.length)return fail('copy_not_owned');
 return instanceIds.map(x=>{const row=found.find(r=>r.candidate_id===x);if(!row)return fail('copy_not_owned');return project(row,p,state,allIds,key);});
}
export async function readExactEquipmentCopiesQA(sql:StarterSqlTransaction,p:StarterPrincipal,state:Json,instanceIds:readonly string[],key:string){
 return (await readExactEquipmentEvidenceQA(sql,p,state,instanceIds,key)).map(e=>e.view);
}
/** Automatically resolve the comparison slot from the server-held character.
 * Never compare legacy gear against an invented EQ2 equivalent.
 */
export async function inspectAgainstEquippedQA(db:StarterSqlDatabase,p:StarterPrincipal,candidateId:string,key:string){
 if(!id(p.accountId)||!id(p.characterId)||!instance(candidateId)||typeof key!=='string'||key.length<32)return fail('invalid_request');
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const v=await readSaveTrainingSnapshot(sql,p);
  const [candidate]=await readExactEquipmentCopiesQA(sql,p,v.state,[candidateId],key);
  const c=obj(v.state.character),equipped=c.equipment==null?{}:obj(c.equipment),instances=c.equipmentInstanceIds==null?{}:obj(c.equipmentInstanceIds);
  const slot=candidate.slot,old=instances[slot],oldItem=equipped[slot];
  const base={revision:v.revision,released:false as const,selectedId:candidateId};
  if(old===candidateId)return {...base,items:[candidate],comparison:null,comparisonTarget:'already_equipped' as const};
  if(old==null&&oldItem==null)return {...base,items:[candidate],comparison:null,comparisonTarget:'empty_slot' as const};
  if(!instance(old))return {...base,items:[candidate],comparison:null,comparisonTarget:'legacy_slot' as const};
  const [current]=await readExactEquipmentCopiesQA(sql,p,v.state,[old],key);
  if(current.location!=='equipped'||current.slot!==slot||current.itemId!==oldItem)return fail('custody_mismatch');
  return {...base,items:[candidate,current],comparison:compareSaveEquipmentCopiesQA(candidate,current),comparisonTarget:'equipped' as const};
 });
}
