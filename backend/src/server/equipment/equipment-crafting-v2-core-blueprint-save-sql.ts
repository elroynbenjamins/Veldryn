/** Disabled account-wide blueprint lifecycle. No live source writer, drop
 * RNG, trade endpoint, account inventory mount, or production unlock.
 * A committed source proof must be persisted by an authorized upstream
 * service; the disposable fixture simulates that boundary only.
 */
import {createHash,createHmac} from 'node:crypto';
import {coreDigest,CORE_ASSEMBLY_VERSION,type CoreCatalogue} from './equipment-crafting-v2-core-catalogue';
import {SCOUTING_ELITES} from '../exploration/scouting-elite-review';
import {EXPLORATION_ROUTES} from '../../../../apps/mobile/src/content/exploration';
import {FROSTMARCH_SCOUT_ADDITIONS_V2} from '../../../../apps/mobile/src/content/scouting-ui-reference-v2';
import {lockSaveTrainingOwner} from './equipment-crafting-v2-training-save-sql';
import type {StarterSqlDatabase,StarterSqlTransaction} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
export const SAVE_BLUEPRINTS_RELEASED=false as const;
export const SAVE_BLUEPRINT_SOURCE_KINDS=Object.freeze(['dungeon_chest','world_boss_chest','exploration','gathering','exploration_elite'] as const);
type Source={source_id:string;account_id:string;character_id:string;source_kind:string;source_target:string;recipe_id:string;blueprint_id:string;catalogue_digest:string;committed:boolean;awarded:boolean};
type Copy={copy_id:string;source_id:string;account_id:string;blueprint_id:string;learned_by_character_id:string|null;learn_request_id:string|null};
const fail=(s:string):never=>{throw Error('eq2_save_blueprint_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(s);
const valid=(p:StarterPrincipal,x:string)=>{if(!id(p.accountId)||!id(p.characterId)||!id(x))fail('invalid_request');};
const one=<T>(rows:T[],reason:string):T=>rows.length===1?rows[0]:fail(reason);
const fields='copy_id,source_id,account_id,blueprint_id,learned_by_character_id,learn_request_id';
const view=(c:Copy)=>({copyId:c.copy_id,blueprintId:c.blueprint_id,accountId:c.account_id,learned:c.learn_request_id!==null,mayTrade:false as const,tradeCandidate:c.learn_request_id===null});
export async function acquireSaveBlueprintQA(db:StarterSqlDatabase,catalogue:CoreCatalogue,p:StarterPrincipal,sourceId:string){
 valid(p,sourceId);
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  return acquireLockedBlueprintQA(sql,catalogue,p,sourceId);
 });
}
/** Internal helper: caller holds account and character locks. */
async function acquireLockedBlueprintQA(sql:StarterSqlTransaction,catalogue:CoreCatalogue,p:StarterPrincipal,sourceId:string){
  const proof=one((await sql.query<Source>('select * from eq2_save_qa.blueprint_source_proofs where source_id=$1 for update',[sourceId])).rows,'missing_source');
  if(proof.account_id!==p.accountId||proof.character_id!==p.characterId||!proof.committed||!proof.awarded||!id(proof.source_target)||!SAVE_BLUEPRINT_SOURCE_KINDS.some(k=>k===proof.source_kind))return fail('invalid_source');
  const contract=catalogue.lookup(proof.recipe_id);
  if(!contract||contract.version!==CORE_ASSEMBLY_VERSION||contract.catalogueDigest!==proof.catalogue_digest||!contract.terms.blueprintRequired||contract.terms.blueprintId!==proof.blueprint_id)return fail('catalogue_mismatch');
  const copyId='bp-'+coreDigest([proof.source_id,proof.account_id,proof.blueprint_id]);
  const prior=(await sql.query<Copy>('select '+fields+' from eq2_save_qa.blueprint_copies where source_id=$1 for update',[sourceId])).rows;
  if(prior.length){
   const c=one(prior,'duplicate_source');
   if(c.copy_id!==copyId||c.account_id!==p.accountId||c.blueprint_id!==proof.blueprint_id)return fail('source_collision');
   return {replayed:true,copy:view(c)};
  }
  const c=one((await sql.query<Copy>('insert into eq2_save_qa.blueprint_copies(copy_id,source_id,account_id,blueprint_id) values($1,$2,$3,$4) returning '+fields,[copyId,sourceId,p.accountId,proof.blueprint_id])).rows,'copy_write');
  return {replayed:false,copy:view(c)};
}
/** Candidate blueprint source ceilings, independent of discovery chance.
 * Only Frostmarch currently has registered rare blueprint recipes (T5).
 * Earlier regional drafts must not masquerade as registered rewards.
 * Canonical source IDs only; Ashlands remains outside launch scope.
 */
