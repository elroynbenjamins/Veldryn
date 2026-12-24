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
/** The player only ever sees "retry", so the log is where the reason of a refused action is found.
 * Only fixed codes are written: never an id, a player's text or a database message. */
export async function logScoutingFailure<T>(operation:'dispatch'|'claim'|'resolve',run:()=>Promise<T>):Promise<T>{
 try{return await run();}
 catch(error){
  const e=error as {message?:unknown;code?:unknown}|null,message=typeof e?.message==='string'?e.message:'';
  const category=message.length<=80&&/^[A-Za-z]+(?:_[A-Za-z]+)+$/.test(message)?message:'unexpected';
  const sqlstate=typeof e?.code==='string'&&/^[0-9A-Z]{5}$/.test(e.code)?e.code:undefined;
  console.error(JSON.stringify({event:'scouting_action_failure',operation,category,sqlstate}));
  throw error;
 }
}
export function createScoutingProductionRuntime(input:{pool:ScoutingPgPool;accountId:string;rotatingExpeditions?:boolean;/** False for an app that does not know the rolled requirements. */expeditionRequirements?:boolean;authenticate:(authorization:string)=>Promise<{accountId:string}|null>}){
 const db=createScoutingHostedDatabaseCandidate(input.pool,'production');
 const engine=new ScoutingSettlementTransactionReview(createScoutingSqlStoreProduction(db),true,undefined,true,input.rotatingExpeditions===true,{rolloutSettlement:true,ignoreRolledRequirements:input.expeditionRequirements===false});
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
  snapshot:async(a,c)=>{
   if(a!==input.accountId)throw Error('scouting_production_owner');
   let stage='migration';
   try{
    const migrated=await migrate(a);stage='snapshot';
    const projected=await engine.snapshot(a,c);
    // The app still holds the gameplay save from before this read. Say so once,
    // or its next command is refused as stale.
    return migrated.gameplayRevisionChanged?{...projected,gameplayRevisionChanged:true}:projected;
   }
   catch(error){
    const e=error as {message?:unknown;code?:unknown;name?:unknown};
    const message=typeof e?.message==='string'?e.message:'';
    const category=/^(?:scouting_(?:sql|save|migration|production|database)_[a-z0-9_]+|invalid_expedition_[a-z0-9_]+|owner_or_clock_invalid|SCOUTING_UNAVAILABLE)$/.test(message)?message:'unexpected';
    const sqlstate=typeof e?.code==='string'&&/^[0-9A-Z]{5}$/.test(e.code)?e.code:undefined;
    console.error(JSON.stringify({event:'scouting_snapshot_failure',stage,category,sqlstate}));
    throw error;
   }
  },
  dispatch:i=>logScoutingFailure('dispatch',()=>engine.dispatch(i.accountId,i.characterId,{...i.command,requestId:i.requestId})),
  claim:i=>logScoutingFailure('claim',()=>engine.claim(i.accountId,i.characterId,{assignmentId:i.assignmentId,requestId:i.requestId})),
  resolve:i=>logScoutingFailure('resolve',()=>engine.resolve(i.accountId,i.characterId,i.command)),
  migrateAccount:i=>migrate(i.accountId)
 };
 // The transaction's real database gate is authoritative on EVERY call.
 return createScoutingHttpHandlerReview(new ScoutingHttpApplication(new ScoutingApplicationService(repository,()=>({phase:'scouting',releaseGatesPassed:true}))),input.authenticate,true);
}
