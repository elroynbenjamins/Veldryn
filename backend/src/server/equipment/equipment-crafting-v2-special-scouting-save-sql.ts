/** Disposable special mission settlement. The reservation proof represents
 * an already paid, server-authorized dispatch, not a client request.
 * The dispatch pilot below uses fixture-only access and companion custody.
 * Real legacy companion writers and production save integration remain absent. Never use as a second reward lane. */
import {SPECIAL_SCOUTING_MISSIONS,specialScoutingMilestones,type LandmarkEvidence} from '../exploration/scouting-special-missions-review';
import {lockSaveTrainingOwner,readSaveTrainingSnapshot,queueAccess,assertNoSaveAssembly,credit,take,write} from './equipment-crafting-v2-training-save-sql';
import type {StarterSqlDatabase} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
import {companionServerDefinition,COMPANION_EXPEDITION_PEN_DURATION_REDUCTION} from '../companions/content';
import {scoutingTeamBreakdown} from '../exploration/scouting-team-policy-review';
import {companionExpeditionProvisionPolicy,scoutingFoodTerms} from '../../../../apps/mobile/src/core/companion-provisions';
export const SAVE_SPECIAL_SCOUTING_RELEASED=false as const;
type Proof={completion_id:string;account_id:string;character_id:string;mission_id:string;landmark_id:string;ends_at_ms:string;paid:boolean;materials:readonly {itemId:string;quantity:number}[];policy:string};
type Receipt={completionId:string;materials:Proof['materials'];landmark:LandmarkEvidence;revision:number};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const fail=(s:string):never=>{throw Error('eq2_save_special_scout_'+s);};
type Food=readonly {itemId:string;quantity:number}[];
type Dispatch={completionId:string;missionId:string;companionIds:readonly string[];expectedRevision:number}&({rationCount:number;food?:never}|{food:Food;rationCount?:never});
type DispatchReceipt={completionId:string;missionId:string;companionIds:readonly string[];rationCount?:number;food?:Food;teamBonus?:number;goldCost:number;endsAtMs:number;revision:number};
type Access={exploration_level:number;camp_level:number;discovered_routes:string[]};
/** Shared food/affinity policy. Old ration-only requests retain their replay fingerprint. */
export async function reserveSaveSpecialScoutingQA(db:StarterSqlDatabase,p:StarterPrincipal,r:Dispatch,nowMs:number){
 if(!id(p.accountId)||!id(p.characterId)||!id(r.completionId)||!id(r.missionId)||!Number.isSafeInteger(nowMs)||nowMs<0||!Number.isSafeInteger(r.expectedRevision)||r.expectedRevision<0||!Array.isArray(r.companionIds)||r.companionIds.length<1||r.companionIds.length>3||new Set(r.companionIds).size!==r.companionIds.length||!r.companionIds.every(id)||(r.food===undefined?r.rationCount!==34:r.rationCount!==undefined))return fail('invalid_request');
 const food:Food=r.food??[{itemId:'TRAVEL_RATION',quantity:r.rationCount!}];
 const terms=scoutingFoodTerms(food);
 const fingerprint=JSON.stringify([p.characterId,r.missionId,r.companionIds,r.food===undefined?r.rationCount:food,r.expectedRevision]);
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=(await sql.query<{fingerprint:string;receipt:DispatchReceipt}>('select fingerprint,receipt from eq2_save_qa.special_scout_dispatches where account_id=$1 and completion_id=$2 for update',[p.accountId,r.completionId])).rows;
  if(old.length){if(old.length!==1||old[0].fingerprint!==fingerprint)return fail('request_collision');return {replayed:true,...old[0].receipt};}
  const m=SPECIAL_SCOUTING_MISSIONS.find(m=>m.id===r.missionId);if(!m)return fail('unknown_mission');
  if((await sql.query('select 1 from eq2_save_qa.special_scout_reservations where completion_id=$1 or (account_id=$2 and mission_id=$3)',[r.completionId,p.accountId,m.id])).rows.length)return fail('mission_reserved');
  const access=(await sql.query<Access>('select exploration_level,camp_level,discovered_routes from eq2_save_qa.special_scout_access where account_id=$1 and character_id=$2 for update',[p.accountId,p.characterId])).rows[0];
  if(!access||!Array.isArray(access.discovered_routes)||!access.discovered_routes.includes(m.routeId))return fail('discover_route_first');
  if(access.exploration_level<m.level)return fail('exploration_level');
  if(access.camp_level<m.camp)return fail('camp_level');
  const capacity=(await sql.query<{n:string}>("select count(*)::text as n from eq2_save_qa.special_scout_reservations r where r.account_id=$1 and r.paid and r.ends_at_ms>$2 and not exists(select 1 from eq2_save_qa.special_scout_receipts s where s.completion_id=r.completion_id)",[p.accountId,nowMs])).rows[0];
  const otherCamp=(await sql.query<{n:string}>("select count(*)::text as n from eq2_save_qa.scout_external_custody where account_id=$1 and status='active' and lane in ('legacy','ordinary_camp') and ends_at_ms>$2",[p.accountId,nowMs])).rows[0];
  if(Number(capacity.n)+Number(otherCamp.n)>=access.camp_level)return fail('camp_full');
  const roster:Record<string,{level:number;bondLevel:number}>={};
  for(const cid of r.companionIds){
   if(!companionServerDefinition(cid))return fail('unknown_companion');
   const owned=(await sql.query<{blocked:boolean;level:number;bond_level:number}>('select blocked,level,bond_level from eq2_save_qa.special_scout_companions where account_id=$1 and companion_id=$2 for update',[p.accountId,cid])).rows[0];
   if(!owned)return fail('companion_not_owned');
   if(owned.blocked)return fail('companion_unavailable');
   await assertSaveSpecialScoutCompanionIdleQA(sql,p.accountId,cid);
   roster[cid]={level:owned.level,bondLevel:owned.bond_level};
  }
  const v=await readSaveTrainingSnapshot(sql,p);
  if(v.revision!==r.expectedRevision)return fail('stale_revision');
  await queueAccess(sql,p,false);await assertNoSaveAssembly(sql,p);
  if((await sql.query("select 1 from eq2_save_qa.jobs where character_id=$1 and terminal is null union all select 1 from eq2_save_qa.gather_runs where character_id=$1 and status='active'",[p.characterId])).rows.length)return fail('active_activity');
  if(v.gold<m.gold)return fail('insufficient_gold');
  const state=structuredClone(v.state);
  if(terms.healingHp<companionExpeditionProvisionPolicy(m.minutes/60).healingHpEquivalent)return fail('missing_stamina');
  for(const [itemId,quantity] of Object.entries(terms.quantities)){
   const inventory=state.inventory as {stacks?:unknown[]};
   if(!Array.isArray(inventory?.stacks))return fail('invalid_inventory');
   let available=0;
   for(const raw of inventory.stacks){
    const stack=raw as {itemId?:string;quantity?:number;instanceId?:string}|null;
    if(stack?.itemId===itemId&&stack.instanceId===undefined){
     if(!Number.isSafeInteger(stack.quantity)||stack.quantity!<1)return fail('invalid_inventory');
     available+=stack.quantity!;if(!Number.isSafeInteger(available))return fail('invalid_inventory');
    }
   }
   const fromInventory=Math.min(quantity,available);
   if(fromInventory)take(state,'inventory',itemId,fromInventory);
   if(quantity>fromInventory)take(state,'bank',itemId,quantity-fromInventory);
  }
  const teamBonus=scoutingTeamBreakdown({zoneId:m.zoneId},r.companionIds,{owned:roster}).total;
  const speed=1+.02*Math.min(10,Math.floor(access.exploration_level/10));
  const duration=Math.max(60000,Math.round(m.minutes*60000*(1-COMPANION_EXPEDITION_PEN_DURATION_REDUCTION[access.camp_level])/(speed*(1+teamBonus))));
  const endsAtMs=nowMs+duration;if(!Number.isSafeInteger(endsAtMs))return fail('invalid_time');
  const revision=await write(sql,p,v,state,v.gold-m.gold,v.smithingXp,v.tailoringXp,v.overallXp);
  await sql.query('insert into eq2_save_qa.special_scout_reservations values($1,$2,$3,$4,$5,$6,true,$7::jsonb,$8)',[r.completionId,p.accountId,p.characterId,m.id,m.landmark.id,endsAtMs,JSON.stringify(m.materials),'special-scout-v1']);
  for(const cid of r.companionIds)await sql.query('insert into eq2_save_qa.special_scout_companion_leases(account_id,companion_id,completion_id) values($1,$2,$3)',[p.accountId,cid,r.completionId]);
  const receipt:DispatchReceipt={completionId:r.completionId,missionId:m.id,companionIds:[...r.companionIds],...(r.food===undefined?{rationCount:r.rationCount}:{food:structuredClone(food)}),teamBonus,goldCost:m.gold,endsAtMs,revision};
  await sql.query('insert into eq2_save_qa.special_scout_dispatches(account_id,completion_id,fingerprint,receipt) values($1,$2,$3,$4::jsonb)',[p.accountId,r.completionId,fingerprint,JSON.stringify(receipt)]);
  return {replayed:false,...receipt};
 });
}
/** Reciprocal QA guard: callers must already hold the same account lock.
 * Production combat/trial/legacy expedition writers do not call it yet. */
