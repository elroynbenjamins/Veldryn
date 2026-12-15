/** Unmounted, disposable-rehearsal-only transaction writer.
 * No production activation; caller must independently verify a fenced,
 * disposable database and the applicable reader policy on the same connection.
 * Request is an operator intent, never a client-provided replacement state.
 */
import type {ChoiceLoadoutStateV2} from './choice-loadout-review';
import type {CombatV2RewardSqlTransaction} from './solo-reward-transactional-store';
import {withLockedMasteryMigrationDraft,type MasteryMigrationSqlDepsDraft} from './stat-tree-mastery-migration-sql-review';
import {planMasteryLoadoutMigrationDraft,CANDIDATE_MASTERY_POLICY,LEGACY_MASTERY_POLICY} from './stat-tree-mastery-migration-draft';
export type MasteryMigrationWriteRequestDraft=
 {readonly operation:'migrate';readonly requestId:string;readonly expectedRevision:number}|
 {readonly operation:'rollback';readonly requestId:string;readonly expectedRevision:number;readonly sourceRequestId:string};
export interface MasteryMigrationWriterDepsDraft extends MasteryMigrationSqlDepsDraft{
 readonly disposableRehearsal:true;
 /** Must prove isolated database identity, paused competing writers/issuers,
  * and correct reader compatibility for this operation. No default callback.
  * Never pass a proof originating from the app/client. */
 verifyRehearsalFence(tx:CombatV2RewardSqlTransaction,operation:'migrate'|'rollback',accountId:string,characterId:string):Promise<boolean>;
}
type Receipt={operation:'migrate'|'rollback';source_request_id:string|null;before_revision:string;after_revision:string;before_state:ChoiceLoadoutStateV2;after_state:ChoiceLoadoutStateV2};
export type MasteryMigrationWriteResultDraft={status:'applied'|'replayed'|'deferred_busy'|'not_persisted'|'already_current';operation:'migrate'|'rollback';revision:number|null;receiptRevision:number|null;write:boolean};
const fail=(reason:string):never=>{throw Error('mastery_migration_writer_'+reason);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(s);
const validRevision=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=1&&n<Number.MAX_SAFE_INTEGER-1;
function revision(s:string){const n=Number(s);if(!/^\d+$/.test(s)||!validRevision(n))return fail('receipt_revision');return n;}
const table='private.stat_tree_mastery_migration_receipts_draft';
async function receipt(tx:CombatV2RewardSqlTransaction,characterId:string,accountId:string,requestId:string){
 const r=await tx.query<Receipt>('select operation,source_request_id,before_revision::text,after_revision::text,before_state,after_state from '+table+' where character_id=$1::uuid and account_id=$2::uuid and request_id=$3',[characterId,accountId,requestId]);
 if(r.rows.length>1)return fail('duplicate_receipt');return r.rows[0];
}
function validReceipt(r:Receipt,accountId:string,characterId:string){
 const before=revision(r.before_revision),after=revision(r.after_revision);
 if(after!==before+1||!['migrate','rollback'].includes(r.operation))return fail('receipt_scope');
 const expected=r.operation==='migrate'?[LEGACY_MASTERY_POLICY,CANDIDATE_MASTERY_POLICY]:[CANDIDATE_MASTERY_POLICY,LEGACY_MASTERY_POLICY];
 if(r.operation==='migrate'?r.source_request_id!==null:!id(r.source_request_id))return fail('receipt_scope');
 for(const [i,s] of [r.before_state,r.after_state].entries()){
  if(!s||s.accountId!==accountId||s.builds?.characterId!==characterId||s.builds.revision!==(i===0?before:after)||s.policyVersion!==expected[i])return fail('receipt_scope');
 }
 return {before,after};
}
export async function writeMasteryMigrationRehearsalDraft(deps:MasteryMigrationWriterDepsDraft,accountId:string,characterId:string,request:MasteryMigrationWriteRequestDraft):Promise<MasteryMigrationWriteResultDraft>{
 if(process.env.NODE_ENV==='production'||deps?.disposableRehearsal!==true||typeof deps.verifyRehearsalFence!=='function')return fail('rehearsal_only');
 if(!request||!id(request.requestId)||!validRevision(request.expectedRevision)||!['migrate','rollback'].includes(request.operation)||
  request.operation==='rollback'&&(!id(request.sourceRequestId)||request.sourceRequestId===request.requestId))return fail('request');
 const op=structuredClone(request);
 return withLockedMasteryMigrationDraft<MasteryMigrationWriteResultDraft>(deps,accountId,characterId,async({tx,state,context})=>{
  if(await deps.verifyRehearsalFence(tx,op.operation,accountId,characterId)!==true)return fail('fence_unverified');
  const result=(status:MasteryMigrationWriteResultDraft['status'],rev:number|null,receiptRevision:number|null=null,write=false)=>({result:{status,operation:op.operation,revision:rev,receiptRevision,write},commit:write});
  if(!state||!context)return result('not_persisted',null);
  const current=context.storedRevision;
  if(state.builds.revision!==current)return fail('row_revision');
  const prior=await receipt(tx,characterId,accountId,op.requestId);
  const sourceId=op.operation==='rollback'?op.sourceRequestId:null;
  if(prior){
   const revisions=validReceipt(prior,accountId,characterId);
   if(prior.operation!==op.operation||prior.source_request_id!==sourceId||revisions.before!==op.expectedRevision||revisions.after>current)return fail('request_id_conflict');
   // Historical acknowledgement, not a claim that the old build is active.
   return result('replayed',current,revisions.after);
  }
  if(op.expectedRevision!==current)return fail('stale_revision');
  if(context.busyReason!==null)return result('deferred_busy',current);
  const plan=planMasteryLoadoutMigrationDraft(state,context);
  let next:ChoiceLoadoutStateV2;
  if(op.operation==='migrate'){
   if(plan.status==='already_current')return result('already_current',current);
   if(plan.status!=='ready')return fail('not_ready');
   next=plan.next;
  }else{
   if(plan.status!=='already_current')return fail('rollback_policy');
   const original=await receipt(tx,characterId,accountId,op.sourceRequestId);
   if(!original||original.operation!=='migrate')return fail('rollback_receipt_missing');
   const revisions=validReceipt(original,accountId,characterId);
   if(revisions.after!==current)return fail('rollback_changed_since_migration');
   // JSONB equality ignores object key order but preserves array order.
   const exact=await tx.query<{matches:boolean}>('select state=$3::text::jsonb as matches from private.combat_v2_choice_loadouts_review_v1 where character_id=$1::uuid and account_id=$2::uuid and revision=$4',[characterId,accountId,JSON.stringify(original.after_state),current]);
   if(exact.rows.length!==1||exact.rows[0].matches!==true)return fail('rollback_changed_since_migration');
   const legacy=structuredClone(original.before_state);
   // Validate against today's trusted tree budget before restoring. Never
   // decrement revision or silently trim newly invalid legacy allocations.
   const restored={...legacy,builds:{...legacy.builds,revision:current+1}};
   const check=planMasteryLoadoutMigrationDraft(restored,{...context,storedRevision:current+1});
   if(check.status!=='ready')return fail('rollback_invalid_legacy');
   next=restored;
  }
  const nextRevision=next.builds.revision;
  if(nextRevision!==current+1||!validRevision(nextRevision))return fail('write_revision');
  const beforeJson=JSON.stringify(state),afterJson=JSON.stringify(next);
  const written=await tx.query<{revision:string}>('update private.combat_v2_choice_loadouts_review_v1 set revision=$3,state=$4::text::jsonb where character_id=$1::uuid and account_id=$2::uuid and revision=$5 and state=$6::text::jsonb returning revision::text',[characterId,accountId,nextRevision,afterJson,current,beforeJson]);
  if(written.rows.length!==1||Number(written.rows[0].revision)!==nextRevision)return fail('cas');
  const inserted=await tx.query<{request_id:string}>('insert into '+table+' (character_id,account_id,request_id,operation,source_request_id,before_revision,after_revision,before_state,after_state) values($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8::text::jsonb,$9::text::jsonb) returning request_id',[characterId,accountId,op.requestId,op.operation,sourceId,current,nextRevision,beforeJson,afterJson]);
  if(inserted.rows.length!==1||inserted.rows[0].request_id!==op.requestId)return fail('receipt_insert');
  // Same pinned transaction; exact readback of row and receipt before COMMIT.
  const verified=await tx.query<{matches:boolean}>('select (b.revision=r.after_revision and b.state=r.after_state and r.before_state=$4::text::jsonb and r.after_state=$5::text::jsonb) as matches from private.combat_v2_choice_loadouts_review_v1 b join '+table+' r on r.character_id=b.character_id and r.account_id=b.account_id where b.character_id=$1::uuid and b.account_id=$2::uuid and r.request_id=$3',[characterId,accountId,op.requestId,beforeJson,afterJson]);
  if(verified.rows.length!==1||verified.rows[0].matches!==true)return fail('readback');
  return result('applied',nextRevision,nextRevision,true);
 });
}
