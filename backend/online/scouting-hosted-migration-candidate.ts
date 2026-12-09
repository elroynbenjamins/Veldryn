/** Fresh authoritative capture; never overwrite existing progress or grant rewards. */
import type {GameState} from '../../apps/mobile/src/core/types';
import type {StarterSqlDatabase} from '../src/server/equipment/equipment-crafting-v2-starter-material-sql-adapter';
import type {ScoutingMigrationResult} from '../src/server/exploration/scouting-types';
import {scoutingCutoverPreflightReview} from './scouting-cutover-preflight-review';
const uuid=(s:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
function one<T>(rows:T[]):T{if(rows.length!==1)throw Error('scouting_migration_row_count');return rows[0];}
const sameIds=(a:readonly string[],b:readonly string[])=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
export async function migrateScoutingHostedCandidate(db:StarterSqlDatabase,accountId:string):Promise<ScoutingMigrationResult>{
 if(!uuid(accountId))throw Error('scouting_migration_owner');
 return db.transaction(async sql=>{
  await sql.query("select pg_advisory_xact_lock_shared(hashtextextended('scouting-hosted-cutover-v1',0))");
  const scope=one((await sql.query<{account_id:string;phase:string}>('select account_id,phase from private.scouting_hosted_qa_scope_v1 where singleton')).rows);
  const gate=one((await sql.query<{phase:string;gates_passed:boolean}>('select phase,gates_passed from private.scouting_hosted_cutover_v1 where singleton')).rows);
  const runtime=one((await sql.query<{released:boolean}>('select released from public.scouting_runtime_config_v1 where singleton')).rows);
  if(scope.account_id!==accountId||scope.phase!=='drain'||gate.phase!=='legacy'||gate.gates_passed!==false||runtime.released!==false)throw Error('scouting_migration_closed');
  await sql.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
  const save=one((await sql.query<{state:GameState;character_id:string}>('select state,character_id from public.online_game_states where account_id=$1 for update',[accountId])).rows);
  if(!save.state.character||save.state.character.id!==save.character_id)throw Error('scouting_migration_active_character');
  const now=Number(one((await sql.query<{ms:string}>('select floor(extract(epoch from clock_timestamp())*1000)::bigint::text as ms')).rows).ms);
  const preview=scoutingCutoverPreflightReview(accountId,save.state,now);
  if(!preview.readyForCutover)throw Error('scouting_legacy_drain_required');
  const a=preview.account;
  const existing=(await sql.query<{xp:string;level:number;retained_slots:number;source_character_ids:string[];credited_discovery_ids:string[]}>('select xp::text,level,retained_slots,source_character_ids,credited_discovery_ids from public.account_exploration_v1 where account_id=$1 for update',[accountId])).rows;
  if(existing.length){
   const old=one(existing);
   const access=(await sql.query<{character_id:string;retained_region_ids:string[];retained_area_ids:string[];retained_regular_encounter_ids:string[];prerequisite_route_ids:string[];completed_route_ids:string[]}>('select character_id,retained_region_ids,retained_area_ids,retained_regular_encounter_ids,prerequisite_route_ids,completed_route_ids from public.character_scouting_access_v1 where account_id=$1 for update',[accountId])).rows;
   if(Number(old.xp)!==a.xp||old.level!==a.level||old.retained_slots<a.retainedSlots||!sameIds(old.source_character_ids,a.sourceCharacterIds)||!sameIds(old.credited_discovery_ids,a.creditedDiscoveryIds)||access.length!==preview.characters.length||preview.characters.some(c=>{const r=access.find(x=>x.character_id===c.characterId);return !r||!sameIds(r.retained_region_ids,c.regionIds)||!sameIds(r.retained_area_ids,c.areaIds)||!sameIds(r.retained_regular_encounter_ids,c.regularEncounterIds)||!sameIds(r.prerequisite_route_ids,c.prerequisiteRouteIds)||!sameIds(r.completed_route_ids,c.completedRouteIds);}))throw Error('scouting_migration_existing_capture_drift');
   return {accountId,alreadyMigrated:true,xp:a.xp,level:a.level,retainedSlots:old.retained_slots,characters:access.length};
  }
  one((await sql.query('insert into public.account_exploration_v1(account_id,xp,level,credited_discovery_ids,retained_slots,source_character_ids,migrated_at) values($1,$2,$3,$4,$5,$6,$7) returning account_id',[accountId,a.xp,a.level,[...a.creditedDiscoveryIds],a.retainedSlots,[...a.sourceCharacterIds],new Date(now).toISOString()])).rows);
  for(const c of preview.characters)one((await sql.query('insert into public.character_scouting_access_v1(account_id,character_id,retained_region_ids,retained_area_ids,retained_regular_encounter_ids,prerequisite_route_ids,completed_route_ids,migrated_at) values($1,$2,$3,$4,$5,$6,$7,$8) returning character_id',[accountId,c.characterId,[...c.regionIds],[...c.areaIds],[...c.regularEncounterIds],[...c.prerequisiteRouteIds],[...c.completedRouteIds],new Date(now).toISOString()])).rows);
  return {accountId,alreadyMigrated:false,xp:a.xp,level:a.level,retainedSlots:a.retainedSlots,characters:preview.characters.length};
 });
}
