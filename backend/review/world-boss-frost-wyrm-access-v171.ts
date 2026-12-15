/** Candidate-only server access. The caller owns the locked canonical save,
 * account/receipt lock and trusted encounter selection. No client RPC or new
 * database writer; do not broaden the existing Sunscar access function. */
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
export async function frostWyrmCandidateAccessV171(sql:WorldBossSqlV110,accountId:string,characterId:string){
 const rows=await sql.query<{level:number;active_version:string|null;zone_active:boolean;boss_active:boolean;story_completed:number}>(`
  select c.level,
   a.content_version as active_version,
   exists(select 1 from public.active_region_content_records_v21 r where r.region_id='REG_003' and r.content_version=a.content_version and r.record_type='zone' and r.record_id='ZONE_015') as zone_active,
   exists(select 1 from public.active_region_content_records_v21 r where r.region_id='REG_003' and r.content_version=a.content_version and r.record_type='boss' and r.record_id='BOSS_003' and r.payload->>'zoneId'='ZONE_015') as boss_active,
   coalesce(p.story_completed,0) as story_completed
  from public.characters c
  join public.online_game_states s on s.account_id=c.account_id and s.character_id=c.id
  left join public.region_content_active_v21 a on a.region_id='REG_003'
  left join public.region_progress_v21 p on p.account_id=c.account_id and p.region_id='REG_003' and p.content_version=a.content_version
  where c.account_id=$1::uuid and c.id=$2::uuid`,[accountId,characterId]);
 if(rows.rows.length!==1)return {allowed:false,reason:'character_not_owned'};
 const r=rows.rows[0];
 if(!Number.isSafeInteger(r.level)||r.level<60)return {allowed:false,reason:'character_below_level'};
 if(!r.active_version||r.zone_active!==true)return {allowed:false,reason:'regional_zone_not_active'};
 if(r.boss_active!==true)return {allowed:false,reason:'regional_encounter_not_active'};
 if(!Number.isSafeInteger(r.story_completed)||r.story_completed<8||r.story_completed>10)return {allowed:false,reason:'regional_story_locked'};
 return {allowed:true,storyCompleted:r.story_completed,contentType:'boss',contentVersion:r.active_version};
}
