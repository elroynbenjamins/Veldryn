/** Explicit real PostgreSQL 17-only migration and concurrency rehearsal. See party-event-real-pg-harness.mjs.
 * No remote credentials; skipped by ordinary discovery when no disposable server is requested.
 */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {makeRealPartyPg,installRealPartyLeaveFixture} from './party-event-real-pg-harness.mjs';
import {PARTY_EVENT_TEST_SCHEMA,PARTY_EVENT_TEST_SCHEMA_LIVE,partyEventHero,partyEventMigrations} from './party-events-fixture.mjs';
const pg=await makeRealPartyPg();
if(!pg){console.log('SKIP optional real PostgreSQL 17 rehearsal (explicit disposable environment required)');process.exit(0);}
const {db,sql,service,value}=pg;
const require=createRequire(import.meta.url),{planServerPartyEvent}=require('../dist/online/backend/src/server/party/weekly-party-event-planner-v2.js');
const id=n=>String(n).padStart(8,'0')+'-2222-4222-8222-222222222222';
const [H1,H2,C,D,E,G1,G2,CC,CD,CE,OLD,PARTY,UNSELECTED]=[1,2,3,4,5,11,12,13,14,15,20,21,99].map(id);
const baseline=process.env.PARTY_PG_BASELINE_RACES==='1',baselineFence=process.env.PARTY_PG_BASELINE_START_FENCE==='1';
const settled=p=>p.then(value=>({value}),error=>({error}));
const errors=(result,match)=>{assert.ok(result.error,JSON.stringify(result));assert.match(result.error.message,match);};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function waitBlocked(blocker,fragment){
 for(let tick=0;tick<200;tick++){
  const row=await value("select pid from pg_stat_activity where datname=current_database() and pid<>pg_backend_pid() and wait_event_type='Lock' and $1=any(pg_blocking_pids(pid)) and query like $2 limit 1",[blocker,'%'+fragment+'%']);
  if(row)return row;await pause(15);
 }
 throw Error('Expected real blocked backend session for '+fragment);
}
const createParty=async(p,members)=>{
 await db.query('insert into public.parties(id,leader_account_id,leader_character_id) values($1,$2,$3)',[p,members[0][0],members[0][1]]);
 for(const [a,c] of members)await db.query('insert into public.party_members(party_id,account_id,character_id) values($1,$2,$3)',[p,a,c]);
};
const snapshotBooks=async eventIds=>{
 const rows={};for(const table of ['party_weekly_event_instances_v2','party_weekly_event_members_v2','party_event_boss_loadouts_v2','party_event_boss_results_v2','party_weekly_event_reward_entitlements_v2']){
  const column=table==='party_weekly_event_instances_v2'?'id':'event_id';
  rows[table]=await value(`select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]'::jsonb) from private.${table} t where ${column} in ($1,$2,$3)`,eventIds);
 }
 return rows;
};
const orderArgs=(leader,party,accounts,seed=42,family='broken_wards',difficulty='standard')=>({p_account_id:leader,p_difficulty:difficulty,p_seed:seed,
 p_orders:planServerPartyEvent({partyId:party,participants:accounts.map(accountId=>({accountId,levels:{woodcutting:1,mining:1,herbalism:1}})),difficulty,seed,atMs:Date.now(),gateEnabled:true,testFamily:family}).orders,p_family:family});
const start=(party,leader,accounts,formation=false,seed=42)=>service(formation?'party_event_start_formation_server_v1':'party_event_start_server_v1',{
 ...orderArgs(leader,party,accounts,seed),...(formation?{p_formation_version:'party-event-formation-v1'}:{})});
