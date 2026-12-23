/**
 * Party Events live service: disposable-Postgres check of 20261221130000.
 *
 * Loads the real private v2 foundation migrations and the service migration into an in-memory
 * database (never a Supabase project), then plays one finished event through to the end:
 * finale result -> ranking -> reward quote and payout -> Sigil shop -> honours.
 */
import {strict as assert} from 'node:assert';
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {createRequire} from 'node:module';
// The real planner, compiled by the step before this one (see test:party-events-live).
const {planServerPartyEvent}=createRequire(import.meta.url)('../dist/online/backend/src/server/party/weekly-party-event-planner-v2.js');

const here=path.dirname(fileURLToPath(import.meta.url));
const migrations=path.join(here,'../supabase/migrations');
const db=new PGlite();
const uuid=n=>`${String(n).padStart(8,'0')}-1111-4111-8111-111111111111`;
const accounts=[1,2,3].map(uuid),characters=[11,12,13].map(uuid),party=uuid(20),rival=uuid(21),rivalAccounts=[4,5].map(uuid),rivalCharacters=[14,15].map(uuid);
const one=async(sql,params=[])=>(await db.query(sql,params)).rows[0];
const value=async(sql,params=[])=>Object.values(await one(sql,params))[0];
const rejects=async(sql,params,code)=>{
 let message='';
 try{await db.query(sql,params);}catch(error){message=String(error.message);}
 assert.ok(message.includes(code),`expected ${code}, got "${message}" for ${sql.slice(0,70)}`);
};
const state=(characterId,gold)=>({character:{id:characterId,gold,level:30},account:{unlockedTitleIds:[],unlockedProfileBorderIds:[]},
 inventory:{capacity:2,stacks:[{itemId:'GREENWOOD_LOG',quantity:5}]},bank:{capacity:1,stacks:[]},
 skills:[{skillId:'woodcutting',level:12,xp:100},{skillId:'mining',level:3,xp:10}]});
