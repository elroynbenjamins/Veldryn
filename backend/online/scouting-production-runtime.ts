/** Production runtime, independent of the staging QA singleton. */
import {createScoutingHostedDatabaseCandidate,type ScoutingPgPool} from './scouting-hosted-db-candidate';
import {createScoutingSqlStoreProduction} from './scouting-sql-store-review';
import {ScoutingSettlementTransactionReview} from './scouting-settlement-transaction-review';
import {migrateCanonicalScoutingReview} from './scouting-canonical-migration-review';
import {ScoutingApplicationService} from '../src/server/exploration/scouting-application';
import {ScoutingHttpApplication} from '../src/server/exploration/scouting-http-application';
import {createScoutingHttpHandlerReview} from '../src/server/exploration/scouting-http-handler-review';
import type {ScoutingRepository} from '../src/server/exploration/scouting-persistence';
export async function scoutingProductionAvailable(pool:ScoutingPgPool):Promise<boolean>{
 const db=createScoutingHostedDatabaseCandidate(pool,'production');
 return db.transaction(async sql=>{
  await sql.query("select pg_advisory_xact_lock_shared(hashtextextended('scouting-hosted-cutover-v1',0))");
  const rows=(await sql.query<{phase:string;gates_passed:boolean;released:boolean;policy_version:string}>('select g.phase,g.gates_passed,r.released,r.policy_version from private.scouting_hosted_cutover_v1 g cross join public.scouting_runtime_config_v1 r where g.singleton and r.singleton')).rows;
  return rows.length===1&&rows[0].phase==='scouting'&&rows[0].gates_passed===true&&rows[0].released===true&&rows[0].policy_version==='full-scouting-hosted-v1';
 });
}
export function createScoutingProductionRuntime(input:{pool:ScoutingPgPool;accountId:string;rotatingExpeditions?:boolean;authenticate:(authorization:string)=>Promise<{accountId:string}|null>}){
 const db=createScoutingHostedDatabaseCandidate(input.pool,'production');
 const engine=new ScoutingSettlementTransactionReview(createScoutingSqlStoreProduction(db),true,undefined,true,input.rotatingExpeditions===true);
 // The server-authenticated identity binds every SQL transaction. No client
 // account selector, service-role credentials or staging role may enter it.
 const migrate=async(accountId:string)=>{
  if(accountId!==input.accountId)throw Error('scouting_production_owner');
  return db.transaction(async sql=>{
   await sql.query("select pg_advisory_xact_lock_shared(hashtextextended('scouting-hosted-cutover-v1',0))");
   const gate=(await sql.query<{phase:string;gates_passed:boolean;released:boolean;policy_version:string;account_id:string}>("select g.phase,g.gates_passed,r.released,r.policy_version,private.scouting_production_account_v1()::text as account_id from private.scouting_hosted_cutover_v1 g cross join public.scouting_runtime_config_v1 r where g.singleton and r.singleton")).rows;
   if(gate.length!==1||gate[0].account_id!==accountId||gate[0].phase!=='scouting'||!gate[0].gates_passed||!gate[0].released||gate[0].policy_version!=='full-scouting-hosted-v1')throw Error('scouting_production_closed');
   return migrateCanonicalScoutingReview(sql,accountId);
  });
 };
 const repository:ScoutingRepository={
  snapshot:async(a,c)=>{if(a!==input.accountId)throw Error('scouting_production_owner');await migrate(a);return engine.snapshot(a,c);},
  dispatch:i=>engine.dispatch(i.accountId,i.characterId,{...i.command,requestId:i.requestId}),
  claim:i=>engine.claim(i.accountId,i.characterId,{assignmentId:i.assignmentId,requestId:i.requestId}),
  resolve:i=>engine.resolve(i.accountId,i.characterId,i.command),
  migrateAccount:i=>migrate(i.accountId)
 };
 // The transaction's real database gate is authoritative on EVERY call.
 return createScoutingHttpHandlerReview(new ScoutingHttpApplication(new ScoutingApplicationService(repository,()=>({phase:'scouting',releaseGatesPassed:true}))),input.authenticate,true);
}
