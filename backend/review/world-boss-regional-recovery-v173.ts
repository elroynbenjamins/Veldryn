/** Server-owned pending receipt discovery and narrow first-clear save mirror.
 * Caller owns party-account, regional-combat and (for victory) receipt locks. */
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import type {RegionalPendingReceiptV173} from '../online/regional-combat';
import {regionalCombatCatalogEntryV1,FROST_WYRM_REGIONAL_ENCOUNTER_ID_V171,FROST_WYRM_STORY_BALANCE_VERSION_V171} from '../src/server/combat/regional-combat-runtime-v1';
import {lockedSave,writeSave} from './world-boss-economy-v120';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
const fail=():never=>{throw Error('world_boss_v110_regional_recovery_unverified');};
const digest=(v:unknown)=>enemyV2SnapshotDigest(v??null);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function readPendingRegionalReceiptsV173(sql:WorldBossSqlV110,accountId:string):Promise<RegionalPendingReceiptV173[]>{
 const r=await sql.query<{receipt_id:string;character_id:string;encounter_id:string;request_id:string;zone_id:string;content_id:string;encounter_kind:string;tonic_id:string|null}>(`
 select r.receipt_id::text,r.character_id::text,r.encounter_id,r.request_id,r.zone_id,r.content_id,r.encounter_kind,r.player_definition->>'storyBossTonicId' as tonic_id
 from public.regional_combat_receipts_v1 r where r.account_id=$1::uuid and
 (r.result is null or r.completed_at is null or
 (r.result->'victory'='true'::jsonb and
 ((r.zone_id='ZONE_006' and r.encounter_kind='standard') or (r.zone_id in ('ZONE_007','ZONE_008','ZONE_009') and r.encounter_kind='elite') or (r.zone_id='ZONE_010' and r.encounter_kind='regional_boss'))
 and not exists(select 1 from public.gem_regional_settlements_v1 g where g.account_id=r.account_id and g.receipt_key='regional:'||r.receipt_id::text and g.source_id=r.zone_id)))
 order by r.created_at,r.receipt_id limit 51`,[accountId]);
 if(r.rows.length>50)return fail();
 return r.rows.map(row=>{
  const e=regionalCombatCatalogEntryV1(row.encounter_id);
  if(!e||e.zoneId!==row.zone_id||e.contentId!==row.content_id||e.kind!==row.encounter_kind||!uuid.test(row.receipt_id)||!uuid.test(row.character_id)||!/^[A-Za-z0-9_-]{8,128}$/.test(row.request_id)||row.tonic_id!==null&&!/^[A-Z_]{2,64}$/.test(row.tonic_id))return fail();
  return {receiptId:row.receipt_id,characterId:row.character_id,encounterId:row.encounter_id,requestId:row.request_id,tonicId:row.tonic_id};
 });
}
export async function syncFrostWyrmCharacterV173(sql:WorldBossSqlV110,accountId:string,characterId:string,receiptId:string){
 const proof=await sql.query<{valid:boolean}>(`select exists(select 1 from public.regional_combat_receipts_v1 r where r.account_id=$1::uuid and r.character_id=$2::uuid and r.receipt_id=$3::uuid and r.encounter_id=$4 and r.zone_id='ZONE_015' and r.content_id='BOSS_003' and r.encounter_kind='regional_boss' and r.player_definition->>'storyBossBalanceVersion'=$5 and r.completed_at is not null and r.result->'victory'='true'::jsonb and r.result->>'receiptId'=r.receipt_id::text) as valid`,[accountId,characterId,receiptId,FROST_WYRM_REGIONAL_ENCOUNTER_ID_V171,FROST_WYRM_STORY_BALANCE_VERSION_V171]);
 if(proof.rows.length!==1||proof.rows[0].valid!==true)return fail();
 const save=await lockedSave(sql,accountId),state=save.state,parked=state.otherCharacters??[];
 if(!state.character||new Set([state.character.id,...parked.map(p=>p.character.id)]).size!==parked.length+1)return fail();
 const flags=save.characterId===characterId?state.defeatedBossIds:parked.find(p=>p.character.id===characterId)?.defeatedBossIds;
 if(Array.isArray(flags)&&flags.includes('BOSS_003'))return;
 // No hidden switch, claim, or credit to the currently selected wrong hero.
 if(save.characterId!==characterId||!Array.isArray(flags)||flags.some(f=>typeof f!=='string')||state.activity||state.character.classTraining||parked.some(p=>p.activity||p.character.classTraining))return fail();
 const busy=await sql.query<{busy:boolean}>(`select exists(select 1 from world_boss_v110.gathering_activity_snapshots where account_id=$1::uuid) or exists(select 1 from world_boss_v110.accounts where account_id=$1::uuid and doc->'reservation' is not null and doc->'reservation'<>'null'::jsonb) as busy`,[accountId]);
 if(busy.rows.length!==1||busy.rows[0].busy!==false)return fail();
 const next={...state,defeatedBossIds:[...flags,'BOSS_003']};
 const revision=await writeSave(sql,accountId,{...save,state:next});
 const readback=await lockedSave(sql,accountId);
 if(readback.revision!==revision||readback.characterId!==characterId||readback.characterGold!==save.characterGold||digest(readback.state)!==digest(next))return fail();
}
