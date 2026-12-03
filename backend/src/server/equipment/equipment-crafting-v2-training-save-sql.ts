/** Disposable save-backed processing rehearsal. No live table, route,
 * activation or migration. The service supplies authenticated principal,
 * trusted clock and a pinned transactional connection. Legacy game writers
 * and global activity queue are NOT coordinated with this fixture.
 */
import {TRAINING_QUEUE_MAX_SECONDS} from './equipment-crafting-v2-training-queue';
import {reviewGlobalActivityBoundary} from './equipment-crafting-v2-training-global-boundary';
import {freezeTrainingRareTerms,TRAINING_RARE_CATALOGUE_BLOB,TRAINING_RARE_SOURCES} from './equipment-crafting-v2-training-rare';
import {previewLegacyTrainingToolEffects,freezeLegacyTrainingToolTerms} from './equipment-crafting-v2-training-legacy-tools';
import {planOwnedTrainingReservation} from './equipment-crafting-v2-training-owned-stock';
import {processingRecipe,type ProcessingProfession} from './equipment-crafting-v2-training-catalogue';
import {professionLevelFromXpV2} from '../progression/v2/character-progression';
import {TRAINING_GATHER_SOURCES,calculateTrainingGatherReceipt,trainingGatherKeyDigest,type TrainingGatherRun,type TrainingGatherResult} from './equipment-crafting-v2-training-gathering';
import {gatheringActionXp,TRAINING_PROGRESSION_POLICY,trainingOverallXpPerBatch} from './equipment-crafting-v2-training-progression';
import type {StarterSqlDatabase,StarterSqlTransaction} from './equipment-crafting-v2-starter-material-sql-adapter';
export const SAVE_PROCESSING_RELEASED=false as const;
type Principal={accountId:string;characterId:string};
type Json=Record<string,unknown>;
type Funding={itemId:string;inventory:number;bank:number};
type Job={accountId:string;characterId:string;requestId:string;sourceRevision:number;recipeId:string;batches:number;funding:Funding[];goldPerBatch:number;outputId:string;outputPerBatch:number;xpPerBatch:number;overallPerBatch:number;profession:ProcessingProfession;cycleMs:number;startedAtMs:number;endsAtMs:number};
type Terminal={kind:'claim'|'cancel';expectedRevision:number;revision:number;completed:number;refunded:number;output:number;goldRefund:number;xp:number;overallXp:number};
type JobRow={job:Job;terminal:Terminal|null};
type Snapshot={revision:number;state:Json;gold:number;smithingXp:number;tailoringXp:number;woodcuttingXp:number;alchemyXp:number;overallXp:number};
const fail=(s:string):never=>{throw Error('eq2_save_processing_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const obj=(x:unknown):Json=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Json:fail('invalid_save');
const one=<T>(rows:T[],reason:string):T=>rows.length===1?rows[0]:fail(reason);
const number=(s:string)=>{const n=Number(s);if(!int(n)||String(n)!==s)return fail('invalid_number');return n;};
const sum=(a:number,b:number)=>{const n=a+b;if(!int(n))return fail('overflow');return n;};
function validate(p:Principal,requestId:string,revision:number,now:number){
 if(!id(p.accountId)||!id(p.characterId)||!id(requestId)||!int(revision)||!int(now))fail('invalid_request');
}
export async function lockSaveTrainingOwner(sql:StarterSqlTransaction,p:Principal){
 one((await sql.query('select id from eq2_save_qa.accounts where id=$1 for update',[p.accountId])).rows,'missing_account');
 one((await sql.query('select id from eq2_save_qa.characters where id=$1 and account_id=$2 for update',[p.characterId,p.accountId])).rows,'foreign_character');
}
/** Candidate account-wide fence. Caller holds the account lock. A parked
 * character must not strand reserved work or a queue on a separate lane.
 * This only inspects the disposable ledger, not production activity. */
export function isParkedSaveQueueQA(q:Json){
 if(q.active!==null||!Array.isArray(q.pending)||!q.pending.length||q.pending.length>3||!int(q.parkedAtMs)||q.parkedAtMs!==q.lastAdvancedAtMs||!int(q.revision))return false;
 if(q.blocked!==null&&typeof q.blocked!=='string')return false;
 const seen=new Set<string>();
 for(const raw of q.pending){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return false;
  const e=raw as Json;
  if(Object.keys(e).sort().join(',')!=='durationSeconds,id,kind,targetId'||!id(e.id)||!id(e.targetId)||!int(e.durationSeconds)||e.durationSeconds<1||e.durationSeconds>TRAINING_QUEUE_MAX_SECONDS||!['gathering','processing','assembly'].includes(String(e.kind))||seen.has(e.id))return false;
  seen.add(e.id);
 }
 return true;
}
export async function assertNoParkedSaveWorkQA(sql:StarterSqlTransaction,p:Principal){
 const live=(await sql.query(
  "select 1 from eq2_save_qa.jobs where account_id=$1 and character_id<>$2 and terminal is null union all select 1 from eq2_save_qa.gather_runs where account_id=$1 and character_id<>$2 and status='active' union all select 1 from eq2_save_qa.assembly_jobs where account_id=$1 and character_id<>$2 and status='reserved'",
  [p.accountId,p.characterId])).rows;
 if(live.length)fail('parked_activity_not_drained');
 const queues=(await sql.query<{state:unknown}>(
  'select q.state from eq2_save_qa.activity_queues q join eq2_save_qa.characters c on c.id=q.character_id where c.account_id=$1 and c.id<>$2',
  [p.accountId,p.characterId])).rows;
 for(const row of queues){
  const q=obj(row.state);
  if(!Array.isArray(q.pending)||!Object.prototype.hasOwnProperty.call(q,'active'))return fail('parked_queue_invalid');
  if(q.parkedAtMs!==undefined){if(!isParkedSaveQueueQA(q))fail('parked_queue_invalid');}
  else if(q.active!==null||q.pending.length>0)fail('parked_queue_not_drained');
 }
}
/** Read-only switch preflight in the caller's locked QA transaction.
 * No switch, cancellation, refund, or activation is authorized by this result.
 * A future writer must recheck inside its own atomic switch transaction.
 */
export async function reviewSaveCharacterSwitchQA(sql:StarterSqlTransaction,p:Principal,targetCharacterId:string,expectedRevision:number){
 if(!id(p.accountId)||!id(p.characterId)||!id(targetCharacterId)||targetCharacterId===p.characterId||!int(expectedRevision))return fail('invalid_switch_request');
 await lockSaveTrainingOwner(sql,p);
 const row=one((await sql.query<{state:Json;revision:string}>('select state,revision::text from eq2_save_qa.saves where account_id=$1 and character_id=$2 for update',[p.accountId,p.characterId])).rows,'inactive_character');
 if(number(row.revision)!==expectedRevision)return fail('stale_revision');
 const state=obj(row.state),active=obj(state.character);
 if(active.id!==p.characterId||!Array.isArray(state.otherCharacters)||state.otherCharacters.length>4)return fail('invalid_switch_roster');
 const parked=new Map<string,Json>();
 for(const raw of state.otherCharacters){
  const entry=obj(raw),character=obj(entry.character),characterId=character.id;
  if(!id(characterId)||characterId===p.characterId||parked.has(characterId))return fail('invalid_switch_roster');
  parked.set(characterId,entry);
 }
 const owned=(await sql.query<{id:string}>('select id from eq2_save_qa.characters where account_id=$1 order by id for update',[p.accountId])).rows;
 if(owned.length!==parked.size+1||owned.some(r=>r.id!==p.characterId&&!parked.has(r.id)))return fail('invalid_switch_roster');
 if(!parked.has(targetCharacterId))return fail('foreign_switch_target');
 const blockers:{characterId:string;lane:string;reason:string}[]=[];
 for(const [characterId,entry] of [[p.characterId,state] as const,...parked.entries()]){
  const boundary=reviewGlobalActivityBoundary(entry);
  for(const reason of boundary.reasons)blockers.push({characterId,lane:'legacy',reason});
 }
 const lanes=(await sql.query<{character_id:string;lane:string}>(
  "select character_id,'processing' as lane from eq2_save_qa.jobs where account_id=$1 and terminal is null union all select character_id,'gathering' as lane from eq2_save_qa.gather_runs where account_id=$1 and status='active' union all select character_id,'assembly' as lane from eq2_save_qa.assembly_jobs where account_id=$1 and status='reserved'",
  [p.accountId])).rows;
 for(const lane of lanes)blockers.push({characterId:lane.character_id,lane:lane.lane,reason:'settlement_required'});
 const external=(await sql.query<{character_id:string;lane:string}>("select character_id,lane from eq2_save_qa.external_activity_leases where account_id=$1 and status='active'",[p.accountId])).rows;
 for(const lane of external)blockers.push({characterId:lane.character_id,lane:lane.lane,reason:'external_completion_required'});
 const queues=(await sql.query<{character_id:string;state:unknown}>('select q.character_id,q.state from eq2_save_qa.activity_queues q join eq2_save_qa.characters c on c.id=q.character_id where c.account_id=$1',[p.accountId])).rows;
 for(const row of queues){
  const q=obj(row.state);
  if(!Array.isArray(q.pending)||!Object.prototype.hasOwnProperty.call(q,'active'))blockers.push({characterId:row.character_id,lane:'queue',reason:'invalid_queue'});
  else if(q.parkedAtMs!==undefined){
   if(!isParkedSaveQueueQA(q))blockers.push({characterId:row.character_id,lane:'queue',reason:'invalid_queue'});
  }else{
   if(q.active!==null)blockers.push({characterId:row.character_id,lane:'queue',reason:'active_child'});
   if(q.pending.length)blockers.push({characterId:row.character_id,lane:'queue',reason:'pending_entries'});
  }
 }
 blockers.sort((a,b)=>a.characterId.localeCompare(b.characterId)||a.lane.localeCompare(b.lane)||a.reason.localeCompare(b.reason));
 return {accountId:p.accountId,fromCharacterId:p.characterId,toCharacterId:targetCharacterId,expectedRevision,blockers,activityDrained:blockers.length===0,authorizesSwitch:false as const,releaseEnabled:false as const};
}
export async function readSaveTrainingSnapshot(sql:StarterSqlTransaction,p:Principal):Promise<Snapshot>{
 const s=one((await sql.query<{state:Json;revision:string}>('select state,revision::text from eq2_save_qa.saves where account_id=$1 and character_id=$2 for update',[p.accountId,p.characterId])).rows,'inactive_character');
 const w=one((await sql.query<{gold:string;smithing_xp:string;tailoring_xp:string;woodcutting_xp:string;alchemy_xp:string;overall_xp:string}>('select gold::text,smithing_xp::text,tailoring_xp::text,woodcutting_xp::text,alchemy_xp::text,overall_xp::text from eq2_save_qa.wallets where character_id=$1 for update',[p.characterId])).rows,'missing_wallet');
 const v={revision:number(s.revision),state:obj(s.state),gold:number(w.gold),smithingXp:number(w.smithing_xp),tailoringXp:number(w.tailoring_xp),woodcuttingXp:number(w.woodcutting_xp),alchemyXp:number(w.alchemy_xp),overallXp:number(w.overall_xp)};
 if(obj(v.state.character).id!==p.characterId||obj(v.state.character).gold!==v.gold)fail('wallet_or_owner_drift');
 const boundary=reviewGlobalActivityBoundary(v.state);
 if(!boundary.canStartRehearsal)return fail(boundary.reasons[0]);
 await assertNoParkedSaveWorkQA(sql,p);
 if((await sql.query("select 1 from eq2_save_qa.external_activity_leases where account_id=$1 and status='active'",[p.accountId])).rows.length)return fail('external_activity_active');
 return v;
}
async function load(sql:StarterSqlTransaction,p:Principal,requestId:string){
 const row=(await sql.query<JobRow>('select job,terminal from eq2_save_qa.jobs where account_id=$1 and request_id=$2 for update',[p.accountId,requestId])).rows[0];
 if(row&&(row.job.characterId!==p.characterId||row.job.accountId!==p.accountId||row.job.requestId!==requestId))fail('request_collision');
 return row;
}
function store(state:Json,key:'inventory'|'bank'){
 const raw=obj(state[key]);
 if(!Array.isArray(raw.stacks)||!int(raw.capacity)||raw.stacks.length>raw.capacity)return fail('invalid_capacity');
 return {raw,rows:raw.stacks.map(obj),capacity:raw.capacity};
}
export function take(state:Json,key:'inventory'|'bank',itemId:string,qty:number){
 const s=store(state,key);let left=qty;
 const next:Json[]=[];
 for(const r of s.rows){
  if(!int(r.quantity)||r.quantity<1||!id(r.itemId))return fail('invalid_stack');
  if(r.itemId!==itemId||r.instanceId!==undefined||left===0){next.push(r);continue;}
  const n=Math.min(left,r.quantity);left-=n;
  if(r.quantity>n)next.push({...r,quantity:r.quantity-n});
 }
 if(left!==0)fail('insufficient_material');
 state[key]={...s.raw,stacks:next};
}
export function credit(state:Json,key:'inventory'|'bank',itemId:string,qty:number){
 if(!int(qty))fail('invalid_credit');if(!qty)return;
 const s=store(state,key);const i=s.rows.findIndex(r=>r.itemId===itemId&&r.instanceId===undefined);
 if(i>=0){const r=s.rows[i];if(!int(r.quantity)||r.quantity<1)return fail('invalid_stack');s.rows[i]={...r,quantity:sum(r.quantity,qty)};}
 else{if(s.rows.length>=s.capacity)fail('storage_full');s.rows.push({itemId,quantity:qty});}
 state[key]={...s.raw,stacks:s.rows};
}
export async function write(sql:StarterSqlTransaction,p:Principal,v:Snapshot,state:Json,gold:number,smithing:number,tailoring:number,overall:number,woodcutting=v.woodcuttingXp,alchemy=v.alchemyXp){
 const revision=sum(v.revision,1);
 state.character={...obj(state.character),gold};
 one((await sql.query('update eq2_save_qa.saves set state=$3::jsonb,revision=$4 where account_id=$1 and character_id=$2 and revision=$5 returning account_id',[p.accountId,p.characterId,JSON.stringify(state),revision,v.revision])).rows,'stale_revision');
 one((await sql.query('update eq2_save_qa.wallets set gold=$2,smithing_xp=$3,tailoring_xp=$4,overall_xp=$5,woodcutting_xp=$10,alchemy_xp=$11 where character_id=$1 and gold=$6 and smithing_xp=$7 and tailoring_xp=$8 and overall_xp=$9 and woodcutting_xp=$12 and alchemy_xp=$13 returning character_id',[p.characterId,gold,smithing,tailoring,overall,v.gold,v.smithingXp,v.tailoringXp,v.overallXp,woodcutting,alchemy,v.woodcuttingXp,v.alchemyXp])).rows,'wallet_conflict');
 return revision;
}
/** Only internal queue coordinator calls may drive a queued child. */
export async function queueAccess(sql:StarterSqlTransaction,p:Principal,queueManaged:boolean){
 if(queueManaged)return;
 const q=(await sql.query<{state:{active:unknown;pending:unknown[]}}>('select state from eq2_save_qa.activity_queues where character_id=$1',[p.characterId])).rows[0]?.state;
 if(q&&(q.active!==null||q.pending.length>0))fail('queue_managed');
}
/** Shared account lock must already be held. All manual/queued starts check this. */
export async function assertNoSaveAssembly(sql:StarterSqlTransaction,p:Principal){
 if((await sql.query("select 1 from eq2_save_qa.assembly_jobs where character_id=$1 and status='reserved'",[p.characterId])).rows.length)fail('active_assembly');
}
/** Derive duration capacity from the exact same saved spendable stacks. */
export function saveTrainingAffordableBatches(v:Snapshot,recipeId:string,durationSeconds:number){
 const recipe=processingRecipe(recipeId);if(!recipe)return fail('unknown_recipe');
 const count=(key:'inventory'|'bank',itemId:string)=>{
  let n=0;for(const r of store(v.state,key).rows){
   if(!int(r.quantity)||r.quantity<1)fail('invalid_stack');
   if(r.itemId===itemId&&r.instanceId===undefined)n=sum(n,r.quantity as number);
  }return n;
 };
 const material=Math.min(...recipe.inputs.map(i=>Math.floor(sum(count('inventory',i.id),count('bank',i.id))/i.quantity)));
 const gold=Math.floor(v.gold/recipe.gold);
 const batches=Math.min(3375,Math.floor(durationSeconds/recipe.seconds),material,gold);
 if(batches<1)fail(material<1?'insufficient_material':gold<1?'insufficient_gold':'invalid_duration');
 return batches;
}
/** Debit persisted stacks and the matching wallet, freeze terms and store
 * the reservation in one transaction. No separate spendable material bank. */
export async function reserveSaveProcessing(db:StarterSqlDatabase,p:Principal,request:{requestId:string;recipeId:string;batches:number;expectedRevision:number},now:number,queueManaged=false){
 validate(p,request.requestId,request.expectedRevision,now);
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=await load(sql,p,request.requestId);
  if(old){if(old.job.recipeId!==request.recipeId||old.job.batches!==request.batches||old.job.sourceRevision!==request.expectedRevision)fail('request_collision');return {replayed:true,...old};}
  await queueAccess(sql,p,queueManaged);
  await assertNoSaveAssembly(sql,p);
  const v=await readSaveTrainingSnapshot(sql,p);
  if(v.revision!==request.expectedRevision)fail('stale_revision');
  if((await sql.query('select 1 from eq2_save_qa.jobs where character_id=$1 and terminal is null',[p.characterId])).rows.length)fail('active_job');
  if((await sql.query("select 1 from eq2_save_qa.gather_runs where character_id=$1 and status='active'",[p.characterId])).rows.length)fail('active_gathering');
  const recipe=processingRecipe(request.recipeId);if(!recipe)return fail('unknown_recipe');
  const plan=planOwnedTrainingReservation({account_id:p.accountId,character_id:p.characterId,revision:v.revision,state:v.state},
    {accountId:p.accountId,characterId:p.characterId,revision:v.revision,walletGold:v.gold,professionXp:{smithing:v.smithingXp,tailoring:v.tailoringXp,woodcutting:v.woodcuttingXp,alchemy:v.alchemyXp}},request.recipeId,request.batches);
  const cycleMs=recipe.seconds*1000,endsAtMs=sum(now,cycleMs*request.batches);
  const job:Job={...p,requestId:request.requestId,sourceRevision:v.revision,recipeId:recipe.id,batches:request.batches,funding:plan.debits.map(x=>({...x})),goldPerBatch:recipe.gold,outputId:recipe.output,outputPerBatch:recipe.outputQuantity,xpPerBatch:recipe.xp,overallPerBatch:trainingOverallXpPerBatch(recipe.seconds,recipe.profession),profession:recipe.profession,cycleMs,startedAtMs:now,endsAtMs};
  const state=JSON.parse(JSON.stringify(v.state)) as Json;
  for(const d of job.funding){take(state,'inventory',d.itemId,d.inventory);take(state,'bank',d.itemId,d.bank);}
  await write(sql,p,v,state,v.gold-plan.gold,v.smithingXp,v.tailoringXp,v.overallXp);
  one((await sql.query('insert into eq2_save_qa.jobs(account_id,character_id,request_id,job) values($1,$2,$3,$4::jsonb) returning request_id',[p.accountId,p.characterId,request.requestId,JSON.stringify(job)])).rows,'reservation_conflict');
  return {replayed:false,job,terminal:null};
 });
}
/** Terminal claim or cancellation uses accepted terms, not current recipes.
 * Completed units consume the original inventory allocation first; refunds
 * go back to original storage. Full storage blocks the transaction without
 * consuming the reservation. Production overflow policy remains separate. */