function scoutBlueprintSourceCeiling(kind:'exploration'|'exploration_elite',target:string){
 if(kind==='exploration_elite'){
  const e=SCOUTING_ELITES.find(e=>e.id===target);
  return e?.region==='FROSTMARCH'?5:e?.region==='SUNSCAR'?4:e?.region==='ASTERFALL'?2:undefined;
 }
 if(!target.startsWith('scout2:'))return undefined;
 const routeId=target.slice('scout2:'.length);
 const route=EXPLORATION_ROUTES.find(r=>r.id===routeId);
 // The canonical route catalogue uses chapter IDs, not continent IDs.
 // Keep the historical Frostmarch aliases for frozen review proof replay only.
 if(FROSTMARCH_SCOUT_ADDITIONS_V2.some(r=>r.id===routeId)||route&&['FROSTMARCH','THAWGATE','WHITEPINE_REACH','SHIVERLAKE','WYRMSPINE'].includes(route.zoneId))return 5;
 if(route&&['SUNSCAR','SAFFRON_GATE','SCORCHWIND_FLATS','MIRAGE_BASIN','TYRANTS_CROWN'].includes(route.zoneId))return 4;
 if(route&&['GREENFIELDS','SILVERBROOK','IRONWOOD','OLD_MINES','KINGS_ROAD'].includes(route.zoneId))return 2;
 return undefined;
}
/** Read an immutable completed Scouting or discovered-elite award decision.
 * The upstream writer is deliberately fixture-only. Never accept recipe,
 * odds, reward, source target or completion status from a claim body.
 * One source decision maps to one globally unique proof and physical copy.
 * The account lock covers both proof and copy creation in one transaction. */
export async function acquireScoutingBlueprintQA(db:StarterSqlDatabase,catalogue:CoreCatalogue,p:StarterPrincipal,completionId:string){
 valid(p,completionId);
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  return acquireLockedScoutingBlueprintQA(sql,catalogue,p,completionId);
 });
}
async function acquireLockedScoutingBlueprintQA(sql:StarterSqlTransaction,catalogue:CoreCatalogue,p:StarterPrincipal,completionId:string){
  type Completion={completion_id:string;account_id:string;character_id:string;source_kind:'exploration'|'exploration_elite';source_target:string;status:string;recipe_id:string|null;catalogue_digest:string};
  const r=one((await sql.query<Completion>('select * from eq2_save_qa.scouting_blueprint_completions where completion_id=$1 for update',[completionId])).rows,'missing_scouting_completion');
  if(r.account_id!==p.accountId||r.character_id!==p.characterId||r.status!=='settled'||!id(r.source_target)||!['exploration','exploration_elite'].includes(r.source_kind))return fail('invalid_scouting_completion');
  const ceiling=scoutBlueprintSourceCeiling(r.source_kind,r.source_target);
  if(ceiling===undefined)return fail(r.source_kind==='exploration_elite'?'unknown_scouting_elite':'unknown_scouting_route');
  // A settled no-award outcome cannot be rerolled by retrying.
  if(r.recipe_id===null)return {awarded:false as const,copy:null};
  const contract=catalogue.lookup(r.recipe_id);
  if(!contract||contract.catalogueDigest!==r.catalogue_digest||!contract.terms.blueprintRequired||!contract.terms.blueprintId)return fail('catalogue_mismatch');
  if(contract.terms.tier>ceiling)return fail('source_tier_mismatch');
  const sourceId='scout-bp-'+coreDigest([r.source_kind,r.completion_id]);
  const proof=[sourceId,p.accountId,p.characterId,r.source_kind,r.source_target,r.recipe_id,contract.terms.blueprintId,r.catalogue_digest,true,true];
  await sql.query('insert into eq2_save_qa.blueprint_source_proofs(source_id,account_id,character_id,source_kind,source_target,recipe_id,blueprint_id,catalogue_digest,committed,awarded) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict(source_id) do nothing',proof);
  const stored=one((await sql.query<Source>('select * from eq2_save_qa.blueprint_source_proofs where source_id=$1 for update',[sourceId])).rows,'missing_source');
  if(JSON.stringify([stored.source_id,stored.account_id,stored.character_id,stored.source_kind,stored.source_target,stored.recipe_id,stored.blueprint_id,stored.catalogue_digest,stored.committed,stored.awarded])!==JSON.stringify(proof))return fail('source_collision');
  return {awarded:true as const,...await acquireLockedBlueprintQA(sql,catalogue,p,sourceId)};
}
/** Only the first copy is consumed. Additional copies remain unlearned,
 * with future trading eligibility metadata but no live trading permission.
 * The account lock serializes learning across every character.
 */
