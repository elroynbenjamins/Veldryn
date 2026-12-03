/** Disposable service-side training job pilot. No live tables or routes.
 * The trusted service supplies principal and clock; clients may supply only
 * a recipe ID, count and request ID. Never use client wall time.
 */
import {professionLevelFromXpV2} from '../progression/v2/character-progression';
import {trainingOverallXpPerBatch} from './equipment-crafting-v2-training-progression';
import {TRAINING_POLICY,MULTI_TRAINING_POLICY,processingRecipe,type ProcessingInput,type ProcessingProfession} from './equipment-crafting-v2-training-catalogue';
import type {StarterSqlDatabase,StarterSqlTransaction} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
type Job=Readonly<{policy:typeof TRAINING_POLICY|typeof MULTI_TRAINING_POLICY;profession?:ProcessingProfession;inputs?:readonly ProcessingInput[];accountId:string;characterId:string;requestId:string;recipeId:string;batches:number;input:string;inputQuantity:number;output:string;outputQuantity:number;gold:number;xp:number;overallXp?:number;startedAtMs:number;finishesAtMs:number}>;
type Cancellation=Readonly<{completedBatches:number;refundedBatches:number;refundedInput:number;refundedInputs?:readonly ProcessingInput[];refundedGold:number;awardedOutput:number;awardedXp:number;awardedOverallXp:number;cancelledAtMs:number}>;
type JobRow={job:Job;status:'reserved'|'completed'|'cancelled';cancellation?:Cancellation|null};
const fail=(reason:string):never=>{throw Error('eq2_training_'+reason);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(s);
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const one=(rows:unknown[],reason:string)=>{if(rows.length!==1)fail(reason);};
const validPolicy=(j:Job)=>j.policy===TRAINING_POLICY||j.policy===MULTI_TRAINING_POLICY;
function xpColumn(profession:ProcessingProfession){if(profession==='smithing')return 'smithing_xp';if(profession==='tailoring')return 'tailoring_xp';if(profession==='woodcutting')return 'woodcutting_xp';if(profession==='alchemy')return 'alchemy_xp';return fail('invalid_profession');}
function jobProfession(j:Job):ProcessingProfession{
 if(j.policy===TRAINING_POLICY)return 'tailoring';
 if(j.policy===MULTI_TRAINING_POLICY&&(j.profession==='smithing'||j.profession==='tailoring'||j.profession==='woodcutting'||j.profession==='alchemy'))return j.profession;
 return fail('invalid_profession');
}
function acceptedInputs(j:Job):readonly ProcessingInput[]{
 const rows=j.policy===TRAINING_POLICY?[{id:j.input,quantity:j.inputQuantity}]:j.inputs;
 if(!rows||!rows.length||new Set(rows.map(i=>i.id)).size!==rows.length||rows.some(i=>!id(i.id)||!int(i.quantity)||i.quantity<1||i.quantity%j.batches!==0))return fail('invalid_job_inputs');
 return rows;
}
export async function lockOwner(sql:StarterSqlTransaction,p:StarterPrincipal,now:number){
 if(!id(p.accountId)||!id(p.characterId)||!int(now))fail('invalid_scope');
 const r=await sql.query<{activated_at_ms:string|null}>(
  'select a.activated_at_ms::text from eq2_starter_qa.accounts a join eq2_starter_qa.characters c on c.account_id=a.id where a.id=$1 and c.id=$2 for update of a,c',[p.accountId,p.characterId]);
 if(r.rows.length!==1)return fail('foreign_character');
 const activation=r.rows[0].activated_at_ms;
 if(activation===null||!int(Number(activation))||now<=Number(activation))fail('not_activated');
}
async function load(sql:StarterSqlTransaction,p:StarterPrincipal,requestId:string){
 const r=await sql.query<JobRow>('select job,status,cancellation from eq2_starter_qa.training_jobs where account_id=$1 and request_id=$2 for update',[p.accountId,requestId]);
 const row=r.rows[0];if(row&&(row.job.characterId!==p.characterId||row.job.accountId!==p.accountId||row.job.requestId!==requestId))fail('request_collision');
 return row;
}
export async function reserveTrainingPilot(db:StarterSqlDatabase,p:StarterPrincipal,request:{recipeId:string;batches:number;requestId:string},now:number){
 if(!id(request.requestId)||!id(request.recipeId)||!int(request.batches)||request.batches<1||request.batches>3375)fail('invalid_request');
 return db.transaction(async sql=>{
  await lockOwner(sql,p,now);
  const old=await load(sql,p,request.requestId);
  if(old){if(old.job.recipeId!==request.recipeId||old.job.batches!==request.batches)fail('request_collision');return {replayed:true,...old};}
  const recipe=processingRecipe(request.recipeId);if(!recipe)return fail('unknown_recipe');
  const column=xpColumn(recipe.profession);
  const wallet=await sql.query<{skill_xp:string}>('select '+column+'::text as skill_xp from eq2_starter_qa.training_wallets where character_id=$1 for update',[p.characterId]);
  if(wallet.rows.length!==1)return fail('missing_wallet');
  const xp=Number(wallet.rows[0].skill_xp);
  if(!int(xp)||professionLevelFromXpV2(xp)<recipe.level)fail('profession_level');
  const batches=request.batches,inputs=recipe.inputs.map(i=>({id:i.id,quantity:i.quantity*batches}));
  const legacy=recipe.profession==='tailoring'&&inputs.length===1;
  const job:Job={policy:legacy?TRAINING_POLICY:MULTI_TRAINING_POLICY,accountId:p.accountId,characterId:p.characterId,requestId:request.requestId,recipeId:recipe.id,batches,
   ...(legacy?{}:{profession:recipe.profession,inputs}),input:inputs[0].id,inputQuantity:inputs[0].quantity,output:recipe.output,outputQuantity:batches*recipe.outputQuantity,
   gold:recipe.gold*batches,xp:recipe.xp*batches,overallXp:trainingOverallXpPerBatch(recipe.seconds,recipe.profession)*batches,startedAtMs:now,finishesAtMs:now+recipe.seconds*1000*batches};
  if(!int(job.finishesAtMs)||job.finishesAtMs-now>108000000)fail('invalid_duration');
  // No double-queue or spend: same owner lock and unique active job constraint.
  const active=await sql.query('select 1 from eq2_starter_qa.training_jobs where character_id=$1 and status=\'reserved\'',[p.characterId]);
  if(active.rows.length)fail('active_job');
  const gathering=await sql.query("select 1 from eq2_starter_qa.training_gather_runs where character_id=$1 and status='active'",[p.characterId]);
  if(gathering.rows.length)fail('active_gathering');
  for(const input of acceptedInputs(job))one((await sql.query('update eq2_starter_qa.balances set quantity=quantity-$3::bigint where character_id=$1 and material_id=$2 and quantity >= $3::bigint returning material_id',[p.characterId,input.id,input.quantity])).rows,'insufficient_material');
  one((await sql.query('update eq2_starter_qa.training_wallets set gold=gold-$2::bigint where character_id=$1 and gold >= $2::bigint returning character_id',[p.characterId,job.gold])).rows,'insufficient_gold');
  one((await sql.query('insert into eq2_starter_qa.training_jobs(account_id,character_id,request_id,job,status) values($1,$2,$3,$4::jsonb,\'reserved\') returning request_id',[p.accountId,p.characterId,request.requestId,JSON.stringify(job)])).rows,'reservation_failed');
  return {replayed:false,status:'reserved' as const,job};
 });
}
export async function claimTrainingPilot(db:StarterSqlDatabase,p:StarterPrincipal,requestId:string,now:number){
 if(!id(requestId))fail('invalid_request');
 return db.transaction(async sql=>{
  await lockOwner(sql,p,now);
  const old=await load(sql,p,requestId);if(!old)return fail('unknown_job');
  if(old.status==='completed')return {replayed:true,...old};
  if(old.status==='cancelled')return fail('job_cancelled');
  const job=old.job;
  if(!validPolicy(job)||!int(job.finishesAtMs)||now<job.finishesAtMs)fail('not_ready');
  // Use the accepted immutable job, not current prices or recipe timings.
  // Output, XP and status/receipt commit atomically; any overflow rolls back.
  one((await sql.query('insert into eq2_starter_qa.balances(character_id,material_id,quantity) values($1,$2,$3::bigint) on conflict(character_id,material_id) do update set quantity=eq2_starter_qa.balances.quantity+excluded.quantity where eq2_starter_qa.balances.quantity<=9007199254740991-excluded.quantity returning material_id',[p.characterId,job.output,job.outputQuantity])).rows,'output_overflow');
  const column=xpColumn(jobProfession(job));
  one((await sql.query('update eq2_starter_qa.training_wallets set '+column+'='+column+'+$2::bigint,overall_xp=overall_xp+$3::bigint where character_id=$1 and '+column+'<=9007199254740991-$2::bigint and overall_xp<=9007199254740991-$3::bigint returning character_id',[p.characterId,job.xp,job.overallXp??0])).rows,'xp_overflow');
  one((await sql.query('update eq2_starter_qa.training_jobs set status=\'completed\' where account_id=$1 and request_id=$2 and status=\'reserved\' returning request_id',[p.accountId,requestId])).rows,'claim_conflict');
  return {replayed:false,status:'completed' as const,job};
 });
}

/** Stop a running batch: completed whole batches earn their accepted output
 * and XP; unfinished batches return their reserved ingredients and Gold.
 * At/after the finish boundary use claim, never refund a completed job.
 */
export async function cancelTrainingPilot(db:StarterSqlDatabase,p:StarterPrincipal,requestId:string,now:number){
 if(!id(requestId))fail('invalid_request');
 return db.transaction(async sql=>{
  await lockOwner(sql,p,now);
  const old=await load(sql,p,requestId);if(!old)return fail('unknown_job');
  if(old.status==='cancelled')return {replayed:true,...old};
  if(old.status==='completed')return fail('job_completed');
  const job=old.job;
  if(!validPolicy(job)||now<job.startedAtMs||now>=job.finishesAtMs)return fail('claim_required');
  const duration=(job.finishesAtMs-job.startedAtMs)/job.batches;
  if(!Number.isSafeInteger(duration)||duration<1||!Number.isSafeInteger(job.batches)||job.batches<1)return fail('invalid_job');
  const completedBatches=Math.floor((now-job.startedAtMs)/duration),refundedBatches=job.batches-completedBatches;
  const refunds=acceptedInputs(job).map(i=>({id:i.id,quantity:i.quantity/job.batches*refundedBatches}));
  if(refunds.some(i=>!int(i.quantity)))fail('invalid_job');
  const cancellation:Cancellation={completedBatches,refundedBatches,...(job.policy===MULTI_TRAINING_POLICY?{refundedInputs:refunds}:{}),
   refundedInput:job.inputQuantity/job.batches*refundedBatches,refundedGold:job.gold/job.batches*refundedBatches,
   awardedOutput:job.outputQuantity/job.batches*completedBatches,awardedXp:job.xp/job.batches*completedBatches,awardedOverallXp:(job.overallXp??0)/job.batches*completedBatches,cancelledAtMs:now};
  for(const [k,n] of Object.entries(cancellation))if(k!=='refundedInputs'&&!int(n))fail('invalid_job');
  const credit=async(item:string,quantity:number)=>{
   if(!quantity)return;
   one((await sql.query('insert into eq2_starter_qa.balances(character_id,material_id,quantity) values($1,$2,$3::bigint) on conflict(character_id,material_id) do update set quantity=eq2_starter_qa.balances.quantity+excluded.quantity where eq2_starter_qa.balances.quantity<=9007199254740991-excluded.quantity returning material_id',[p.characterId,item,quantity])).rows,'refund_or_output_overflow');
  };
  for(const i of refunds)await credit(i.id,i.quantity);
  await credit(job.output,cancellation.awardedOutput);
  const column=xpColumn(jobProfession(job));
  one((await sql.query('update eq2_starter_qa.training_wallets set gold=gold+$2::bigint,'+column+'='+column+'+$3::bigint,overall_xp=overall_xp+$4::bigint where character_id=$1 and gold<=9007199254740991-$2::bigint and '+column+'<=9007199254740991-$3::bigint and overall_xp<=9007199254740991-$4::bigint returning character_id',[p.characterId,cancellation.refundedGold,cancellation.awardedXp,cancellation.awardedOverallXp])).rows,'wallet_overflow');
  one((await sql.query("update eq2_starter_qa.training_jobs set status='cancelled',cancellation=$3::jsonb where account_id=$1 and request_id=$2 and status='reserved' returning request_id",[p.accountId,requestId,JSON.stringify(cancellation)])).rows,'cancel_conflict');
  return {replayed:false,status:'cancelled' as const,job,cancellation};
 });
}
