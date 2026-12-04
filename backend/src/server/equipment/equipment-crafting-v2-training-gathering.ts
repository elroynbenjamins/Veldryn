/** Disposable base gathering pilot, compatible with the balanced/no-bonus
 * yield stream of the isolated gathering reference fixtures. No production
 * travel, item grant, rare loot, gathering XP or equipment modifier authority.
 */
import {createHmac,createHash} from 'node:crypto';
import {TRAINING_RARE_POLICY,freezeTrainingRareTerms,type TrainingRareTerms} from './equipment-crafting-v2-training-rare';
import {professionLevelFromXpV2} from '../progression/v2/character-progression';
import {requireCoreTrainingEntry} from '../progression/v2/core-profession-entry-review';
import {resolveFrostmarchSourceIdentity} from './equipment-crafting-v2-training-catalogue';
import {resolveTrainingToolBonuses,gatheringActionXp,TRAINING_PROGRESSION_POLICY,type TrainingToolCopy,type TrainingGatherBonus} from './equipment-crafting-v2-training-progression';
import {lockOwner} from './equipment-crafting-v2-training-sql';
import type {StarterSqlDatabase} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
export const TRAINING_GATHERING_RELEASED=false as const;
const source=(nodeId:string,draftItemId:string,skill:'herbalism'|'mining'|'woodcutting',level:number,seconds:number,zoneId:string,areaId:string|null)=>Object.freeze({
 nodeId,draftItemId,itemId:resolveFrostmarchSourceIdentity(nodeId,skill,draftItemId)??draftItemId,skill,level,seconds,zoneId,areaId,
});
// Regional hook IDs are the exact authored source identities, not new live nodes.
// These additional cycles are provisional QA terms; regional access remains explicit.
export const REGIONAL_GATHER_SOURCES=Object.freeze([
 source('SUNRES_002','AMBERGLASS','mining',36,120,'SUNSCAR','ZONE_009'),
 source('SUNRES_003','SAFFRON_REED','herbalism',32,85,'SUNSCAR','ZONE_008'),
 source('SUNRES_004','MIRAGE_BLOOM','herbalism',36,110,'SUNSCAR','ZONE_008'),
 source('SUNRES_006','CHARBARK','woodcutting',33,90,'SUNSCAR','ZONE_007'),
]);
export const TRAINING_GATHER_SOURCES=Object.freeze([
 source('EQ2_GATHER_NODE_MOSS_FIBER','MOSS_FIBER','herbalism',requireCoreTrainingEntry('herbalism',1,'EQ2_GATHER_NODE_MOSS_FIBER'),40,'GREENFIELDS',null),
 source('EQ2_THORN_FIBRE_PATCH','EQ2_THORN_FIBRE','herbalism',requireCoreTrainingEntry('herbalism',2,'EQ2_THORN_FIBRE_PATCH'),60,'IRONWOOD',null),
 source('EQ2_DUNE_FIBRE_PATCH','EQ2_DUNE_FIBRE','herbalism',requireCoreTrainingEntry('herbalism',3,'EQ2_DUNE_FIBRE_PATCH'),85,'SUNSCAR','ZONE_006'),
 source('EQ2_SOUL_FIBRE_PATCH','EQ2_SOUL_FIBRE','herbalism',requireCoreTrainingEntry('herbalism',4,'EQ2_SOUL_FIBRE_PATCH'),110,'SUNSCAR','ZONE_007'),
 source('EQ2_T5_FROSTFLAX_PATCH','EQ2_T5_FROSTFLAX','herbalism',requireCoreTrainingEntry('herbalism',5,'EQ2_T5_FROSTFLAX_PATCH'),135,'FROSTMARCH','ZONE_011'),
 source('EQ2_GATHER_NODE_GATHER_FROST_SALT','EQ2_GATHER_FROST_SALT','mining',46,145,'FROSTMARCH','ZONE_011'),
 source('SUNSTONE_OUTCROP','SUNSTONE_ORE','mining',requireCoreTrainingEntry('mining',3,'SUNSTONE_OUTCROP'),72,'SUNSCAR','ZONE_006'),
 source('EQ2_GLASSBOUND_DUST_SEAM','EQ2_GLASSBOUND_DUST','mining',34,120,'SUNSCAR','ZONE_007'),
 source('GREENFIELDS_COPPER_OUTCROP','COPPER_ORE','mining',1,15,'GREENFIELDS',null),
 source('ASTER_IRON_VEIN','ASTER_IRON_ORE','mining',8,24,'OLD_MINES',null),
 source('FROSTIRON_VEIN','FROSTIRON','mining',46,93,'FROSTMARCH','ZONE_011'),
 source('GREENWOOD_TREE','GREENWOOD_LOG','woodcutting',1,14,'GREENFIELDS',null),
 source('IRONWOOD_TREE','IRONWOOD_LOG','woodcutting',7,24,'IRONWOOD',null),
 source('DUNEWOOD_TREE','DUNEWOOD','woodcutting',26,69,'SUNSCAR','ZONE_006'),
 source('WHITEPINE_TREE','WHITEPINE_LOG','woodcutting',46,90,'FROSTMARCH','ZONE_011'),
 source('SUNSCALE_BLOOM','SUNSCALE','herbalism',26,80,'SUNSCAR','ZONE_006'),
 source('WINTERMINT_PATCH','WINTERMINT','herbalism',48,130,'FROSTMARCH','ZONE_011'),
 ...REGIONAL_GATHER_SOURCES,
]);
type Source=typeof TRAINING_GATHER_SOURCES[number];
export type TrainingGatherRun=StarterPrincipal&{rareTerms?:TrainingRareTerms;legacyToolEffects?:ReturnType<typeof import('./equipment-crafting-v2-training-legacy-tools').previewLegacyTrainingToolEffects>;activityId:string;source:Source;startedAtMs:number;lastClaimAtMs:number;ordinal:number;revision:number;remainderMs:number;keyDigest:string;progressionPolicy:typeof TRAINING_PROGRESSION_POLICY;bonuses:TrainingGatherBonus;cycleMs:number;professionXpPerAction:number;overallXpPerAction:number};
type Stored={run:TrainingGatherRun;status:'active'|'stopped'};
export type TrainingGatherResult={rare?:{itemId:string;quantity:number};itemId:string;quantity:number;actions:number;professionXp:number;overallXp:number;next:TrainingGatherRun;stopped:boolean;discardedMs:number};
const fail=(s:string):never=>{throw Error('eq2_training_gather_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(s);
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
export const trainingGatherKeyDigest=(secret:string)=>{if(typeof secret!=='string'||secret.length<16||secret.length>256)fail('invalid_service_key');return createHash('sha256').update(secret).digest('hex');};
const cap=24*60*60*1000;
/** Shared frozen base gathering calculation. No state or reward writes. */
export function calculateTrainingGatherReceipt(r:TrainingGatherRun,stop:boolean,now:number,serviceKey:string):TrainingGatherResult{
 if(!int(now)||now<r.lastClaimAtMs||typeof stop!=='boolean'||r.keyDigest!==trainingGatherKeyDigest(serviceKey))return fail('invalid_snapshot_claim');
 // Old QA runs lack frozen XP policy; finish them in the old adapter, never reprice.
 if(r.progressionPolicy!==TRAINING_PROGRESSION_POLICY||!int(r.cycleMs)||r.cycleMs<1)return fail('unsupported_snapshot');
 const elapsed=now-r.lastClaimAtMs,eligible=Math.min(cap,elapsed),cycleMs=r.cycleMs;
 const progress=r.remainderMs+eligible,actions=Math.floor(progress/cycleMs);
 if(!int(r.ordinal+actions)||!int(r.revision+1))fail('counter_overflow');
 const rare=r.rareTerms;
 if(rare){const expected=freezeTrainingRareTerms(r.source,rare.toolRareBps);if(rare.policy!==TRAINING_RARE_POLICY||rare.nodeId!==expected.nodeId||rare.itemId!==expected.itemId||rare.chanceBps!==expected.chanceBps)return fail('invalid_rare_terms');}
 let quantity=0,rareQuantity=0;
 for(let i=0;i<actions;i++){
  const key=JSON.stringify([r.accountId,r.characterId,r.activityId,r.source.nodeId,r.startedAtMs,r.ordinal+i,'yield']);
  quantity+=1+Math.floor(createHmac('sha256',serviceKey).update(key).digest().readUInt32BE(0)/4294967296*2);
  if(rare){const rareKey=JSON.stringify([r.accountId,r.characterId,r.activityId,r.source.nodeId,r.startedAtMs,r.ordinal+i,'rare']);if(createHmac('sha256',serviceKey).update(rareKey).digest().readUInt32BE(0)/4294967296<rare.chanceBps/10000)rareQuantity++;}
 }
 const next:TrainingGatherRun={...r,lastClaimAtMs:now,ordinal:r.ordinal+actions,revision:r.revision+1,remainderMs:stop?0:progress%cycleMs};
 const professionXp=actions*r.professionXpPerAction,overallXp=actions*r.overallXpPerAction;
 if(!int(professionXp)||!int(overallXp))return fail('xp_overflow');
 return {...(rare?{rare:{itemId:rare.itemId,quantity:rareQuantity}}:{}),itemId:r.source.itemId,quantity,actions,professionXp,overallXp,next,stopped:stop,discardedMs:elapsed-eligible};
}
export async function beginTrainingGather(db:StarterSqlDatabase,p:StarterPrincipal,activityId:string,nodeId:string,now:number,serviceKey:string){
 if(!id(activityId)||!id(nodeId))fail('invalid_request');
 const keyDigest=trainingGatherKeyDigest(serviceKey);
 return db.transaction(async sql=>{
  await lockOwner(sql,p,now);
  const old=(await sql.query<Stored>('select run,status from eq2_starter_qa.training_gather_runs where account_id=$1 and activity_id=$2 for update',[p.accountId,activityId])).rows[0];
  if(old){if(old.run.characterId!==p.characterId||old.run.source.nodeId!==nodeId||old.run.keyDigest!==keyDigest)fail('activity_collision');return {replayed:true,...old};}
  const source=TRAINING_GATHER_SOURCES.find(s=>s.nodeId===nodeId);if(!source)return fail('unknown_node');
  const access=(await sql.query<{herbalism_xp:string;mining_xp:string;woodcutting_xp:string}>('select w.herbalism_xp::text,w.mining_xp::text,w.woodcutting_xp::text from eq2_starter_qa.training_wallets w join eq2_starter_qa.training_gather_access a on a.character_id=w.character_id where w.character_id=$1 and a.node_id=$2 and a.safe_route_verified=true',[p.characterId,nodeId])).rows[0];
  if(!access)return fail('route_unavailable');
  const xp=Number(source.skill==='herbalism'?access.herbalism_xp:source.skill==='mining'?access.mining_xp:access.woodcutting_xp);
  if(!int(xp)||professionLevelFromXpV2(xp)<source.level)fail('profession_level');
  if((await sql.query("select 1 from eq2_starter_qa.training_jobs where character_id=$1 and status='reserved'",[p.characterId])).rows.length)fail('active_processing');
  if((await sql.query("select 1 from eq2_starter_qa.training_gather_runs where character_id=$1 and status='active'",[p.characterId])).rows.length)fail('active_gathering');
  const copies=(await sql.query<{copy:TrainingToolCopy}>('select copy from eq2_starter_qa.training_tool_copies where character_id=$1 and skill=$2 order by copy_id for update',[p.characterId,source.skill])).rows.map(r=>r.copy);
  const bonuses=resolveTrainingToolBonuses(source.skill,professionLevelFromXpV2(xp),copies);
  const reward=gatheringActionXp(source.skill,source.seconds,bonuses);
  const run:TrainingGatherRun={accountId:p.accountId,characterId:p.characterId,activityId,source,startedAtMs:now,lastClaimAtMs:now,ordinal:0,revision:0,remainderMs:0,keyDigest,
   progressionPolicy:TRAINING_PROGRESSION_POLICY,bonuses,cycleMs:Math.round(source.seconds*1000*10000/(10000+bonuses.speedBps)),professionXpPerAction:reward.professionXp,overallXpPerAction:reward.overallXp};
  await sql.query("insert into eq2_starter_qa.training_gather_runs(account_id,character_id,activity_id,run,status) values($1,$2,$3,$4::jsonb,'active')",[p.accountId,p.characterId,activityId,JSON.stringify(run)]);
  return {replayed:false,status:'active' as const,run};
 });
}
export async function claimTrainingGather(db:StarterSqlDatabase,p:StarterPrincipal,activityId:string,expectedRevision:number,stop:boolean,now:number,serviceKey:string){
 if(!id(activityId)||!int(expectedRevision)||typeof stop!=='boolean')fail('invalid_request');
 const keyDigest=trainingGatherKeyDigest(serviceKey);
 return db.transaction(async sql=>{
  await lockOwner(sql,p,now);
  const stored=(await sql.query<Stored>('select run,status from eq2_starter_qa.training_gather_runs where account_id=$1 and activity_id=$2 for update',[p.accountId,activityId])).rows[0];
  if(!stored||stored.run.characterId!==p.characterId||stored.run.keyDigest!==keyDigest)return fail('unverified_activity');
  const previous=(await sql.query<{receipt:TrainingGatherResult}>('select receipt from eq2_starter_qa.training_gather_receipts where account_id=$1 and activity_id=$2 and revision=$3',[p.accountId,activityId,expectedRevision])).rows[0];
  if(previous){if(previous.receipt.stopped!==stop)fail('revision_collision');return {replayed:true,receipt:previous.receipt};}
  const r=stored.run;
  if(stored.status!=='active'||r.revision!==expectedRevision||now<r.lastClaimAtMs)fail('stale_revision');
  const receipt=calculateTrainingGatherReceipt(r,stop,now,serviceKey);
  const {quantity,actions,professionXp,overallXp,next}=receipt;
  if(quantity){
   const credit=await sql.query('insert into eq2_starter_qa.balances(character_id,material_id,quantity) values($1,$2,$3::bigint) on conflict(character_id,material_id) do update set quantity=eq2_starter_qa.balances.quantity+excluded.quantity where eq2_starter_qa.balances.quantity<=9007199254740991-excluded.quantity returning material_id',[p.characterId,r.source.itemId,quantity]);
   if(credit.rows.length!==1)fail('output_overflow');
  }
  if(actions){
   const column=r.source.skill==='herbalism'?'herbalism_xp':r.source.skill==='mining'?'mining_xp':'woodcutting_xp';
   const xp=await sql.query('update eq2_starter_qa.training_wallets set '+column+'='+column+'+$2::bigint,overall_xp=overall_xp+$3::bigint where character_id=$1 and '+column+'<=9007199254740991-$2::bigint and overall_xp<=9007199254740991-$3::bigint returning character_id',[p.characterId,professionXp,overallXp]);
   if(xp.rows.length!==1)fail('xp_overflow');
  }
  await sql.query('insert into eq2_starter_qa.training_gather_receipts(account_id,activity_id,revision,receipt) values($1,$2,$3,$4::jsonb)',[p.accountId,activityId,expectedRevision,JSON.stringify(receipt)]);
  await sql.query('update eq2_starter_qa.training_gather_runs set run=$3::jsonb,status=$4 where account_id=$1 and activity_id=$2',[p.accountId,activityId,JSON.stringify(next),stop?'stopped':'active']);
  return {replayed:false,receipt};
 });
}