export async function learnSaveBlueprintQA(db:StarterSqlDatabase,p:StarterPrincipal,copyId:string,requestId:string){
 valid(p,copyId);valid(p,requestId);
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=(await sql.query<Copy>('select '+fields+' from eq2_save_qa.blueprint_copies where account_id=$1 and learn_request_id=$2 for update',[p.accountId,requestId])).rows[0];
  if(old){if(old.copy_id!==copyId||old.learned_by_character_id!==p.characterId)return fail('request_collision');return {replayed:true,copy:view(old)};}
  const c=one((await sql.query<Copy>('select '+fields+' from eq2_save_qa.blueprint_copies where copy_id=$1 and account_id=$2 for update',[copyId,p.accountId])).rows,'copy_not_owned');
  if(c.learn_request_id!==null)return fail('copy_consumed');
  const previous=await sql.query('select 1 from eq2_save_qa.assembly_blueprints where account_id=$1 and blueprint_id=$2 for update',[p.accountId,c.blueprint_id]);
  if(previous.rows.length)return fail('already_learned');
  const learned=one((await sql.query<Copy>('update eq2_save_qa.blueprint_copies set learned_by_character_id=$3,learn_request_id=$4 where copy_id=$1 and account_id=$2 and learn_request_id is null returning '+fields,[copyId,p.accountId,p.characterId,requestId])).rows,'learn_conflict');
  one((await sql.query('insert into eq2_save_qa.assembly_blueprints(account_id,blueprint_id,source_receipt_id,learned_copy_id) values($1,$2,$3,$4) returning blueprint_id',[p.accountId,c.blueprint_id,c.source_id,copyId])).rows,'knowledge_write');
  return {replayed:false,copy:view(learned)};
 });
}
/** Same transaction as reservation: naked knowledge rows cannot authorize
 * craft. A consumed copy and exact committed source must agree.
 */
export async function hasLearnedSaveBlueprintQA(sql:StarterSqlTransaction,accountId:string,blueprintId:string){
 const r=await sql.query(`select b.blueprint_id from eq2_save_qa.assembly_blueprints b
  join eq2_save_qa.blueprint_copies c on c.copy_id=b.learned_copy_id and c.account_id=b.account_id and c.blueprint_id=b.blueprint_id and c.source_id=b.source_receipt_id
  join eq2_save_qa.blueprint_source_proofs s on s.source_id=c.source_id and s.account_id=c.account_id and s.blueprint_id=c.blueprint_id
  where b.account_id=$1 and b.blueprint_id=$2 and b.revoked=false and c.learn_request_id is not null and s.committed=true and s.awarded=true for update of b,c,s`,[accountId,blueprintId]);
 return r.rows.length===1;
}

