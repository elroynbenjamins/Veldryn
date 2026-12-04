/** Disabled exact-copy slot movement. Only QA character levels and class
 * identifiers from the locked save are used. No live combat or legacy swap.
 */
import {coreDigest} from './equipment-crafting-v2-core-catalogue';
import {readExactEquipmentCopiesQA,type SaveEquipmentInspectionView} from './equipment-crafting-v2-core-inspection-save-sql';
import {lockSaveTrainingOwner,readSaveTrainingSnapshot,queueAccess,assertNoSaveAssembly,write} from './equipment-crafting-v2-training-save-sql';
import type {StarterSqlDatabase} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
export const SAVE_EQUIPMENT_MOVEMENT_RELEASED=false as const;
type Json=Record<string,unknown>;
type Store='inventory'|'equipment_pouch';
type Request={requestId:string;instanceId:string;action:'equip'|'unequip';expectedRevision:number};
type Receipt={instanceId:string;slot:string;action:Request['action'];displacedId:string|null;revision:number;location:Store|'equipped';stagingOnly:true};
const fail=(s:string):never=>{throw Error('eq2_save_equipment_move_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const obj=(x:unknown):Json=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Json:fail('invalid_save');
const slots=new Set(['helmet','chest','gloves','legs','boots','cape','weapon','offhand','amulet','ring']);
const one=(rows:unknown[],reason:string)=>{if(rows.length!==1)fail(reason);};
function store(state:Json,where:Store){
 const c=obj(state.character),raw=obj(where==='inventory'?state.inventory:c.equipmentPouch);
 if(!Array.isArray(raw.stacks)||!int(raw.capacity)||raw.stacks.length>raw.capacity)return fail('invalid_storage');
 return {raw,rows:raw.stacks.map(obj),capacity:raw.capacity};
}
function install(state:Json,where:Store,stacks:Json[]){
 const s=store(state,where);
 if(stacks.length>s.capacity)return fail('storage_full');
 if(where==='inventory')state.inventory={...s.raw,stacks};
 else state.character={...obj(state.character),equipmentPouch:{...s.raw,stacks}};
}
const stack=(v:SaveEquipmentInspectionView):Json=>({itemId:v.itemId,instanceId:v.instanceId,quantity:1});
function destination(state:Json):Store{
 const c=obj(state.character);
 if(c.equipmentPouch!=null){const p=store(state,'equipment_pouch');if(p.rows.length<p.capacity)return 'equipment_pouch';}
 const i=store(state,'inventory');if(i.rows.length<i.capacity)return 'inventory';
 return fail('storage_full');
}
export async function moveSaveEquipmentQA(db:StarterSqlDatabase,p:StarterPrincipal,request:Request,key:string){
 if(!id(p.accountId)||!id(p.characterId)||!id(request.requestId)||!/^qa:[a-f0-9]{64}$/.test(request.instanceId)||!int(request.expectedRevision)||!['equip','unequip'].includes(request.action)||Object.keys(request).sort().join(',')!=='action,expectedRevision,instanceId,requestId'||typeof key!=='string'||key.length<32)return fail('invalid_request');
 const fingerprint=coreDigest([p.characterId,request.action,request.instanceId,request.expectedRevision]);
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const prior=(await sql.query<{fingerprint:string;receipt_text:string}>('select fingerprint,receipt_text from eq2_save_qa.equipment_move_receipts where account_id=$1 and request_id=$2 for update',[p.accountId,request.requestId])).rows[0];
  if(prior){if(prior.fingerprint!==fingerprint)return fail('request_collision');return {replayed:true,receipt:JSON.parse(prior.receipt_text) as Receipt};}
  await queueAccess(sql,p,false);await assertNoSaveAssembly(sql,p);
  if((await sql.query("select 1 from eq2_save_qa.jobs where character_id=$1 and terminal is null union all select 1 from eq2_save_qa.gather_runs where character_id=$1 and status='active'",[p.characterId])).rows.length)return fail('active_activity');
  const v=await readSaveTrainingSnapshot(sql,p);if(v.revision!==request.expectedRevision)return fail('stale_revision');
  const state=JSON.parse(JSON.stringify(v.state)) as Json;
  const [candidate]=await readExactEquipmentCopiesQA(sql,p,state,[request.instanceId],key);
  const c=obj(state.character),equipment={...(c.equipment==null?{}:obj(c.equipment))},instances={...(c.equipmentInstanceIds==null?{}:obj(c.equipmentInstanceIds))};
  const slot=candidate.slot;if(!slots.has(slot))return fail('invalid_slot');
  let location:Receipt['location'],displacedId:string|null=null;
  if(request.action==='equip'){
   if(candidate.location!=='inventory'&&candidate.location!=='equipment_pouch')return fail('not_in_character_storage');
   if(!int(c.level)||c.level<candidate.wearLevel||typeof c.classId!=='string'||(candidate.classRestriction!==null&&candidate.classRestriction!==c.classId))return fail('wear_requirements');
   if(slot==='weapon'&&candidate.hands!=='one'&&equipment.offhand!=null)return fail('remove_offhand_first');
   if(slot==='offhand'){
    if(typeof instances.weapon!=='string'||!/^qa:[a-f0-9]{64}$/.test(instances.weapon))return fail('verified_one_hand_weapon_required');
    const [weapon]=await readExactEquipmentCopiesQA(sql,p,state,[instances.weapon],key);
    if(weapon.location!=='equipped'||weapon.slot!=='weapon'||weapon.hands!=='one')return fail('verified_one_hand_weapon_required');
   }
   const source=candidate.location,s=store(state,source),next=s.rows.filter(x=>x.instanceId!==candidate.instanceId);
   if(next.length!==s.rows.length-1)return fail('custody_mismatch');
   if(equipment[slot]!=null||instances[slot]!=null){
    const old=instances[slot];if(typeof old!=='string'||!/^qa:[a-f0-9]{64}$/.test(old))return fail('legacy_slot_requires_migration');
    const [current]=await readExactEquipmentCopiesQA(sql,p,state,[old],key);
    if(current.location!=='equipped'||current.slot!==slot||current.itemId!==equipment[slot])return fail('custody_mismatch');
    next.push(stack(current));displacedId=current.instanceId;
    one((await sql.query("update eq2_save_qa.equipment_copies set location=$2 where candidate_id=$1 and location='equipped' returning candidate_id",[displacedId,source])).rows,'move_conflict');
   }
   install(state,source,next);equipment[slot]=candidate.itemId;instances[slot]=candidate.instanceId;location='equipped';
  }else{
   if(candidate.location!=='equipped')return fail('not_equipped');
   if(slot==='weapon'&&equipment.offhand!=null)return fail('remove_offhand_first');
   location=destination(state);const s=store(state,location);install(state,location,[...s.rows,stack(candidate)]);
   delete equipment[slot];delete instances[slot];
  }
  state.character={...obj(state.character),equipment,equipmentInstanceIds:instances};
  one((await sql.query('update eq2_save_qa.equipment_copies set location=$2 where candidate_id=$1 and location=$3 returning candidate_id',[candidate.instanceId,location,candidate.location])).rows,'move_conflict');
  const revision=await write(sql,p,v,state,v.gold,v.smithingXp,v.tailoringXp,v.overallXp);
  const receipt:Receipt={instanceId:candidate.instanceId,slot,action:request.action,displacedId,revision,location,stagingOnly:true};
  one((await sql.query('insert into eq2_save_qa.equipment_move_receipts values($1,$2,$3,$4,$5) returning request_id',[p.accountId,request.requestId,p.characterId,fingerprint,JSON.stringify(receipt)])).rows,'receipt_write');
  return {replayed:false,receipt};
 });
}