export async function settleSaveProcessing(db:StarterSqlDatabase,p:Principal,requestId:string,kind:'claim'|'cancel',expectedRevision:number,now:number,queueManaged=false){
 validate(p,requestId,expectedRevision,now);
 if(kind!=='claim'&&kind!=='cancel')fail('invalid_kind');
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=await load(sql,p,requestId);if(!old)return fail('unknown_job');
  if(old.terminal){if(old.terminal.kind!==kind||old.terminal.expectedRevision!==expectedRevision)fail('terminal_collision');return {replayed:true,...old};}
  await queueAccess(sql,p,queueManaged);
  const v=await readSaveTrainingSnapshot(sql,p);if(v.revision!==expectedRevision)fail('stale_revision');
  const j=old.job;
  if(!['smithing','tailoring','woodcutting','alchemy'].includes(j.profession))return fail('invalid_profession');
  if(now<j.startedAtMs)fail('clock_regression');
  if(kind==='claim'&&now<j.endsAtMs)fail('not_ready');
  if(kind==='cancel'&&now>=j.endsAtMs)fail('claim_required');
  const completed=kind==='claim'?j.batches:Math.floor((now-j.startedAtMs)/j.cycleMs),refunded=j.batches-completed;
  const state=JSON.parse(JSON.stringify(v.state)) as Json;
  for(const d of j.funding){
   const spent=(d.inventory+d.bank)/j.batches*completed;
   const inventoryRefund=d.inventory-Math.min(d.inventory,spent);
   const bankRefund=d.bank-Math.max(0,spent-d.inventory);
   credit(state,'inventory',d.itemId,inventoryRefund);credit(state,'bank',d.itemId,bankRefund);
  }
  const output=j.outputPerBatch*completed,xp=j.xpPerBatch*completed,overallXp=j.overallPerBatch*completed,goldRefund=j.goldPerBatch*refunded;
  credit(state,'inventory',j.outputId,output);
  const revision=await write(sql,p,v,state,sum(v.gold,goldRefund),sum(v.smithingXp,j.profession==='smithing'?xp:0),sum(v.tailoringXp,j.profession==='tailoring'?xp:0),sum(v.overallXp,overallXp),sum(v.woodcuttingXp,j.profession==='woodcutting'?xp:0),sum(v.alchemyXp,j.profession==='alchemy'?xp:0));
  const terminal:Terminal={kind,expectedRevision,revision,completed,refunded,output,goldRefund,xp,overallXp};
  one((await sql.query('update eq2_save_qa.jobs set terminal=$3::jsonb where account_id=$1 and request_id=$2 and terminal is null returning request_id',[p.accountId,requestId,JSON.stringify(terminal)])).rows,'settlement_conflict');
  return {replayed:false,job:j,terminal};
 });
}

