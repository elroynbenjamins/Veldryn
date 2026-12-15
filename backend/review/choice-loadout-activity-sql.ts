/** Conservative staging save-only guard. Existing reservations are detected
 * from the actual database schema. Never infer idle from absent services.
 * This is not a proof that every production writer uses the account fence.
 * The staging transport cannot affect equipped gear or combat settlement. */
import {CHOICE_ACTIVITY_GUARDS_V2,type ChoiceCanonicalDepsV2} from './choice-loadout-canonical-context';
export type ChoiceActivityFlagsV2={dungeon:boolean;world_boss:boolean;party_event:boolean;guild_pve:boolean;equipment_transfer:boolean};
type Flags=ChoiceActivityFlagsV2;
export const CHOICE_ACTIVITY_SQL_V2=`select
 (exists(select 1 from public.coop_account_reservations where account_id=$1::uuid)
  or exists(select 1 from public.live_dungeon_account_slots where account_id=$1::uuid)) as dungeon,
 exists(select 1 from public.shared_world_world_boss_attempts where account_id=$1::uuid and state='reserved') as world_boss,
 exists(select 1 from private.party_event_boss_loadouts_v2 l join private.party_weekly_event_instances_v2 e on e.id=l.event_id
  where l.account_id=$1::uuid and l.frozen_at is not null and e.ends_at>transaction_timestamp()
    and not exists(select 1 from private.party_event_boss_results_v2 r where r.event_id=l.event_id)) as party_event,
 exists(select 1 from public.guild_pve_attempts_v3 where account_id=$1::uuid and resolved_at is null) as guild_pve,
 (exists(select 1 from private.market_custody_holds_v1 where owner_account_id=$1::uuid and status in ('draft','held'))
  or exists(select 1 from private.market_equipment_escrows_v8 where owner_account_id=$1::uuid and status='held')) as equipment_transfer`;
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
async function readFlags(tx:WorldBossSqlV110,accountId:string,sql:string):Promise<Flags>{
 const q=await tx.query<Flags>(sql,[accountId]);
 const row=q.rows[0];
 if(q.rows.length!==1||!row||(['dungeon','world_boss','party_event','guild_pve','equipment_transfer'] as const).some(x=>typeof row[x]!=='boolean'))throw Error('choice_activity_unavailable');
 return row;
}
const activityEvidence=(row:Flags,scope:Parameters<ChoiceCanonicalDepsV2['readActivity']>[1],game:Parameters<ChoiceCanonicalDepsV2['readActivity']>[2])=>{
 const busyReason=CHOICE_ACTIVITY_GUARDS_V2.find(x=>x!=='combat'&&row[x])??null;
 return {accountId:scope.accountId,characterId:scope.characterId,gameRevision:game.revision,checked:CHOICE_ACTIVITY_GUARDS_V2,busyReason};
};
const readActivityWithSql=(sql:string):ChoiceCanonicalDepsV2['readActivity']=>async(tx,scope,game)=>activityEvidence(await readFlags(tx,scope.accountId,sql),scope,game);

export const readStagingChoiceActivityV2=readActivityWithSql(CHOICE_ACTIVITY_SQL_V2);

// The current production deployment intentionally has the original, hard-disabled
// market but not the private V8 escrow tables. Do not equate missing schema with
// idle. Require the exact closed gate, both validated constraints and absence of
// equipment writer functions before using the legacy query. Any partial upgrade
// or newly enabled market fails closed instead of silently ignoring custody.
export const CHOICE_LEGACY_MARKET_ACTIVITY_SQL_V2=`select
 (exists(select 1 from public.coop_account_reservations where account_id=$1::uuid)
  or exists(select 1 from public.live_dungeon_account_slots where account_id=$1::uuid)) as dungeon,
 exists(select 1 from public.shared_world_world_boss_attempts where account_id=$1::uuid and state='reserved') as world_boss,
 exists(select 1 from private.party_event_boss_loadouts_v2 l join private.party_weekly_event_instances_v2 e on e.id=l.event_id
  where l.account_id=$1::uuid and l.frozen_at is not null and e.ends_at>transaction_timestamp()
    and not exists(select 1 from private.party_event_boss_results_v2 r where r.event_id=l.event_id)) as party_event,
 exists(select 1 from public.guild_pve_attempts_v3 where account_id=$1::uuid and resolved_at is null) as guild_pve,
 exists(select 1 from private.market_custody_holds_v1 where owner_account_id=$1::uuid and status in ('draft','held')) as equipment_transfer`;
export const CHOICE_MARKET_SCHEMA_PROOF_SQL_V2=`select
 to_regclass('private.market_equipment_escrows_v8') is not null as escrow_present,
 to_regclass('private.market_equipment_guard_v8') is not null as equipment_guard_present,
 (select count(*)=1 and coalesce(bool_and(singleton and not trading_enabled and not snapshot_bridge_ready),false) from private.market_runtime_guard_v1) as disabled_row,
 (select count(*)=2 from pg_catalog.pg_constraint where conrelid='private.market_runtime_guard_v1'::regclass and convalidated and
   ((conname='market_runtime_guard_v1_trading_enabled_check' and pg_get_constraintdef(oid)='CHECK ((trading_enabled = false))') or
    (conname='market_runtime_guard_v1_snapshot_bridge_ready_check' and pg_get_constraintdef(oid)='CHECK ((snapshot_bridge_ready = false))'))) as hard_disabled_constraints,
 not exists(select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname in ('private','public') and p.proname like 'market%equipment%') as no_equipment_writers`;
type MarketSchemaProof={escrow_present:boolean;equipment_guard_present:boolean;disabled_row:boolean;hard_disabled_constraints:boolean;no_equipment_writers:boolean};
/** Shared existing-mode predicates with the same fail-closed market schema proof. */
export async function readProductionChoiceActivityFlagsV2(tx:WorldBossSqlV110,accountId:string):Promise<Flags>{
 const proof=await tx.query<MarketSchemaProof>(CHOICE_MARKET_SCHEMA_PROOF_SQL_V2);
 const row=proof.rows[0];
 if(proof.rows.length!==1||!row||[row.escrow_present,row.equipment_guard_present,row.disabled_row,row.hard_disabled_constraints,row.no_equipment_writers].some(v=>typeof v!=='boolean'))throw Error('choice_market_schema_unverified');
 if(row.escrow_present&&row.equipment_guard_present)return readFlags(tx,accountId,CHOICE_ACTIVITY_SQL_V2);
 if(row.escrow_present||row.equipment_guard_present||!row.disabled_row||!row.hard_disabled_constraints||!row.no_equipment_writers)throw Error('choice_market_schema_unverified');
 return readFlags(tx,accountId,CHOICE_LEGACY_MARKET_ACTIVITY_SQL_V2);
}
export const readProductionChoiceActivityV2:ChoiceCanonicalDepsV2['readActivity']=async(tx,scope,game)=>activityEvidence(await readProductionChoiceActivityFlagsV2(tx,scope.accountId),scope,game);
