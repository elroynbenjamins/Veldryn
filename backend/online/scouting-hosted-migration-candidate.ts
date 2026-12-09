/** Fresh authoritative capture; never overwrite existing progress or grant rewards. */
import type {StarterSqlDatabase} from '../src/server/equipment/equipment-crafting-v2-starter-material-sql-adapter';
import type {ScoutingMigrationResult} from '../src/server/exploration/scouting-types';
import {migrateCanonicalScoutingReview} from './scouting-canonical-migration-review';
const uuid=(s:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
function one<T>(rows:T[]):T{if(rows.length!==1)throw Error('scouting_migration_row_count');return rows[0];}
export async function migrateScoutingHostedCandidate(db:StarterSqlDatabase,accountId:string):Promise<ScoutingMigrationResult>{
 if(!uuid(accountId))throw Error('scouting_migration_owner');
 return db.transaction(async sql=>{
  await sql.query("select pg_advisory_xact_lock_shared(hashtextextended('scouting-hosted-cutover-v1',0))");
  const scope=one((await sql.query<{account_id:string;phase:string}>('select account_id,phase from private.scouting_hosted_qa_scope_v1 where singleton')).rows);
  const gate=one((await sql.query<{phase:string;gates_passed:boolean}>('select phase,gates_passed from private.scouting_hosted_cutover_v1 where singleton')).rows);
  const runtime=one((await sql.query<{released:boolean}>('select released from public.scouting_runtime_config_v1 where singleton')).rows);
  if(scope.account_id!==accountId||scope.phase!=='drain'||gate.phase!=='legacy'||gate.gates_passed!==false||runtime.released!==false)throw Error('scouting_migration_closed');
  return migrateCanonicalScoutingReview(sql,accountId,'hosted-drain');
 });
}
