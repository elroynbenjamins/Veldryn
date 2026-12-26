/**
 * Party Events for testers: the real controller on a real database, from the owner's switches to the last reward.
 *
 *   node backend/tests/party-events-testers.mjs                    PGlite, in memory (what CI runs)
 *   PARTY_PG_URL=postgres://postgres@127.0.0.1:5481/postgres PARTY_PG_DRIVER=<folder holding node_modules/postgres> \
 *     node backend/tests/party-events-testers.mjs                  a real server, with many connections at once
 *
 * The second form DROPS and recreates the database `party_events_test` and refuses any host but localhost.
 * Both need the compiled server code: pnpm --dir backend exec tsc -p tsconfig.online.json
 */
import {strict as assert} from 'node:assert';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {PARTY_EVENT_ROLLBACK,PARTY_EVENT_TEST_SCHEMA,PARTY_EVENT_TEST_SCHEMA_LIVE,partyEventController,partyEventHero,partyEventMigrations} from './party-events-fixture.mjs';

/** One database, two ways in: as the owner (setup and checks) and as the service role (the game server). */
async function openDatabase(){
 if(!process.env.PARTY_PG_URL){
  const {PGlite}=await import('@electric-sql/pglite'),db=new PGlite();
  let turn=Promise.resolve();
  const asRole=(role,uid)=>(sql,params=[])=>{const run=turn.then(async()=>{
    await db.exec(`set role ${role};select set_config('app.test_uid','${uid??''}',false)`);
    try{return (await db.query(sql,params)).rows[0]?.value;}finally{await db.exec('reset role');}});
   turn=run.catch(()=>{});return run;};
  return {real:false,exec:sql=>db.exec(sql),query:async(sql,params=[])=>(await db.query(sql,params)).rows,service:asRole('service_role'),player:uid=>asRole('authenticated',uid),close:()=>db.close()};
 }
 const url=new URL(process.env.PARTY_PG_URL);
 if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw Error('PARTY_PG_URL must point at a local disposable server');
 const require=createRequire(pathToFileURL(join(resolve(process.env.PARTY_PG_DRIVER||'.'),'package.json')));
 const postgres=(await import(pathToFileURL(require.resolve('postgres')).href)).default,quiet={onnotice:()=>{},prepare:false};
 const admin=postgres(url.href,{max:1,...quiet});
 await admin.unsafe('drop database if exists party_events_test with (force)');
 for(const role of ['anon','authenticated','service_role'])await admin.unsafe('drop role if exists '+role);
 await admin.unsafe("create database party_events_test encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0");await admin.end();
 url.pathname='/party_events_test';
 const owner=postgres(url.href,{max:6,...quiet}),script=postgres(url.href,{max:1,...quiet}),server=postgres(url.href,{max:12,...quiet,connection:{options:'-c role=service_role -c lock_timeout=4s'}});
 return {real:true,exec:sql=>script.unsafe(sql),query:(sql,params=[])=>owner.unsafe(sql,params),service:async(sql,params)=>(await server.unsafe(sql,params))[0]?.value,
  player:uid=>async(sql,params=[])=>owner.begin(async tx=>{await tx.unsafe('set local role authenticated');await tx.unsafe("select set_config('app.test_uid',$1,true)",[uid]);return (await tx.unsafe(sql,params))[0]?.value;}),
  close:async()=>{await owner.end();await script.end();await server.end();}};
}
const db=await openDatabase();
const uuid=n=>`${String(n).padStart(8,'0')}-1111-4111-8111-111111111111`;
const value=async(sql,params)=>Object.values((await db.query(sql,params))[0]??{})[0];
const refuses=async(work,code)=>{let message='';try{await work();}catch(error){message=String(error.message);}
 assert.ok(message.toLowerCase().includes(code.toLowerCase()),`expected ${code}, got "${message}"`);};
const [ada,bram,cleo,dirk,eva]=[1,2,3,4,5].map(uuid),heroes=[11,12,13,14,15].map(uuid),party=uuid(20),others=uuid(21);
const game=partyEventController(db.service);
const gold=async index=>Number(await value('select gold from public.character_wallets where character_id=$1',[heroes[index]]));
const event=async account=>(await game.status(account)).event;
const DAY=86_400_000;