/** Save-backed base gathering, using the same account lock, save CAS and
 * inventory credit as processing. Fixture safe-route evidence is explicit.
 * Until tool conversion and rare/modifier authority are available, do not
 * award a reduced replacement for a character's existing equipped tools.
 */
export const SAVE_GATHERING_RELEASED=false as const;
type GatherRow={run:TrainingGatherRun;status:'active'|'stopped';start_revision:string};
type GatherReceipt={expectedSaveRevision:number;saveRevision:number;result:TrainingGatherResult};
function gatherColumn(skill:TrainingGatherRun['source']['skill']){
 if(skill==='mining')return 'mining_xp';
 if(skill==='woodcutting')return 'woodcutting_xp';
 if(skill==='herbalism')return 'herbalism_xp';
 return fail('invalid_gather_skill');
}
/** Exact matching fixture grant evidence is required for every equipped
 * legacy tool. Real receipt/escrow authority must replace this QA table. */
async function frozenGatherToolTerms(sql:StarterSqlTransaction,p:Principal,v:Snapshot,skill:TrainingGatherRun['source']['skill'],seconds:number,rareAuthorityVerified:boolean){
 const character=obj(v.state.character);
 const present=['equippedToolIds','equippedToolIdsByTier','equippedToolInstanceIdsByTier'].some(key=>
  character[key]!==undefined&&Object.prototype.hasOwnProperty.call(obj(character[key]),skill));
 if(!present)return {cycleMs:seconds*1000,bonuses:{speedBps:0,xpBps:0}};
 // Check for source proofs before evaluating legacy slots; this preserves
 // the old fail-closed behavior for saves not yet verified by cutover.
 const proofs=await sql.query<{tier:number;item_id:string;copy_id:string|null;source_roll:unknown}>('select tier,item_id,copy_id,source_roll from eq2_save_qa.gather_tool_proofs where character_id=$1 and skill=$2 for update',[p.characterId,skill]);
 if(!proofs.rows.length)return fail('tool_conversion_required');
 const row={account_id:p.accountId,character_id:p.characterId,revision:v.revision,state:v.state};
 const proof={accountId:p.accountId,characterId:p.characterId,revision:v.revision,walletGold:v.gold,professionXp:{smithing:v.smithingXp,tailoring:v.tailoringXp,woodcutting:v.woodcuttingXp,alchemy:v.alchemyXp}};
 const snapshot=previewLegacyTrainingToolEffects(row,proof,skill);
 if(proofs.rows.length!==snapshot.tools.length)return fail('tool_conversion_required');
 for(const t of snapshot.tools){
  const g=proofs.rows.find(x=>x.tier===t.tier&&x.item_id===t.itemId&&x.copy_id===t.copyId);
  if(!g)return fail('tool_conversion_required');
  // JSONB equality ignores object key order, but not any changed roll value.
  const match=await sql.query<{matches:boolean}>('select $1::jsonb is not distinct from $2::jsonb as matches',[JSON.stringify(g.source_roll),JSON.stringify(t.sourceRoll)]);
  if(match.rows[0]?.matches!==true)return fail('tool_conversion_required');
 }
 if(snapshot.requiresRareAuthority&&!rareAuthorityVerified)return fail('rare_tool_authority_required');
 const frozen=freezeLegacyTrainingToolTerms(row,proof,skill,seconds,rareAuthorityVerified);
 return {cycleMs:frozen.cycleMs,bonuses:{speedBps:Math.round((seconds*1000/frozen.cycleMs-1)*10000),xpBps:frozen.xpBps},legacyToolEffects:snapshot};
}
export async function beginSaveGather(db:StarterSqlDatabase,p:Principal,request:{activityId:string;nodeId:string;expectedRevision:number},now:number,serviceKey:string,queueManaged=false){
 validate(p,request.activityId,request.expectedRevision,now);
 const keyDigest=trainingGatherKeyDigest(serviceKey);
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=(await sql.query<GatherRow>('select run,status,start_revision::text from eq2_save_qa.gather_runs where account_id=$1 and activity_id=$2 for update',[p.accountId,request.activityId])).rows[0];
  if(old){if(old.run.characterId!==p.characterId||old.run.accountId!==p.accountId||old.run.source.nodeId!==request.nodeId||old.run.keyDigest!==keyDigest||number(old.start_revision)!==request.expectedRevision)fail('activity_collision');return {replayed:true,run:old.run,status:old.status,saveRevision:sum(request.expectedRevision,1)};}
  await queueAccess(sql,p,queueManaged);
  await assertNoSaveAssembly(sql,p);
  const v=await readSaveTrainingSnapshot(sql,p);if(v.revision!==request.expectedRevision)fail('stale_revision');
  if((await sql.query('select 1 from eq2_save_qa.jobs where character_id=$1 and terminal is null',[p.characterId])).rows.length)fail('active_job');
  if((await sql.query("select 1 from eq2_save_qa.gather_runs where character_id=$1 and status='active'",[p.characterId])).rows.length)fail('active_gathering');
  const source=TRAINING_GATHER_SOURCES.find(s=>s.nodeId===request.nodeId);if(!source)return fail('unknown_node');
  one((await sql.query('select node_id from eq2_save_qa.gather_access where character_id=$1 and node_id=$2 and safe_route_verified=true',[p.characterId,source.nodeId])).rows,'route_unavailable');
  const column=gatherColumn(source.skill);
  const xp=number(one((await sql.query<{xp:string}>('select '+column+'::text as xp from eq2_save_qa.wallets where character_id=$1',[p.characterId])).rows,'missing_wallet').xp);
  if(professionLevelFromXpV2(xp)<source.level)fail('profession_level');
  const candidate=TRAINING_RARE_SOURCES.some(r=>r.nodeId===source.nodeId)?freezeTrainingRareTerms(source,0):undefined;
  const registration=(await sql.query<{item_id:string;catalogue_blob:string}>('select item_id,catalogue_blob from eq2_save_qa.gather_rare_sources where node_id=$1 for update',[source.nodeId])).rows[0];
  if(registration&&(!candidate||registration.item_id!==candidate.itemId||registration.catalogue_blob!==TRAINING_RARE_CATALOGUE_BLOB))return fail('rare_registration_mismatch');
  const terms=await frozenGatherToolTerms(sql,p,v,source.skill,source.seconds,!!registration),reward=gatheringActionXp(source.skill,source.seconds,terms.bonuses);
  const rareBps=Math.round(((terms.legacyToolEffects?.effects.rarityChanceMultiplier??1)-1)*10000);
  const rareTerms=registration?freezeTrainingRareTerms(source,rareBps):undefined;
  const run:TrainingGatherRun={...p,activityId:request.activityId,source,startedAtMs:now,lastClaimAtMs:now,ordinal:0,revision:0,remainderMs:0,keyDigest,progressionPolicy:TRAINING_PROGRESSION_POLICY,...terms,...(rareTerms?{rareTerms}:{}),professionXpPerAction:reward.professionXp,overallXpPerAction:reward.overallXp};
  const saveRevision=await write(sql,p,v,v.state,v.gold,v.smithingXp,v.tailoringXp,v.overallXp);
  one((await sql.query("insert into eq2_save_qa.gather_runs(account_id,character_id,activity_id,start_revision,run,status) values($1,$2,$3,$4,$5::jsonb,'active') returning activity_id",[p.accountId,p.characterId,request.activityId,request.expectedRevision,JSON.stringify(run)])).rows,'gather_start_conflict');
  return {replayed:false,run,status:'active' as const,saveRevision};
 });
}
export async function claimSaveGather(db:StarterSqlDatabase,p:Principal,activityId:string,expectedSaveRevision:number,expectedRunRevision:number,stop:boolean,now:number,serviceKey:string,queueManaged=false){
 validate(p,activityId,expectedSaveRevision,now);if(!int(expectedRunRevision)||typeof stop!=='boolean')fail('invalid_request');
 const keyDigest=trainingGatherKeyDigest(serviceKey);
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const old=one((await sql.query<GatherRow>('select run,status,start_revision::text from eq2_save_qa.gather_runs where account_id=$1 and activity_id=$2 for update',[p.accountId,activityId])).rows,'unknown_gather');
  if(old.run.characterId!==p.characterId||old.run.accountId!==p.accountId||old.run.keyDigest!==keyDigest)fail('gather_owner');
  const prior=(await sql.query<{receipt:GatherReceipt}>('select receipt from eq2_save_qa.gather_receipts where account_id=$1 and activity_id=$2 and run_revision=$3',[p.accountId,activityId,expectedRunRevision])).rows[0]?.receipt;
  if(prior){if(prior.expectedSaveRevision!==expectedSaveRevision||prior.result.stopped!==stop)fail('gather_receipt_collision');return {replayed:true,receipt:prior};}
  await queueAccess(sql,p,queueManaged);
  const v=await readSaveTrainingSnapshot(sql,p);if(v.revision!==expectedSaveRevision||old.status!=='active'||old.run.revision!==expectedRunRevision)fail('stale_revision');
  if((await sql.query('select 1 from eq2_save_qa.jobs where character_id=$1 and terminal is null',[p.characterId])).rows.length)fail('active_job');
  const result=calculateTrainingGatherReceipt(old.run,stop,now,serviceKey),state=JSON.parse(JSON.stringify(v.state)) as Json;
  credit(state,'inventory',result.itemId,result.quantity);
  if(result.rare)credit(state,'inventory',result.rare.itemId,result.rare.quantity);
  const column=gatherColumn(old.run.source.skill),xp=number(one((await sql.query<{xp:string}>('select '+column+'::text as xp from eq2_save_qa.wallets where character_id=$1',[p.characterId])).rows,'missing_wallet').xp);
  const saveRevision=await write(sql,p,v,state,v.gold,v.smithingXp,v.tailoringXp,sum(v.overallXp,result.overallXp));
  one((await sql.query('update eq2_save_qa.wallets set '+column+'=$2 where character_id=$1 and '+column+'=$3 returning character_id',[p.characterId,sum(xp,result.professionXp),xp])).rows,'wallet_conflict');
  const receipt:GatherReceipt={expectedSaveRevision,saveRevision,result};
  one((await sql.query('insert into eq2_save_qa.gather_receipts(account_id,activity_id,run_revision,receipt) values($1,$2,$3,$4::jsonb) returning activity_id',[p.accountId,activityId,expectedRunRevision,JSON.stringify(receipt)])).rows,'gather_receipt_conflict');
  one((await sql.query("update eq2_save_qa.gather_runs set run=$3::jsonb,status=$4 where account_id=$1 and activity_id=$2 and status='active' returning activity_id",[p.accountId,activityId,JSON.stringify(result.next),stop?'stopped':'active'])).rows,'gather_claim_conflict');
  return {replayed:false,receipt};
 });
}
