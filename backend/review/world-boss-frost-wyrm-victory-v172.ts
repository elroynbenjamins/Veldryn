/** First-clear journal progress only. Caller owns the regional and party
 * account locks and the receipt row in the same transaction as resolution.
 * No client victory input and no arbitrary inventory or save mutation. */
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import {FROST_WYRM_REGIONAL_ENCOUNTER_ID_V171,FROST_WYRM_STORY_BALANCE_VERSION_V171} from '../src/server/combat/regional-combat-runtime-v1';
const fail=():never=>{throw Error('world_boss_v110_frost_wyrm_victory_unverified');};
export async function settleFrostWyrmVictoryV172(sql:WorldBossSqlV110,accountId:string,receiptId:string){
 const proof=await sql.query<{content_version:string}>(`
  select r.player_definition->>'frostmarchContentVersion' as content_version
  from public.regional_combat_receipts_v1 r
  where r.account_id=$1::uuid and r.receipt_id=$2::uuid and r.encounter_id=$3
    and r.zone_id='ZONE_015' and r.content_id='BOSS_003' and r.encounter_kind='regional_boss'
    and r.player_definition->>'storyBossBalanceVersion'=$4
    and r.completed_at is not null and r.result->'victory'='true'::jsonb
    and r.result->>'receiptId'=r.receipt_id::text
  for update`,[accountId,receiptId,FROST_WYRM_REGIONAL_ENCOUNTER_ID_V171,FROST_WYRM_STORY_BALANCE_VERSION_V171]);
 const version=proof.rows[0]?.content_version;
 if(proof.rows.length!==1||typeof version!=='string'||!version)return fail();
 // Completed duplicate receipts may return already-earned progress even
 // after content rotation. Never grant a new milestone to a different version.
 const earned=await sql.query<{story_completed:number;boss_mastery_tier:number}>(`select story_completed,boss_mastery_tier from public.region_progress_v21 where account_id=$1::uuid and region_id='REG_003' and content_version=$2 for update`,[accountId,version]);
 if(earned.rows.length===1&&earned.rows[0].story_completed>=9&&earned.rows[0].story_completed<=10&&earned.rows[0].boss_mastery_tier>=1&&earned.rows[0].boss_mastery_tier<=4)return {storyCompleted:earned.rows[0].story_completed,bossMasteryTier:earned.rows[0].boss_mastery_tier};
 const active=await sql.query<{content_version:string}>(`select a.content_version from public.region_content_active_v21 a
  join public.region_content_manifests_v20 m on m.content_version=a.content_version and m.region_id=a.region_id and m.state='published'
  where a.region_id='REG_003' and a.content_version=$1 for share of a,m`,[version]);
 if(active.rows.length!==1)return fail();
 const prior=await sql.query<{story_completed:number;boss_mastery_tier:number}>(`select story_completed,boss_mastery_tier from public.region_progress_v21
  where account_id=$1::uuid and region_id='REG_003' and content_version=$2 for update`,[accountId,version]);
 const p=prior.rows[0];
 if(prior.rows.length!==1||!Number.isSafeInteger(p.story_completed)||p.story_completed<8||p.story_completed>10||!Number.isSafeInteger(p.boss_mastery_tier)||p.boss_mastery_tier<0||p.boss_mastery_tier>4)return fail();
 const storyCompleted=Math.max(9,p.story_completed),bossMasteryTier=Math.max(1,p.boss_mastery_tier);
 if(storyCompleted!==p.story_completed||bossMasteryTier!==p.boss_mastery_tier){
  const next=await sql.query<{story_completed:number;boss_mastery_tier:number}>(`update public.region_progress_v21 set story_completed=$3,boss_mastery_tier=$4,updated_at=now()
    where account_id=$1::uuid and region_id='REG_003' and content_version=$2 returning story_completed,boss_mastery_tier`,[accountId,version,storyCompleted,bossMasteryTier]);
  if(next.rows.length!==1||next.rows[0].story_completed!==storyCompleted||next.rows[0].boss_mastery_tier!==bossMasteryTier)return fail();
 }
 return {storyCompleted,bossMasteryTier};
}