try{
 for(const [name,sql] of [['schema',PARTY_EVENT_TEST_SCHEMA],['live schema',PARTY_EVENT_TEST_SCHEMA_LIVE],...partyEventMigrations({selectedLineup:true}).map(row=>[row.name,row.sql])])
  await db.exec(sql).catch(error=>{throw Error(name+': '+error.message);});
 for(const [i,account] of [ada,bram,cleo,dirk,eva].entries()){
  const save=partyEventHero(['IRONWARDEN','DAWNKEEPER','RAVAGER','IRONWARDEN','DAWNKEEPER'][i],heroes[i],'Tester '+'ABCDE'[i]);
  await db.query('insert into auth.users(id) values($1)',[account]);
  await db.query('insert into public.characters(id,account_id,name,gold,class_id,level,xp) values($1,$2,$3,1000,$4,$5,$6)',[heroes[i],account,save.character.name,save.character.classId,save.character.level,save.character.xp]);
  await db.query('insert into public.character_wallets(character_id,gold) values($1,1000)',[heroes[i]]);
  await db.query('insert into public.online_game_states(account_id,character_id,state,revision) values($1,$2,$3,1)',[account,heroes[i],save]);
 }
 await db.query(`insert into public.parties(id,leader_account_id,leader_character_id) values($1,$2,$3),($4,$5,$6)`,[party,ada,heroes[0],others,dirk,heroes[3]]);
 for(const [group,account,hero] of [[party,ada,0],[party,bram,1],[party,cleo,2],[others,dirk,3],[others,eva,4]])
  await db.query(`insert into public.party_members(party_id,account_id,character_id,joined_at) values($1,$2,$3,now()-interval '30 days')`,[group,account,heroes[hero]]);

 // --- Closed, and what the owner's switches refuse ------------------------------------------------
 assert.equal((await game.status(ada)).released,false,'closed for everyone at first');
 assert.deepEqual(await db.player(ada)('select public.social_notification_snapshot_v1() as value'),
  {incoming:1,invites:[],chat:{},partyEvent:{released:false,attention:false}},'the social answer keeps its shape while closed');
 await refuses(()=>db.exec('select private.party_event_testing_start_v1(5)'),'ADD_A_TESTER_FIRST');
 // Who tests is the one list all hidden modes share, by character name or account id.
 assert.match((await db.query(`select * from private.live_mode_testers_add_v1('Nobody Here','','party_events')`))[0].result,/NOT FOUND/);
 assert.match((await db.query(`select * from private.live_mode_testers_add_v1('tester a','','party_events')`))[0].result,/party_events: ADDED/);
 await db.query(`select * from private.live_mode_testers_add_v1($1,'','party_events')`,[bram]);
 assert.equal((await value('select private.party_event_testing_overview_v1()')).testers,2);
 for(const bad of ['0','15','5,0','5,241','5,60,51'])await refuses(()=>db.exec(`select private.party_event_testing_start_v1(${bad})`),'_');
 assert.equal((await game.status(ada)).released,false,'being listed opens nothing by itself');
 await refuses(()=>db.service('select private.party_event_testing_start_v1(5) as value'),'permission denied');
 await refuses(()=>db.player(ada)('select public.party_event_test_action_server_v1($1,$2,$3) as value',[ada,party,'reset']),'permission denied');
 const on=await value('select private.party_event_testing_start_v1(5,60,2)');
 assert.equal(on.testingOn,true);assert.equal(on.openToEveryone,false);assert.equal(on.testers,2);
 console.log('PASS: the owner switches (closed at first, limits, names, nobody else can use them)');

 // --- Only testers see it -------------------------------------------------------------------------
 for(const account of [cleo,dirk,eva]){
  const seen=await game.status(account);
  assert.equal(seen.released,false);assert.equal(seen.rankingsReleased,false);assert.equal(seen.event,null);assert.equal(seen.test,null);
  await refuses(()=>game.start(account,'standard'),'PARTY_WEEKLY_EVENTS_DISABLED');
  await refuses(()=>game.start(account,'standard','broken_wards'),'PARTY_WEEKLY_EVENTS_DISABLED');
  assert.equal((await game.shop(account)).shopEnabled,false);
  await refuses(()=>game.purchase(account,'psigil_caravan_border','request-0001'),'party_sigil_shop_unreleased');
  await refuses(()=>game.rankings(account,new URLSearchParams()),'PARTY_EVENT_LEADERBOARDS_DISABLED');
 }
 const ready=await game.status(ada);
 assert.equal(ready.released,true);assert.equal(ready.party.memberCount,2,'the member who is no tester does not count');assert.equal(ready.party.partySize,3);
 assert.equal(ready.test.paidRunsLeft,2);assert.equal(ready.test.goalSpeed,60);assert.equal(ready.test.refundable,true);
 console.log('PASS: audience (testers only, a mixed party plays with its testers)');

 // --- Start any story in any week -----------------------------------------------------------------
 await refuses(()=>game.start(bram,'standard','broken_wards'),'PARTY_EVENT_LEADER_REQUIRED');
 await refuses(()=>game.start(ada,'standard','made_up'),'invalid_party_event_request');
 const first=await game.start(ada,'standard','broken_wards');
 assert.equal('memberIds' in first,false,'account ids of the party stay on the server');
 let live=await event(ada);
 assert.equal(live.isTest,true);assert.equal(live.family,'broken_wards');assert.equal(live.stage,1);assert.equal(live.memberCount,2);
 assert.deepEqual(live.members.map(member=>member.accountId).sort(),[ada,bram]);assert.ok(live.members.every(member=>member.loadoutSaved),'every character is saved at the start');
 assert.ok(live.supplyOrders.every(order=>order.targetQuantity<=12),'supplies are cut by the testing speed');
 assert.equal((await game.status(cleo)).event,null);

 // --- The path: a fight every day, as often as wanted -----------------------------------------------
 let fork=live.path.forks[0];
 const danger=fork.options.find(option=>option.sign==='danger');
 assert.ok(danger,'a test event always offers the dangerous way');
 await game.pathVote(ada,live.eventId,1,danger.slot);await game.pathVote(bram,live.eventId,1,danger.slot);
 live=await event(bram);fork=live.path.forks[0];
 assert.equal(fork.node,'encounter');assert.equal(fork.outcome.fought,true);assert.ok(Array.isArray(fork.outcome.replay)||fork.outcome.replay,'the fight can be watched');
 const points=live.eventPoints;
 for(let round=1;round<=5;round++){
  live=(await game.test(bram,live.eventId,'encounter_again',1)).event;fork=live.path.forks[0];
  assert.equal(fork.outcome.fought,true);assert.equal(fork.outcome.attempt,round);
 }
 assert.ok(live.eventPoints<=points+3,'however often it is fought, a won fight pays its Event Points once');
 console.log('PASS: trail encounters (always offered, repeatable, points once)');

 // --- Real play counts --------------------------------------------------------------------------------
 const now=Date.now(),before=live.contracts.reduce((sum,row)=>sum+row.progressSeconds,0);
 await db.query(`update private.party_weekly_event_instances_v2 set starts_at=starts_at-interval '20 minutes',ends_at=ends_at-interval '20 minutes' where id=$1`,[live.eventId]);
 await db.query(`update private.party_weekly_event_members_v2 set joined_at=joined_at-interval '20 minutes',week_start=week_start-interval '20 minutes' where event_id=$1`,[live.eventId]);
 const play=[{kind:'combat',startsAtMs:now-600_000,endsAtMs:now-1000,eliteSeconds:120},{kind:'skilling',startsAtMs:now-900_000,endsAtMs:now-600_000}];
 await db.service('select public.credit_party_weekly_effort_v1($1,$2) as value',[ada,play]);
 await db.service('select public.credit_party_weekly_effort_v1($1,$2) as value',[ada,play]);
 assert.equal(Number(await value('select count(*) from public.social_contribution_outbox')),2,'the same play is written once');
 await db.service('select public.credit_party_weekly_effort_v1($1,$2) as value',[cleo,play]);
 await db.service('select public.credit_party_weekly_effort_v1($1,$2) as value',[dirk,play]);
 assert.equal(Number(await value('select count(*) from public.social_contribution_outbox')),2,'players outside a test event write nothing');
 assert.equal(Number(await value('select count(*) from public.party_contract_progress_v16')),2,'and everyone\'s weekly party goal works as before');
 await db.query(`insert into public.expedition_runs(id,status,party_id,created_at,completed_at) values($1,'completed',$2,now()-interval '5 minutes',now()-interval '1 minute')`,[uuid(70),party]);
 for(const account of [ada,bram,cleo])await db.query(`insert into public.coop_reward_entitlements values($1,$2,'participant','final')`,[uuid(70),account]);
 const tick=await value('select private.party_event_tick_v1()');
 assert.equal(tick.failed,0);assert.equal(tick.dungeons,2,'the dungeon counts for the two testers');assert.equal(tick.credit.processed,4);
 live=await event(ada);
 assert.ok(live.members.every(member=>member.activityPoints>0),'both earned Event Points');
 assert.ok(live.contracts.reduce((sum,row)=>sum+row.progressSeconds,0)>before,'and moved the goals');
 console.log('PASS: play (hunts, gathering and dungeons count once, only for the event\'s members)');

 // --- A busy moment never costs a player their play -------------------------------------------------------
 // Another transaction holding the event ends a step with a lock timeout or a deadlock. That says nothing
 // about the play: it has to stay in line, not be written off as something that cannot be counted.
 const record=(source,account,group,ago=0)=>db.query(`select private.party_event_play_record_v1($1,$2,$3,'combat',60,60,now()-$4*interval '1 second',0)`,['party-event-play:'+source,account,group,ago]);
 await record('busy',ada,party);
 await db.exec(`create function private.test_busy() returns trigger language plpgsql as $$ begin if new.source_event_id='party-event-play:busy' and coalesce((to_jsonb(new)->>'counted')::boolean,true) then
   raise exception 'canceling statement due to lock timeout' using errcode=tg_argv[0];end if;return new;end $$;
  create trigger busy before insert on private.party_event_contract_receipts_v1 for each row execute function private.test_busy('55P03');
  create trigger busy before insert on private.party_weekly_event_activity_receipts_v2 for each row execute function private.test_busy('40P01');`);
 for(let i=0;i<4;i++)assert.equal((await value('select private.party_event_tick_v1()')).failed,0);
 assert.equal(Number(await value(`select count(*) from private.party_event_contract_receipts_v1 where source_event_id='party-event-play:busy'`)),0,'the goals still have to take it');
 assert.equal(Number(await value(`select count(*) from private.party_event_outbox_rejections_v2 where source_event_id='party-event-play:busy'`)),0,'and a busy moment is not a failed attempt');
 await db.exec('drop function private.test_busy() cascade');
 assert.equal((await value('select private.party_event_tick_v1()')).contracts.processed,1);
 assert.equal(await value(`select counted from private.party_event_contract_receipts_v1 where source_event_id='party-event-play:busy'`),true);
 assert.equal(Number(await value(`select count(*) from private.party_weekly_event_activity_receipts_v2 where source_event_id='party-event-play:busy'`)),1,'it counts as soon as the event is free');
 if(db.real){
  // The minute tick and a tester's button both read the play of every event. They take turns.
  // A second party's event, written directly: only a party of testers could start one.
  const other=uuid(80);
  await db.exec(`set session_replication_role=replica;
   insert into private.party_weekly_event_instances_v2(id,party_id,starts_at,ends_at,family,variation,difficulty,seed,member_count,target_points,is_test,goal_speed)
   select '${other}','${others}',starts_at,ends_at,family,variation,difficulty,seed,2,target_points,true,60 from private.party_weekly_event_instances_v2 where id='${live.eventId}';
   insert into private.party_weekly_event_members_v2(event_id,account_id,week_start,joined_at)
   select '${other}',a,starts_at,starts_at from private.party_weekly_event_instances_v2,unnest(array['${dirk}','${eva}']::uuid[]) a where id='${live.eventId}';reset session_replication_role`);
  const locks=async()=>{await db.query('select pg_stat_force_next_flush()');return Number(await value('select deadlocks from pg_stat_database where datname=current_database()'));},was=await locks();
  // What the button fills is put back afterwards: the rest of this file plays the event by hand.
  await db.exec(`create table private.test_kept as select i.stage,i.event_points,(select jsonb_object_agg(o.id,o.donated_quantity) from private.party_weekly_event_supply_orders_v2 o where o.event_id=i.id) as gave,
   (select jsonb_object_agg(m.account_id,m.activity_points) from private.party_weekly_event_members_v2 m where m.event_id=i.id) as points from private.party_weekly_event_instances_v2 i where i.id='${live.eventId}'`);
  let written=0;
  for(let round=0;round<12;round++){
   await Promise.all(Array.from({length:40},(_,i)=>record(`turn-${round}-${i}`,[dirk,ada,eva,bram][i%4],[others,party][i%2])));written+=40;
   await Promise.all([value('select private.party_event_tick_v1()'),game.test(ada,live.eventId,'finish_stage'),value('select private.party_event_tick_v1()'),game.test(bram,live.eventId,'finish_stage')]
    .map(work=>work.catch(error=>{assert.match(String(error.message),/PARTY_EVENT_NOT_ACTIVE/i);})));
  }
  await db.query('select pg_sleep(1.2)');
  assert.equal(await locks()-was,0,'nobody is thrown out by a deadlock');
  await value('select private.party_event_tick_v1()');
  assert.equal(Number(await value(`select count(*) from private.party_event_contract_receipts_v1 where counted and source_event_id like 'party-event-play:turn-%'`)),written,'every record is counted');
  await db.exec(`delete from private.party_weekly_event_instances_v2 where id='${other}';set session_replication_role=replica;
   update private.party_weekly_event_instances_v2 i set stage=k.stage,event_points=k.event_points from private.test_kept k where i.id='${live.eventId}';
   update private.party_weekly_event_supply_orders_v2 o set donated_quantity=(k.gave->>o.id::text)::integer from private.test_kept k where o.event_id='${live.eventId}';
   update private.party_weekly_event_members_v2 m set activity_points=(k.points->>m.account_id::text)::integer from private.test_kept k where m.event_id='${live.eventId}';
   reset session_replication_role;drop table private.test_kept`);
 }
 live=await event(ada);
 console.log('PASS: a busy moment (locks and deadlocks never cost play)');

 // --- Supplies from the bag, then the Bank ---------------------------------------------------------------
 const order=live.supplyOrders.find(row=>row.stage===live.stage&&row.kind==='required'&&row.donatedQuantity<row.targetQuantity);
 const left=order.targetQuantity-order.donatedQuantity,saved=(await db.query('select state from public.online_game_states where account_id=$1',[ada]))[0].state;
 saved.inventory={...saved.inventory,stacks:[{itemId:order.itemId,quantity:1}]};saved.bank={...saved.bank,stacks:[{itemId:order.itemId,quantity:left+5}]};
 await db.query('update public.online_game_states set state=$2,revision=revision+1 where account_id=$1',[ada,saved]);
 const later=live.supplyOrders.find(row=>row.stage>live.stage);
 await refuses(()=>game.donate(ada,later.orderId,1,'request-later'),'PARTY_EVENT_SUPPLY');
 const gave=await Promise.all(Array.from({length:6},()=>game.donate(ada,order.orderId,left,'request-0001')));
 assert.equal(gave.filter(row=>!row.alreadyProcessed).length,1,'one request is taken once');
 const after=(await db.query('select state from public.online_game_states where account_id=$1',[ada]))[0].state;
 assert.deepEqual([...after.inventory.stacks,...after.bank.stacks].filter(stack=>stack.itemId===order.itemId).map(stack=>stack.quantity),[6],'the bag is emptied first, the Bank gives the rest');
 console.log('PASS: supplies (bag, then Bank, once per request)');

 // --- One evening: finish the goals, walk the week, fight the finale ---------------------------------------
 let state=await game.test(ada,live.eventId,'finish_stage');
 while(state.event.stage<3)state=await game.test(bram,live.eventId,'finish_stage');
 state=await game.test(ada,live.eventId,'finish_stage');
 assert.equal(state.event.eventPoints,state.event.targetPoints);assert.ok(state.event.supplyOrders.filter(row=>row.kind==='required').every(row=>row.donatedQuantity>=row.targetQuantity));
 for(let day=state.event.path.day+1;day<=7;day++){
  state=await game.test(ada,live.eventId,'next_day');
  assert.equal(state.event.path.day,day);assert.equal(state.event.path.forks.filter(row=>row.status==='open').length,day<7?1:0);
 }
 assert.equal(state.event.path.forks.length,6);assert.ok(state.event.path.forks.every(row=>row.outcome?.pending!==true),'no fight is left waiting');
 await refuses(()=>game.test(ada,live.eventId,'next_day'),'PARTY_EVENT_TEST_LAST_DAY');
 await refuses(()=>game.test(ada,live.eventId,'finale_again'),'PARTY_EVENT_TEST_NO_FINALE');
 state=await game.test(ada,live.eventId,'to_finale');
 assert.equal(state.finaleError,undefined);assert.equal(state.event.status,'completed');assert.ok(state.event.finale.tiers.length>0);assert.ok(state.event.finale.replay);
 assert.equal(state.event.reward.status,'pending');assert.equal(state.event.reward.pays,true);
 assert.equal((await db.player(bram)('select public.social_notification_snapshot_v1() as value')).partyEvent.attention,true,'the reward lights the dot');
 for(let round=1;round<=5;round++){
  state=await game.test(bram,live.eventId,'finale_again');
  assert.equal(state.event.status,'completed',state.finaleError);assert.equal(state.event.attempt,round);assert.equal(state.event.reward.status,'pending');
 }
 const board=await game.rankings(ada,new URLSearchParams({difficulty:'standard'}));
 assert.equal(board.rows.length,1,'one result, however often the finale is fought');assert.equal(board.test,true);
 console.log('PASS: finale (reached in one evening, fought again without limit)');

 // --- Rewards: once per run, two paid runs a week -----------------------------------------------------------
 const claims=await Promise.allSettled(Array.from({length:8},()=>game.claim(ada,live.eventId,'warrior')));
 const paid=claims.filter(row=>row.status==='fulfilled'&&row.value.status==='claimed');
 assert.equal(paid.length,1,'eight taps, one reward');
 for(const row of claims)if(row.status==='rejected')assert.match(String(row.reason.message),/stale_state|lock timeout/);
 const bundle=paid[0].value.bundle,sigils=paid[0].value.sigils;
 assert.equal(await gold(0),1000+bundle.gold);assert.ok(sigils>0);
 state=await game.test(ada,live.eventId,'finale_again');
 assert.equal(state.event.status,'completed',state.finaleError);assert.equal(state.event.reward.status,'granted','fighting again after collecting pays nothing more');
 assert.equal((await game.claim(ada,live.eventId,'warrior')).status,'already_claimed');
 await refuses(()=>game.claim(ada,live.eventId,'companion'),'PARTY_EVENT_REWARD_CHOICE_LOCKED');
 assert.equal((await event(bram)).reward.status,'pending','the other member can still collect');
 assert.equal(await gold(0),1000+bundle.gold);
 const run=async family=>{const made=await game.start(ada,'heroic',family);await db.query('update private.party_weekly_event_members_v2 set activity_points=20 where event_id=$1',[made.eventId]);
  return (await game.test(ada,made.eventId,'to_finale')).event;};
 const second=await run('nightfall_hunt');
 assert.equal(second.reward.pays,true);assert.equal((await event(bram)).eventId,second.eventId,'a new start replaces the old run for the whole party');
 const mid=await gold(0);await game.claim(ada,second.eventId,'companion');assert.ok(await gold(0)>mid);
 const third=await run('nightfall_hunt');
 assert.equal(third.reward.pays,false,'the third run of the week says that it pays nothing');
 const rich=await gold(0),revision=await value('select revision from public.online_game_states where account_id=$1',[ada]);
 assert.equal((await game.claim(ada,third.eventId,'warrior')).status,'closed_unpaid');
 assert.equal((await game.claim(ada,third.eventId,'warrior')).status,'already_claimed');
 assert.equal(await gold(0),rich);assert.equal(await value('select revision from public.online_game_states where account_id=$1',[ada]),revision,'the save is not touched');
 assert.equal((await event(bram)).reward.pays,true,'the other tester has their own two');
 await refuses(()=>db.service('select public.party_event_reward_commit_server_v1($1,$2,$3,$4) as value',[ada,third.eventId,1,{}]),'');
 console.log('PASS: rewards (once per run, two paid runs a week per account, then none)');

 // --- Restart, reset and starting twice at once ---------------------------------------------------------------
 const starts=await Promise.allSettled(Array.from({length:4},()=>game.start(ada,'veteran','lost_reliquary')));
 assert.ok(starts.some(row=>row.status==='fulfilled'));
 assert.equal(Number(await value(`select count(*) from private.party_weekly_event_instances_v2 where is_test and status='active'`)),1,'one running test event per party');
 const running=await event(ada);
 state=await game.test(bram,running.eventId,'reset');assert.notEqual(state.event?.eventId,running.eventId);
 await refuses(()=>game.test(ada,running.eventId,'next_day'),'party_event');
 await game.start(ada,'standard','broken_caravan');
 assert.equal((await value(`select private.party_event_test_reset_v1('Tester B')`)).reset>=1,true,'the owner can give a party\'s test event up');
 await refuses(()=>value(`select private.party_event_test_reset_v1('','')`),'NO_NAMES');
 console.log('PASS: restart and reset');

 // --- Turning it off ----------------------------------------------------------------------------------------------
 const open=await game.start(ada,'standard','broken_caravan');
 await db.query('update private.party_event_testing_v1 set expires_at=now()-interval \'1 second\',updated_at=now()-interval \'2 days\' where id=1');
 assert.equal((await game.status(ada)).released,false,'testing runs out by itself');
 await refuses(()=>game.test(ada,open.eventId,'to_finale'),'party_event_test_closed');
 assert.equal((await value('select private.party_event_tick_v1()')).testingEnded,true);
 assert.equal((await value('select private.party_event_testing_overview_v1()')).partyEventsOn,false,'and the tick closes the switches');
 assert.equal(await value('select status from private.party_weekly_event_instances_v2 where id=$1',[open.eventId]),'cancelled');
 await value('select private.party_event_testing_start_v1(3,60,2)');
 const last=await run('broken_caravan');
 const race=await Promise.allSettled([game.claim(bram,last.eventId,'warrior'),value('select private.party_event_testing_stop_v1()'),game.claim(bram,last.eventId,'warrior')]);
 assert.equal(race[1].status,'fulfilled');
 const granted=await value(`select count(*) from private.party_event_test_payouts_v1 where account_id=$1 and event_id=$2`,[bram,last.eventId]);
 const ledger=await value(`select count(*) from public.party_sigil_ledger_v1 where account_id=$1`,[bram]);
 assert.equal(Number(granted),Number(ledger),'a claim racing the switch is paid in full or not at all');
 const off=await value('select private.party_event_testing_overview_v1()');
 assert.equal(off.partyEventsOn,false);assert.equal(off.sigilShopOn,false);assert.equal(off.rankingsOn,false);assert.equal(off.runningTestEvents,0);
 for(const account of [ada,bram]){const seen=await game.status(account);assert.equal(seen.released,false);assert.equal(seen.test,null);}
 console.log('PASS: off (runs out by itself, closes every test event, never half a reward)');

 // --- The refund: everything a test gave and took, and nothing else ----------------------------------------------------
 const refund=(names='')=>db.query(`select * from private.live_mode_test_refund_v1($1,'','party_events')`,[names]);
 const problems=rows=>assert.deepEqual(rows.filter(row=>row.what==='NOT DONE'),[]);
 // What an account owns wherever it is kept, and the rest of its save.
 const owns=async account=>{const row=(await db.query(`select (select jsonb_agg(jsonb_build_array(h.kind,h.item_id,h.quantity) order by h.kind,h.item_id,h.character_id) from private.live_mode_save_holdings_v1(state) h where h.quantity<>0) as things,
  private.live_mode_save_rest_v1(state) as rest,(select gold from public.character_wallets w where w.character_id=g.character_id) as wallet,(select c.gold from public.characters c where c.id=g.character_id) as shown
  from public.online_game_states g where account_id=$1`,[account]))[0];return {things:Object.fromEntries((row.things??[]).map(([kind,id,n])=>[kind+' '+id,Number(n)])),rest:row.rest,wallet:Number(row.wallet),shown:Number(row.shown)};};
 // Ordinary play: a save of its own, with Gold in the save, the purse and on the character, items and XP.
 // The save goes first, as with every writer of the game.
 await db.exec(`create function private.test_play(p_account uuid,p_coins bigint,p_item text,p_n integer) returns void language plpgsql as $$
  declare v_hero uuid;begin
   update public.online_game_states set revision=revision+1,state=jsonb_set(jsonb_set(jsonb_set(state,'{character,gold}',to_jsonb((state#>>'{character,gold}')::bigint+p_coins)),
    '{character,xp}',to_jsonb((state#>>'{character,xp}')::bigint+1)),'{bank,stacks}',(select coalesce(jsonb_agg(x),'[]') from (select x from jsonb_array_elements(state#>'{bank,stacks}') x where x->>'itemId'<>p_item or x ? 'instanceId'
     union all select jsonb_build_object('itemId',p_item,'quantity',p_n+coalesce((select sum((y->>'quantity')::int) from jsonb_array_elements(state#>'{bank,stacks}') y where y->>'itemId'=p_item and not y ? 'instanceId'),0))) z))
    where account_id=p_account returning character_id into v_hero;
   update public.character_wallets set gold=gold+p_coins where character_id=v_hero;update public.characters set gold=gold+p_coins where id=v_hero;
  end $$`);
 const play1=(account,index,coins,item,n)=>db.query('select private.test_play($1,$2,$3,$4)',[account,coins,item,n]);
 problems(await refund());
 for(const table of ['private.party_weekly_event_instances_v2','private.party_weekly_event_members_v2','private.party_event_test_payouts_v1','public.party_sigil_ledger_v1','public.party_sigil_wallets_v1'])
  assert.equal(Number(await value('select count(*) from '+table)),0,'nothing of the first tests is left in '+table);
 assert.equal((await refund()).filter(row=>Number(row.change)).length,0,'a second refund changes nothing');
 await db.query(`insert into public.player_name_styles_v1(account_id,mode,gradient_colors,animation) values($1,'gradient',array['#111111','#222222'],'flow')`,[ada]);

 await value('select private.party_event_testing_start_v1(3)');
 let test=await game.start(ada,'heroic','broken_caravan'),orders=(await event(ada)).supplyOrders.filter(row=>row.stage===1);
 // Both own the supplies from ordinary play; that is the state a refund has to bring back.
 for(const [account,index] of [[ada,0],[bram,1]])for(const row of orders)await play1(account,index,0,row.itemId,500);
 const start=[await owns(ada),await owns(bram)];
 await game.donate(ada,orders[0].orderId,3,'refund-0001');await game.donate(bram,orders[0].orderId,2,'refund-0001');await game.donate(ada,orders[0].orderId,3,'refund-0001');
 assert.equal((await owns(ada)).things['item '+orders[0].itemId],start[0].things['item '+orders[0].itemId]-3);
 const finish=async made=>{await db.query('update private.party_weekly_event_members_v2 set activity_points=20 where event_id=$1',[made.eventId]);return (await game.test(ada,made.eventId,'to_finale')).event;};
 await finish(test);
 const xp=state=>[state.rest.character.xp,...state.rest.skills.map(skill=>skill.xp)];
 assert.equal((await game.claim(ada,test.eventId,'artisan','mining')).status,'claimed');
 let has=await owns(ada);
 assert.deepEqual(xp(has),xp(start[0]),'a test that is refunded pays no XP');assert.ok(has.wallet>start[0].wallet);assert.ok(has.things['account_number partyRenown']>(start[0].things['account_number partyRenown']??0));
 // The whole shop: a style, a border, a companion and a chest, with Sigils enough for all of them.
 await db.query('update public.party_sigil_wallets_v1 set balance=100000 where account_id=$1',[ada]);
 await db.exec('update public.party_sigil_shop_catalogue_v1 set enabled=true');
 const offers=await db.query('select offer_id,grant_kind,gear_tier from public.party_sigil_shop_catalogue_v1 order by offer_id');
 const picks=['name_style','profile_collectible','companion','gear_chest'].map(kind=>offers.find(row=>kind==='companion'?!['name_style','profile_collectible','gear_chest'].includes(row.grant_kind):row.grant_kind===kind&&(kind!=='gear_chest'||row.gear_tier===1))??offers.find(row=>row.grant_kind===kind));
 for(const [index,offer] of picks.entries())assert.equal((await game.purchase(ada,offer.offer_id,'refund-shop-'+index)).status,'purchased',offer.offer_id);
 assert.equal((await game.purchase(ada,picks[0].offer_id,'refund-shop-0')).status,'already_purchased','a retry is written down once');
 const style=await value('select style_id from public.party_sigil_owned_name_styles_v1 where account_id=$1',[ada]);
 await db.player(ada)('select public.party_sigil_name_style_apply_v1($1) as value',[style]);
 assert.ok(!['#111111'].includes((await value('select gradient_colors from public.player_name_styles_v1 where account_id=$1',[ada]))[0]));
 // Ordinary play goes on in between.
 await play1(ada,0,333,'IRON_ORE',41);await play1(bram,1,77,'IRON_ORE',5);
 has=await owns(ada);assert.ok(Object.keys(has.things).some(key=>key.startsWith('equipment ')&&!(key in start[0].things)),'the chest holds a piece of its own');
 const revisionBefore=Number(await value('select revision from public.online_game_states where account_id=$1',[ada]));
 const preview=await db.query(`select * from private.live_mode_test_refund_preview_v1('Tester A','','party_events')`);
 assert.ok(preview.some(row=>row.item==='party_sigils'));assert.equal((await owns(ada)).wallet,has.wallet,'looking changes nothing');
 problems(await refund('Tester A'));
 const plus=(state,coins,item,n)=>({rest:{...state.rest,character:{...state.rest.character,xp:state.rest.character.xp+1}},wallet:state.wallet+coins,shown:state.shown+coins,
  things:Object.fromEntries(Object.entries({...state.things,'gold gold':state.things['gold gold']+coins,['item '+item]:(state.things['item '+item]??0)+n}).filter(([,q])=>q!==0))});
 assert.deepEqual(await owns(ada),plus(start[0],333,'IRON_ORE',41),'the account is as before the test, plus what ordinary play gave');
 assert.ok(Number(await value('select revision from public.online_game_states where account_id=$1',[ada]))>revisionBefore,'an open app reloads');
 assert.deepEqual(await value('select gradient_colors from public.player_name_styles_v1 where account_id=$1',[ada]),['#111111','#222222'],'the name looks as before');
 assert.equal((await game.status(ada)).sigils,0);assert.equal((await game.status(ada)).event,null);
 assert.equal((await event(bram)).reward.status,'pending','the refund of one tester leaves the reward of the other');
 assert.equal((await game.claim(bram,test.eventId,'warrior')).status,'claimed');
 // Ada starts again from nothing, and the refund of a running event gives it up for the party.
 test=await game.start(ada,'standard','nightfall_hunt');problems(await refund('Tester B'));
 assert.deepEqual(await owns(bram),plus(start[1],77,'IRON_ORE',5));
 assert.equal((await game.status(ada)).event,null);

 // Everything at once: both test as fast as they can, ordinary saves in between, and refunds over it.
 const base=[await owns(ada),await owns(bram)],extra=[0,0];
 const shrug=error=>assert.match(String(error.message),/stale_state|lock timeout|deadlock|live_mode_test_closed|party_event|party_weekly|party_sigil|insufficient|PARTY_/i);
 for(let round=0;round<(db.real?6:2);round++){
  const made=await game.start(ada,'standard',round%2?'lost_reliquary':'broken_wards').catch(shrug);if(!made)continue;
  const list=((await event(ada))?.supplyOrders??[]).filter(row=>row.stage===1);
  for(const [account,index] of [[ada,0],[bram,1]])for(const row of list){await play1(account,index,0,row.itemId,50);const key='item '+row.itemId;base[index].things[key]=(base[index].things[key]??0)+50;extra[index]++;}
  await Promise.all([ada,bram].flatMap((account,index)=>[
   ...list.flatMap((row,i)=>[1,2,3].map(n=>game.donate(account,row.orderId,1,`race-${round}-${i}-${n}`).catch(shrug))),
   ...[1,2,3].map(()=>play1(account,index,10,'IRON_ORE',1).then(()=>{extra[index]++;base[index].wallet+=10;base[index].shown+=10;base[index].things['gold gold']+=10;base[index].things['item IRON_ORE']++;},error=>{throw error;})),
   round%2?refund(index?'Tester B':'Tester A').then(rows=>rows.forEach(row=>row.what==='NOT DONE'&&assert.match(row.note,/busy/)),shrug):null]));
  await finish(made).catch(shrug);
  await db.query('insert into public.party_sigil_wallets_v1(account_id,balance) values($1,9000),($2,9000) on conflict(account_id) do update set balance=9000',[ada,bram]);
  await Promise.all([ada,bram].flatMap(account=>[game.claim(account,made.eventId,'companion').catch(shrug),game.claim(account,made.eventId,'companion').catch(shrug),game.purchase(account,'psigil_caravan_border','race-shop-'+round).catch(shrug),game.purchase(account,'psigil_gear_chest_t1','race-chest-'+round).catch(shrug),
   account===ada?refund('Tester A').then(rows=>rows.forEach(row=>row.what==='NOT DONE'&&assert.match(row.note,/busy/)),shrug):null]));
 }
 const finished=await db.query(`select * from private.live_mode_test_finish_v1('party_events')`);problems(finished);
 for(const [index,account] of [ada,bram].entries()){
  const end=await owns(account);end.rest.character.xp-=extra[index];
  assert.deepEqual(end,base[index],'races leave the account exactly where ordinary play brought it');
  assert.equal((await game.status(account)).released,false);
  await refuses(()=>game.start(account,'standard','broken_wards'),'PARTY_WEEKLY_EVENTS_DISABLED');
 }
 assert.equal(Number(await value('select count(*) from private.party_weekly_event_members_v2')),0);assert.equal(Number(await value('select count(*) from public.party_sigil_owned_name_styles_v1')),0);
 await value('select private.party_event_testing_stop_v1()');
 console.log('PASS: refund (gains and costs undone, ordinary play kept, one tester or all, also in the middle of it)');

 // --- The real release ----------------------------------------------------------------------------------------------
 await refuses(()=>value('select private.party_event_release_v1()'),'OPEN_THE_LIST_FIRST');
 await refuses(()=>value(`select private.live_mode_open_for_everyone_v1('party_events')`),'WAIT_ONE_MINUTE');
 await db.query(`update private.live_mode_testers_v1 set settled_at=settled_at-interval '2 minutes'`);
 await value(`select private.live_mode_open_for_everyone_v1('party_events')`);
 assert.equal((await game.status(ada)).released,false,'the list alone does not switch the machinery on');
 const released=await value('select private.party_event_release_v1()');
 assert.equal(released.openToEveryone,true);assert.equal(released.testingOn,false);
 const real=await game.status(ada);
 assert.equal(real.released,true);assert.equal(real.test,null);assert.equal(real.event,null,'test events are gone from the screen');assert.equal(real.party.memberCount,3);
 assert.equal((await game.status(eva)).released,true);
 await refuses(()=>db.exec('select private.party_event_testing_start_v1(5)'),'PARTY_EVENTS_ARE_OPEN_TO_EVERYONE');
 await refuses(()=>game.start(ada,'standard','broken_wards'),'party_event_test_closed');
 await refuses(()=>game.test(ada,last.eventId,'finale_again'),'party_event_test_closed');
 assert.equal(Number(await value('select count(*) from private.live_mode_test_ledger_v1 where settlement_id is null')),0);
 await db.query(`update private.party_event_testing_v1 set enabled=true,updated_at=now(),expires_at=now()+interval '1 day' where id=1`);
 assert.equal((await game.status(ada)).test,null,'even a switch left on does nothing once the event is open to everyone');
 await refuses(()=>game.start(ada,'standard','broken_wards'),'party_event_test_closed');
 assert.equal((await game.rankings(ada,new URLSearchParams({difficulty:'heroic'}))).rows.length,0,'test results are not in the rankings');
 assert.equal((await value('select private.party_event_test_purge_v1()')).removed,0,'the refund has already cleared every test event');
 await refuses(()=>value('select private.live_mode_test_wipe_party_events_v1($1)',[[ada]]),'PARTY_EVENTS_ARE_RELEASED');

 // One real week, started on the calendar's own dates.
 if(real.cadence.active){
  await refuses(()=>game.start(eva,'standard'),'PARTY_EVENT_LEADER_REQUIRED');
  const made=await Promise.allSettled(Array.from({length:4},()=>game.start(dirk,'standard')));
  const ids=new Set(made.flatMap(row=>row.status==='fulfilled'?[row.value.eventId]:[]));assert.equal(ids.size,1,'four taps, one event');
  const mine=await event(eva);assert.equal(mine.isTest,false);assert.ok(mine.supplyOrders.some(row=>row.targetQuantity>=250),'the real supplies are the full ones');
  await refuses(()=>game.test(dirk,mine.eventId,'next_day'),'party_event_test_closed');
  // Whoever changed party plays the week they are in: the other party gets a reason, not a crash.
  await db.query('update public.party_members set party_id=$1 where account_id=$2',[party,eva]);
  await refuses(()=>game.start(ada,'standard'),'PARTY_EVENT_MEMBER_IN_ANOTHER_EVENT');
  await db.query('update public.party_members set party_id=$1 where account_id=$2',[others,eva]);
  await db.query('update public.party_members set party_id=$1 where account_id=$2',[others,cleo]);
  const joined=await game.start(ada,'standard');assert.ok(joined.eventId);
  await db.query('update public.party_members set party_id=$1 where account_id=$2',[party,cleo]);
  await db.query('update public.party_members set party_id=$1 where account_id=$2',[party,eva]);
  await db.query('update private.party_weekly_event_instances_v2 set member_count=4,target_points=170 where id=$1',[joined.eventId]);
  await refuses(()=>game.enroll(eva,joined.eventId),'PARTY_EVENT_IN_ANOTHER_EVENT');
  assert.equal((await game.enroll(cleo,joined.eventId)).enrolled??true,true);
  await db.query('update public.party_members set party_id=$1 where account_id=$2',[others,eva]);
  await refuses(()=>db.service('select public.party_event_test_action_server_v1($1,$2,$3) as value',[dirk,mine.eventId,'to_finale']),'PARTY_EVENT_TEST_CLOSED');
 }else await refuses(()=>game.start(dirk,'standard'),'party');
 console.log('PASS: release (open to everyone, nothing of testing is left)');

 // --- Two members open a due finale at the same moment, and people leave ----------------------------------------------
 // The last calendar week that is over: this cycle's when it rests, the one before when its event runs.
 const week=new Date(Date.parse(real.cadence.eventStart)-(real.cadence.active?21*DAY:0)).toISOString();
 const story=await value('select family from private.party_event_cadence_v2($1)',[week]);
 await db.query('delete from private.party_weekly_event_members_v2 where event_id in (select id from private.party_weekly_event_instances_v2 where party_id=$1)',[others]).catch(()=>{});
 await db.query(`update private.party_weekly_event_instances_v2 set status='cancelled' where party_id=$1`,[others]);
 const due=await value(`insert into private.party_weekly_event_instances_v2(party_id,starts_at,ends_at,family,variation,difficulty,seed,member_count,target_points)
  values($1,$2::timestamptz,$2::timestamptz+interval '7 days',$3,$4,'standard',7,2,100) returning id`,[others,week,story,
  {broken_caravan:'bandits_crossing',nightfall_hunt:'moonfang_pack',broken_wards:'overgrown_runestones',lost_reliquary:'sunken_archive'}[story]]);
 for(const account of [dirk,eva])await db.query(`insert into private.party_weekly_event_members_v2(event_id,account_id,week_start,activity_points,joined_at) values($1,$2,$3,20,now())`,[due,account,week]);
 await event(dirk);
 const both=await Promise.all([game.status(dirk),game.status(eva),game.status(dirk),game.status(eva)]);
 assert.ok(both.some(row=>row.event.status==='completed'),JSON.stringify(both.map(row=>row.finaleError??row.loadoutError)));
 assert.equal((await event(eva)).status,'completed','a member who never opened the event during the week is still in the finale');
 assert.equal(Number(await value('select count(*) from private.party_event_boss_results_v2 where event_id=$1',[due])),1);
 const [a,b]=await Promise.allSettled([game.claim(dirk,due,'companion'),game.claim(dirk,due,'warrior')]);
 assert.equal([a,b].filter(row=>row.status==='fulfilled'&&row.value.status==='claimed').length,1);
 await db.query('delete from public.characters where id=$1',[heroes[3]]);
 await db.query('delete from auth.users where id=$1',[dirk]);
 for(const table of await value("select coalesce(json_agg(table_name),'[]') from information_schema.columns where table_schema='private' and column_name='account_id' and table_name like 'party%'"))
  assert.equal(Number(await value('select count(*) from private.'+table+' where account_id=$1',[dirk])),0,table+' keeps nothing of a deleted account');
 await db.query('delete from public.parties where id=$1',[others]);
 assert.ok((await event(eva)).finale,'the others keep their result when a character, an account and the party are gone');
 assert.equal((await game.claim(eva,due,'warrior')).status,'claimed');
 await db.query('delete from auth.users where id=$1',[eva]);
 console.log('PASS: finale from two phones, and leaving players');

 // --- Undo ----------------------------------------------------------------------------------------------------------------
 await db.exec(PARTY_EVENT_ROLLBACK());
 assert.equal((await game.status(ada)).released,false);
 assert.equal('partyEvent' in await db.player(ada)('select public.social_notification_snapshot_v1() as value'),false,'the social answer is the old one');
 await db.service('select public.credit_party_weekly_effort_v1($1,$2) as value',[ada,[{kind:'combat',startsAtMs:Date.now()-5000,endsAtMs:Date.now()}]]);
 // Exactly the bodies the migration checks for before it replaces them.
 const bodies=await db.query(`select proname as name,md5(replace(prosrc,E'\\r','')) as hash from pg_proc where oid in ('public.credit_party_weekly_effort_v1(uuid,jsonb,timestamptz)'::regprocedure,
  'public.guild_identities(uuid[])'::regprocedure,'public.social_notification_snapshot_v1()'::regprocedure)`),checked=partyEventMigrations({selectedLineup:true}).find(row=>row.name.startsWith('20261224180000')).sql;
 assert.equal(bodies.length,3);for(const body of bodies)assert.ok(checked.includes("'"+body.hash+"'"),body.name+' is not the live body');
 await db.exec(PARTY_EVENT_ROLLBACK());
 for(const row of partyEventMigrations({selectedLineup:true}).slice(10))await db.exec(row.sql).catch(error=>{throw Error('again '+row.name+': '+error.message);});
 assert.equal((await game.status(ada)).released,false,'and both files can be run again');
 console.log('PASS: rollback (closed, old functions back, runs twice, comes back)');
 console.log('PASS: party events for testers ('+(db.real?'PostgreSQL, many connections':'PGlite')+')');
}finally{await db.close();}
