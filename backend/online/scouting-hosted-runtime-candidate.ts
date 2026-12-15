/** Unmounted hosted runtime candidate. No production flags are changed here. */
import {createScoutingHostedDatabaseCandidate,type ScoutingPgPool} from './scouting-hosted-db-candidate';
import {createScoutingSqlStoreHostedCandidate,type ScoutingCandidateWriteFence,type ScoutingCandidatePrepareWrite} from './scouting-sql-store-review';
import {ScoutingSettlementTransactionReview} from './scouting-settlement-transaction-review';
import {ScoutingApplicationService} from '../src/server/exploration/scouting-application';
import {ScoutingHttpApplication} from '../src/server/exploration/scouting-http-application';
import {createScoutingHttpHandlerReview} from '../src/server/exploration/scouting-http-handler-review';
import type {ScoutingRepository} from '../src/server/exploration/scouting-persistence';
import {migrateScoutingHostedCandidate} from './scouting-hosted-migration-candidate';
import type {ScoutingCutoverEvidence} from '../src/server/exploration/scouting-command-cutover';
export function createScoutingHostedRuntimeCandidate(input:{pool:ScoutingPgPool;authenticate:(authorization:string)=>Promise<{accountId:string}|null>;enabled?:boolean;cutover:()=>Readonly<ScoutingCutoverEvidence>;writeFence?:ScoutingCandidateWriteFence;prepareWrite?:ScoutingCandidatePrepareWrite}){
 const enabled=input.enabled===true;
 const db=createScoutingHostedDatabaseCandidate(input.pool);
 const engine=new ScoutingSettlementTransactionReview(createScoutingSqlStoreHostedCandidate(db,input.writeFence,input.prepareWrite),enabled,undefined,true);
 const repository:ScoutingRepository={
  snapshot:(a,c)=>engine.snapshot(a,c),
  dispatch:i=>engine.dispatch(i.accountId,i.characterId,{...i.command,requestId:i.requestId}),
  claim:i=>engine.claim(i.accountId,i.characterId,{assignmentId:i.assignmentId,requestId:i.requestId}),
  resolve:i=>engine.resolve(i.accountId,i.characterId,i.command),
  migrateAccount:i=>{if(!enabled)throw Error('SCOUTING_MIGRATION_CLOSED');return migrateScoutingHostedCandidate(db,i.accountId);}
 };
 return {repository,handler:createScoutingHttpHandlerReview(new ScoutingHttpApplication(new ScoutingApplicationService(repository,input.cutover)),input.authenticate,enabled)};
}

/** A read-only QA availability probe. Authentication must already have bound
 * the caller to the configured QA account. Do not mount UI until the scoped
 * drain, canonical capture and account mirror have all been verified. */
export async function scoutingHostedQaAvailable(pool:ScoutingPgPool,accountId:string):Promise<boolean>{
 const db=createScoutingHostedDatabaseCandidate(pool);
 return db.transaction(async sql=>{
  await sql.query("select pg_advisory_xact_lock_shared(hashtextextended('scouting-hosted-cutover-v1',0))");
  const rows=(await sql.query<{available:boolean}>(`
   select (q.phase='scouting' and g.phase='legacy' and not g.gates_passed and not r.released
     and s.state#>'{account,explorationProgress}'=jsonb_build_object('version',1,'accountId',a.account_id::text,'xp',a.xp,'retainedSlots',a.retained_slots)
     and s.state#>>'{account,longTermAccountScopeId}'=a.account_id::text) as available
   from private.scouting_hosted_qa_scope_v1 q
   join public.account_exploration_v1 a on a.account_id=q.account_id
   join public.online_game_states s on s.account_id=q.account_id
   cross join private.scouting_hosted_cutover_v1 g cross join public.scouting_runtime_config_v1 r
   where q.singleton and g.singleton and r.singleton and q.account_id=$1`,[accountId])).rows;
  return rows.length===1&&rows[0].available===true;
 });
}
