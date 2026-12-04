/** QA-only base Faith practice escrow, not a live replacement or 2.0 balance
 * change. Uses the existing authored tier costs and legacy XP curve, without
 * event/meal multipliers. New progression authority remains unmounted.
 */
import {createHash} from 'node:crypto';
import {FAITH_TIERS,HOLY_WATER_ID} from '../../../../apps/mobile/src/content/faith';
import {levelFromXp,totalXpAtLevel} from '../../../../apps/mobile/src/core/progression';
import {beginExternalActivityQA,closeExternalActivityQA} from './equipment-crafting-v2-external-activity-save-sql';
import {lockSaveTrainingOwner,readSaveTrainingSnapshot,take,credit,write} from './equipment-crafting-v2-training-save-sql';
import type {StarterSqlDatabase,StarterSqlTransaction} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
export const SAVE_FAITH_ACTIVITY_RELEASED=false as const;
const fail=(s:string):never=>{throw Error('eq2_save_faith_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const one=<T>(r:T[],s:string)=>r.length===1?r[0]:fail(s);
const obj=(x:unknown):Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:fail('invalid_save');
const scoped=(tx:StarterSqlTransaction):StarterSqlDatabase=>({transaction:fn=>fn(tx)});
const maxXp=totalXpAtLevel(100),cap=86400000;
type Job={accountId:string;characterId:string;activityId:string;tierId:string;count:number;water:number;xp:number;cycleMs:number;startedAt:number;sourceRevision:number;startRevision:number;faithXp:number;inventory:number;bank:number};
type Terminal={expectedRevision:number;revision:number;completed:number;xp:number;waterConsumed:number;inventoryRefund:number;bankRefund:number;stopped:true};
type Row={job:Job;receipt:Terminal|null};
function readFaith(state:Record<string,unknown>){
 const ch=obj(state.character),faith=obj(ch.faith);
 if(faith.practice!==undefined&&faith.practice!==null)return fail('legacy_reservation');
 if(!Array.isArray(state.skills))return fail('missing_skills');
 const matches=state.skills.map(obj).filter(x=>x.skillId==='faith');
 const skill=one(matches,'faith_skill_missing');
 if(!int(faith.xp)||faith.xp>maxXp||skill.xp!==faith.xp)return fail('xp_mirror_drift');
 return {ch,faith,xp:faith.xp,skills:state.skills.map(obj)};
}
function available(state:Record<string,unknown>,where:'inventory'|'bank'){
 const store=obj(state[where]);if(!Array.isArray(store.stacks)||!int(store.capacity)||store.stacks.length>store.capacity)return fail('invalid_storage');
 let n=0;
 for(const raw of store.stacks){const s=obj(raw);if(!id(s.itemId)||!int(s.quantity)||s.quantity<1)return fail('invalid_stack');if(s.itemId===HOLY_WATER_ID&&s.instanceId===undefined){n+=s.quantity;if(!int(n))return fail('overflow');}}
 return n;
}
async function load(tx:StarterSqlTransaction,p:StarterPrincipal,activityId:string){
 const row=(await tx.query<Row>('select job,receipt from eq2_save_qa.faith_activity_jobs where activity_id=$1 for update',[activityId])).rows[0];
 if(row&&(row.job.accountId!==p.accountId||row.job.characterId!==p.characterId||row.job.activityId!==activityId))return fail('owner_mismatch');
 return row;
}
export async function beginSavedFaithActivityQA(db:StarterSqlDatabase,p:StarterPrincipal,request:{activityId:string;tierId:string;count:number|'all';expectedRevision:number},now:number){
 if(!id(request.activityId)||!id(request.tierId)||!int(request.expectedRevision)||!int(now)||!(request.count==='all'||int(request.count)&&request.count>=1&&request.count<=1000))return fail('invalid_request');
 return db.transaction(async tx=>{
  await lockSaveTrainingOwner(tx,p);
  const old=await load(tx,p,request.activityId);
  if(old){if(old.job.tierId!==request.tierId||old.job.sourceRevision!==request.expectedRevision||request.count!== 'all'&&old.job.count!==request.count)return fail('start_collision');return {replayed:true,job:old.job,releaseEnabled:false as const};}
  const v=await readSaveTrainingSnapshot(tx,p);if(v.revision!==request.expectedRevision)return fail('stale_revision');
  const faith=readFaith(v.state),tier=FAITH_TIERS.find(t=>t.id===request.tierId);
  if(!tier||levelFromXp(faith.xp)<tier.level||faith.xp>=maxXp)return fail('tier_locked');
  const inv=available(v.state,'inventory'),bank=available(v.state,'bank');
  const affordable=Math.min(Math.ceil((maxXp-faith.xp)/tier.xp),Math.floor((inv+bank)/tier.water));
  const count=request.count==='all'?affordable:request.count;
  if(!int(count)||count<1||count>affordable)return fail('insufficient_water_or_mastery');
  const cost=count*tier.water;if(!int(cost))return fail('overflow');
  const inventory=Math.min(cost,inv),bankDebit=cost-inventory;
  const lease=await beginExternalActivityQA(scoped(tx),p,request.activityId,'faith',v.revision,now);
  const started=Number(lease.lease.start_revision);
  const state=structuredClone(v.state);take(state,'inventory',HOLY_WATER_ID,inventory);take(state,'bank',HOLY_WATER_ID,bankDebit);
  const startRevision=await write(tx,p,{...v,revision:started},state,v.gold,v.smithingXp,v.tailoringXp,v.overallXp);
  const job:Job={...p,activityId:request.activityId,tierId:tier.id,count,water:tier.water,xp:tier.xp,cycleMs:tier.seconds*1000,startedAt:now,sourceRevision:v.revision,startRevision,faithXp:faith.xp,inventory,bank:bankDebit};
  one((await tx.query('insert into eq2_save_qa.faith_activity_jobs(activity_id,job) values($1,$2::jsonb) returning activity_id',[job.activityId,JSON.stringify(job)])).rows,'reservation_write');
  return {replayed:false,job,releaseEnabled:false as const};
 });
}
/** Explicit stop: settle elapsed whole practices (24h cap), return unused
 * water to its original store, and close ownership on the same connection.
 */
export async function stopSavedFaithActivityQA(db:StarterSqlDatabase,p:StarterPrincipal,activityId:string,expectedRevision:number,now:number){
 if(!id(activityId)||!int(expectedRevision)||!int(now))return fail('invalid_request');
 return db.transaction(async tx=>{
  await lockSaveTrainingOwner(tx,p);
  const old=await load(tx,p,activityId);if(!old)return fail('missing_reservation');
  if(old.receipt){if(old.receipt.expectedRevision!==expectedRevision)return fail('receipt_collision');return {replayed:true,receipt:old.receipt,releaseEnabled:false as const};}
  const j=old.job,tier=FAITH_TIERS.find(t=>t.id===j.tierId);
  if(!tier||j.water!==tier.water||j.xp!==tier.xp||j.cycleMs!==tier.seconds*1000||!int(j.count)||j.count<1||!int(j.startedAt)||now<j.startedAt||!int(j.inventory)||!int(j.bank)||j.inventory+j.bank!==j.count*j.water||!int(j.faithXp)||j.faithXp>=maxXp||expectedRevision!==j.startRevision)return fail('invalid_terms');
  const completed=Math.min(j.count,Math.floor(Math.min(now-j.startedAt,cap)/j.cycleMs),Math.ceil((maxXp-j.faithXp)/j.xp));
  const waterConsumed=completed*j.water,xp=Math.min(maxXp-j.faithXp,completed*j.xp);
  const inventoryRefund=Math.max(0,j.inventory-waterConsumed),bankRefund=j.bank-Math.max(0,waterConsumed-j.inventory);
  const completionId='faith-'+createHash('sha256').update(activityId).digest('hex');
  one((await tx.query("insert into eq2_save_qa.external_activity_completions(completion_id,activity_id,account_id,character_id,lane,completed_at_ms,outcome) values($1,$2,$3,$4,'faith',$5,$6) returning completion_id",[completionId,activityId,p.accountId,p.characterId,now,completed===j.count?'completed':'cancelled'])).rows,'completion_write');
  const closed=await closeExternalActivityQA(scoped(tx),p,activityId,completionId,expectedRevision,now);
  const v=await readSaveTrainingSnapshot(tx,p);if(v.revision!==Number(closed.lease.close_revision))return fail('stale_revision');
  const faith=readFaith(v.state);if(faith.xp!==j.faithXp)return fail('xp_mirror_drift');
  const state=structuredClone(v.state);credit(state,'inventory',HOLY_WATER_ID,inventoryRefund);credit(state,'bank',HOLY_WATER_ID,bankRefund);
  state.character={...faith.ch,faith:{...faith.faith,xp:faith.xp+xp}};
  state.skills=faith.skills.map(s=>s.skillId==='faith'?{...s,xp:faith.xp+xp}:s);
  const revision=await write(tx,p,v,state,v.gold,v.smithingXp,v.tailoringXp,v.overallXp);
  const receipt:Terminal={expectedRevision,revision,completed,xp,waterConsumed,inventoryRefund,bankRefund,stopped:true};
  one((await tx.query('update eq2_save_qa.faith_activity_jobs set receipt=$2::jsonb where activity_id=$1 and receipt is null returning activity_id',[activityId,JSON.stringify(receipt)])).rows,'receipt_write');
  return {replayed:false,receipt,releaseEnabled:false as const};
 });
}
