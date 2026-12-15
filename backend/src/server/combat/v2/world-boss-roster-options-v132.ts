/** Read-only raid roster presentation. Saved metadata is not eligibility:
 * only the real configured scheduled reader may confirm a character.
 * Attack still freezes and validates the whole selected roster again. */
import type {WorldBossCharacterReaderV110,WorldBossSqlV110} from './world-boss-roster-live-v110';
import {CLASS_NAMES_V2,CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export interface WorldBossRosterOptionV132{characterId:string;name:string;classId:string;role:string;level:number;unavailableReason?:string;}
export async function readWorldBossRosterOptionsV132(sql:WorldBossSqlV110,accountId:string,reader?:WorldBossCharacterReaderV110):Promise<WorldBossRosterOptionV132[]>{
 if(!UUID.test(accountId))throw Error('world_boss_v110_invalid_scope');
 const r=await sql.query<{state:unknown;owned:unknown}>("select s.state,coalesce((select jsonb_agg(c.id::text order by c.id) from public.characters c where c.account_id=$1::uuid),'[]'::jsonb) as owned from public.online_game_states s where s.account_id=$1::uuid",[accountId]);
 if(r.rows.length!==1)throw Error('world_boss_v110_account_save_missing');
 const decode=(x:unknown)=>typeof x==='string'?JSON.parse(x):x;
 const state=decode(r.rows[0].state),ids=decode(r.rows[0].owned);
 if(!obj(state)||!Array.isArray(ids)||ids.length>50)throw Error('world_boss_v110_account_save_invalid');
 const saved=[state.character,...(Array.isArray(state.otherCharacters)?state.otherCharacters.map(x=>obj(x)?x.character:null):[])];
 const rows:WorldBossRosterOptionV132[]=[];
 for(const id of ids){
  const c=saved.find(x=>obj(x)&&x.id===id);
  if(!obj(c)||typeof id!=='string'||!UUID.test(id))continue;
  const classId=(Object.keys(CLASS_ROLES_V2) as ClassIdV2[]).find(k=>c.classId===k||c.classId===CLASS_NAMES_V2[k]);
  if(!classId||typeof c.level!=='number'||!Number.isSafeInteger(c.level)||c.level<1)continue;
  const row:WorldBossRosterOptionV132={characterId:id,name:typeof c.name==='string'&&c.name.trim()?c.name.trim().slice(0,64):CLASS_NAMES_V2[classId],classId,role:CLASS_ROLES_V2[classId],level:c.level};
  if(!reader)row.unavailableReason='Raid eligibility unavailable';
  else try{
   const read=await reader.read({accountId,characterIds:[id]});
   if(read.length!==1||read[0].characterId!==id||read[0].classId!==classId||read[0].level!==c.level)row.unavailableReason='Character changed; refresh';
  }catch(e){
   if(!(e instanceof Error)||!/^world_boss_v110_[a-z0-9_]+$/.test(e.message))throw e;
   row.unavailableReason='Character or loadout unavailable';
  }
  rows.push(row);
 }
 return rows;
}