async function startOn(tx,leader,accounts){const args=orderArgs(leader,PARTY,accounts,73);return (await tx.unsafe('select public.party_event_start_server_v1($1,$2,$3,$4,$5) as r',Object.values(args)))[0].r;}
try{
 await db.exec(PARTY_EVENT_TEST_SCHEMA.replace(/^ create role .*$/m,''));await db.exec(PARTY_EVENT_TEST_SCHEMA_LIVE);
 for(const {name,sql:body} of partyEventMigrations())await db.exec(body).catch(e=>{throw Error(name+': '+e.message);});
 await installRealPartyLeaveFixture(db);
 for(const [account,character,klass] of [[H1,G1,'IRONWARDEN'],[H2,G2,'DAWNKEEPER'],[C,CC,'IRONWARDEN'],[D,CD,'WAYFINDER'],[E,CE,'DAWNKEEPER']]){
  const state=partyEventHero(klass,character,'History '+String.fromCharCode(65+Number(account.slice(0,8))),25);
  await db.query('insert into auth.users(id) values($1)',[account]);
  await db.query('insert into public.characters(id,account_id,name,gold,class_id,level,xp) values($1,$2,$3,1000,$4,25,$5)',[character,account,state.character.name,klass,state.character.xp]);
  await db.query('insert into public.character_wallets(character_id,gold) values($1,1000)',[character]);
  await db.query('insert into public.online_game_states(account_id,character_id,revision,state) values($1,$2,7,$3::jsonb)',[account,character,JSON.stringify(state)]);
  await db.query("select private.live_mode_testers_add_v1($1,'','party_events')",[account]);
 }
 await db.query('insert into auth.users(id) values($1)',[UNSELECTED]);
 await createParty(OLD,[[H1,G1],[H2,G2]]);await createParty(PARTY,[[C,CC],[D,CD],[E,CE]]);
 await db.exec('select private.party_event_testing_start_v1(5,60,8)');
 // Genuine old v1 event and reward paths before the three additive migrations.
 const oldEvent=async(week,family,finish)=>{
  const evt=await value(`insert into private.party_weekly_event_instances_v2(party_id,starts_at,ends_at,family,variation,difficulty,seed,member_count,target_points)
   values($1,$2::timestamptz,$2::timestamptz+interval '7 days',$3,'bandits_crossing','standard',42,2,100) returning id`,[OLD,week,family]);
  for(const [a,c] of [[H1,G1],[H2,G2]]){
   await db.query("insert into private.party_weekly_event_members_v2(event_id,account_id,week_start,activity_points,special_points) values($1,$2,$3::timestamptz,20,0)",[evt,a,week]);
   const old={pad:'x'.repeat(200),actor:{tags:[]}};
   await db.query('insert into private.party_event_boss_loadouts_v2(event_id,account_id,character_id,loadout_id,revision,snapshot_hash,snapshot_json) values($1,$2,$3,\'current\',7,$4,$5)',[evt,a,c,'a'.repeat(64),JSON.stringify(old)]);
  }
  if(finish){await service('party_event_finale_lock_server_v1',{p_event_id:evt});const result={tiersCleared:2,highestTierReached:3,rewardBand:2,totalBossDamage:5000,tiers:[{tier:1},{tier:2},{tier:3}],contributions:[{damage:2500,healing:1,shielding:2,absorbedDamage:3,interrupts:1},{damage:2500,healing:1,shielding:2,absorbedDamage:3,interrupts:1}]};await service('party_event_finale_record_server_v1',{p_event_id:evt,p_result:result});}
  return evt;
 };
 const active=await oldEvent('2026-12-21T00:00:00Z','broken_wards',false),completed=await oldEvent('2026-11-30T00:00:00Z','nightfall_hunt',true),claimed=await oldEvent('2026-11-09T00:00:00Z','broken_caravan',true);
 const quote=await service('party_event_reward_quote_server_v1',{p_account_id:H1,p_event_id:claimed,p_choice:'warrior'});
 const paid=structuredClone(quote.state);paid.character.gold+=quote.bundle.gold;
 const first=await service('party_event_reward_commit_server_v1',{p_account_id:H1,p_event_id:claimed,p_expected_revision:quote.revision,p_state:paid});assert.equal(first.status,'claimed');
 const before=await snapshotBooks([active,completed,claimed]);const sigils=await value('select balance from public.party_sigil_wallets_v1 where account_id=$1',[H1]);
 const gateBefore=await value('select private.party_event_testing_overview_v1()');
 for(const {name,sql:body} of partyEventMigrations({mitigation:true,lockOrder:!baseline,startFence:!baseline&&!baselineFence}).slice(partyEventMigrations().length))await db.exec(body).catch(e=>{throw Error(name+': '+e.message);});
 if(!baseline&&!baselineFence){
  await db.exec(readFileSync(new URL('../supabase/migrations/20261226220000_party_event_immutable_selected_party_scope_v1.sql',import.meta.url),'utf8'));
  await db.exec('update private.party_event_selected_party_scope_v1 set enabled=true where singleton');
  assert.equal(await value('select private.party_event_open_for_v1($1)',[C]),false,'configured empty scope fails closed before approval');
  assert.equal(await value('select private.party_event_open_for_v1($1)',[H1]),true,'previously enrolled history remains available');
  await db.query('insert into private.party_event_selected_party_members_v1(party_id,account_id) select party_id,account_id from public.party_members where party_id=$1 and left_at is null',[PARTY]);
 }
 assert.deepEqual(await snapshotBooks([active,completed,claimed]),before,'old active/completed/claimed events untouched by additive migrations');
 assert.equal(await value('select balance from public.party_sigil_wallets_v1 where account_id=$1',[H1]),sigils);
 assert.deepEqual(await value('select private.party_event_testing_overview_v1()'),gateBefore,'existing tester gates preserved');
 assert.equal(await value('select count(*)::int from private.party_event_formation_strategy_v1'),0);
 assert.equal(await value('select count(*)::int from private.party_event_formation_settings_v1 where enabled or mitigation_enabled'),0);
 assert.equal(await value("select has_function_privilege('service_role','public.party_event_loadout_save_server_v1(uuid,uuid,uuid,text,integer,text,jsonb)','execute')"),false);
 assert.equal(await value("select has_function_privilege('authenticated','public.party_event_start_formation_server_v1(uuid,text,bigint,jsonb,text,text)','execute')"),false);
 if(!baseline&&!baselineFence)assert.equal(await value("select has_function_privilege('service_role','private.party_event_start_admitted_v1(uuid,text,bigint,jsonb,text,text)','execute')"),false);
 errors(await settled(start(PARTY,C,[C,D,E],true)),/FORMATION_UNAVAILABLE/);
 assert.equal((await service('party_event_reward_commit_server_v1',{p_account_id:H1,p_event_id:claimed,p_expected_revision:quote.revision,p_state:paid})).status,'already_claimed');
 console.log('PASS additive migration old active/completed/claimed rows, reward replay, tester gates, disabled new policy, service-only grants');
 // Reproduce stale leader: while the actual leave transaction owns the party row,
 // a start RPC from the old leader must wait, then re-authorize against committed membership.
 let startPromise,blockedPid;
 await sql.begin(async tx=>{
  await tx.unsafe('select id from public.parties where id=$1 for update',[PARTY]);const owner=(await tx.unsafe('select pg_backend_pid() as pid'))[0].pid;
  startPromise=settled(start(PARTY,C,[D,E]));blockedPid=await waitBlocked(owner,'party_event_start_server_v1');
  await tx.unsafe("select set_config('app.test_uid',$1,true)",[C]);await tx.unsafe('set local role authenticated');
  await tx.unsafe('select public.leave_persistent_party_v16($1,$2)',[PARTY,'leave-race-00001']);
 });
 const staleStart=await startPromise;
 const leader=await value('select leader_account_id from public.parties where id=$1',[PARTY]);assert.ok([D,E].includes(leader));
 const other=leader===D?E:D;
 if(baseline){assert.ok(staleStart.value,JSON.stringify(staleStart));console.log('REPRODUCED departed leader creates event after leave commits, PIDs',blockedPid);}
 else{errors(staleStart,/PARTY_EVENT_(PARTY_REQUIRED|LEADER_REQUIRED)/);console.log('PASS departed leader refused after actual leave, blocked PID',blockedPid);}
 await db.exec("update private.party_weekly_event_instances_v2 set status='cancelled' where is_test and status='active'");
 let existingLegacy;
 if(!baseline&&!baselineFence)existingLegacy=await start(PARTY,leader,[leader,other]);
 await db.exec('insert into private.party_event_formation_settings_v1(singleton,enabled,mitigation_enabled) values(true,true,true)');
 if(existingLegacy){
  const beforeLegacy=await snapshotBooks([existingLegacy.eventId,existingLegacy.eventId,existingLegacy.eventId]);
  errors(await settled(start(PARTY,leader,[leader,other],true)),/FORMATION_ALREADY_LEGACY/);
  errors(await settled(start(PARTY,leader,[leader,other])),/FORMATION_UNAVAILABLE/);
  assert.deepEqual(await snapshotBooks([existingLegacy.eventId,existingLegacy.eventId,existingLegacy.eventId]),beforeLegacy);
  console.log('PASS active incompatible legacy event is not replaced when B is enabled; explicit administrative fixture drain required');
  await db.query("update private.party_weekly_event_instances_v2 set status='cancelled' where id=$1",[existingLegacy.eventId]);
 }
 let fresh;
 if(baseline||baselineFence)fresh=await start(PARTY,leader,[leader,other],true);
 else{
  const proveFirst=pg.arm(['party_event_start_server_v1','party_event_start_formation_server_v1']);
  const [legacy,formation]=await Promise.all([settled(start(PARTY,leader,[leader,other])),settled(start(PARTY,leader,[leader,other],true))]);
  proveFirst();errors(legacy,/FORMATION_UNAVAILABLE/);assert.ok(formation.value,JSON.stringify(formation));fresh=formation.value;
  assert.equal(await value("select count(*)::int from private.party_weekly_event_instances_v2 where party_id=$1 and status='active'",[PARTY]),1);
  console.log('PASS concurrent old/new Start with B enabled: old denied, one B event');
 }
 const event=fresh.eventId;
 if(baselineFence){
  const legacy=await start(PARTY,leader,[leader,other],false,88);
  assert.notEqual(legacy.eventId,event);assert.equal(await value('select status from private.party_weekly_event_instances_v2 where id=$1',[event]),'cancelled');
  console.log('REPRODUCED old canonical Start cancels active B after original lock-order migration');
 }else{
 if(!baseline){
  const snapshot=async()=>({books:await snapshotBooks([event,event,event]),strategy:await value('select to_jsonb(f) from private.party_event_formation_strategy_v1 f where event_id=$1',[event]),orders:await value('select jsonb_agg(to_jsonb(o) order by to_jsonb(o)::text) from private.party_weekly_event_supply_orders_v2 o where event_id=$1',[event]),forks:await value('select jsonb_agg(to_jsonb(f) order by to_jsonb(f)::text) from private.party_event_path_forks_v1 f where event_id=$1',[event])});
  const original=await snapshot(),proveReplay=pg.arm(['party_event_start_server_v1','party_event_start_formation_server_v1'],3);
  const [old,retry1,retry2]=await Promise.all([settled(start(PARTY,leader,[leader,other])),settled(start(PARTY,leader,[leader,other],true,77)),settled(start(PARTY,leader,[leader,other],true,88))]);
  proveReplay();errors(old,/FORMATION_UNAVAILABLE/);
  for(const retry of [retry1,retry2]){assert.equal(retry.value?.eventId,event);assert.equal(retry.value.alreadyCreated,true);assert.equal(retry.value.startsAt,fresh.startsAt);assert.equal(retry.value.endsAt,fresh.endsAt);}
  for(const [family,difficulty] of [['nightfall_hunt','standard'],['broken_wards','heroic']])errors(await settled(service('party_event_start_formation_server_v1',{...orderArgs(leader,PARTY,[leader,other],101,family,difficulty),p_formation_version:'party-event-formation-v1'})),/ALREADY_STARTED/);
  errors(await settled(start(PARTY,other,[other,leader],true)),/LEADER_REQUIRED/);
  assert.deepEqual(await snapshot(),original,'identical and changed intents do not mutate original event, orders or strategy');
  console.log('PASS simultaneous old/new retries, original event/window/seed/members/orders/first fork unchanged, changed family/difficulty denied');
 }
 // A test restart locks party then event; strategy must not lock event then wait for party.
 let strategyPromise,partyPid,waitingPid;
 const restart=await settled(sql.begin(async tx=>{
  await tx.unsafe('select id from public.parties where id=$1 for update',[PARTY]);partyPid=(await tx.unsafe('select pg_backend_pid() as pid'))[0].pid;
  strategyPromise=settled(service('party_event_strategy_save_server_v1',{p_account_id:leader,p_event_id:event,p_target_order:'buffers_first',p_expected_revision:1}));
  waitingPid=await waitBlocked(partyPid,'party_event_strategy_save_server_v1');
  await tx.unsafe("set local statement_timeout='15s'; set local lock_timeout='8s'; set local role service_role");
  await startOn(tx,leader,[leader,other]);throw Error('ROLLBACK_RESTART');
 }));
 const strategy=await strategyPromise;
 if(baseline){assert.ok([restart,strategy].some(r=>r.error?.code==='40P01'),JSON.stringify([restart,strategy]));console.log('REPRODUCED strategy/start deadlock PIDs',partyPid,waitingPid);}
 else{errors(restart,/FORMATION_UNAVAILABLE/);assert.equal(strategy.value?.revision,2,JSON.stringify(strategy));console.log('PASS party-before-event order, restart rollback and strategy commits; PIDs',partyPid,waitingPid);}
 if(!baseline){
  // Disable independent B admission while another start waits for the party row.
  let pending;
  await sql.begin(async tx=>{
   await tx.unsafe('select id from public.parties where id=$1 for update',[PARTY]);const owner=(await tx.unsafe('select pg_backend_pid() as pid'))[0].pid;
   pending=settled(start(PARTY,leader,[leader,other],true,99));await waitBlocked(owner,'party_event_start_formation_server_v1');
   await tx.unsafe('update private.party_event_formation_settings_v1 set enabled=false,mitigation_enabled=false');
  });
  errors(await pending,/FORMATION_UNAVAILABLE/);assert.equal(await value('select status from private.party_weekly_event_instances_v2 where id=$1',[event]),'active');
  assert.equal(await value('select count(*)::int from private.party_event_formation_strategy_v1 where event_id=$1',[event]),1);
  assert.deepEqual(await snapshotBooks([active,completed,claimed]),before,'stop-new rollback never alters historical rows');
  errors(await settled(start(PARTY,leader,[leader,other],false)),/ALREADY_STARTED/);
  await db.query("select private.party_event_test_shift_v1(id,ends_at-now()+interval '1 hour 1 second') from private.party_weekly_event_instances_v2 where id=$1",[event]);
  errors(await settled(start(PARTY,leader,[leader,other],false)),/ALREADY_STARTED/);
  assert.equal(await value('select status from private.party_weekly_event_instances_v2 where id=$1',[event]),'active');
  console.log('PASS B admission closes during blocked start: transaction rolled back; old-client start cannot replace active or expired-but-unsettled B during drain');
 }

 }
 console.log('PASS real separate-session migration and lock-order rehearsal');
}finally{await db.close();}