export async function assertSaveSpecialScoutCompanionIdleQA(sql:import('./equipment-crafting-v2-starter-material-sql-adapter').StarterSqlTransaction,accountId:string,companionId:string){
 if((await sql.query("select 1 from eq2_save_qa.special_scout_companion_leases where account_id=$1 and companion_id=$2 union all select 1 from eq2_save_qa.scout_external_custody where account_id=$1 and status='active' and companion_ids ? $2",[accountId,companionId])).rows.length)return fail('companion_unavailable');
}
/** Internal disposable integration port for OTHER companion lanes.
 * Call only after a trusted lane owner authorizes its operation. This port
 * is not a combat, trial, expedition, or training reward writer.
 * Timer expiry frees camp capacity, not companion custody. */
type ExternalLane='legacy'|'ordinary_camp'|'training'|'trial'|'equipped';
type ExternalReservation={sourceId:string;lane:ExternalLane;companionIds:readonly string[];endsAtMs:number|null};
type ExternalRow={character_id:string;lane:ExternalLane;companion_ids:string[];ends_at_ms:string|null;status:'active'|'released'};
export async function reserveScoutExternalCustodyQA(db:StarterSqlDatabase,p:StarterPrincipal,r:ExternalReservation,nowMs:number){
 if(!id(p.accountId)||!id(p.characterId)||!id(r.sourceId)||!['legacy','ordinary_camp','training','trial','equipped'].includes(r.lane)||!Array.isArray(r.companionIds)||r.companionIds.length<1||r.companionIds.length>3||new Set(r.companionIds).size!==r.companionIds.length||!r.companionIds.every(id)||!Number.isSafeInteger(nowMs)||nowMs<0||(r.endsAtMs!==null&&(!Number.isSafeInteger(r.endsAtMs)||r.endsAtMs<0))||(['legacy','ordinary_camp','training'].includes(r.lane)&&r.endsAtMs===null))return fail('invalid_custody_request');
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=(await sql.query<ExternalRow>('select character_id,lane,companion_ids,ends_at_ms::text,status from eq2_save_qa.scout_external_custody where account_id=$1 and source_id=$2 for update',[p.accountId,r.sourceId])).rows[0];
  if(old){if(old.character_id!==p.characterId||old.lane!==r.lane||JSON.stringify(old.companion_ids)!==JSON.stringify(r.companionIds)||old.ends_at_ms!==(r.endsAtMs===null?null:String(r.endsAtMs)))return fail('custody_conflict');return {replayed:true,status:old.status};}
  if(r.endsAtMs!==null&&r.endsAtMs<=nowMs)return fail('invalid_custody_time');
  if(['legacy','ordinary_camp'].includes(r.lane)){
   const a=(await sql.query<{camp_level:number}>('select camp_level from eq2_save_qa.special_scout_access where account_id=$1 and character_id=$2 for update',[p.accountId,p.characterId])).rows[0];
   if(!a)return fail('camp_access_missing');
   const count=(await sql.query<{n:string}>("select ((select count(*) from eq2_save_qa.scout_external_custody where account_id=$1 and status='active' and lane in ('legacy','ordinary_camp') and ends_at_ms>$2)+(select count(*) from eq2_save_qa.special_scout_reservations s where s.account_id=$1 and s.paid and s.ends_at_ms>$2 and not exists(select 1 from eq2_save_qa.special_scout_receipts r where r.completion_id=s.completion_id)))::text as n",[p.accountId,nowMs])).rows[0];
   if(Number(count.n)>=a.camp_level)return fail('camp_full');
  }
  for(const cid of r.companionIds){
   if(!companionServerDefinition(cid))return fail('unknown_companion');
   const owned=(await sql.query<{blocked:boolean}>('select blocked from eq2_save_qa.special_scout_companions where account_id=$1 and companion_id=$2 for update',[p.accountId,cid])).rows[0];
   if(!owned)return fail('companion_not_owned');
   if(owned.blocked)return fail('companion_unavailable');
   await assertSaveSpecialScoutCompanionIdleQA(sql,p.accountId,cid);
  }
  await sql.query('insert into eq2_save_qa.scout_external_custody(account_id,source_id,character_id,lane,companion_ids,ends_at_ms,status) values($1,$2,$3,$4,$5::jsonb,$6,\'active\')',[p.accountId,r.sourceId,p.characterId,r.lane,JSON.stringify(r.companionIds),r.endsAtMs]);
  return {replayed:false,status:'active' as const};
 });
}
/** A lane's trusted terminal acknowledgement, not a reward or cancellation command. */
export async function releaseScoutExternalCustodyQA(db:StarterSqlDatabase,p:StarterPrincipal,sourceId:string,lane:ExternalLane){
 if(!id(p.accountId)||!id(p.characterId)||!id(sourceId))return fail('invalid_custody_request');
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=(await sql.query<ExternalRow>('select character_id,lane,status from eq2_save_qa.scout_external_custody where account_id=$1 and source_id=$2 for update',[p.accountId,sourceId])).rows[0];
  if(!old||old.character_id!==p.characterId||old.lane!==lane)return fail('custody_conflict');
  if(old.status==='released')return {replayed:true,status:'released' as const};
  await sql.query("update eq2_save_qa.scout_external_custody set status='released' where account_id=$1 and source_id=$2 and status='active'",[p.accountId,sourceId]);
  return {replayed:false,status:'released' as const};
 });
}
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
  // Actual paid-dispatch receipts must still own the exact frozen team.
  // Synthetic settlement-only fixtures do not have a dispatch receipt.
  const dispatched=(await sql.query<{receipt:DispatchReceipt}>('select receipt from eq2_save_qa.special_scout_dispatches where account_id=$1 and completion_id=$2 for update',[p.accountId,completionId])).rows[0];
  if(dispatched){
   const f=dispatched.receipt;
   const locked=(await sql.query<{companion_id:string}>('select companion_id from eq2_save_qa.special_scout_companion_leases where account_id=$1 and completion_id=$2 order by companion_id for update',[p.accountId,completionId])).rows.map(x=>x.companion_id);
   if(f.completionId!==completionId||f.missionId!==r.mission_id||String(f.endsAtMs)!==r.ends_at_ms||!Array.isArray(f.companionIds)||f.companionIds.length<1||f.companionIds.length>3||JSON.stringify([...f.companionIds].sort())!==JSON.stringify(locked))return fail('custody_drift');
  }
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
  await sql.query('delete from eq2_save_qa.special_scout_companion_leases where account_id=$1 and completion_id=$2',[p.accountId,completionId]);
  return {replayed:false,...stored.rows[0].receipt};
 });
}

