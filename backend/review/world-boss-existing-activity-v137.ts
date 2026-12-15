/** V137 review bridge to EXISTING reservation tables, not new inferred
 * activity state. Only use after the reciprocal reservation guard candidate
 * is installed and the host has verified every entry path. No production host.
 */
import type {WorldBossExternalActivityReadersV136} from './world-boss-activity-fence-v136';
import {createWorldBossActivityPortsV136} from './world-boss-activity-fence-v136';
import {readProductionChoiceActivityFlagsV2} from './choice-loadout-activity-sql';
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
export const WORLD_BOSS_EXISTING_MODE_AUTHORITY_V137_LIVE=false as const;
type Input=Parameters<WorldBossExternalActivityReadersV136['dungeon']>[0];
const fail=(code:string):never=>{throw Error('world_boss_v110_'+code);};
type Dependencies={
 /** Must independently verify regional/story and remaining combat custody
  * including their actual write fences. Never supply constant idle readers. */
 regionalFinalBoss:WorldBossExternalActivityReadersV136['regional_final_boss'];
 otherCombat:WorldBossExternalActivityReadersV136['other_combat'];
 /** Deployment-owned certification, checked on the current transaction.
  * The bundled guard protects known relational reservation tables only. */
 verifyReciprocalWriters:(sql:WorldBossSqlV110)=>Promise<boolean>;
};
async function requireGuard(sql:WorldBossSqlV110,deps:Dependencies){
 const r=await sql.query<{ready:boolean;isolation:string}>("select world_boss_v110.external_guards_present_v137() as ready,current_setting('transaction_isolation') as isolation",[]);
 if(r.rows.length!==1||r.rows[0].ready!==true||r.rows[0].isolation!=='read committed'||await deps.verifyReciprocalWriters(sql)!==true)return fail('activity_authority_unverified');
}
async function existing(input:Input,deps:Dependencies){
 await requireGuard(input.sql,deps);
 // Already under party-account. Do not WAIT for the reverse-order co-op
 // lock: a co-op writer can hold it before its reciprocal guard runs.
 const lock=await input.sql.query<{locked:boolean}>("select pg_try_advisory_xact_lock(hashtextextended('online-coop:'||$1::text,0)) as locked",[input.accountId]);
 if(lock.rows.length!==1||lock.rows[0].locked!==true)return fail('activity_authority_unverified');
 const flags=await readProductionChoiceActivityFlagsV2(input.sql,input.accountId);
 // Include authoritative live access and queue rows, not just the lock table.
 const r=await input.sql.query<{active:boolean}>(`select (
 exists(select 1 from public.coop_run_access_memberships a join public.expedition_runs r on r.id=a.run_id
  where a.account_id=$1::uuid and a.active and r.status='active')
 or exists(select 1 from public.matchmaking_tickets where account_id=$1::uuid and mode='live' and status in ('queued','reserved','matched'))
 ) as active`,[input.accountId]);
 if(r.rows.length!==1||typeof r.rows[0].active!=='boolean')return fail('activity_authority_unverified');
 return {...flags,dungeon:flags.dungeon||r.rows[0].active};
}
const evidence=<M extends keyof WorldBossExternalActivityReadersV136>(i:Input,mode:M,busy:boolean)=>({
 accountId:i.accountId,characterId:i.characterId,gameRevision:i.gameRevision,mode,busy,
 // These are account-wide conservative fences, so a busy mode also
 // blocks any selected companion rather than guessing its frozen roster.
 ...(i.companionId?{companionId:i.companionId,companionBusy:busy}:{})
});
export function createExistingWorldBossActivityPortsV137(deps:Dependencies){
 if(!deps||typeof deps.regionalFinalBoss!=='function'||typeof deps.otherCombat!=='function'||typeof deps.verifyReciprocalWriters!=='function')return fail('activity_authority_unverified');
 const external:WorldBossExternalActivityReadersV136={
  dungeon:async i=>evidence(i,'dungeon',(await existing(i,deps)).dungeon),
  guild_boss:async i=>evidence(i,'guild_boss',(await existing(i,deps)).guild_pve),
  party_event:async i=>evidence(i,'party_event',(await existing(i,deps)).party_event),
  regional_final_boss:deps.regionalFinalBoss,
  other_combat:async i=>{
   const f=await existing(i,deps),e=await deps.otherCombat(i);
   if(!e||e.mode!=='other_combat'||e.accountId!==i.accountId||e.characterId!==i.characterId||e.gameRevision!==i.gameRevision||typeof e.busy!=='boolean'||i.companionId&&(e.companionId!==i.companionId||typeof e.companionBusy!=='boolean'))return fail('activity_authority_unverified');
   return {...e,busy:e.busy||f.world_boss||f.equipment_transfer,...(i.companionId?{companionBusy:e.companionBusy===true||f.world_boss||f.equipment_transfer}:{})};
  }
 };
 return createWorldBossActivityPortsV136(external);
}
