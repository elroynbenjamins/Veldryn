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
 await admin.unsafe('create database party_events_test');await admin.end();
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
 for(const [name,sql] of [['schema',PARTY_EVENT_TEST_SCHEMA],['live schema',PARTY_EVENT_TEST_SCHEMA_LIVE],...partyEventMigrations().map(row=>[row.name,row.sql])])
  await db.exec(sql).catch(error=>{throw Error(name+': '+error.message);});
 for(const [i,account] of [ada,bram,cleo,dirk,eva].entries()){
  const save=partyEventHero(['IRONWARDEN','DAWNKEEPER','RAVAGER','IRONWARDEN','DAWNKEEPER'][i],heroes[i],'Tester '+'ABCDE'[i]);
  await db.query('insert into auth.users(id) values($1)',[account]);
  await db.query('insert into public.characters(id,account_id,name,gold) values($1,$2,$3,1000)',[heroes[i],account,save.character.name]);
  await db.query('insert into public.character_wallets(character_id,gold) values($1,1000)',[heroes[i]]);
  await db.query('insert into public.online_game_states(account_id,character_id,state,revision) values($1,$2,$3,1)',[account,heroes[i],save]);
 }
 await db.query(`insert into public.parties(id,leader_account_id,leader_character_id) values($1,$2,$3),($4,$5,$6)`,[party,ada,heroes[0],others,dirk,heroes[3]]);
 for(const [group,account] of [[party,ada],[party,bram],[party,cleo],[others,dirk],[others,eva]])
  await db.query(`insert into public.party_members(party_id,account_id,joined_at) values($1,$2,now()-interval '30 days')`,[group,account]);

 // --- Closed, and what the owner's switches refuse ------------------------------------------------
 assert.equal((await game.status(ada)).released,false,'closed for everyone at first');
 assert.deepEqual(await db.player(ada)('select public.social_notification_snapshot_v1() as value'),
  {incoming:1,invites:[],chat:{},partyEvent:{released:false,attention:false}},'the social answer keeps its shape while closed');
 await refuses(()=>db.exec('select private.party_event_testing_start_v1(5)'),'ADD_A_TESTER_FIRST');
 await refuses(()=>db.exec(`select private.party_event_tester_add_v1('Nobody Here')`),'TESTER_NOT_FOUND');
 assert.equal((await value(`select private.party_event_tester_add_v1('tester a','owner')`)).testers,1,'by character name');
 assert.equal((await value('select private.party_event_tester_add_v1($1)',[bram])).testers,2,'or by account id');
 for(const bad of ['0','15','5,0','5,241','5,60,11'])await refuses(()=>db.exec(`select private.party_event_testing_start_v1(${bad})`),'_');
 assert.equal((await game.status(ada)).released,false,'being listed opens nothing by itself');
 await refuses(()=>db.service('select private.party_event_testing_start_v1(5) as value'),'permission denied');
 await refuses(()=>db.player(ada)('select public.party_event_test_action_server_v1($1,$2,$3) as value',[ada,party,'reset']),'permission denied');
 const on=await value('select private.party_event_testing_start_v1(5)');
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
 assert.equal(ready.test.paidRunsLeft,2);assert.equal(ready.test.goalSpeed,60);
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
 console.log('PASS: restart and reset');

 // --- Turning it off ----------------------------------------------------------------------------------------------
 const open=await game.start(ada,'standard','broken_caravan');
 await db.query('update private.party_event_testing_v1 set expires_at=now()-interval \'1 second\',updated_at=now()-interval \'2 days\' where id=1');
 assert.equal((await game.status(ada)).released,false,'testing runs out by itself');
 await refuses(()=>game.test(ada,open.eventId,'to_finale'),'party_event_test_closed');
 assert.equal((await value('select private.party_event_tick_v1()')).testingEnded,true);
 assert.equal((await value('select private.party_event_testing_overview_v1()')).partyEventsOn,false,'and the tick closes the switches');
 assert.equal(await value('select status from private.party_weekly_event_instances_v2 where id=$1',[open.eventId]),'cancelled');
 await value('select private.party_event_testing_start_v1(3)');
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

 // --- The real release ----------------------------------------------------------------------------------------------
 const released=await value('select private.party_event_release_v1()');
 assert.equal(released.openToEveryone,true);assert.equal(released.testingOn,false);
 const real=await game.status(ada);
 assert.equal(real.released,true);assert.equal(real.test,null);assert.equal(real.event,null,'test events are gone from the screen');assert.equal(real.party.memberCount,3);
 assert.equal((await game.status(eva)).released,true);
 await refuses(()=>db.exec('select private.party_event_testing_start_v1(5)'),'PARTY_EVENTS_ARE_OPEN_TO_EVERYONE');
 await refuses(()=>game.start(ada,'standard','broken_wards'),'party_event_test_closed');
 await refuses(()=>game.test(ada,last.eventId,'finale_again'),'party_event_test_closed');
 await db.query(`update private.party_event_testing_v1 set enabled=true,updated_at=now(),expires_at=now()+interval '1 day' where id=1`);
 assert.equal((await game.status(ada)).test,null,'even a switch left on does nothing once the event is open to everyone');
 await refuses(()=>game.start(ada,'standard','broken_wards'),'party_event_test_closed');
 assert.equal((await game.rankings(ada,new URLSearchParams({difficulty:'heroic'}))).rows.length,0,'test results are not in the rankings');
 assert.equal((await value('select private.party_event_test_purge_v1()')).removed>=6,true);
 assert.equal(Number(await value('select count(*) from private.party_event_test_payouts_v1 where account_id=$1 and paid',[ada])),2,'what was paid stays on record');

 // One real week, started on the calendar's own dates.
 if(real.cadence.active){
  await refuses(()=>game.start(eva,'standard'),'PARTY_EVENT_LEADER_REQUIRED');
  const made=await Promise.allSettled(Array.from({length:4},()=>game.start(dirk,'standard')));
  const ids=new Set(made.flatMap(row=>row.status==='fulfilled'?[row.value.eventId]:[]));assert.equal(ids.size,1,'four taps, one event');
  const mine=await event(eva);assert.equal(mine.isTest,false);assert.ok(mine.supplyOrders.some(row=>row.targetQuantity>=250),'the real supplies are the full ones');
  await refuses(()=>game.test(dirk,mine.eventId,'next_day'),'party_event_test_closed');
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
  'public.guild_identities(uuid[])'::regprocedure,'public.social_notification_snapshot_v1()'::regprocedure)`),checked=partyEventMigrations().find(row=>row.name.startsWith('20261224180000')).sql;
 assert.equal(bodies.length,3);for(const body of bodies)assert.ok(checked.includes("'"+body.hash+"'"),body.name+' is not the live body');
 await db.exec(PARTY_EVENT_ROLLBACK());
 for(const row of partyEventMigrations().slice(9))await db.exec(row.sql).catch(error=>{throw Error('again '+row.name+': '+error.message);});
 assert.equal((await game.status(ada)).released,false,'and both files can be run again');
 console.log('PASS: rollback (closed, old functions back, runs twice, comes back)');
 console.log('PASS: party events for testers ('+(db.real?'PostgreSQL, many connections':'PGlite')+')');
}finally{await db.close();}