/** Account-owned cosmetic title receipt, QA only. No stat effects, no live
 * profile/title registry mount; derives eligibility from committed SQL rows. */
type TitleReceipt={milestoneId:string;title:string;accountId:string;claimedByCharacterId:string;claimedAtMs:number;cosmeticOnly:true};
export async function claimSaveLandmarkTitleQA(db:StarterSqlDatabase,p:StarterPrincipal,milestoneId:string,nowMs:number){
 if(!id(p.accountId)||!id(p.characterId)||typeof milestoneId!=='string'||!/^scouting2:landmarks:(asterfall|sunscar|frostmarch|realm):v1$/.test(milestoneId)||!Number.isSafeInteger(nowMs)||nowMs<0)return fail('invalid_title_request');
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=(await sql.query<{receipt:TitleReceipt}>('select receipt from eq2_save_qa.special_scout_titles where account_id=$1 and milestone_id=$2 for update',[p.accountId,milestoneId])).rows;
  if(old.length===1)return {replayed:true,...old[0].receipt};
  if(old.length)return fail('duplicate_title');
  const facts=(await sql.query<{completion_id:string;character_id:string;mission_id:string;landmark_id:string;receipt:Receipt}>('select completion_id,character_id,mission_id,landmark_id,receipt from eq2_save_qa.special_scout_receipts where account_id=$1 order by completion_id',[p.accountId])).rows;
  const evidence:LandmarkEvidence[]=facts.map(f=>{
   const e=f.receipt.landmark;
   if(!e||e.accountId!==p.accountId||e.characterId!==f.character_id||e.completionId!==f.completion_id||e.missionId!==f.mission_id||e.landmarkId!==f.landmark_id||e.settled!==true||e.discovered!==true)return fail('invalid_landmark_evidence');
   return e;
  });
  const progress=specialScoutingMilestones(p.accountId,evidence);
  const m=[...progress.region,progress.realm].find(m=>m.id===milestoneId);
  if(!m||!m.eligible)return fail('title_not_earned');
  const receipt:TitleReceipt={milestoneId,title:m.title,accountId:p.accountId,claimedByCharacterId:p.characterId,claimedAtMs:nowMs,cosmeticOnly:true};
  const stored=await sql.query<{receipt:TitleReceipt}>('insert into eq2_save_qa.special_scout_titles(account_id,milestone_id,character_id,receipt) values($1,$2,$3,$4::jsonb) returning receipt',[p.accountId,milestoneId,p.characterId,JSON.stringify(receipt)]);
  if(stored.rows.length!==1)return fail('title_write');
  return {replayed:false,...stored.rows[0].receipt};
 });
}
