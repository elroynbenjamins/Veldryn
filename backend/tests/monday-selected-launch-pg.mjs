/** Offline-only first launch plan: real schema/actual restricted gates and live
 * donation port; may use explicit disposable local PG17 or default PGlite.
 * No production credentials. Replace operator marker/date ONLY in this fixture. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
import {makeRealPartyPg} from './party-event-real-pg-harness.mjs';
import {PARTY_EVENT_TEST_SCHEMA,PARTY_EVENT_TEST_SCHEMA_LIVE,partyEventMigrations} from './party-events-fixture.mjs';
const require=createRequire(import.meta.url),built='../dist/online/backend/';
const {createWorldBossRuntimeV110}=require(built+'src/server/combat/v2/world-boss-runtime-v110.js');
const {worldBossSuppliesPortV112,worldBossSupplyBundlesV112,enterWorldBossPortV112}=require(built+'online/world-boss-runtime-live-v112.js');
const {worldBossCharacterIdsV112}=require(built+'online/world-boss-live-v112.js');
const {wbAccountState}=require(built+'online/tests/world-boss-fixtures-v112.js');
const {worldBossAttemptsLeftV108}=require(built+'src/server/combat/v2/world-boss-season-v108.js');
const root=new URL('../supabase/',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const wb=read('ops/world-boss-selected-first-20261228.sql'),party=read('ops/party-event-selected-first-20261228.sql'),attest=s=>s.replace("='NOT_VERIFIED'","='HOSTED_SIGNED_SELECTED_PREFLIGHT_VERIFIED'");
const real=await makeRealPartyPg(),db=real?.db??await PGlite.create();
const id=n=>String(n).padStart(8,'0')+'-4444-4444-8444-444444444444',accounts=[1,2,3,4,5].map(id),pushExtra=id(6),outsider=id(99),partyId=id(20),pushId=id(21),eventId='WB_20261228_HOLLOWROOT';
const value=async(q,p=[])=>Object.values((await db.query(q,p)).rows[0]??{})[0];
const fail=async(sql,pattern)=>{await assert.rejects(()=>db.exec(sql),pattern);await db.exec('rollback');};
// Actual approved time constants are verified even in future CI reruns.
assert.match(wb,/1798416000000/);assert.match(wb,/1799625600000/);assert.match(party,/2026-12-28T00:00:00Z/);
const approvedStart=Date.parse('2026-12-28T00:00:00Z'),DAY=86400000;
const serverNow=Date.now();const start=serverNow<approvedStart?approvedStart:Date.UTC(new Date(serverNow).getUTCFullYear(),new Date(serverNow).getUTCMonth(),new Date(serverNow).getUTCDate())+(8-new Date(serverNow).getUTCDay())%7*DAY+7*DAY;
// Exact script when run before approved start; substitute only dates in future
// disposable fixtures so the production no-backdate guard is never weakened.
const wbPlanned=attest(wb.replace('1798416000000',String(start)).replace('1799625600000',String(start+14*DAY)));
let now=start;
const q=async(tx,sql,params=[])=>({rows:[...await tx.unsafe(sql,params)]});
const pg=real?{query:(s,p)=>q(real.sql,s,p),transaction:work=>real.sql.begin(tx=>work({query:(s,p)=>q(tx,s,p)}))}:{query:(s,p)=>db.query(s,p),transaction:async work=>{await db.exec('begin');try{let r=await work({query:(s,p)=>db.query(s,p)});await db.exec('commit');return r;}catch(e){await db.exec('rollback');throw e;}}};
try{
 await db.exec(real?PARTY_EVENT_TEST_SCHEMA.replace(/^ create role .*$/m,''):PARTY_EVENT_TEST_SCHEMA);await db.exec(PARTY_EVENT_TEST_SCHEMA_LIVE);
 for(const {sql,name} of partyEventMigrations({startFence:true}))await db.exec(sql).catch(e=>{throw Error(name+': '+e.message);});
 await db.exec(read('migrations/20261226220000_party_event_immutable_selected_party_scope_v1.sql'));
 await db.exec(read('migrations/20261224170100_world_boss_runtime_v110.sql'));
 await db.exec(read('migrations/20261226115540_world_boss_flexible_schedule_v116.sql'));
 for(const accountId of [...accounts,pushExtra,outsider])await db.query('insert into auth.users(id) values($1)',[accountId]);
 for(const [i,accountId] of [...accounts,pushExtra].entries()){
  const state=wbAccountState('hollowroot',i<4?[{classId:'IRONWARDEN'},{classId:'DAWNKEEPER'}]:[{classId:'IRONWARDEN'}]);
  const needed=new Map();for(const bundle of worldBossSupplyBundlesV112(state,'hollowroot'))for(const m of bundle.materials)needed.set(m.itemId,Math.max(needed.get(m.itemId)??0,m.quantity*3));
  for(const [itemId,quantity] of needed)state.bank.stacks.push({itemId,quantity});
  const c=state.character;
  for(const ch of [c,...(state.otherCharacters??[]).map(r=>r.character)])await db.query('insert into public.characters(id,account_id,name,gold,class_id,level,xp) values($1,$2,$3,1000,$4,$5,$6)',[ch.id,accountId,'Synthetic '+i,ch.classId,ch.level,ch.xp]);
  await db.query('insert into public.character_wallets(character_id,gold) values($1,1000)',[c.id]);
  await db.query('insert into public.online_game_states(account_id,character_id,revision,state) values($1,$2,7,$3::jsonb)',[accountId,c.id,JSON.stringify(state)]);
  if(i<5)await db.query("select private.live_mode_testers_add_v1($1,'','world_boss')",[accountId]);
  await db.query("select private.live_mode_testers_add_v1($1,'','party_events')",[accountId]);
 }
 const leader=await value('select character_id from public.online_game_states where account_id=$1',[accounts[0]]);
 await db.query("insert into public.parties(id,leader_account_id,leader_character_id,short_name) values($1,$2,$3,'FROST')",[partyId,accounts[0],leader]);
 for(const a of accounts.slice(0,4))await db.query('insert into public.party_members(party_id,account_id,character_id) select $1,account_id,character_id from public.online_game_states where account_id=$2',[partyId,a]);
 const pushLeader=await value('select character_id from public.online_game_states where account_id=$1',[accounts[4]]);
 await db.query("insert into public.parties(id,leader_account_id,leader_character_id,short_name) values($1,$2,$3,'PUSH')",[pushId,accounts[4],pushLeader]);
 for(const a of [accounts[4],pushExtra])await db.query('insert into public.party_members(party_id,account_id,character_id) select $1,account_id,character_id from public.online_game_states where account_id=$2',[pushId,a]);
 await fail(wb,/WB_MONDAY_PREFLIGHT_NOT_ATTESTED/);await fail(party,/PARTY_MONDAY_PREFLIGHT_NOT_ATTESTED/);
 assert.equal(await value('select count(*)::int from world_boss_v110.events'),0);
 const originalWB=await value("select current_value from public.ops_remote_config where config_key='feature.world_boss.live'");
 await db.exec("update public.ops_remote_config set current_value=jsonb_set(current_value,'{accounts}',(current_value->'accounts')-0) where config_key='feature.world_boss.live'");
 await fail(wbPlanned,/WB_SELECTED_COHORT_CHANGED/);
 await db.query("update public.ops_remote_config set current_value=$1::jsonb where config_key='feature.world_boss.live'",[JSON.stringify(originalWB)]);
 await db.exec(wbPlanned);const initial=await value('select to_jsonb(e) from world_boss_v110.events e where event_id=$1',[eventId]);
 assert.equal(initial.boss_id,'hollowroot');assert.equal(Number(initial.starts_at_ms),start);assert.equal(Number(initial.ends_at_ms),start+14*DAY);assert.equal(initial.ends_at_ms,initial.shop_closes_at_ms);
 assert.equal(Number(initial.world_max_hp),1480000);assert.deepEqual(initial.camp_goals,{tier1At:2,tier2At:4});assert.equal(initial.schedule_policy,'flexible_v116');
 const wbGate=await value("select private.live_mode_gate_v1('world_boss')");assert.equal(wbGate.mode,'accounts');assert.equal(wbGate.accounts.length,5);assert.deepEqual(wbGate.testing,{refundable:true,unlimitedAttempts:false});
 assert.equal(await value("select private.live_mode_allows_v1('world_boss',$1)",[outsider]),false);
 await db.exec(wbPlanned);assert.deepEqual(await value('select to_jsonb(e) from world_boss_v110.events e where event_id=$1',[eventId]),initial);
 // The actual live material-spend port and normal event donation/receipt logic
 // run in real transactions; no simulated camp tier or bypass of tester gate.
 const runtime=createWorldBossRuntimeV110({enabled:true,collectionOnlyShop:true,pg,chestSecret:new Uint8Array(32).fill(9),nowMs:()=>now,seed:()=> 'synthetic-only',roster:()=>async()=>{throw Error('not an attack fixture');},characterIds:async a=>worldBossCharacterIdsV112(await value('select state from public.online_game_states where account_id=$1',[a])),supplies:worldBossSuppliesPortV112,enter:enterWorldBossPortV112});
 const request=(a,act)=>runtime.handle({accountId:a,unlimitedAttempts:wbGate.testing.unlimitedAttempts},act);
 now=start-1;assert.equal((await request(accounts[0],{action:'donate',track:'fortifications',requestId:'before-0001'})).ok,false);
 now=start;for(const [i,a] of accounts.slice(0,4).entries()){
  for(const track of ['fortifications','siegecraft']){
   const cmd={action:'donate',track,requestId:`monday-${i}-${track}`};let r=await request(a,cmd);assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.data.campLevels[track],i<1?0:i<3?1:2);
   const replay=await request(a,cmd);assert.equal(replay.ok,true);assert.equal(replay.data.repeated,true);
  }
  assert.equal((await request(a,{action:'donate',track:'fieldProvisions',requestId:`third-${i}-deny`})).ok,false);
 }
 const after=await value('select to_jsonb(e) from world_boss_v110.events e where event_id=$1',[eventId]);
 assert.deepEqual(after.camp_bundles,{fortifications:4,siegecraft:4,fieldProvisions:0});assert.deepEqual(after.camp_levels,{fortifications:2,siegecraft:2,fieldProvisions:0});
 assert.equal(worldBossAttemptsLeftV108({attempts:[{},{},{}]},wbGate.testing.unlimitedAttempts),0);
 await db.exec(wbPlanned);assert.deepEqual(await value('select to_jsonb(e) from world_boss_v110.events e where event_id=$1',[eventId]),after,'idempotent re-provision preserves actual donations');
 now=start+14*DAY;assert.equal((await request(accounts[0],{action:'donate',track:'fieldProvisions',requestId:'expired-no-donation'})).ok,false);
 console.log('PASS approved first Hollowroot schedule/1.48M HP/2–4 goals/normal 3 attempts, synthetic five-account restricted gate, actual eight material donations + replay, immutable idempotent provisioning/expiry');
 // The approved Monday calendar is static. A separate disposable copy uses
 // today's UTC date to test activation/expiry without moving any real clock.
 const today=new Date(serverNow).toISOString().slice(0,10)+'T00:00:00Z';
 if(serverNow<approvedStart)await fail(attest(party),/PARTY_SELECTED_IMMUTABLE_SCOPE_NOT_ATTESTED/);
 const unbound=attest(party.replace('2026-12-28T00:00:00Z',today));
 const approvedPairs=await value("select jsonb_agg(jsonb_build_object('partyId',party_id,'accountId',account_id) order by party_id,account_id) from public.party_members where party_id in ($1,$2) and left_at is null",[partyId,pushId]);
 const bind=s=>s.replace("monday_party_approved_members='NOT_VERIFIED'","monday_party_approved_members='"+JSON.stringify(approvedPairs)+"'");
 const rehearsal=bind(unbound);await fail(unbound,/IMMUTABLE_SCOPE_NOT_ATTESTED/);
 await fail(rehearsal.replace(JSON.stringify(approvedPairs),JSON.stringify(approvedPairs.slice(1))),/IMMUTABLE_SCOPE_CHANGED/);
 const originalParty=await value("select current_value from public.ops_remote_config where config_key='feature.party_events_weekly.live'");
 await db.exec("update public.ops_remote_config set current_value=jsonb_set(current_value,'{accounts}',(current_value->'accounts')-0) where config_key='feature.party_events_weekly.live'");
 await fail(rehearsal,/PARTY_SELECTED_COHORT_CHANGED/);
 await db.query("update public.ops_remote_config set current_value=$1::jsonb where config_key='feature.party_events_weekly.live'",[JSON.stringify(originalParty)]);
 await db.query("update public.parties set status='disbanded' where id=$1",[pushId]);await fail(rehearsal,/PARTY_SELECTED_PARTIES_CHANGED/);
 await db.query("update public.parties set status='active' where id=$1",[pushId]);
 await db.query('update public.parties set leader_account_id=$2 where id=$1',[pushId,accounts[0]]);await fail(rehearsal,/PARTY_SELECTED_ROSTER_CHANGED/);
 await db.query('update public.parties set leader_account_id=$2 where id=$1',[pushId,accounts[4]]);
 await db.query('update public.party_members set account_id=$3 where party_id=$1 and account_id=$2',[pushId,pushExtra,accounts[0]]);await fail(rehearsal,/PARTY_SELECTED_ROSTER_OVERLAP/);
 await db.query('update public.party_members set account_id=$3 where party_id=$1 and account_id=$2',[pushId,accounts[0],pushExtra]);
 await db.query('update public.party_members set left_at=now() where party_id=$1 and account_id=$2',[pushId,pushExtra]);await fail(rehearsal,/PARTY_SELECTED_ROSTER_CHANGED/);
 await db.query('update public.party_members set left_at=null where party_id=$1 and account_id=$2',[pushId,pushExtra]);
 assert.equal(await value('select enabled from private.party_event_testing_v1 where id=1'),false);
 await db.exec(rehearsal);const setting=await value('select to_jsonb(t) from private.party_event_testing_v1 t where id=1');
 assert.equal(setting.enabled,true);assert.equal(setting.goal_speed,1);assert.equal(setting.paid_runs_per_week,1);
 assert.equal(await value('select count(*)::int from private.party_weekly_event_instances_v2'),0,'access script never impersonates leader or provisions Party event');
 const partyGate=await value("select private.live_mode_gate_v1('party_events')");assert.equal(partyGate.mode,'accounts');assert.equal(partyGate.accounts.length,6);assert.deepEqual(partyGate.testing,{refundable:true,unlimitedAttempts:false});
 for(const a of [...accounts,pushExtra])assert.equal(await value('select private.party_event_formation_available_v1($1)',[a]),true);
 assert.equal(await value('select private.party_event_formation_available_v1($1)',[outsider]),false);
 assert.equal(await value('select private.party_event_pays_xp_v1($1)',[accounts[0]]),false,'refundable trial does not pay irreversible xp');
 await db.exec(rehearsal);assert.deepEqual(await value('select to_jsonb(t) from private.party_event_testing_v1 t where id=1'),setting,'retry does not restart 14-day access');
 // Exercise real immutable selected-party policy, actual start RPCs and
 // historical disclosure, not only the operator's opener check.
 assert.equal(await value('select count(*)::int from private.party_event_selected_party_members_v1'),6);
 assert.equal(await value('select enabled from private.party_event_selected_party_scope_v1'),true);
 assert.equal(await value("select has_table_privilege('service_role','private.party_event_selected_party_members_v1','insert')"),false);
 const outsiderParty=id(22);const a=accounts[0],b=accounts[1];
 const status=x=>value('select public.party_event_status_server_v1($1)',[x]);
 const init=x=>value('select public.party_event_formation_status_server_v1($1,null)',[x]);
 for(const a of [...accounts,pushExtra]){assert.equal((await status(a)).released,true);assert.equal((await init(a)).formationAvailable,true);}
 assert.equal((await status(outsider)).released,false);
 const plan=require(built+'src/server/party/weekly-party-event-planner-v2.js').planServerPartyEvent;
 const startParty=async(p,a,members,formation=true)=>{const seed=42,family='broken_wards',difficulty='standard',orders=plan({partyId:p,participants:members.map(accountId=>({accountId,levels:{woodcutting:1,mining:1,herbalism:1}})),difficulty,seed,atMs:Date.now(),gateEnabled:true,testFamily:family}).orders;
 return value(formation?'select public.party_event_start_formation_server_v1($1,$2,$3,$4::jsonb,$5,$6)':'select public.party_event_start_server_v1($1,$2,$3,$4::jsonb,$5)',[a,difficulty,seed,JSON.stringify(orders),family,...(formation?['party-event-formation-v1']:[])]);};
 await db.query("insert into public.parties(id,leader_account_id,leader_character_id,short_name) values($1,$2,$3,'OTHER')",[outsiderParty,a,leader]);
 for(const x of [a,b]){await db.query('update public.party_members set left_at=now() where party_id=$1 and account_id=$2',[partyId,x]);await db.query('insert into public.party_members(party_id,account_id,character_id) select $1,account_id,character_id from public.online_game_states where account_id=$2',[outsiderParty,x]);}
 assert.equal((await status(a)).released,false);assert.equal((await status(a)).party,null);assert.equal((await init(a)).formationAvailable,false);
 await assert.rejects(startParty(outsiderParty,a,[a,b]),/FORMATION_UNAVAILABLE|WEEKLY_EVENTS_DISABLED/);await assert.rejects(startParty(outsiderParty,a,[a,b],false),/FORMATION_UNAVAILABLE|WEEKLY_EVENTS_DISABLED/);
 await assert.rejects(value('select public.party_event_planning_server_v1($1)',[a]),/WEEKLY_EVENTS_DISABLED/);
 await fail(rehearsal,/PARTY_SELECTED_ROSTER_CHANGED/);
 for(const x of [a,b]){await db.query('update public.party_members set left_at=now() where party_id=$1 and account_id=$2',[outsiderParty,x]);await db.query('update public.party_members set left_at=null where party_id=$1 and account_id=$2',[partyId,x]);}
 // A rename is not reauthorization; immutable IDs remain valid. Cross-party
 // selected members are not auto enrolled in each other's approved roster.
 await db.query("update public.parties set short_name='RENAMED' where id=$1",[partyId]);assert.equal((await init(a)).formationAvailable,true);
 await db.query('update public.party_members set left_at=now() where party_id=$1 and account_id=$2',[pushId,pushExtra]);await db.query('insert into public.party_members(party_id,account_id,character_id) select $1,account_id,character_id from public.online_game_states where account_id=$2',[partyId,pushExtra]);
 assert.equal((await status(pushExtra)).released,false);assert.equal(await value('select count(*)::int from private.party_event_eligible_members_v1($1)',[partyId]),4);
 await db.query('update public.party_members set left_at=now() where party_id=$1 and account_id=$2',[partyId,pushExtra]);await db.query('update public.party_members set left_at=null where party_id=$1 and account_id=$2',[pushId,pushExtra]);
 const frostEvent=await startParty(partyId,a,accounts.slice(0,4)),pushEvent=await startParty(pushId,accounts[4],[accounts[4],pushExtra]);assert.notEqual(frostEvent.eventId,pushEvent.eventId);
 assert.equal((await startParty(partyId,a,accounts.slice(0,4))).eventId,frostEvent.eventId);
 await db.query('update public.party_members set left_at=now() where party_id=$1 and account_id=$2',[partyId,a]);await db.query('update public.party_members set left_at=null where party_id=$1 and account_id=$2',[outsiderParty,a]);
 const historical=await status(a);assert.equal(historical.released,true);assert.equal(historical.party,null);assert.equal(historical.event.eventId,frostEvent.eventId);assert.equal(historical.rankingsReleased,false);assert.equal((await init(a)).formationAvailable,false);
 await assert.rejects(startParty(outsiderParty,a,[a,b]),/FORMATION_UNAVAILABLE/);await assert.rejects(startParty(outsiderParty,a,[a,b],false),/FORMATION_UNAVAILABLE/);
 assert.equal((await value('select public.party_event_formation_status_server_v1($1,$2)',[a,frostEvent.eventId])).strategy.version,'party-event-formation-v1');
 assert.equal(await value('select count(*)::int from private.party_weekly_event_instances_v2'),2);
 console.log('PASS immutable Party IDs and frozen account-to-party membership, rename, regroup denied on both start lanes, selected cross-party denied, independent approved starts and historical drain');
 console.log('PASS selected FROST (4) and PUSH (2) access only, exact cohort/party/leader/overlap/leave mismatch rejection, full speed/one paid refundable run, selected/nonselected gate, no timer until leader starts, exact retry preserves expiry');
}finally{await db.close();}