try{
 await db.exec(`
 create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create schema private;
 create function auth.uid() returns uuid language sql stable as
  'select nullif(current_setting(''app.test_uid'',true),'''')::uuid';
 create table auth.users(id uuid primary key);
 create table public.characters(id uuid primary key,account_id uuid not null,name text not null,gold bigint not null default 0,updated_at timestamptz default now());
 create table public.character_wallets(character_id uuid primary key,gold bigint not null,updated_at timestamptz default now());
 create table public.parties(id uuid primary key,status text not null default 'active',leader_account_id uuid not null,leader_character_id uuid);
 create table public.party_members(party_id uuid not null,account_id uuid not null,left_at timestamptz,joined_at timestamptz default now());
 create table public.online_game_states(account_id uuid primary key,character_id uuid,state jsonb,revision bigint not null default 1,updated_at timestamptz default now());
 create table public.social_contribution_outbox(id uuid primary key default gen_random_uuid(),source_event_id text not null unique,account_id uuid not null,
  party_id_at_settlement uuid,party_name_at_settlement text,event_json jsonb not null,targets_json jsonb not null,status text not null default 'pending',
  attempts integer not null default 0,last_error text,available_at timestamptz not null default now(),locked_at timestamptz,processed_at timestamptz,
  result_json jsonb,created_at timestamptz not null default now());
 create table public.guilds(id uuid primary key,tag text,tag_color_id text);
 create table public.guild_members(guild_id uuid,account_id uuid primary key);
 create table public.player_name_styles_v1(account_id uuid primary key,mode text not null default 'default',solid_color text,vip_fallback_color text,
  gradient_colors text[] not null default '{}',animation text not null default 'none',updated_at timestamptz default now());
 create table private.account_commerce_entitlements_v1(account_id uuid primary key,vip boolean default false,vip_plus boolean default false,
  supporter_active boolean default false,supporter_expires_at timestamptz);
 -- The Ultra Luxe name layer that is live in production (20261129171006): it outranks every other style.
 create table private.test_ultra_luxe_names(account_id uuid primary key,style jsonb not null);
 create function private.ultra_luxe_name_style_v1(p_account_id uuid) returns jsonb language sql stable as
  $$ select style from private.test_ultra_luxe_names where account_id=p_account_id $$;
 create function private.commerce_entitlements_v1(p_account_id uuid) returns table(vip boolean,vip_plus boolean,supporter boolean)
 language sql stable as $$ select coalesce(e.vip,false),coalesce(e.vip_plus,false),coalesce(e.supporter_active,false)
  from (select 1) seed left join private.account_commerce_entitlements_v1 e on e.account_id=p_account_id $$;
 create table private.player_collectible_badges_v1(account_id uuid not null,badge_id text not null,awarded_at timestamptz default now(),primary key(account_id,badge_id));
 `);
 const foundation=readdirSync(migrations).filter(name=>/^20261108\d+_party_/.test(name)).sort();
 assert.equal(foundation.length,9,'the nine private v2 foundation migrations');
 for(const name of [...foundation,'20261221130000_party_events_live_service_v1.sql'])
  await db.exec(readFileSync(path.join(migrations,name),'utf8')).catch(error=>{throw Error(name+': '+error.message);});

 // --- Everything is off by default -------------------------------------------------------------
 for(const [i,account] of [...accounts,...rivalAccounts].entries()){
  const character=[...characters,...rivalCharacters][i];
  await db.query('insert into auth.users(id) values($1)',[account]);
  await db.query('insert into public.characters(id,account_id,name,gold) values($1,$2,$3,1000)',[character,account,'Hero'+i]);
  await db.query('insert into public.character_wallets(character_id,gold) values($1,1000)',[character]);
  await db.query('insert into public.online_game_states(account_id,character_id,state,revision) values($1,$2,$3,7)',[account,character,JSON.stringify(state(character,1000))]);
 }
 await db.query('insert into public.parties(id,leader_account_id,leader_character_id) values($1,$2,$3),($4,$5,$6)',[party,accounts[0],characters[0],rival,rivalAccounts[0],rivalCharacters[0]]);
 for(const account of accounts)await db.query('insert into public.party_members(party_id,account_id) values($1,$2)',[party,account]);
 for(const account of rivalAccounts)await db.query('insert into public.party_members(party_id,account_id) values($1,$2)',[rival,account]);
 const off=await value('select public.party_event_status_server_v1($1)',[accounts[0]]);
 assert.equal(off.released,false);assert.equal(off.event,null);assert.equal(off.party.isLeader,true);assert.equal(off.party.memberCount,3);
 assert.deepEqual(await value('select private.party_event_tick_v1()'),{skipped:true},'the tick is inert while the switch is off');
 await rejects('select public.party_sigil_shop_purchase_server_v1($1,$2,$3,0.5)',[accounts[0],'psigil_caravan_border','request-0001'],'party_sigil_shop_unreleased');
 await rejects('select public.party_event_planning_server_v1($1)',[accounts[0]],'PARTY_WEEKLY_EVENTS_DISABLED');

 // --- A finished event from the first calendar week ----------------------------------------------
 await db.exec(`update private.party_weekly_event_gate_v2 set enabled=true;update private.party_event_leaderboard_gate_v2 set enabled=true;
  update public.party_sigil_shop_settings_v1 set enabled=true;`);
 // --- The gate is on, but only for testers until the audience is everyone -------------------------
 {
  const seen=async account=>value('select public.party_event_status_server_v1($1)',[account]);
  assert.equal((await seen(accounts[0])).released,false,'gate on, not a tester: still closed');
  assert.equal((await seen(accounts[0])).rankingsReleased,false);
  await rejects('select public.party_event_planning_server_v1($1)',[accounts[0]],'PARTY_WEEKLY_EVENTS_DISABLED');
  await rejects('select public.party_event_start_server_v1($1,$2,$3,$4::jsonb)',[accounts[0],'standard',1,'[]'],'PARTY_WEEKLY_EVENTS_DISABLED');
  await rejects('select public.party_event_enroll_server_v1($1,$2)',[accounts[0],accounts[0]],'PARTY_WEEKLY_EVENTS_DISABLED');
  await db.query('insert into private.party_event_testers_v1(account_id,note) values($1,$2)',[accounts[0],'test']);
  assert.equal((await seen(accounts[0])).released,true,'a tester sees the event');
  assert.equal((await seen(accounts[0])).rankingsReleased,true);
  assert.equal((await seen(accounts[1])).released,false,'the next account does not');
  assert.ok(await value('select public.party_event_planning_server_v1($1)',[accounts[0]]),'a tester can plan');
  await db.exec('delete from private.party_event_testers_v1;update private.party_event_audience_v1 set everyone=true;');
  assert.equal((await seen(accounts[1])).released,true,'everyone: open for all');
  console.log('PASS: audience (gate on opens the event to testers only until everyone is set)');
 }
 const plan=await value('select public.party_event_planning_server_v1($1)',[accounts[0]]);
 assert.equal(plan.participants.length,3);assert.deepEqual(plan.participants[0].levels,{woodcutting:12,mining:3,herbalism:1});
 await rejects('select public.party_event_planning_server_v1($1)',[accounts[1]],'PARTY_EVENT_LEADER_REQUIRED');
 const week='2026-11-09 00:00:00+00';
 const seed=async(partyId,members,chars,difficulty,size,target,points)=>{
  const event=await value(`insert into private.party_weekly_event_instances_v2(party_id,starts_at,ends_at,family,variation,difficulty,seed,member_count,target_points)
   values($1,$2::timestamptz,$2::timestamptz+interval '7 days','broken_caravan','ambush',$3,42,$4,$5) returning id`,[partyId,week,difficulty,size,target]);
  for(const [i,account] of members.entries()){
   await db.query('insert into private.party_weekly_event_members_v2(event_id,account_id,week_start,activity_points,special_points) values($1,$2,$3,$4,0)',[event,account,week,points[i]]);
   await db.query(`insert into private.party_event_boss_loadouts_v2(event_id,account_id,character_id,loadout_id,revision,snapshot_hash,snapshot_json)
    values($1,$2,$3,'main',1,$4,$5)`,[event,account,chars[i],'a'.repeat(64),JSON.stringify({pad:'x'.repeat(200)})]);
  }
  return event;
 };
 const event=await seed(party,accounts,characters,'heroic',3,135,[30,20,8]);
 const rivalEvent=await seed(rival,rivalAccounts,rivalCharacters,'heroic',2,100,[30,30]);
 const due=await value('select public.party_event_status_server_v1($1)',[accounts[0]]);
 assert.equal(due.event.eventId,event);assert.equal(due.event.finaleDue,true);assert.equal(due.event.members.length,3);assert.ok(due.event.members.every(m=>m.loadoutSaved));
 const result=(cleared,damage,size)=>JSON.stringify({tiersCleared:cleared,highestTierReached:cleared+1,rewardBand:Math.min(6,Math.floor(cleared/2)+1),totalBossDamage:damage,
  tiers:Array.from({length:cleared+1},(_,i)=>({tier:i+1})),
  contributions:Array.from({length:size},()=>({damage:damage/size,healing:10,shielding:5,absorbedDamage:3,interrupts:1}))});
 const locked=await value('select public.party_event_finale_lock_server_v1($1)',[event]);
 assert.equal(locked.roster.length,3);assert.equal(locked.difficulty,'heroic');assert.equal(locked.seed,42);
 assert.equal('approach' in locked,false,'the stage votes are gone: the path is the only choice');
 assert.deepEqual(locked.path,[],'a party that walked no trail has no path');
 assert.equal((await value('select public.party_event_finale_record_server_v1($1,$2)',[event,result(5,90000,3)])).rewardBand,3);
 assert.equal((await value('select public.party_event_finale_record_server_v1($1,$2)',[event,result(9,1,3)])).alreadyRecorded,true,'a finale is recorded once');
 // A fork still open when the week ends is decided by the lock, and its node goes to the resolver.
 await db.query(`insert into private.party_event_path_forks_v1(event_id,day,opens_at,closes_at) values($1,3,now()-interval '1 day',now()+interval '1 hour')`,[rivalEvent]);
 await db.query(`insert into private.party_event_path_options_v1(event_id,day,slot,sign,node) values($1,3,1,'camp','camp'),($1,3,2,'danger','ambush'),($1,3,3,'cache','cache')`,[rivalEvent]);
 await db.query('insert into private.party_event_path_ballots_v1(event_id,day,account_id,slot) values($1,3,$2,2)',[rivalEvent,rivalAccounts[0]]);
 const rivalLock=await value('select public.party_event_finale_lock_server_v1($1)',[rivalEvent]);
 assert.deepEqual(rivalLock.path,['ambush'],'the lock decides an open fork and hands over the walked nodes');
 // Fights on the trail go to the finale as won or lost; one never fought goes in as it is.
 await db.query(`insert into private.party_event_path_forks_v1(event_id,day,opens_at,closes_at,status,chosen_slot,node,outcome,resolved_at) values
  ($1,4,now(),now(),'resolved',1,'elite','{"fought":true,"won":true}',now()),($1,5,now(),now(),'resolved',1,'encounter','{"fought":true,"won":false}',now()),
  ($1,6,now(),now(),'resolved',1,'encounter','{"fought":false,"won":false}',now())`,[rivalEvent]);
 assert.deepEqual((await value('select public.party_event_finale_lock_server_v1($1)',[rivalEvent])).path,['ambush','elite_won','encounter_lost','encounter']);
 await assert.rejects(db.query(`insert into private.party_event_path_forks_v1(event_id,day,opens_at,closes_at) values($1,7,now(),now())`,[rivalEvent]),/check/,'the seventh day has no fork');
 await db.query('select public.party_event_finale_record_server_v1($1,$2)',[rivalEvent,result(3,50000,2)]);

 // --- Rankings ------------------------------------------------------------------------------------
 const board=await value(`select public.party_event_rankings_server_v1($1,null,'heroic','depth',null,50)`,[accounts[0]]);
 assert.equal(board.rows.length,2);assert.equal(board.rows[0].partyId,party);assert.equal(board.rows[0].rank,1);assert.equal(board.ownPartyId,party);
 assert.equal(board.rows[0].partyName,"Hero0's Party");assert.equal(board.rows[1].tiersCleared,3);

 // --- Reward: choose, then pay exactly once -------------------------------------------------------
 const done=await value('select public.party_event_status_server_v1($1)',[accounts[0]]);
 assert.equal(done.event.status,'completed');assert.equal(done.event.finale.tiersCleared,5);
 assert.equal(done.event.reward.status,'pending');assert.equal(done.event.reward.sigils,Math.round((40+20*3)*1.35));
 const quote=await value(`select public.party_event_reward_quote_server_v1($1,$2,'warrior')`,[accounts[0],event]);
 assert.equal(quote.bundle.kind,'warrior');assert.deepEqual(quote.bundle.materials,{},'a reward holds no items');
 for(const choice of ['warrior','artisan','companion']){
  const bundle=await value(`select private.party_event_reward_bundle_v2('heroic',6::smallint,20::smallint,$1)`,[choice]);
  assert.equal(bundle.companionEssence,0);assert.equal(bundle.bondstones,0);assert.deepEqual(bundle.materials,{});
  assert.equal(bundle.gold,choice==='companion'?8046:5333,'the third cache is the gold-only one');
  assert.equal(bundle.combatXp>0,choice==='warrior');assert.equal(bundle.skillXp>0,choice==='artisan');
 }assert.equal(quote.revision,7);assert.equal(quote.walletGold,1000);assert.equal(quote.sigils,135);
 const paid={...quote.state,character:{...quote.state.character,gold:1000+quote.bundle.gold}};
 await rejects('select public.party_event_reward_commit_server_v1($1,$2,$3,$4)',[accounts[0],event,6,JSON.stringify(paid)],'stale_state');
 await rejects('select public.party_event_reward_commit_server_v1($1,$2,$3,$4)',[accounts[0],event,7,
  JSON.stringify({...paid,character:{...paid.character,gold:999999}})],'PARTY_EVENT_REWARD_GOLD_MISMATCH');
 const claim=await value('select public.party_event_reward_commit_server_v1($1,$2,$3,$4)',[accounts[0],event,7,JSON.stringify(paid)]);
 assert.equal(claim.status,'claimed');assert.equal(claim.sigilsGranted,135);assert.equal(claim.sigils,135);
 assert.equal(await value('select gold from public.character_wallets where character_id=$1',[characters[0]]),1000+quote.bundle.gold);
 assert.equal(await value('select gold from public.characters where id=$1',[characters[0]]),1000+quote.bundle.gold);
 assert.equal(await value('select revision from public.online_game_states where account_id=$1',[accounts[0]]),8);
 const again=await value('select public.party_event_reward_commit_server_v1($1,$2,$3,$4)',[accounts[0],event,7,JSON.stringify(paid)]);
 assert.equal(again.status,'already_claimed');assert.equal(again.sigils,135,'a replay pays nothing');
 // The 8-point member is below the full-cache line: a participation reward, no choice.
 await rejects(`select public.party_event_reward_quote_server_v1($1,$2,'warrior')`,[accounts[2],event],'PARTY_EVENT_INVALID_REWARD_CHOICE');
 const small=await value('select public.party_event_reward_quote_server_v1($1,$2,null)',[accounts[2],event]);
 assert.equal(small.bundle.kind,'participation');assert.equal(small.sigils,Math.round((10+4*3)*1.35));

 // --- Sigil shop ----------------------------------------------------------------------------------
 const buy=(offer,request,roll=0)=>value('select public.party_sigil_shop_purchase_server_v1($1,$2,$3,$4)',[accounts[0],offer,request,roll]);
 await rejects('select public.party_sigil_shop_purchase_server_v1($1,$2,$3,0)',[accounts[0],'psigil_caravan_border','request-0002'],'insufficient_party_sigils');
 const chest=await buy('psigil_gear_chest_t2','request-0003',0.999);
 assert.equal(chest.status,'purchased');assert.equal(chest.sigils,55);assert.match(chest.rewardId,/^EQ2_PARTY_WEAPON_T2_/);assert.equal(chest.storedIn,'inventory');
 assert.deepEqual(await buy('psigil_gear_chest_t2','request-0003',0.1),{status:'already_purchased',offerId:'psigil_gear_chest_t2',rewardId:chest.rewardId,sigils:55,requestId:'request-0003'});
 assert.deepEqual((await db.query('select tier,count(*)::int as n from public.party_sigil_gear_pool_v1 group by tier order by tier')).rows,
  [{tier:2,n:9},{tier:3,n:29},{tier:4,n:20},{tier:5,n:9}],'the pools match the gear catalogue');
 await db.query(`update public.party_sigil_wallets_v1 set balance=20000 where account_id=$1`,[accounts[0]]);
 // The account's best character is level 30: Tier 3 (level 26) can be bought, Tier 4 (level 40) cannot.
 await rejects('select public.party_sigil_shop_purchase_server_v1($1,$2,$3,0)',[accounts[0],'psigil_gear_chest_t4','request-0004'],'party_sigil_chest_level_locked');
 assert.equal((await value('select public.party_sigil_shop_snapshot_server_v1($1)',[accounts[0]])).highestCharacterLevel,30);
 // A level 41 character elsewhere on the account unlocks it: the highest character counts, not the active one.
 await db.query(`update public.online_game_states set state=jsonb_set(state,'{otherCharacters}','[{"character":{"level":41}},{"character":{"level":9}}]'::jsonb) where account_id=$1`,[accounts[0]]);
 assert.equal((await value('select public.party_sigil_shop_snapshot_server_v1($1)',[accounts[0]])).highestCharacterLevel,41);
 await rejects('select public.party_sigil_shop_purchase_server_v1($1,$2,$3,0)',[accounts[0],'psigil_gear_chest_t5','request-0004'],'party_sigil_chest_level_locked');
 assert.equal((await buy('psigil_gear_chest_t4','request-0004',0)).storedIn,'bank','a full bag sends the piece to the Bank');
 await rejects('select public.party_sigil_shop_purchase_server_v1($1,$2,$3,0)',[accounts[0],'psigil_gear_chest_t4','request-0005'],'party_sigil_storage_full');
 assert.equal(await value('select balance from public.party_sigil_wallets_v1 where account_id=$1',[accounts[0]]),19850,'a refused purchase costs nothing');
 assert.equal((await buy('psigil_caravan_border','request-0006')).rewardId,'party:broken-caravan:lantern-frame');
 await rejects('select public.party_sigil_shop_purchase_server_v1($1,$2,$3,0)',[accounts[0],'psigil_caravan_border','request-0007'],'party_sigil_reward_already_owned');
 await buy('psigil_companion_wardling','request-0008');await buy('psigil_name_lantern_gold','request-0009');await buy('psigil_name_finale_gradient','request-0010');
 const saved=await value('select state from public.online_game_states where account_id=$1',[accounts[0]]);
 assert.deepEqual(saved.account.unlockedProfileBorderIds,['party:broken-caravan:lantern-frame']);
 assert.deepEqual(saved.account.unlockedCombatCompanionIds,['PARTY_COMPANION_WARDLING']);
 assert.equal(saved.account.combatCompanionProgress.PARTY_COMPANION_WARDLING.level,1);
 assert.deepEqual(saved.account.unlockedNameStyleIds,['party:name:lantern_gold','party:name:finale_radiance']);
 assert.equal(saved.inventory.stacks.length,2);assert.equal(saved.bank.stacks.length,1);assert.ok(saved.bank.stacks[0].instanceId);
 const snapshot=await value('select public.party_sigil_shop_snapshot_server_v1($1)',[accounts[0]]);
 assert.equal(snapshot.sigils,19850-600-2000-1500-4500);assert.equal(snapshot.offers.length,16);
 assert.deepEqual(snapshot.ownedOfferIds,['psigil_caravan_border','psigil_companion_wardling','psigil_name_finale_gradient','psigil_name_lantern_gold']);

 // --- Name styles: owned, so worn and seen without a membership ---------------------------------
 await db.query(`select set_config('app.test_uid',$1,false)`,[accounts[1]]);
 await rejects(`select public.party_sigil_name_style_apply_v1('party:name:lantern_gold')`,[],'NAME_STYLE_NOT_OWNED');
 await db.query(`select set_config('app.test_uid',$1,false)`,[accounts[0]]);
 assert.equal((await value(`select public.party_sigil_name_style_apply_v1('party:name:lantern_gold')`)).solidColor,'#FFB347');
 const shown=async()=>(await one('select player_name_style from public.guild_identities($1)',[[accounts[0]]])).player_name_style;
 assert.deepEqual(await shown(),{mode:'solid',solidColor:'#FFB347',animation:'none'});
 assert.equal((await value(`select public.party_sigil_name_style_apply_v1('party:name:finale_radiance')`)).mode,'gradient');
 assert.deepEqual(await shown(),{mode:'gradient',gradientColors:['#FFB347','#FF6F91','#B07CFF'],animation:'flow'});
 // An Ultra Luxe name, live in production, still comes first: this migration must not take it away.
 await db.query(`insert into private.test_ultra_luxe_names values($1,'{"mode":"luxe","id":"x"}')`,[accounts[0]]);
 assert.deepEqual(await shown(),{mode:'luxe',id:'x'},'the Ultra Luxe name outranks a Sigil style');
 await db.query('delete from private.test_ultra_luxe_names');
 assert.equal((await shown()).mode,'gradient');
 await db.query(`update public.player_name_styles_v1 set mode='solid',solid_color='#123456' where account_id=$1`,[accounts[0]]);
 assert.deepEqual(await shown(),{mode:'default',animation:'none'},'a colour that was not bought still needs a membership');

 // --- Honours: decided once, two days after the week closes --------------------------------------
 const tick=await value('select private.party_event_tick_v1()');
 assert.equal(tick.skipped,false);assert.equal(tick.honoured,5,'three + two members with at least five Event Points');
 const titles=async account=>(await value('select state from public.online_game_states where account_id=$1',[account])).account.unlockedTitleIds;
 assert.deepEqual(await titles(accounts[1]),['party_finale_champion','party_finale_vanguard','party_finale_contender','party_heroic_conqueror']);
 assert.deepEqual(await titles(rivalAccounts[0]),['party_finale_vanguard','party_finale_contender']);
 assert.equal(await value(`select count(*)::int from private.player_collectible_badges_v1 where badge_id='event_champion'`),3);
 assert.equal((await value('select private.party_event_tick_v1()')).honoured,0,'honours are not awarded twice');

 // --- A running event: the tick opens the stage vote, the party decides it, the stage advances ----
 // Events can only exist in a calendar event week, so this part runs when the clock is in one.
 if(await value('select active from private.party_event_cadence_v2(now())')){
  const liveParty=uuid(22),voters=[6,7].map(uuid);
  for(const account of voters){await db.query('insert into auth.users(id) values($1)',[account]);await db.query('insert into public.party_members(party_id,account_id) values($1,$2)',[liveParty,account]);}
  await db.query('insert into public.parties(id,leader_account_id) values($1,$2)',[liveParty,voters[0]]);
  const live=await value(`insert into private.party_weekly_event_instances_v2(party_id,starts_at,ends_at,family,variation,difficulty,seed,member_count,target_points,stage,event_points)
   select $1,c.event_start,c.event_end,c.family,'route','standard',7,2,100,2,80 from private.party_event_cadence_v2(now()) c returning id`,[liveParty]);
  for(const account of voters)await db.query('insert into private.party_weekly_event_members_v2(event_id,account_id,week_start) select $1,$2,starts_at from private.party_weekly_event_instances_v2 where id=$1',[live,account]);
  await db.query(`insert into private.party_weekly_event_supply_orders_v2(event_id,stage,kind,item_id,category,tier,target_quantity,donated_quantity,estimated_gather_seconds)
   values($1,2,'required','GREENWOOD_LOG','wood','common',10,10,200)`,[live]);
  await db.query('select private.party_event_tick_v1()');
  const opened=(await value('select public.party_event_status_server_v1($1)',[voters[0]])).event;
  // No stage vote stands in the way: with the points and the supplies in, the tick moves the stage on.
  assert.equal(opened.eventId,live);assert.equal(opened.stage,3,'points and supplies are in, so the stage advances');
  assert.equal('votes' in opened,false,'the stage votes are gone');
  assert.equal(await value('select count(*)::int from private.party_weekly_event_votes_v2 where event_id=$1',[live]),0,'no stage vote is opened');
  // --- Party contracts: nine shared goals, filled by verified play in the stage the event is in ----
  {
   const rules=createRequire(import.meta.url)('../dist/online/backend/src/server/party/weekly-party-events-v2.js');
   for(const family of Object.keys(rules.PARTY_EVENT_CONTRACT_PLAN))for(const stage of [1,2,3]){
    assert.deepEqual(await value('select private.party_event_contract_kinds_v1($1,$2::smallint)',[family,stage]),[...rules.PARTY_EVENT_CONTRACT_PLAN[family][stage-1]],'the database and the server agree on the contracts');
    for(const kind of rules.PARTY_EVENT_CONTRACT_PLAN[family][stage-1])for(const difficulty of ['standard','veteran','heroic'])for(const members of [2,3,4])
     assert.equal(await value('select private.party_event_contract_target_v1($1,$2,$3,$4::smallint)',[kind,difficulty,members,stage]),rules.partyEventContractTargetSeconds(kind,difficulty,members,stage));
   }
   const contractsOf=async account=>(await value('select public.party_event_status_server_v1($1)',[account])).event;
   let seen=await contractsOf(voters[0]);
   assert.equal(seen.contracts.length,9,'three contracts in each of the three stages');
   assert.deepEqual(seen.contracts.filter(c=>c.stage===3).map(c=>c.kind),[...rules.PARTY_EVENT_CONTRACT_PLAN[seen.family][2]]);
   const goal=seen.contracts.find(c=>c.stage===3&&c.slot===1);
   assert.equal(goal.targetSeconds,rules.partyEventContractTargetSeconds(goal.kind,'standard',2,3));
   const combat=goal.kind==='combat'||goal.kind==='elite';
   let play=0;
   const played=async(account,units)=>{const id='contract-play-'+String(++play).padStart(4,'0');
    await db.query(`insert into public.social_contribution_outbox(source_event_id,account_id,party_id_at_settlement,event_json,targets_json,status) values($1,$2,$3,$4::text::jsonb,'[]'::jsonb,'processed')`,
     [id,account,liveParty,JSON.stringify({sourceEventId:id,accountId:account,partyIdAtSettlement:liveParty,occurredAtMs:Date.now(),units,
      activityKind:combat?'combat':goal.kind,profile:{id:'test.'+goal.kind,category:combat?'combat':'skilling',expectedSecondsPerUnit:60,challenge:goal.kind==='elite'?'elite':'routine'}})]);
    return id;};
   // A token effort: well under a quarter of an equal share.
   const token=Math.floor(goal.targetSeconds/20/60)-1;
   await played(voters[1],token);
   const firstTick=await value('select private.party_event_tick_v1()');
   assert.equal(firstTick.contracts.processed,1);assert.equal(firstTick.contracts.completed,0);
   seen=await contractsOf(voters[1]);
   let now=seen.contracts.find(c=>c.stage===3&&c.slot===1);
   assert.equal(now.progressSeconds,token*60);assert.equal(now.ownSeconds,token*60);assert.equal(now.completed,false);
   assert.ok(seen.contracts.filter(c=>c.stage<3).every(c=>c.progressSeconds===0),'only the current stage makes progress');
   // The other member does the rest, and more: progress stops at the goal.
   await played(voters[0],goal.targetSeconds/60);
   const secondTick=await value('select private.party_event_tick_v1()');
   assert.equal(secondTick.contracts.completed,goal.kind==='elite'?1:1,'the contract completes once');
   seen=await contractsOf(voters[0]);now=seen.contracts.find(c=>c.stage===3&&c.slot===1);
   assert.equal(now.completed,true);assert.equal(now.progressSeconds,goal.targetSeconds);assert.equal(now.ownSeconds,goal.targetSeconds-token*60);
   assert.equal(now.ownPoints,rules.PARTY_EVENT_CONTRACT_POINTS);
   const special=account=>seen.members.find(m=>m.accountId===account).specialPoints;
   assert.equal(special(voters[0]),rules.PARTY_EVENT_CONTRACT_POINTS,'the member who did the work earns the points');
   assert.equal(special(voters[1]),0,'a token effort earns nothing');
   // Nothing is counted twice, and a finished contract takes no more.
   await played(voters[0],30);
   assert.equal((await value('select private.party_event_tick_v1()')).contracts.completed,0);
   assert.equal((await value('select private.party_event_tick_v1()')).contracts.processed,0,'every record is counted once');
   seen=await contractsOf(voters[0]);
   assert.equal(seen.contracts.find(c=>c.stage===3&&c.slot===1).progressSeconds,goal.targetSeconds);
   assert.equal(special(voters[0]),rules.PARTY_EVENT_CONTRACT_POINTS);
   console.log('PASS: party contracts (plan and targets match the server, progress, completion, fair share, no double counting)');
  }
  // --- The party path: one hidden three-way fork a day -----------------------------------------
  pathBlock:{
   const path=createRequire(import.meta.url)('../dist/online/backend/src/server/party/weekly-party-path-v1.js');
   const rolled=await value(`select jsonb_object_agg(s||':'||r,private.party_event_path_node_v1(s,r)) from unnest($1::text[]) s cross join generate_series(0,99) r`,[[...path.PARTY_EVENT_PATH_SIGNS]]);
   for(const sign of path.PARTY_EVENT_PATH_SIGNS)for(let roll=0;roll<100;roll++)
    assert.equal(rolled[sign+':'+roll],path.partyEventPathNodeForSign(sign,roll),'the database and the server agree on what a sign hides');
   const pathOf=async account=>(await value('select public.party_event_status_server_v1($1)',[account])).event.path;
   const vote='select public.party_event_path_vote_server_v1($1,$2,$3,$4)';
   const options=`select jsonb_agg(jsonb_build_array(slot,sign,node) order by slot) from private.party_event_path_options_v1 where event_id=$1`;
   let trail=await pathOf(voters[0]);
   if(trail.day>path.PARTY_EVENT_PATH_DAYS){
    assert.equal(trail.forks.length,0,'the seventh day opens no fork');
    console.log('SKIP: party path forks (today is the finale day of the calendar week)');break pathBlock;
   }
   assert.equal(trail.forks.length,1,'the tick opened today\'s fork');
   const day=trail.day,fork=trail.forks[0];
   assert.equal(fork.day,day);assert.equal(fork.status,'open');assert.equal(fork.node,null);assert.equal(fork.chosenSlot,null);
   assert.deepEqual(fork.options.map(o=>o.slot),[1,2,3]);
   assert.equal(new Set(fork.options.map(o=>o.sign)).size,3,'three different signs');
   assert.ok(fork.options.every(o=>path.PARTY_EVENT_PATH_SIGNS.includes(o.sign)&&Object.keys(o).sort().join()==='sign,slot,votes'),'an open fork shows signs and votes, never the node');
   // The same event, day and earlier choices always offer the same fork.
   const stored=await value(options,[live]);
   await db.query('delete from private.party_event_path_forks_v1 where event_id=$1',[live]);
   assert.equal(await value('select private.party_event_path_open_v1($1)',[live]),day);
   assert.deepEqual(await value(options,[live]),stored,'a fork is repeatable');
   assert.equal(await value('select private.party_event_path_open_v1($1)',[live]),null,'one fork a day');
   for(const [slot,sign,node] of stored)assert.ok(path.PARTY_EVENT_PATH_SIGN_TABLE[sign].some(([hidden])=>hidden===node),'a sign only hides what it may: '+sign+' '+node);
   // The flag in the social answer: an open fork without your vote needs you; it reads as the caller only.
   const uidBefore=(await one(`select current_setting('app.test_uid',true) as uid`)).uid;
   const needsYou=async account=>{await db.query(`select set_config('app.test_uid',$1,false)`,[account]);return value('select public.party_event_attention_v1()');};
   assert.deepEqual(await needsYou(voters[1]),{released:true,attention:true},'an open fork without a vote');
   const social=await value('select public.social_notification_snapshot_v1()');
   assert.deepEqual(social.partyEvent,{released:true,attention:true},'the social answer carries the flag');
   assert.deepEqual(Object.keys(social).sort(),['chat','incoming','invites','partyEvent'],'and still its own three keys');
   await db.query(`select set_config('app.test_uid','',false)`);
   await rejects('select public.party_event_attention_v1()',[],'authentication_required');
   // Voting: members only, changeable, and decided when everyone has voted.
   await rejects(vote,[accounts[0],live,day,1],'PARTY_EVENT_MEMBER_NOT_ENROLLED');
   await rejects(vote,[voters[0],live,day,4],'PARTY_EVENT_PATH_INVALID');
   assert.equal((await value(vote,[voters[1],live,day,1])).resolved,false);
   assert.equal((await needsYou(voters[1])).attention,false,'voted: nothing waits');
   assert.equal((await needsYou(voters[0])).attention,true,'the member who has not voted is still asked');
   trail=await pathOf(voters[1]);
   assert.equal(trail.forks[0].ownSlot,1);assert.deepEqual(trail.forks[0].options.map(o=>o.votes),[1,0,0]);assert.equal(trail.forks[0].node,null);
   await db.query(vote,[voters[1],live,day,3]);
   assert.deepEqual((await pathOf(voters[1])).forks[0].options.map(o=>o.votes),[0,0,1],'a vote can be changed while the fork is open');
   // One vote each: a tie, so the leader's choice wins.
   const decided=await value(vote,[voters[0],live,day,2]);
   assert.equal(decided.resolved,true);assert.equal(decided.slot,2);assert.equal(decided.node,stored[1][2]);
   trail=await pathOf(voters[1]);
   assert.equal(trail.forks[0].status,'resolved');assert.equal(trail.forks[0].chosenSlot,2);assert.equal(trail.forks[0].node,stored[1][2]);
   await rejects(vote,[voters[1],live,day,1],'PARTY_EVENT_PATH_CLOSED');
   assert.equal((await needsYou(voters[0])).attention,false,'a decided fork asks nobody');
   await db.query(`select set_config('app.test_uid',$1,false)`,[uidBefore??'']);
   await db.query('select private.party_event_tick_v1()');
   assert.equal((await pathOf(voters[0])).forks.length,1,'the next fork waits for the next day');
   // What each node does during the week.
   const walk=async node=>{
    await db.query('delete from private.party_event_path_forks_v1 where event_id=$1',[live]);
    await db.query(`insert into private.party_event_path_forks_v1(event_id,day,opens_at,closes_at) values($1,$2,now(),now()+interval '1 hour')`,[live,day]);
    await db.query(`insert into private.party_event_path_options_v1(event_id,day,slot,sign,node) values($1,$2,1,'unknown',$3),($1,$2,2,'camp','camp'),($1,$2,3,'cache','cache')`,[live,day,node]);
    for(const account of voters)await db.query(vote,[account,live,day,1]);
    const walked=(await pathOf(voters[0])).forks[0];
    assert.equal(walked.status,'resolved');assert.equal(walked.node,node);
    return walked.outcome;};
   const order=await value(`insert into private.party_weekly_event_supply_orders_v2(event_id,stage,kind,item_id,category,tier,target_quantity,donated_quantity,estimated_gather_seconds)
    values($1,3,'required','IRON_ORE','ore','common',100,20,2000) returning id`,[live]);
   const target=()=>value('select target_quantity from private.party_weekly_event_supply_orders_v2 where id=$1',[order]);
   const points=()=>value('select event_points from private.party_weekly_event_instances_v2 where id=$1',[live]);
   assert.deepEqual(await walk('cache'),{itemId:'IRON_ORE',quantity:path.PARTY_EVENT_PATH_CACHE_CUT_PERCENT});assert.equal(await target(),60,'a cache lifts part of a supply order');
   assert.deepEqual(await walk('toll'),{itemId:'IRON_ORE',quantity:60*path.PARTY_EVENT_PATH_TOLL_PERCENT/100});assert.equal(await target(),75,'a toll adds to a supply order');
   await db.query('update private.party_weekly_event_supply_orders_v2 set donated_quantity=target_quantity where id=$1',[order]);
   const before=await points();
   assert.deepEqual(await walk('cache'),{points:path.PARTY_EVENT_PATH_CACHE_FALLBACK_POINTS});
   assert.equal(await points(),Math.min(100,before+path.PARTY_EVENT_PATH_CACHE_FALLBACK_POINTS),'a cache with nothing to lift pays Event Points');
   assert.deepEqual(await walk('toll'),{},'a toll with nothing to raise costs nothing');assert.equal(await target(),75);
   for(const node of ['camp','shrine','plunder','ambush']){assert.deepEqual(await walk(node),{},'a finale node changes nothing during the week: '+node);assert.equal(await target(),75);}
   const extra=await walk('contract');
   const rules=createRequire(import.meta.url)('../dist/online/backend/src/server/party/weekly-party-events-v2.js');
   assert.equal(extra.targetSeconds,Math.floor(rules.partyEventContractTargetSeconds(extra.kind,'standard',2,3)*path.PARTY_EVENT_PATH_BONUS_CONTRACT_PERCENT/100));
   const seen=(await value('select public.party_event_status_server_v1($1)',[voters[0]])).event;
   assert.equal(seen.contracts.length,10);
   const bonus=seen.contracts.find(c=>c.slot===3+day);
   assert.ok(bonus&&bonus.kind===extra.kind&&bonus.targetSeconds===extra.targetSeconds&&bonus.stage===3,'a contract node adds one extra contract');
   // An encounter waits for its fight; the result is written once and a win pays Event Points.
   const source='select public.party_event_path_encounter_source_server_v1($1,$2)',record='select public.party_event_path_encounter_record_server_v1($1,$2,$3)';
   assert.deepEqual(await walk('encounter'),{pending:true,tier:path.partyEventPathEncounterTier(day,false)});
   const waiting=await value(source,[live,day]);
   assert.equal(waiting.pending,true);assert.equal(waiting.elite,false);assert.deepEqual(waiting.roster,[],'nobody in this party saved a character');
   await rejects(record,[live,day,JSON.stringify({fought:true,won:true,bossLeft:400})],'PARTY_EVENT_PATH_INVALID_RESULT');
   await rejects(record,[live,day,JSON.stringify({won:true})],'PARTY_EVENT_PATH_INVALID_RESULT');
   let had=await points();
   assert.equal((await value(record,[live,day,JSON.stringify({fought:false,won:false,bossLeft:1000,replay:null})])).alreadyRecorded,false);
   assert.equal((await value(record,[live,day,JSON.stringify({fought:true,won:true,bossLeft:0})])).alreadyRecorded,true,'an encounter is recorded once');
   assert.equal(await points(),had,'a fight never fought pays nothing');
   assert.deepEqual((await pathOf(voters[0])).forks[0].outcome,{tier:path.partyEventPathEncounterTier(day,false),fought:false,won:false,bossLeft:1000});
   assert.equal((await value(source,[live,day])).pending,false);
   assert.deepEqual(await walk('elite'),{pending:true,tier:path.partyEventPathEncounterTier(day,true)});
   await db.query('update private.party_weekly_event_instances_v2 set event_points=50 where id=$1',[live]);
   assert.equal((await value(record,[live,day,JSON.stringify({fought:true,won:true,bossLeft:0,durationMs:41000,replay:{tier:3,beats:[]}})])).points,path.PARTY_EVENT_PATH_ENCOUNTER_POINTS.elite);
   assert.equal(await points(),50+path.PARTY_EVENT_PATH_ENCOUNTER_POINTS.elite,'a won elite pays the party Event Points');
   const won=(await pathOf(voters[0])).forks[0].outcome;
   assert.equal(won.won,true);assert.equal(won.points,path.PARTY_EVENT_PATH_ENCOUNTER_POINTS.elite);assert.deepEqual(won.replay,{tier:3,beats:[]});
   await rejects(record,[live,trail.day===6?5:6,'{}'],'PARTY_EVENT_PATH_INVALID');
   await rejects(vote,[voters[0],live,7,1],'PARTY_EVENT_PATH_INVALID');
   // Nobody votes: the fork is decided for the party once its day is over.
   await db.query('delete from private.party_event_path_forks_v1 where event_id=$1',[live]);
   await db.query('select private.party_event_path_open_v1($1)',[live]);
   await db.query(`update private.party_event_path_forks_v1 set closes_at=now()-interval '1 second' where event_id=$1`,[live]);
   await db.query('select private.party_event_tick_v1()');
   const left=(await pathOf(voters[0])).forks[0];
   assert.equal(left.status,'resolved');assert.ok([1,2,3].includes(left.chosenSlot));assert.equal(left.node,stored[left.chosenSlot-1][2]);
   console.log('PASS: party path (hidden signs, repeatable forks, voting and ties, every node, encounters, an unvoted fork)');
  }
  // --- Starting an event: the database accepts the planner's supply orders and nothing smaller -----
  const startParty=uuid(23),starters=[8,9].map(uuid);
  for(const account of starters){await db.query('insert into auth.users(id) values($1)',[account]);await db.query('insert into public.party_members(party_id,account_id) values($1,$2)',[startParty,account]);}
  await db.query('insert into public.parties(id,leader_account_id) values($1,$2)',[startParty,starters[0]]);
  await db.query('insert into public.online_game_states(account_id,character_id,state,revision) values($1,$2,$3,1)',[starters[0],uuid(18),
   JSON.stringify({character:{id:uuid(18),gold:0,level:60},skills:[{skillId:'woodcutting',level:80},{skillId:'mining',level:80},{skillId:'herbalism',level:80}]})]);
  const planning=await value('select public.party_event_planning_server_v1($1)',[starters[0]]);
  assert.equal(planning.participants.length,2);
  for(const difficulty of ['standard','veteran','heroic']){
   const blueprint=planServerPartyEvent({partyId:planning.partyId,participants:planning.participants,difficulty,seed:5,atMs:Date.now(),gateEnabled:true});
   const required=blueprint.orders.filter(order=>order.kind==='required');
   assert.equal(new Set(required.map(order=>order.itemId)).size,5,'one member who can gather everything: five different resources');
   // Only the last difficulty is kept; the first two prove acceptance inside a rolled-back transaction.
   await db.query('begin');
   const started=await value('select public.party_event_start_server_v1($1,$2,5,$3)',[starters[0],difficulty,JSON.stringify(blueprint.orders)]);
   assert.equal(started.alreadyCreated,false);
   assert.equal(await value('select count(*)::int from private.party_weekly_event_supply_orders_v2 where event_id=$1',[started.eventId]),blueprint.orders.length);
   assert.equal(await value(`select sum(target_quantity)::int from private.party_weekly_event_supply_orders_v2 where event_id=$1 and kind='required'`,[started.eventId]),
    required.reduce((sum,order)=>sum+order.quantity,0));
   await db.query('rollback');
   const tiny=blueprint.orders.map((order,i)=>i===0?{...order,quantity:10,estimatedGatherSeconds:10*order.estimatedGatherSeconds/order.quantity}:order);
   await rejects('select public.party_event_start_server_v1($1,$2,5,$3)',[starters[0],difficulty,JSON.stringify(tiny)],'PARTY_EVENT_INVALID_SUPPLY_ORDER');
   await rejects('select public.party_event_start_server_v1($1,$2,5,$3)',[starters[0],difficulty,JSON.stringify(blueprint.orders.filter(order=>order.kind==='required'))],'PARTY_EVENT_');
  }
  await rejects('select public.party_event_start_server_v1($1,$2,5,$3)',[starters[1],'standard','[]'],'PARTY_EVENT_LEADER_REQUIRED');
  console.log('PASS: running event (stage advance without a vote, starting with the planned supplies)');
 }else console.log('SKIP: running-event part (not a calendar event week)');

 // --- Grants --------------------------------------------------------------------------------------
 const open=(await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','private') and (p.proname like 'party_event_%' or p.proname like 'party_sigil_%')
   and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute')) order by 1`)).rows.map(r=>r.proname);
 assert.deepEqual(open,['party_event_attention_v1','party_sigil_name_style_apply_v1'],'only the own-account calls are open to players: the name style, and the read-only event flag');
 console.log('PASS: party events live service (finale, rankings, payout, Sigil shop, name styles, honours)');
}finally{await db.close();}
