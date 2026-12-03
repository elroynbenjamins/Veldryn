/** Disposable special mission settlement. The reservation proof represents
 * an already paid, server-authorized dispatch, not a client request.
 * Dispatch writer, real companion leases and production save integration
 * are intentionally absent. Never use as a second reward lane. */
import {SPECIAL_SCOUTING_MISSIONS,type LandmarkEvidence} from '../exploration/scouting-special-missions-review';
import {lockSaveTrainingOwner,readSaveTrainingSnapshot,queueAccess,assertNoSaveAssembly,credit,write} from './equipment-crafting-v2-training-save-sql';
import type {StarterSqlDatabase} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
export const SAVE_SPECIAL_SCOUTING_RELEASED=false as const;
type Proof={completion_id:string;account_id:string;character_id:string;mission_id:string;landmark_id:string;ends_at_ms:string;paid:boolean;materials:readonly {itemId:string;quantity:number}[];policy:string};
type Receipt={completionId:string;materials:Proof['materials'];landmark:LandmarkEvidence;revision:number};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const fail=(s:string):never=>{throw Error('eq2_save_special_scout_'+s);};
export async function settleSaveSpecialScoutingQA(db:StarterSqlDatabase,p:StarterPrincipal,completionId:string,nowMs:number){
 if(!id(p.accountId)||!id(p.characterId)||!id(completionId)||!Number.isSafeInteger(nowMs)||nowMs<0)return fail('invalid_request');
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const rows=(await sql.query<Proof>('select *,ends_at_ms::text as ends_at_ms from eq2_save_qa.special_scout_reservations where completion_id=$1 for update',[completionId])).rows;
  if(rows.length!==1)return fail('missing_reservation');
  const r=rows[0],m=SPECIAL_SCOUTING_MISSIONS.find(m=>m.id===r.mission_id);
  if(r.account_id!==p.accountId||r.character_id!==p.characterId||!r.paid||r.policy!=='special-scout-v1'||!m||m.landmark.id!==r.landmark_id)return fail('invalid_reservation');
  const prior=(await sql.query<{receipt:Receipt}>('select receipt from eq2_save_qa.special_scout_receipts where completion_id=$1 for update',[completionId])).rows;
  if(prior.length===1)return {replayed:true,...prior[0].receipt};
  if(prior.length)return fail('duplicate_receipt');
  const ends=Number(r.ends_at_ms);
  if(!Number.isSafeInteger(ends)||ends<0||nowMs<ends)return fail('not_ready');
  if(!Array.isArray(r.materials)||r.materials.length!==m.materials.length||r.materials.some((x,i)=>x.itemId!==m.materials[i].itemId||x.quantity!==m.materials[i].quantity))return fail('invalid_terms');
  const v=await readSaveTrainingSnapshot(sql,p);
  await queueAccess(sql,p,false);await assertNoSaveAssembly(sql,p);
  if((await sql.query("select 1 from eq2_save_qa.jobs where character_id=$1 and terminal is null union all select 1 from eq2_save_qa.gather_runs where character_id=$1 and status='active'",[p.characterId])).rows.length)return fail('active_activity');
  const state=structuredClone(v.state);
  for(const reward of r.materials){
   if((await sql.query('select 1 from eq2_save_qa.assembly_materials where id=$1',[reward.itemId])).rows.length!==1)return fail('unregistered_material');
   credit(state,'inventory',reward.itemId,reward.quantity);
  }
  const revision=await write(sql,p,v,state,v.gold,v.smithingXp,v.tailoringXp,v.overallXp);
  const landmark:LandmarkEvidence={accountId:p.accountId,characterId:p.characterId,missionId:m.id,landmarkId:m.landmark.id,completionId,settled:true,discovered:true};
  const receipt:Receipt={completionId,materials:r.materials,landmark,revision};
  const stored=await sql.query<{receipt:Receipt}>('insert into eq2_save_qa.special_scout_receipts(completion_id,account_id,character_id,mission_id,landmark_id,receipt) values($1,$2,$3,$4,$5,$6::jsonb) returning receipt',[completionId,p.accountId,p.characterId,m.id,m.landmark.id,JSON.stringify(receipt)]);
  if(stored.rows.length!==1)return fail('receipt_write');
  return {replayed:false,...stored.rows[0].receipt};
 });
}
