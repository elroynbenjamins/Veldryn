/** Staging-only reciprocal guard. Mount in the hosted QA Scouting runtime
 * with the same stable account selector as the World Boss gameplay bridge.
 * Called after the existing account/save locks and before any ledger writes.
 * Reads and idempotent receipts never enter this hook. */
import type {ScoutingCandidateWriteFence} from '../online/scouting-sql-store-review';
import type {WorldBossGameplayDispatchV145} from '../online/gameplay';
export function createWorldBossScoutingFenceV159(select:WorldBossGameplayDispatchV145['selectAccount']):ScoutingCandidateWriteFence{
 return async(sql,accountId,state)=>{
  const mode=await select(accountId);
  if(mode==='normal')return;
  if(mode!=='candidate')throw Error('world_boss_scouting_scope_unverified');
  await sql.query('select world_boss_v110.assert_account_writable_v143($1::uuid)',[accountId]);
  const r=await sql.query<{raid:boolean;gathering:boolean}>(`select
   exists(select 1 from world_boss_v110.accounts where account_id=$1::uuid and doc->'reservation' is not null and doc->'reservation'<>'null'::jsonb) as raid,
   exists(select 1 from world_boss_v110.gathering_activity_snapshots where account_id=$1::uuid) as gathering`,[accountId]);
  if(r.rows.length!==1||typeof r.rows[0].raid!=='boolean'||typeof r.rows[0].gathering!=='boolean')throw Error('world_boss_scouting_authority_unverified');
  const parked=state.otherCharacters??[];
  if(!Array.isArray(parked)||parked.some(p=>!p?.character)||!state.character)throw Error('world_boss_scouting_scope_unverified');
  const occupied=(c:NonNullable<typeof state.character>,a:typeof state.activity)=>!!(a||c.classTraining||c.activityQueue?.length||c.activityQueueCombatRecovery);
  if(r.rows[0].raid||r.rows[0].gathering||occupied(state.character,state.activity)||parked.some(p=>occupied(p.character,p.activity)))throw Error('world_boss_scouting_requires_settlement');
 };
}
