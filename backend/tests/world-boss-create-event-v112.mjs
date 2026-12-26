/**
 * The event-creation SQL does exactly what `store.addEvent` does, and refuses what it refuses.
 * Two embedded databases with the real schema: one takes events through the store, the other through the SQL file.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url),built='../dist/online/backend/';
const {worldBossCreateEventSqlV112:sqlFor,worldBossCreateFlexibleEventSqlV116:flexibleSqlFor}=require(built+'online/world-boss-create-event-v112.js');
const {createWorldBossStorePgV110}=require(built+'src/server/combat/v2/world-boss-store-pg-v110.js');
const schema=readFileSync(new URL('../supabase/migrations/20261224170100_world_boss_runtime_v110.sql',import.meta.url),'utf8');
const fresh=async()=>{const db=await PGlite.create();await db.exec('create role service_role;create role authenticated;create role anon;').catch(()=>{});await db.exec(schema);return db;};
const viaStore=await fresh(),viaSql=await fresh();
const pg={query:async(sql,params)=>({rows:(await viaStore.query(sql,params)).rows}),transaction:work=>work(pg)};
const store=createWorldBossStorePgV110(pg);
const rows=async db=>(await db.query('select event_id,boss_id,season_id,starts_at_ms::text,ends_at_ms::text,shop_closes_at_ms::text,world_max_hp::text,remaining_hp::text,revision::text,camp_levels,camp_bundles,camp_goals from world_boss_v110.events order by starts_at_ms')).rows;
const run=async input=>{try{await viaSql.exec(sqlFor(input));return 'ok';}catch(error){await viaSql.exec('rollback').catch(()=>{});return String(error.message);}};
const viaStoreResult=async input=>{try{await store.addEvent(input);return 'ok';}catch(error){return String(error.message);}};

const DAY=86_400_000,T=Date.parse('2027-01-15T12:00:00Z');
const first={eventId:'EVT_HOLLOW_1',bossId:'hollowroot',startsAtMs:T,endsAtMs:T+3*DAY,shopClosesAtMs:T+10*DAY,worldMaxHp:565_000,seasonId:'SEASON_1'};
const cases=[
 ['first event',first,'ok',null],
 ['same ID again',first,/EVENT_EXISTS/,/duplicate|event_overlaps|exists/i],
 ['overlapping window',{...first,eventId:'EVT_X',bossId:'sunscar',startsAtMs:T+9*DAY,endsAtMs:T+12*DAY,shopClosesAtMs:T+20*DAY},/EVENT_OVERLAPS/,/event_overlaps/],
 ['same boss again in the season',{...first,eventId:'EVT_HOLLOW_2',startsAtMs:T+10*DAY,endsAtMs:T+13*DAY,shopClosesAtMs:T+20*DAY},/SEASON_BOSS_REPEATED/,/season_boss_repeated/],
 ['second boss',{...first,eventId:'EVT_SUN_1',bossId:'sunscar',startsAtMs:T+10*DAY,endsAtMs:T+13*DAY,shopClosesAtMs:T+20*DAY},'ok',null],
 ['third boss',{...first,eventId:'EVT_FROST_1',bossId:'frostmarch',startsAtMs:T+20*DAY,endsAtMs:T+23*DAY,shopClosesAtMs:T+30*DAY},'ok',null],
 ['fourth event in the season',{...first,eventId:'EVT_HOLLOW_3',startsAtMs:T+30*DAY,endsAtMs:T+33*DAY,shopClosesAtMs:T+40*DAY},/SEASON_FULL/,/season_full/],
 ['an event without a season',{eventId:'EVT_SOLO',bossId:'hollowroot',startsAtMs:T+30*DAY,endsAtMs:T+33*DAY,shopClosesAtMs:T+40*DAY,worldMaxHp:1},'ok',null],
];
for(const [name,input,sqlWants,storeWants] of cases){
 const a=await run(input),b=await viaStoreResult(input);
 if(sqlWants==='ok'){assert.equal(a,'ok',name+' via SQL: '+a);assert.equal(b,'ok',name+' via the store: '+b);}
 else{assert.match(a,sqlWants,name+' via SQL: '+a);assert.match(b,storeWants,name+' via the store: '+b);}
 assert.deepEqual(await rows(viaSql),await rows(viaStore),name+': both databases hold the same events');
}
assert.equal((await rows(viaSql)).length,4);
// An invalid event never becomes SQL.
for(const bad of [{...first,eventId:"x';drop schema world_boss_v110 cascade;--"},{...first,bossId:'dragon'},{...first,endsAtMs:first.startsAtMs},{...first,shopClosesAtMs:first.endsAtMs-1},
 {...first,worldMaxHp:0},{...first,worldMaxHp:1.5},{...first,seasonId:"s'"},{...first,startsAtMs:'2027'}])
 assert.throws(()=>sqlFor(bad),/invalid_event/,JSON.stringify(bad).slice(0,80));
// Creating an event clears the frozen parties of events that are over, and keeps one a reserved attempt needs.
{
 const db=await fresh(),A='11111111-1111-4111-8111-111111111111',d1='a'.repeat(64),d2='b'.repeat(64),now=Date.now();
 await db.exec(sqlFor({eventId:'OLD',bossId:'hollowroot',startsAtMs:now-10*DAY,endsAtMs:now-5*DAY,shopClosesAtMs:now-2*DAY,worldMaxHp:10}));
 await db.query("insert into world_boss_v110.accounts(event_id,account_id,doc) values('OLD',$1,$2)",[A,JSON.stringify({reservation:{roster:{digest:d2}}})]);
 for(const d of [d1,d2])await db.query("insert into world_boss_v110.rosters(account_id,digest,event_id,snapshots) values($1,$2,'OLD','{}')",[A,d]);
 await db.exec(sqlFor({eventId:'NEW',bossId:'sunscar',startsAtMs:now+DAY,endsAtMs:now+4*DAY,shopClosesAtMs:now+9*DAY,worldMaxHp:10}));
 assert.deepEqual((await db.query('select digest from world_boss_v110.rosters')).rows.map(r=>r.digest),[d2]);
}
// V116 migration upgrades only future rows, while the shipped store/SQL obey the same DB guard.
{
 const db=await fresh(),now=Date.parse('2027-01-18T00:00:00Z');
 const legacy={eventId:'HISTORICAL',bossId:'frostmarch',startsAtMs:now-5*DAY,endsAtMs:now-DAY,shopClosesAtMs:now,worldMaxHp:100};
 await db.exec(sqlFor(legacy));
 const old=(await rows(db))[0];
 const input={eventId:'FLEX_1',bossId:'hollowroot',startsAtMs:now,endsAtMs:now+14*DAY,shopClosesAtMs:now+14*DAY,worldMaxHp:1500000,seasonId:'ROTATION_1'};
 await assert.rejects(()=>db.exec(flexibleSqlFor(input)),/WORLD_BOSS_FLEXIBLE_POLICY_MISSING/);await db.exec('rollback');
 await db.exec("create table public.ops_remote_config(config_key text primary key,enabled boolean,current_value jsonb)");
 await db.exec(readFileSync(new URL('../supabase/migrations/20261226115540_world_boss_flexible_schedule_v116.sql',import.meta.url),'utf8'));
 assert.deepEqual((await rows(db))[0],old,'historical window untouched');
 assert.throws(()=>flexibleSqlFor({...input,endsAtMs:now+7*DAY}),/flexible_window/);
 assert.throws(()=>flexibleSqlFor({...input,shopClosesAtMs:now+15*DAY}),/flexible_window/);
 assert.throws(()=>flexibleSqlFor({...input,startsAtMs:now+DAY,endsAtMs:now+15*DAY,shopClosesAtMs:now+15*DAY}),/flexible_window/);
 const reject=async(value,pattern)=>{await assert.rejects(()=>db.exec(sqlFor(value)),pattern);await db.exec('rollback');};
 const later=(n,bossId,eventId)=>({...input,eventId,bossId,startsAtMs:now+n*14*DAY,endsAtMs:now+(n+1)*14*DAY,shopClosesAtMs:now+(n+1)*14*DAY});
 const test={eventId:'test-flex',bossId:'sunscar',startsAtMs:now-7*DAY,endsAtMs:now-7*DAY+3600000,shopClosesAtMs:now-7*DAY+3600000,worldMaxHp:100};
 await db.query("insert into public.ops_remote_config values('feature.world_boss.live',true,'{\"mode\":\"all\"}')");
 await reject(test,/MODE_IS_OPEN_TO_EVERYONE/);
 await db.query("update public.ops_remote_config set current_value='{\"mode\":\"accounts\"}'");
 await db.exec(sqlFor(test));
 assert.equal((await db.query("select schedule_policy from world_boss_v110.events where event_id='test-flex'")).rows[0].schedule_policy,'tester_v112');
 await reject({...input,bossId:'sunscar'},/WORLD_BOSS_FLEXIBLE_FIRST_BOSS/);
 await db.exec(flexibleSqlFor(input));assert.equal((await db.query("select schedule_policy from world_boss_v110.events where event_id='FLEX_1'")).rows[0].schedule_policy,'flexible_v116');
 await reject(later(2,'sunscar','FLEX_GAP'),/WORLD_BOSS_FLEXIBLE_ROTATION/);
 await reject(later(1,'frostmarch','FLEX_WRONG'),/WORLD_BOSS_FLEXIBLE_ROTATION/);
 await reject({...later(1,'sunscar','FLEX_BAD'),endsAtMs:now+15*DAY},/WORLD_BOSS_FLEXIBLE_WINDOW/);
 await db.exec(flexibleSqlFor(later(1,'sunscar','FLEX_2')));
 await db.exec(flexibleSqlFor(later(2,'frostmarch','FLEX_3')));
 await db.exec(flexibleSqlFor({...later(3,'hollowroot','FLEX_4'),seasonId:'ROTATION_2'}));
 await assert.rejects(()=>db.query("update world_boss_v110.events set ends_at_ms=ends_at_ms-1 where event_id='FLEX_1'"),/WORLD_BOSS_SCHEDULE_IMMUTABLE/);
 assert.equal((await db.query('select count(*)::int as n from world_boss_v110.events')).rows[0].n,6);
 await reject({eventId:'test-after',bossId:'hollowroot',startsAtMs:now+56*DAY,endsAtMs:now+56*DAY+3600000,shopClosesAtMs:now+56*DAY+3600000,worldMaxHp:100},/WORLD_BOSS_FLEXIBLE_ROTATION_STARTED/);
 await db.close();
}
console.log('world-boss flexible V116: PASS (future-only guard, historical window, four adjacent rotations, invalid windows, tester gate)');
console.log('world-boss-create-event-v112: PASS (8 cases match store.addEvent, invalid input refused, old parties cleared)');
