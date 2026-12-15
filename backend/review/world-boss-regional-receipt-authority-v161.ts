/** Real regional receipt custody, including the result->gem settlement gap.
 * The caller already holds party-account and the canonical save row. Never
 * wait for the reverse-order regional lock while holding either. */
import type {WorldBossExternalActivityReadersV136} from './world-boss-activity-fence-v136';
type Reader=WorldBossExternalActivityReadersV136['regional_final_boss'];
const fail=():never=>{throw Error('world_boss_v110_regional_authority_unverified');};
export function withWorldBossRegionalReceiptAuthorityV161(other:Reader):Reader{
 if(typeof other!=='function')return fail();
 return async input=>{
  const {sql,accountId,characterId,gameRevision,companionId}=input;
  const guard=await sql.query<{ready:boolean;locked:boolean}>("select world_boss_v110.regional_receipt_guards_present_v161() as ready,pg_try_advisory_xact_lock(hashtextextended('regional-combat:'||$1::text,0)) as locked",[accountId]);
  if(guard.rows.length!==1||guard.rows[0].ready!==true||guard.rows[0].locked!==true)return fail();
  // Known eligible sources match regionalGemSourceForEncounterV1. Do not
  // confuse a completed win with an already settled reward. No timeout or
  // age filter: an interrupted reward claim must remain recoverable.
  const r=await sql.query<{busy:boolean}>(`select exists(
   select 1 from public.regional_combat_receipts_v1 r where r.account_id=$1::uuid and (
    r.result is null or r.completed_at is null or
    (r.result->'victory'='true'::jsonb and
     ((r.zone_id='ZONE_006' and r.encounter_kind='standard') or
      (r.zone_id in ('ZONE_007','ZONE_008','ZONE_009') and r.encounter_kind='elite') or
      (r.zone_id='ZONE_010' and r.encounter_kind='regional_boss'))
     and not exists(select 1 from public.gem_regional_settlements_v1 g where g.account_id=r.account_id and g.receipt_key='regional:'||r.receipt_id::text and g.source_id=r.zone_id))
   )) as busy`,[accountId]);
  if(r.rows.length!==1||typeof r.rows[0].busy!=='boolean')return fail();
  const e=await other(input);
  if(!e||e.mode!=='regional_final_boss'||e.accountId!==accountId||e.characterId!==characterId||e.gameRevision!==gameRevision||typeof e.busy!=='boolean'||companionId&&(e.companionId!==companionId||typeof e.companionBusy!=='boolean'))return fail();
  return {...e,busy:e.busy||r.rows[0].busy,...(companionId?{companionBusy:e.companionBusy===true||r.rows[0].busy}:{})};
 };
}
