/** Canonical cutover writer; caller must use a pinned transaction and the
 * gameplay account lock. Never initialize from a client-supplied snapshot.
 * Hosted calls must additionally pass the scoped drain gate. */
import type {GameState} from '../../apps/mobile/src/core/types';
import type {StarterSqlTransaction} from '../src/server/equipment/equipment-crafting-v2-starter-material-sql-adapter';
import type {ScoutingMigrationResult} from '../src/server/exploration/scouting-types';
import {scoutingCutoverPreflightReview} from './scouting-cutover-preflight-review';
const fail=(code:string):never=>{throw Error('scouting_migration_'+code);};
const one=<T>(rows:T[]):T=>rows.length===1?rows[0]:fail('row_count');
const uuid=(s:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
const int=(n:unknown)=>{const v=Number(n);if(!Number.isSafeInteger(v)||v<0)return fail('integer');return v;};
type AccountRow={xp:string;level:number;retained_slots:number;source_character_ids:string[];credited_discovery_ids:string[];migrated_at:string};
type AccessRow={character_id:string;retained_region_ids:string[];retained_area_ids:string[];retained_regular_encounter_ids:string[];prerequisite_route_ids:string[];completed_route_ids:string[]};
const sameIds=(a:readonly string[],b:readonly string[])=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
// Only the scoped hosted drain caller or disposable rehearsal can request repair.
type ReconciliationTarget='hosted-drain'|'disposable-review';
export async function migrateCanonicalScoutingReview(sql:StarterSqlTransaction,accountId:string,reconcile?:ReconciliationTarget):Promise<ScoutingMigrationResult>{
 if(!uuid(accountId))return fail('owner');
 await sql.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
 // Also serialize the old migration entrypoint until it is retired.
 await sql.query("select pg_advisory_xact_lock(hashtextextended('scouting-migrate:'||$1::text,0))",[accountId]);
 const saved=one((await sql.query<{state:GameState;character_id:string|null;revision:string}>('select state,character_id,revision::text from public.online_game_states where account_id=$1 for update',[accountId])).rows);
 if(!saved.state?.character||!saved.character_id||saved.state.character.id!==saved.character_id)return fail('save_missing');
 const ids=[saved.character_id,...(saved.state.otherCharacters??[]).map(r=>r.character.id)].sort();
 if(ids.length>5||new Set(ids).size!==ids.length||ids.some(id=>!uuid(id)))return fail('roster');
 const createdAt=new Map<string,number>();
 for(const id of ids){
  const row=one((await sql.query<{id:string;created_at:string}>('select id,created_at::text from public.characters where account_id=$1 and id=$2 for share',[accountId,id])).rows);
  if(row.id!==id)return fail('owner');
  createdAt.set(id,Date.parse(row.created_at));
 }
 const now=int(one((await sql.query<{ms:string}>('select floor(extract(epoch from clock_timestamp())*1000)::bigint::text as ms')).rows).ms);
 const date=new Date(now).toISOString();
 const existing=(await sql.query<AccountRow>('select xp::text,level,retained_slots,source_character_ids,credited_discovery_ids,migrated_at::text from public.account_exploration_v1 where account_id=$1 for update',[accountId])).rows;
 if(existing.length>1)return fail('duplicate_account');
 const access=(await sql.query<AccessRow>('select character_id,retained_region_ids,retained_area_ids,retained_regular_encounter_ids,prerequisite_route_ids,completed_route_ids from public.character_scouting_access_v1 where account_id=$1 for update',[accountId])).rows;
 const known=new Set(access.map(x=>x.character_id));
 // Only the first migration converts old XP/discoveries. Never re-add legacy XP.
 if(existing.length===0){
  if(access.length)return fail('orphan_access');
  const prior=(await sql.query<{n:string}>('select count(*)::text as n from public.scouting_assignments_v1 where account_id=$1',[accountId])).rows;
  if(int(one(prior).n)!==0)return fail('orphan_assignments');
  const preview=scoutingCutoverPreflightReview(accountId,saved.state,now);
  if(!preview.readyForCutover)return fail('legacy_drain_required:'+preview.blockers.join(','));
  const a=preview.account;
  const level=one((await sql.query<{level:number}>('select public.scouting_skill_level_from_xp_v1($1) as level',[a.xp])).rows).level;
  if(level!==a.level)return fail('xp_curve_drift');
  one((await sql.query('insert into public.account_exploration_v1(account_id,xp,level,credited_discovery_ids,retained_slots,source_character_ids,migrated_at,updated_at) values($1,$2,$3,$4,$5,$6::uuid[],$7,$7) returning account_id',[accountId,a.xp,a.level,[...a.creditedDiscoveryIds],a.retainedSlots,[...a.sourceCharacterIds],date])).rows);
  for(const row of preview.characters){
   one((await sql.query('insert into public.character_scouting_access_v1(account_id,character_id,retained_region_ids,retained_area_ids,retained_regular_encounter_ids,prerequisite_route_ids,completed_route_ids,migrated_at,updated_at) values($1,$2,$3,$4,$5,$6,$7,$8,$8) returning character_id',[accountId,row.characterId,[...row.regionIds],[...row.areaIds],[...row.regularEncounterIds],[...row.prerequisiteRouteIds],[...row.completedRouteIds],date])).rows);
  }
  // Install only the read-only account mirror; legacy skills and other save data stay untouched.
  const projected={...saved.state,account:{...saved.state.account,longTermAccountScopeId:accountId,explorationProgress:{version:1,accountId,xp:a.xp,retainedSlots:a.retainedSlots}}};
  one((await sql.query('update public.online_game_states set state=$3::jsonb,revision=revision+1,updated_at=$4 where account_id=$1 and revision=$2 returning revision',[accountId,int(saved.revision),JSON.stringify(projected),date])).rows);
  return {accountId,alreadyMigrated:false,xp:a.xp,level:a.level,retainedSlots:a.retainedSlots,characters:preview.characters.length};
 }
 const a=existing[0];
 const progress=saved.state.account.explorationProgress;
 if(progress==null&&reconcile){
  // Old SQL captures can exist without the canonical save mirror. Repair only
  // a never-used capture after the legacy drain, and require exact access and
  // XP equivalence. Drift is a separate operator reconciliation, not a reset.
  const table=reconcile==='hosted-drain'?'private.scouting_full_history_v1':'scouting_qa.full_history_v1';
  const used=one((await sql.query<{n:string}>('select ((select count(*) from public.scouting_assignments_v1 where account_id=$1)+(select count(*) from public.scouting_claims_v1 where account_id=$1)+(select count(*) from '+table+' where account_id=$1))::text as n',[accountId])).rows);
  if(int(used.n)!==0)return fail('projection_history_exists');
  const preview=scoutingCutoverPreflightReview(accountId,saved.state,now),p=preview.account;
  if(!preview.readyForCutover)return fail('legacy_drain_required:'+preview.blockers.join(','));
  if(p.xp!==int(a.xp)||p.level!==a.level||p.retainedSlots>a.retained_slots||!sameIds(p.sourceCharacterIds,a.source_character_ids)||!sameIds(p.creditedDiscoveryIds,a.credited_discovery_ids))return fail('projection_capture_drift');
  if(access.length!==preview.characters.length||preview.characters.some(c=>{
   const r=access.find(x=>x.character_id===c.characterId);
   return !r||!sameIds(r.retained_region_ids,c.regionIds)||!sameIds(r.retained_area_ids,c.areaIds)||!sameIds(r.retained_regular_encounter_ids,c.regularEncounterIds)||!sameIds(r.prerequisite_route_ids,c.prerequisiteRouteIds)||!sameIds(r.completed_route_ids,c.completedRouteIds);
  }))return fail('projection_access_drift');
  const projected={...saved.state,account:{...saved.state.account,longTermAccountScopeId:accountId,explorationProgress:{version:1,accountId,xp:int(a.xp),retainedSlots:a.retained_slots}}};
  one((await sql.query('update public.online_game_states set state=$3::jsonb,revision=revision+1,updated_at=$4 where account_id=$1 and revision=$2 returning revision',[accountId,int(saved.revision),JSON.stringify(projected),date])).rows);
  return {accountId,alreadyMigrated:true,xp:int(a.xp),level:a.level,retainedSlots:a.retained_slots,characters:ids.length};
 }
 if(!progress||saved.state.account.longTermAccountScopeId!==accountId||progress.version!==1||progress.accountId!==accountId||progress.xp!==int(a.xp)||progress.retainedSlots!==a.retained_slots)return fail('projection_reconciliation_required');
 // A deleted character's historical migration evidence remains; never silently
 // zero a missing historical access row or add a new character's XP a second time.
 if(a.source_character_ids.some(id=>!known.has(id)))return fail('historical_access_missing');
 let added=0;
 const roster=[{character:saved.state.character,skills:saved.state.skills,exploredRouteIds:saved.state.exploredRouteIds,currentRegionId:saved.state.currentRegionId,activity:saved.state.activity},...(saved.state.otherCharacters??[])];
 const missing=roster.filter(row=>!known.has(row.character.id));
 const legacyXp=roster.reduce((sum,row)=>sum+int(row.skills.find(s=>s.skillId==='exploration')?.xp??0),0);
 // New characters can earn legacy tutorial/skill XP before their first board
 // visit. Their server-recorded creation time proves they were not present at
 // cutover; initialize starter access only, never migrate their XP again.
 const migrationTime=Date.parse(a.migrated_at);
 const postMigrationStarter=(row:typeof roster[number])=>{
  const created=createdAt.get(row.character.id)??NaN;
  return Number.isFinite(created)&&Number.isFinite(migrationTime)&&created>migrationTime&&
   !a.source_character_ids.includes(row.character.id)&&row.currentRegionId==='GREENFIELDS'&&
   !(row.exploredRouteIds??[]).length&&row.activity?.kind!=='exploration'&&
   !(row.character.activityQueue??[]).some(x=>x.kind==='exploration');
 };
 const historicalMissing=missing.filter(row=>!postMigrationStarter(row));
 // A verified, already migrated account owns its canonical XP. Historical
 // per-character skill rows can retain a higher sum (including projected
 // account XP from older clients); never add it again or block snapshots.
 // Keep the reconciliation fence for genuinely unmigrated characters.
 if(historicalMissing.some(row=>row.skills.some(s=>s.skillId==='exploration'&&s.xp!==0)||(row.exploredRouteIds??[]).length)||((historicalMissing.length>0||reconcile!==undefined)&&legacyXp>int(a.xp))){
  if(reconcile!=='hosted-drain'&&reconcile!=='disposable-review')return fail('historical_character_reconciliation_required');
  const table=reconcile==='hosted-drain'?'private.scouting_full_history_v1':'scouting_qa.full_history_v1';
  const used=one((await sql.query<{n:string}>('select ((select count(*) from public.scouting_assignments_v1 where account_id=$1)+(select count(*) from public.scouting_claims_v1 where account_id=$1)+(select count(*) from '+table+' where account_id=$1))::text as n',[accountId])).rows);
  if(int(used.n)!==0)return fail('projection_history_exists');
  const preview=scoutingCutoverPreflightReview(accountId,saved.state,now);
  if(!preview.readyForCutover)return fail('legacy_drain_required:'+preview.blockers.join(','));
  const source=preview.characters.filter(row=>a.source_character_ids.includes(row.characterId));
  const sourceRoutes=new Set(source.flatMap(row=>row.completedRouteIds));
  if(source.length!==a.source_character_ids.length||source.reduce((sum,row)=>sum+row.explorationXp,0)<int(a.xp)||a.credited_discovery_ids.some(id=>!sourceRoutes.has(id)))return fail('historical_capture_drift');
  const newcomers=preview.characters.filter(row=>!a.source_character_ids.includes(row.characterId));
  if(newcomers.length!==missing.length||newcomers.some(row=>known.has(row.characterId)))return fail('historical_access_drift');
  const xp=int(preview.account.xp),level=one((await sql.query<{level:number}>('select public.scouting_skill_level_from_xp_v1($1) as level',[xp])).rows).level;
  if(xp<int(a.xp))return fail('historical_capture_drift');
  if(level!==preview.account.level)return fail('xp_curve_drift');
  const slots=Math.max(a.retained_slots,preview.account.retainedSlots);
  one((await sql.query('update public.account_exploration_v1 set xp=$2,level=$3,credited_discovery_ids=$4,retained_slots=$5,source_character_ids=$6::uuid[],updated_at=$7 where account_id=$1 returning account_id',[accountId,xp,level,[...preview.account.creditedDiscoveryIds],slots,[...preview.account.sourceCharacterIds],date])).rows);
  for(const row of newcomers){
   one((await sql.query('insert into public.character_scouting_access_v1(account_id,character_id,retained_region_ids,retained_area_ids,retained_regular_encounter_ids,prerequisite_route_ids,completed_route_ids,migrated_at,updated_at) values($1,$2,$3,$4,$5,$6,$7,$8,$8) returning character_id',[accountId,row.characterId,[...row.regionIds],[...row.areaIds],[...row.regularEncounterIds],[...row.prerequisiteRouteIds],[...row.completedRouteIds],date])).rows);
  }
  const projected={...saved.state,account:{...saved.state.account,explorationProgress:{version:1,accountId,xp,retainedSlots:slots}}};
  one((await sql.query('update public.online_game_states set state=$3::jsonb,revision=revision+1,updated_at=$4 where account_id=$1 and revision=$2 returning revision',[accountId,int(saved.revision),JSON.stringify(projected),date])).rows);
  return {accountId,alreadyMigrated:true,xp,level,retainedSlots:slots,characters:ids.length};
 }
 for(const row of roster){
  const id=row.character.id;
  if(known.has(id))continue;
  if(!postMigrationStarter(row)&&(a.source_character_ids.includes(id)||row.character.level!==1||(row.exploredRouteIds??[]).length||row.skills.some(s=>s.skillId==='exploration'&&s.xp!==0)||row.activity?.kind==='exploration'||(row.character.activityQueue??[]).some(x=>x.kind==='exploration')))return fail('historical_character_reconciliation_required');
  one((await sql.query("insert into public.character_scouting_access_v1(account_id,character_id,retained_region_ids,migrated_at,updated_at) values($1,$2,array['GREENFIELDS'],$3,$3) returning character_id",[accountId,id,date])).rows);
  added++;
 }
 if(added)one((await sql.query('update public.online_game_states set revision=revision+1,updated_at=$3 where account_id=$1 and revision=$2 returning revision',[accountId,int(saved.revision),date])).rows);
 return {accountId,alreadyMigrated:true,xp:int(a.xp),level:a.level,retainedSlots:a.retained_slots,characters:ids.length};
}
