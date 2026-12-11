/** Explicitly constructed isolated repository. No production router registration.
 * Database clock and locked save are authoritative; caller's nowMs is ignored. */
import type {ScoutingRepository} from '../src/server/exploration/scouting-persistence';
import type {StarterSqlDatabase} from '../src/server/equipment/equipment-crafting-v2-starter-material-sql-adapter';
import {ScoutingSettlementTransactionReview} from './scouting-settlement-transaction-review';
import {createScoutingSqlStoreReview} from './scouting-sql-store-review';
import {migrateCanonicalScoutingReview} from './scouting-canonical-migration-review';
export function createScoutingSqlRepositoryReview(db:StarterSqlDatabase,enabled=false):ScoutingRepository{
 const engine=new ScoutingSettlementTransactionReview(createScoutingSqlStoreReview(db),enabled);
 return {
  snapshot:(a,c)=>engine.snapshot(a,c),
  dispatch:i=>engine.dispatch(i.accountId,i.characterId,{...i.command,requestId:i.requestId}),
  claim:i=>engine.claim(i.accountId,i.characterId,{assignmentId:i.assignmentId,requestId:i.requestId}),
  resolve:i=>engine.resolve(i.accountId,i.characterId,i.command),
  async migrateAccount(i){
   if(!enabled)throw Error('SCOUTING_MIGRATION_CLOSED');
   return db.transaction(async sql=>{
    const guard=(await sql.query<{db:string;released:boolean}>('select current_database() as db,coalesce((select released from public.scouting_runtime_config_v1 where singleton),false) as released')).rows;
    if(guard.length!==1||guard[0].db!=='scouting_review_ci'||guard[0].released!==true)throw Error('scouting_sql_disposable_only');
    return migrateCanonicalScoutingReview(sql,i.accountId);
   });
  }
 };
}
