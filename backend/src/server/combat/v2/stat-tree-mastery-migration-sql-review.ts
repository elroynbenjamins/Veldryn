/** Private dry-run against the existing combined loadout store.
 * No update, receipt insert, deployment, or public route. The supplied resolver
 * must be the canonical server context resolver with the real activity checks.
 * Reuse the production writer's lock order. Roll back even on success.
 */
import {CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
import {lockedChoiceCombatLevelV2,type ChoiceLoadoutSqlDepsV2,type LockedChoiceGameV2} from './choice-loadout-sql-review';
import type {ChoiceLoadoutStateV2} from './choice-loadout-review';
import {planMasteryLoadoutMigrationDraft,LEGACY_MASTERY_POLICY,CANDIDATE_MASTERY_POLICY} from './stat-tree-mastery-migration-draft';
type Deps=Pick<ChoiceLoadoutSqlDepsV2,'pool'|'resolveContext'>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const fail=(reason:string):never=>{throw Error('mastery_migration_sql_'+reason);};
export async function reviewMasteryMigrationForCharacterDraft(deps:Deps,accountId:string,characterId:string){
 if(process.env.NODE_ENV==='production')return fail('production_scope');
 if(!deps?.pool||typeof deps.resolveContext!=='function'||!uuid.test(accountId)||!uuid.test(characterId))return fail('scope');
 const tx=await deps.pool.connect();let open=false;
 try{
  await tx.query('BEGIN');open=true;
  await tx.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::uuid,0))",[accountId]);
  const owner=await tx.query<{class_id:string;level:number}>('select class_id,level from public.characters where id=$1::uuid and account_id=$2::uuid for update',[characterId,accountId]);
  const c=owner.rows[0];
  if(owner.rows.length!==1||!c||!Object.hasOwn(CLASS_ROLES_V2,c.class_id)||!Number.isSafeInteger(c.level)||c.level<1||c.level>100)return fail('ownership');
  const game=await tx.query<LockedChoiceGameV2>('select character_id::text,revision::text,state from public.online_game_states where account_id=$1::uuid for update',[accountId]);
  const g=game.rows[0];
  if(game.rows.length!==1||!g||!/^\d+$/.test(g.revision)||!Number.isSafeInteger(Number(g.revision)))return fail('game_revision');
  const classId=c.class_id as ClassIdV2;
  const level=lockedChoiceCombatLevelV2(g,characterId,classId);
  const proof=await deps.resolveContext(tx,{accountId,characterId,classId,level},structuredClone(g));
  const ctx=proof?.context;
  if(proof?.activityVerified!==true||!ctx||ctx.authenticatedAccountId!==accountId||ctx.authenticatedCharacterId!==characterId||
   ctx.verified.classId!==classId||ctx.verified.level!==level||ctx.policyVersion!==LEGACY_MASTERY_POLICY&&ctx.policyVersion!==CANDIDATE_MASTERY_POLICY||
   !Number.isSafeInteger(ctx.treeLevel)||ctx.treeLevel!<1||ctx.treeLevel!>60)return fail('context');
  const saved=await tx.query<{account_id:string;revision:string;state:ChoiceLoadoutStateV2}>('select account_id::text,revision::text,state from private.combat_v2_choice_loadouts_review_v1 where character_id=$1::uuid for update',[characterId]);
  if(saved.rows.length>1)return fail('duplicate_row');
  const row=saved.rows[0];
  if(!row){await tx.query('ROLLBACK');open=false;return {status:'not_persisted' as const,write:false as const};}
  if(row.account_id!==accountId||!/^\d+$/.test(row.revision)||!Number.isSafeInteger(Number(row.revision)))return fail('row_scope');
  const plan=planMasteryLoadoutMigrationDraft(row.state,{accountId,characterId,classId,treeLevel:ctx.treeLevel!,
   storedRevision:Number(row.revision),activityVerified:true,busyReason:ctx.busyReason??null,allowedSlots:ctx.allowedSlots});
  // Report only revisions and allocation counts, never return private full
  // preset data or a write-ready JSON document to an operator.
  const result=plan.status==='ready'?{status:plan.status,write:false as const,expectedRevision:plan.expectedRevision,
   proposedRevision:plan.next.builds.revision,slots:plan.slots,refundedPoints:plan.refundedPoints,gameRevision:g.revision}:plan;
  await tx.query('ROLLBACK');open=false;
  return result;
 }catch(error){if(open)try{await tx.query('ROLLBACK');}catch{/* preserve original */}throw error;}
 finally{tx.release();}
}