/** T5 subset of the authored unified pool (tools/review-eq2-unified-blueprints.mjs).
 * Keep all planned entry weights even while individual recipes are unregistered.
 * An unavailable entry produces no drop, not a reroll or an inflated master rate.
 * Other tiers currently have no registered blueprint recipes. QA only. */
export const SCOUT_BLUEPRINT_ROLL_POLICY='eq2-scouting-blueprint-t5-v1' as const;
export const SCOUT_BLUEPRINT_OVERLAY_ROLL_POLICY='eq2-scouting-blueprint-t5-v2' as const;
type ScoutKind='exploration'|'exploration_elite';
type Entry={id:string;weight:number;registered:boolean};
const master=(id:string):Entry=>({id:'EQ2_BP_RARE_T5_'+id,weight:1,registered:true});
const individual=(id:string):Entry=>({id:'EQ2_BP_RARE_T5_'+id,weight:3,registered:false});
const pools:Readonly<Record<ScoutKind,{chancePpm:number;entries:readonly Entry[]}>>={
 exploration:{chancePpm:8000,entries:[master('SHARDRUNNER'),master('DAWNSPIRE'),individual('WEAPON_DREADGUARD'),individual('WEAPON_HEXWEAVER'),individual('WEAPON_STONECALLER'),individual('RIMEHUNTER_PENDANT')]},
 exploration_elite:{chancePpm:2500,entries:[master('BLOODSTEEL'),individual('WEAPON_IRONWARDEN'),individual('WEAPON_DREADGUARD'),individual('WEAPON_RAVAGER'),individual('WEAPON_KNIFE_DANCER')]},
};
/** Read-only snapshot for cross-check against the generated authoring artifact. */
export function scoutingBlueprintPoolReviewQA(){return structuredClone(pools);}
type RollProof={completion_id:string;account_id:string;character_id:string;source_kind:ScoutKind;source_target:string;committed:boolean;eligible:boolean;policy:string;catalogue_digest:string;key_digest:string};
export const scoutBlueprintKeyDigestQA=(key:string)=>createHash('sha256').update(key).digest('hex');
/** Internal deterministic roll from frozen completion evidence, not a client API.
 * eligible means a committed rewarded survey or an authorized elite victory,
 * not simply that the player is present in the region. */
export function decideScoutingBlueprintRollQA(catalogue:CoreCatalogue,r:RollProof,serverKey:string){
 if(!id(r.completion_id)||!id(r.account_id)||!id(r.character_id)||!id(r.source_target)||r.committed!==true||typeof r.eligible!=='boolean'||![SCOUT_BLUEPRINT_ROLL_POLICY,SCOUT_BLUEPRINT_OVERLAY_ROLL_POLICY].some(v=>v===r.policy)||!['exploration','exploration_elite'].includes(r.source_kind)||typeof serverKey!=='string'||serverKey.length<32||r.key_digest!==scoutBlueprintKeyDigestQA(serverKey))return fail('invalid_roll_proof');
 const ceiling=scoutBlueprintSourceCeiling(r.source_kind,r.source_target);
 if(ceiling===undefined)return fail('unknown_roll_source');
 const pool=pools[r.source_kind],overlay=r.policy===SCOUT_BLUEPRINT_OVERLAY_ROLL_POLICY;
 if(overlay&&(catalogue.count!==481||catalogue.rareOverlayDigest!==r.catalogue_digest||!catalogue.baseRecipeDigest))return fail('catalogue_mismatch');
 // V1 freezes the original master-only availability; V2 requires the full
 // disabled T5 overlay and never reinterprets V1 proofs.
 const contracts=new Map<string,NonNullable<ReturnType<CoreCatalogue['lookup']>>>();
 for(const e of pool.entries.filter(e=>e.registered||overlay)){
  const c=catalogue.lookupBlueprint?.(e.id);
  const expectedDigest=overlay&&e.registered?catalogue.baseRecipeDigest:r.catalogue_digest;
  if(!c||c.version!==CORE_ASSEMBLY_VERSION||c.catalogueDigest!==expectedDigest||c.terms.tier!==5||!c.terms.blueprintRequired||c.terms.blueprintId!==e.id)return fail('catalogue_mismatch');
  contracts.set(e.id,c);
 }
 if(!r.eligible||ceiling!==5)return null;
 const draw=createHmac('sha256',serverKey).update(JSON.stringify([r.policy,r.account_id,r.character_id,r.completion_id,r.source_kind,r.source_target,r.catalogue_digest])).digest();
 if(draw.readUInt32BE(0)>=Math.floor(pool.chancePpm*0x100000000/1000000))return null;
 let ticket=Math.floor(draw.readUInt32BE(4)/0x100000000*pool.entries.reduce((n,e)=>n+e.weight,0));
 for(const e of pool.entries){
  if(ticket<e.weight)return contracts.get(e.id)?.terms.recipeId??null;
  ticket-=e.weight;
 }
 return fail('invalid_pool');
}
/** Fixture proof -> immutable completion -> physical blueprint copy.
 * All writes and the existing copy grant share the account lock/transaction.
 * No real survey/elite victory writer is connected; never enable as a client RPC. */
