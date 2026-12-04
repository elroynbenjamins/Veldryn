import type {GameState} from '../../apps/mobile/src/core/types';
import {unlockedCharacterSlots} from '../../apps/mobile/src/core/account-roster';
/** Explicitly constructed isolated repository. No production router registration.
 * Database clock and locked save are authoritative; caller's nowMs is ignored. */
import type {ScoutingRepository} from '../src/server/exploration/scouting-persistence';
import type {ScoutingMigrationResult} from '../src/server/exploration/scouting-types';
import type {StarterSqlDatabase} from '../src/server/equipment/equipment-crafting-v2-starter-material-sql-adapter';
import {ScoutingSettlementTransactionReview} from './scouting-settlement-transaction-review';
import {createScoutingSqlStoreReview} from './scouting-sql-store-review';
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
    const guard=(await sql.query<{db:string}>('select current_database() as db')).rows;
    if(guard.length!==1||guard[0].db!=='scouting_review_ci')throw Error('scouting_sql_disposable_only');
    await sql.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[i.accountId]);
    const r=(await sql.query<{result:ScoutingMigrationResult}>('select public.scouting_initialize_review_v1($1,clock_timestamp()) as result',[i.accountId])).rows;
    if(r.length!==1||r[0].result.accountId!==i.accountId)throw Error('scouting_migration_scope');
    const saved=(await sql.query<{state:GameState}>('select state from public.online_game_states where account_id=$1 for update',[i.accountId])).rows;
    if(saved.length!==1||!saved[0].state.character)throw Error('scouting_migration_save_missing');
    // Preserve both explicitly stored historical slots and the canonical
    // earned slot calculation before Exploration is removed from thresholds.
    const retained=Math.max(r[0].result.retainedSlots,unlockedCharacterSlots(saved[0].state));
    if(retained!==r[0].result.retainedSlots){
     const rows=(await sql.query('update public.account_exploration_v1 set retained_slots=$2 where account_id=$1 returning account_id',[i.accountId,retained])).rows;
     if(rows.length!==1)throw Error('scouting_migration_slots_write');
    }
    return {...r[0].result,retainedSlots:retained};
   });
  }
 };
}
