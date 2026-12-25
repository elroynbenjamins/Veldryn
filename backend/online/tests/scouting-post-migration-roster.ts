import assert from 'node:assert/strict';
import {migrateCanonicalScoutingReview} from '../scouting-canonical-migration-review';
import type {StarterSqlTransaction} from '../../src/server/equipment/equipment-crafting-v2-starter-material-sql-adapter';
const account='11111111-1111-4111-8111-111111111111', main='22222222-2222-4222-8222-222222222222', newcomer='33333333-3333-4333-8333-333333333333';
function fixture(input:{created?:string;routes?:string[];activity?:string;region?:string;xp?:number;level?:number;queue?:string[]}={}){
 const row={character:{id:newcomer,level:input.level??3,activityQueue:(input.queue??[]).map(kind=>({kind}))},skills:[{skillId:'exploration',xp:input.xp??527}],exploredRouteIds:input.routes??[],currentRegionId:input.region??'GREENFIELDS',activity:{kind:input.activity??'herbalism'}};
 const game={character:{id:main,level:38},skills:[{skillId:'exploration',xp:407866}],exploredRouteIds:['SCOUT_KINGS_ROAD'],currentRegionId:'SUNSCAR',account:{longTermAccountScopeId:account,explorationProgress:{version:1,accountId:account,xp:407866,retainedSlots:1}},otherCharacters:[row]};
 const writes:string[]=[];let inserted=false;
 const sql={query:async (q:string,args:unknown[]=[])=>{
  if(q.includes('pg_advisory_xact_lock'))return {rows:[]};
  if(q.startsWith('select state,character_id,revision'))return {rows:[{state:game,character_id:main,revision:'1'}]};
  if(q.startsWith('select id,created_at::text'))return {rows:[{id:args[1],created_at:args[1]===main?'2026-12-01T00:00:00Z':input.created??'2026-12-18T01:24:43Z'}]};
  if(q.includes('extract(epoch from clock_timestamp())'))return {rows:[{ms:'1797692400000'}]};
  if(q.startsWith('select xp::text,level,retained_slots'))return {rows:[{xp:'407866',level:22,retained_slots:1,source_character_ids:[main],credited_discovery_ids:['SCOUT_KINGS_ROAD'],migrated_at:'2026-12-10T10:22:47Z'}]};
  if(q.startsWith('select character_id,retained_region_ids'))return {rows:[{character_id:main,retained_region_ids:['GREENFIELDS'],retained_area_ids:[],retained_regular_encounter_ids:[],prerequisite_route_ids:[],completed_route_ids:['SCOUT_KINGS_ROAD']},...(inserted?[{character_id:newcomer,retained_region_ids:['GREENFIELDS'],retained_area_ids:[],retained_regular_encounter_ids:[],prerequisite_route_ids:[],completed_route_ids:[]}]:[])]};
  if(q.startsWith('insert into public.character_scouting_access_v1')){assert.equal(args[1],newcomer);assert.match(q,/array\['GREENFIELDS'\]/);writes.push('access');inserted=true;return {rows:[{character_id:newcomer}]};}
  if(q.startsWith('update public.online_game_states set revision=revision+1')){writes.push('revision');return {rows:[{revision:'2'}]};}
  throw Error('unexpected query: '+q);
 }} as unknown as StarterSqlTransaction;
 return {sql,writes};
}
async function run(){
 const f=fixture();const first=await migrateCanonicalScoutingReview(f.sql,account);
 assert.equal(first.xp,407866);assert.equal(first.characters,2);assert.deepEqual(f.writes,['access','revision']);
 // The read that moved the gameplay save says so once; a repeat changes nothing and stays silent.
 assert.equal(first.gameplayRevisionChanged,true);
 const again=await migrateCanonicalScoutingReview(f.sql,account);assert.deepEqual(f.writes,['access','revision']);
 assert.equal('gameplayRevisionChanged' in again,false);
 // Pre-migration and unparseable creation dates must still reject.
 for(const options of [{created:'2026-12-01T00:00:00Z'},{created:'not-a-date'}]){
  const rejected=fixture(options);await assert.rejects(migrateCanonicalScoutingReview(rejected.sql,account),/historical_character_reconciliation_required/);assert.deepEqual(rejected.writes,[]);
 }
 // Post-migration characters that progressed (traveled, explored, leveled)
 // must not block snapshots — their data is post-migration gameplay.
 for(const options of [{routes:['SCOUT_IRONWOOD']},{activity:'exploration'},{queue:['exploration']},{region:'IRONWOOD'}]){
  const progressed=fixture(options);const result=await migrateCanonicalScoutingReview(progressed.sql,account);
  assert.equal(result.xp,407866);assert.deepEqual(progressed.writes,['access','revision']);
 }
 const fresh=fixture({xp:0,level:1});await migrateCanonicalScoutingReview(fresh.sql,account);assert.deepEqual(fresh.writes,['access','revision']);
 console.log('scouting post-migration roster regression: 8 cases passed');
}
void run().catch(error=>{console.error(error);process.exitCode=1;});