export async function settleScoutingBlueprintRollQA(db:StarterSqlDatabase,catalogue:CoreCatalogue,p:StarterPrincipal,completionId:string,serverKey:string){
 valid(p,completionId);
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const proof=one((await sql.query<RollProof>('select * from eq2_save_qa.scouting_blueprint_roll_proofs where completion_id=$1 for update',[completionId])).rows,'missing_roll_proof');
  if(proof.completion_id!==completionId||proof.account_id!==p.accountId||proof.character_id!==p.characterId)return fail('invalid_roll_proof');
  if(typeof serverKey!=='string'||serverKey.length<32||proof.key_digest!==scoutBlueprintKeyDigestQA(serverKey))return fail('invalid_roll_proof');
  const prior=(await sql.query<{account_id:string;character_id:string;source_kind:string;source_target:string;status:string;catalogue_digest:string;recipe_id:string|null}>('select account_id,character_id,source_kind,source_target,status,catalogue_digest,recipe_id from eq2_save_qa.scouting_blueprint_completions where completion_id=$1 for update',[completionId])).rows[0];
  const recorded=(await sql.query('select 1 from eq2_save_qa.scouting_blueprint_roll_settlements where completion_id=$1',[completionId])).rows.length===1;
  if(prior){
   // A V2 master copy still uses its unchanged base contract digest.
   const overlay=proof.policy===SCOUT_BLUEPRINT_OVERLAY_ROLL_POLICY;
   if(overlay&&(catalogue.rareOverlayDigest!==proof.catalogue_digest||!catalogue.baseRecipeDigest))return fail('catalogue_mismatch');
   const contract=prior.recipe_id===null?undefined:catalogue.lookup(prior.recipe_id);
   const completionDigest=overlay&&contract?contract.catalogueDigest:proof.catalogue_digest;
   if(!recorded||prior.account_id!==p.accountId||prior.character_id!==p.characterId||prior.source_kind!==proof.source_kind||prior.source_target!==proof.source_target||prior.status!=='settled'||prior.catalogue_digest!==completionDigest||prior.recipe_id!==null&&!contract)return fail('roll_collision');
   return {rollReplayed:true,...await acquireLockedScoutingBlueprintQA(sql,catalogue,p,completionId)};
  }
  if(recorded)return fail('roll_collision');
  const recipe=decideScoutingBlueprintRollQA(catalogue,proof,serverKey);
  const completionDigest=recipe===null?proof.catalogue_digest:catalogue.lookup(recipe)?.catalogueDigest;
  if(!completionDigest)return fail('catalogue_mismatch');
  await sql.query('insert into eq2_save_qa.scouting_blueprint_completions values($1,$2,$3,$4,$5,$6,$7,$8)',[completionId,p.accountId,p.characterId,proof.source_kind,proof.source_target,'settled',recipe,completionDigest]);
  await sql.query('insert into eq2_save_qa.scouting_blueprint_roll_settlements(completion_id) values($1)',[completionId]);
  return {rollReplayed:false,...await acquireLockedScoutingBlueprintQA(sql,catalogue,p,completionId)};
 });
}
