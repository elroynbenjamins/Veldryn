/**
 * World Boss V112: the LIVE runtime end to end on a disposable embedded
 * Postgres — the release-candidate schema, real account saves (every
 * character in live Equipment 2.0, each with its own companion), one tonic
 * for the whole party, War Supplies, chests and World Sigil purchases
 * delivered into the save, and the rankings.
 *
 *   pnpm --dir backend exec tsc -p tsconfig.online.json
 *   node backend/tests/world-boss-live-runtime-v112.mjs
 *
 * PGlite is one connection: this proves the SQL and the save accounting, not
 * multi-connection locking.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url);
const built='../dist/online/backend/';
const {createWorldBossLiveRuntimeV112,applyWorldBossGrantV112,worldBossSuggestedWorldHpV112}=require(built+'online/world-boss-runtime-live-v112.js');
const {wbAccountState}=require(built+'online/tests/world-boss-fixtures-v112.js');
const {purchaseWorldSigilItemV108,creditWorldSigilsV108}=require(built+'src/server/combat/v2/world-boss-sigil-shop-v108.js');
const {openWorldBossChestV108}=require(built+'src/server/combat/v2/world-boss-chest-opening-v108.js');
const migration=readFileSync(new URL('../supabase/migrations/20261224170100_world_boss_runtime_v110.sql',import.meta.url),'utf8');

const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',C='33333333-3333-4333-8333-333333333333';
const HOUR=3_600_000,START=1_800_000_000_000,END=START+72*HOUR,E='EVT_HOLLOW_1';
const clock={now:START+HOUR,seeds:0};
const db=await PGlite.create();
const one=async(sql,params=[])=>(await db.query(sql,params)).rows[0];
let chain=Promise.resolve();
const pg={
 query:async(sql,params)=>({rows:(await db.query(sql,params)).rows}),
 transaction(work){
  const run=async()=>{await db.query('begin');try{const out=await work(pg);await db.query('commit');return out;}catch(error){await db.query('rollback');throw error;}};
  const next=chain.then(run,run);chain=next.catch(()=>undefined);return next;
 },
};
const saveOf=async account=>{const row=await one('select revision::int as revision,state from public.online_game_states where account_id=$1',[account]);return {revision:row.revision,state:row.state};};
const stacks=state=>[state.inventory.stacks,...(state.otherCharacters??[]).map(e=>e.inventory.stacks),state.bank.stacks];
const held=(state,itemId)=>stacks(state).flat().reduce((n,s)=>n+(s.itemId===itemId?s.quantity:0),0);

try{
 await db.exec('create role anon;create role authenticated;create role service_role;'+
  'create table public.characters(id uuid primary key,account_id uuid not null,gold bigint not null default 0,updated_at timestamptz not null default now());'+
  'create table public.character_wallets(character_id uuid primary key,gold bigint not null default 0 check(gold>=0),updated_at timestamptz not null default now());'+
  'create table public.expedition_runs(id uuid primary key,status text not null default \'active\');create table public.expedition_run_members(run_id uuid not null,character_id uuid not null,account_id uuid not null,echo_profile_version bigint,member_kind text,primary key(run_id,character_id));create table public.coop_account_reservations(account_id uuid primary key,run_id uuid,reservation_kind text not null);create table public.scouting_assignments_v1(account_id uuid not null,assignment_id text not null,companion_ids text[] not null,status text not null,primary key(account_id,assignment_id));create table public.online_game_states(account_id uuid primary key,character_id uuid,revision bigint not null,state jsonb not null,updated_at timestamptz not null default now());');
 await db.exec(migration);

 // Account A: four characters, three of them with a companion, two tonics and War Supplies in the bank.
 const a=wbAccountState('hollowroot',[{classId:'IRONWARDEN',companionId:'UNIT_001'},{classId:'WAYFINDER',companionId:'UNIT_002'},
  {classId:'STONECALLER',companionId:'UNIT_003'},{classId:'RAVAGER'}]);
 a.bank.stacks.push({itemId:'GREATER_VIGOR_TONIC',quantity:2},{itemId:'IRONWOOD_LOG',quantity:100},{itemId:'ASTER_IRON_INGOT',quantity:15});
 a.character.gold=500;
 // Account B: the smallest party that may fight, two characters. Account C has one character only.
 const b=wbAccountState('hollowroot',[{classId:'KNIFE_DANCER'},{classId:'DAWNKEEPER'}]);
 const c=wbAccountState('hollowroot',[{classId:'HEXWEAVER'}]);
 for(const [account,state] of [[A,a],[B,b],[C,c]]){
  const ids=[state.character.id,...(state.otherCharacters??[]).map(e=>e.character.id)];
  for(const id of ids)await db.query('insert into public.characters values($1,$2)',[id,account]);
  await db.query('insert into public.character_wallets(character_id,gold) values($1,$2)',[ids[0],state.character.gold??0]);
  await db.query('insert into public.online_game_states(account_id,character_id,revision,state) values($1,$2,7,$3::jsonb)',[account,ids[0],JSON.stringify(state)]);
 }
 const partyIds=[a.character.id,...a.otherCharacters.map(e=>e.character.id)];

 const runtime=createWorldBossLiveRuntimeV112({pg,chestSecret:new Uint8Array(32).fill(7),nowMs:()=>clock.now,
  seed:()=>'LIVE_SERVER_SEED_'+String(++clock.seeds).padStart(4,'0')});
 const worldMaxHp=worldBossSuggestedWorldHpV112('hollowroot',40);
 assert.ok(worldMaxHp>1_000_000,'the world pool is sized on the live damage scale');
 // The event is the second of its season; the first boss of the rotation is already over, and account A dealt damage to it.
 await runtime.store.addEvent({eventId:'EVT_PREVIOUS',bossId:'frostmarch',startsAtMs:START-20*24*HOUR,endsAtMs:START-6*24*HOUR,worldMaxHp,shopClosesAtMs:START-1,seasonId:'SEASON_1'});
 await db.query('insert into world_boss_v110.rankings(event_id,account_id,display_name,attempts,credited_damage,impact,best_attempt_damage,reached_at_ms,party) '+
  'values($1,$2::uuid,$3,3,1000000,3,400000,$4,$5::jsonb)',['EVT_PREVIOUS',A,'Old Name',START-7*24*HOUR,JSON.stringify([{classId:'RAVAGER',level:20}])]);
 await runtime.store.addEvent({eventId:E,bossId:'hollowroot',startsAtMs:START,endsAtMs:END,worldMaxHp,shopClosesAtMs:END+14*24*HOUR,seasonId:'SEASON_1'});
 const call=(accountId,body)=>runtime.handle({accountId},body);
 const ok=async(accountId,body)=>{const r=await call(accountId,body);assert.equal(r.ok,true,JSON.stringify(r));return r.data;};

 // 1. The screen sees the whole account: every character, its companion, the tonics and the supplies.
 const before=await ok(A,{action:'overview'});
 assert.deepEqual(before.preparation.party.map(p=>p.characterId),partyIds.slice(0,3),'three characters fight for now: the active one and the next two');
 assert.deepEqual(before.preparation.party.map(p=>p.companionId),['UNIT_001','UNIT_002','UNIT_003']);
 assert.deepEqual(before.preparation.tonics,[{itemId:'GREATER_VIGOR_TONIC',name:before.preparation.tonics[0].name,quantity:2}]);
 assert.equal(before.preparation.supplies.find(s=>s.track==='fortifications').affordable,true);
 assert.equal(before.preparation.supplies.find(s=>s.track==='siegecraft').affordable,false);
 assert.equal(before.attemptsLeft,3);

 // 2. An attack with a tonic: the whole party fights, ONE tonic leaves the save, once.
 const first=await ok(A,{action:'attack',requestId:'request-a-1',tonicItemId:'GREATER_VIGOR_TONIC'});
 assert.equal(first.repeated,false);assert.ok(first.receipt.creditedDamage>0);
 let save=await saveOf(A);
 assert.equal(held(save.state,'GREATER_VIGOR_TONIC'),1,'exactly one tonic is spent for the whole party');
 assert.equal(save.revision,8,'the save revision moves when the server changes the save');
 const replay=await ok(A,{action:'replay',ordinal:1});
 assert.deepEqual(replay.party.map(p=>p.name),[a.character.name,...a.otherCharacters.map(e=>e.character.name)].slice(0,3),'the three that fight are in the fight');
 assert.deepEqual(replay.party.map(p=>p.companionId),['UNIT_001','UNIT_002','UNIT_003']);
 assert.equal(replay.tonicItemId,'GREATER_VIGOR_TONIC');
 assert.ok(replay.ledger.filter(row=>row.companionAssists>0).length===3,'each companion assists its own character');
 const again=await ok(A,{action:'attack',requestId:'request-a-1',tonicItemId:'GREATER_VIGOR_TONIC'});
 assert.equal(again.repeated,true);assert.deepEqual(again.receipt,first.receipt);
 assert.equal(held((await saveOf(A)).state,'GREATER_VIGOR_TONIC'),1,'a repeated request never spends a second tonic');

 // 3. A tonic the account does not hold is refused and costs nothing.
 assert.deepEqual(await call(A,{action:'attack',requestId:'request-a-x',tonicItemId:'OATH_WARD_TONIC'}),{ok:false,code:'world_boss_v112_tonic_not_carried'});
 assert.deepEqual(await call(A,{action:'attack',requestId:'request-a-y',tonicItemId:'HEALTH_POTION'}),{ok:false,code:'world_boss_v110_invalid_tonic'});
 assert.equal((await ok(A,{action:'overview'})).attemptsLeft,2);
 // The party is never chosen by the client.
 const sneaky=await ok(A,{action:'attack',requestId:'request-a-2',characterIds:[partyIds[1]]});
 assert.equal((await ok(A,{action:'replay',ordinal:2})).party.length,3,'a party named in the request is ignored');
 assert.ok(sneaky.receipt.ordinal===2);
 assert.equal(held((await saveOf(A)).state,'GREATER_VIGOR_TONIC'),1,'an attack without a tonic spends none');

 // 4. War Supplies come out of the save and raise the camp.
 const gave=await ok(A,{action:'donate',requestId:'request-a-give-1',track:'fortifications'});
 save=await saveOf(A);
 assert.equal(held(save.state,'IRONWOOD_LOG'),40);assert.equal(held(save.state,'ASTER_IRON_INGOT'),5);
 assert.equal((await one('select camp_bundles from world_boss_v110.events where event_id=$1',[E])).camp_bundles.fortifications,1);
 assert.equal(gave.donations,1);
 assert.deepEqual(await call(A,{action:'donate',requestId:'request-a-give-2',track:'fortifications'}),{ok:false,code:'world_boss_v112_supplies_missing'});
 assert.equal(held((await saveOf(A)).state,'IRONWOOD_LOG'),40,'a refused donation takes nothing');
 // The goal raises the tier.
 await db.query(`update world_boss_v110.events set camp_goals='{"tier1At":1,"tier2At":2}' where event_id=$1`,[E]);
 await db.query('update public.online_game_states set state=jsonb_set(state,\'{bank,stacks}\',(state->\'bank\'->\'stacks\')||$2::jsonb) where account_id=$1',
  [A,JSON.stringify([{itemId:'IRONWOOD_LOG',quantity:60},{itemId:'ASTER_IRON_INGOT',quantity:10}])]);
 assert.equal((await ok(A,{action:'donate',requestId:'request-a-give-2',track:'fortifications'})).campLevels.fortifications,2);

 // 5. Two characters are enough; an account with one character sees the event but cannot attack.
 const duo=await ok(B,{action:'attack',requestId:'request-b-1'});
 assert.ok(duo.receipt.creditedDamage>0);
 assert.equal((await ok(B,{action:'replay',ordinal:1})).party.length,2);
 assert.equal((await ok(C,{action:'overview'})).preparation.party.length,1);
 assert.deepEqual(await call(C,{action:'attack',requestId:'request-c-1'}),{ok:false,code:'world_boss_v109_two_characters_required'});
 assert.equal((await ok(C,{action:'overview'})).attemptsLeft,3,'a refused attack spends nothing');

 // 6. Chests: opened once, delivered into the save once.
 // A character inside a live dungeon run cannot be sent to the World Boss; the screen is told which one.
 {
  const RUN='99999999-0000-4000-8000-000000000001',busyId=partyIds[1];
  await db.query('insert into public.expedition_runs(id,status) values($1,\'active\')',[RUN]);
  await db.query('insert into public.expedition_run_members(run_id,character_id,account_id,member_kind) values($1,$2,$3,\'human\')',[RUN,busyId,A]);
  const flags=async()=>(await ok(A,{action:'overview'})).preparation.party.map(member=>member.busy);
  // The run exists but the account holds no reservation for it (an abandoned run): not busy.
  assert.deepEqual(await flags(),[false,false,false]);
  await db.query('insert into public.coop_account_reservations(account_id,run_id,reservation_kind) values($1,$2,\'run\')',[A,RUN]);
  assert.deepEqual(await flags(),[false,true,false]);
  const before=(await ok(A,{action:'overview'})).attemptsLeft;
  const no=await call(A,{action:'attack',requestId:'request-a-busy-1'}).then(r=>r,error=>({ok:false,code:error.message}));
  assert.equal(no.ok,false);assert.equal(no.code,'world_boss_v112_character_busy',JSON.stringify(no));
  assert.equal((await ok(A,{action:'overview'})).attemptsLeft,before,'a refused attack costs no attempt');
  assert.equal((await ok(A,{action:'overview'})).pendingRequestId,null,'and reserves nothing');
  // An echo of the same character in someone else\'s run does not make it busy; neither does a finished run.
  await db.query('update public.expedition_run_members set member_kind=\'echo\' where run_id=$1',[RUN]);
  assert.deepEqual(await flags(),[false,false,false]);
  await db.query('update public.expedition_run_members set member_kind=null,echo_profile_version=null where run_id=$1',[RUN]);
  assert.deepEqual(await flags(),[false,true,false],'older rows without a kind: the owner slot is the character itself');
  await db.query('update public.expedition_runs set status=\'completed\' where id=$1',[RUN]);
  assert.deepEqual(await flags(),[false,false,false]);
 }
 // An account with more characters than a party holds may choose who fights: its fourth character and its first.
 const roomy=await ok(A,{action:'overview'});
 assert.deepEqual(roomy.preparation.roster.map(c=>c.characterId),partyIds,'all four characters are offered');
 assert.deepEqual(roomy.preparation.party.map(c=>c.characterId),partyIds.slice(0,3),'the default party is the first three');
 const chosen=[partyIds[3],partyIds[0]];
 assert.deepEqual((await ok(A,{action:'overview',partyIds:chosen})).preparation.party.map(c=>c.characterId),chosen,'the preview shows the chosen party');
 // A choice that is not two or three different characters of THIS account is ignored, never an error.
 const strangers=(await one('select array_agg(id::text) as ids from public.characters where account_id=$1',[B])).ids;
 for(const bad of [[partyIds[3]],[partyIds[0],partyIds[0]],partyIds,[partyIds[0],strangers[0]],'all',[partyIds[0],7],{0:partyIds[0]}])
  assert.deepEqual((await ok(A,{action:'overview',partyIds:bad})).preparation.party.map(c=>c.characterId),partyIds.slice(0,3),JSON.stringify(bad));
 assert.equal((await ok(B,{action:'overview'})).preparation.roster,undefined,'an account that fits in one party is offered no choice');
 await ok(A,{action:'attack',requestId:'request-a-3',partyIds:chosen});
 // The recorded fight names its fighters by class, not by character ID.
 const fought=(await ok(A,{action:'replay',ordinal:3})).party;
 assert.equal(fought.length,2);
 assert.deepEqual(fought.map(c=>c.classId),['RAVAGER','IRONWARDEN'],'the chosen characters fought, in that order: '+JSON.stringify(fought[0]).slice(0,200));
 const over=await ok(A,{action:'overview'});
 assert.equal(over.attemptsLeft,0);assert.ok(over.chests.length>=1,'attempts earn chests');
 const goldBefore=Number((await one('select gold from public.character_wallets where character_id=$1',[partyIds[0]])).gold);
 const bankBefore=(await saveOf(A)).state;
 const opened=await ok(A,{action:'open_chest',sourceKey:over.chests[0].sourceKey});
 assert.equal(opened.delivered,true);
 save=await saveOf(A);
 for(const r of opened.receipt.resources){
  if(r.itemId==='gold'){
   const gold=Number((await one('select gold from public.character_wallets where character_id=$1',[partyIds[0]])).gold);
   assert.equal(gold,goldBefore+r.quantity,'gold reaches the wallet');assert.equal(save.state.character.gold,gold,'and the save mirrors it');
   assert.equal(Number((await one('select gold from public.characters where id=$1',[partyIds[0]])).gold),gold,'and so does the character row');
  }else if(r.itemId==='companion_essence')assert.equal(save.state.account.companionEssence,(bankBefore.account.companionEssence??0)+r.quantity);
  else{const id=r.itemId==='gem_dust'?'GEM_DUST':r.itemId==='tempering_dust'?'TEMPERING_DUST':r.itemId;
   assert.equal(held(save.state,id),held(bankBefore,id)+r.quantity,r.itemId+' reaches the bank');}
 }
 const revision=save.revision;
 assert.equal((await ok(A,{action:'open_chest',sourceKey:over.chests[0].sourceKey})).repeated,true);
 await ok(A,{action:'overview'});
 assert.equal((await saveOf(A)).revision,revision,'nothing is delivered twice');
 assert.equal(Number((await one('select count(*)::int as n from world_boss_v110.grants where delivered_at is null')).n),0);

 // 7. Collection-only live shop: legacy utility receipt accepted before withdrawal remains deliverable once.
 const beforeCollection=await ok(A,{action:'overview'}),wallet=beforeCollection.walletBalance;
 assert.deepEqual(beforeCollection.shop.utility,[]);assert.deepEqual(beforeCollection.shop.archive,[]);
 assert.equal(beforeCollection.shop.featured.length,4);assert.ok(wallet>=15);
 const mossBefore=held((await saveOf(A)).state,'MOSS_FIBER');
 const legacyAccepted=await runtime.store.transaction({eventId:E,accountId:A},async tx=>{
  const before=await tx.wallet(),bought=purchaseWorldSigilItemV108({wallet:before,window:{eventId:E,featuredBossId:'hollowroot',opensAtMs:START,closesAtMs:END+14*24*HOUR},nowMs:clock.now,requestId:'request-a-buy-1',itemId:'WBS_BASIC_SUPPLY_CRATE',optionId:'moss_fiber'});
  await tx.putWallet(bought.wallet);await tx.enqueueGrant('shop:'+A+':request-a-buy-1',{kind:'shop',grant:bought.receipt.grant});return bought.receipt;
 });
 const bought=await ok(A,{action:'buy',requestId:'request-a-buy-1',itemId:'WBS_BASIC_SUPPLY_CRATE',optionId:'moss_fiber'});
 assert.equal(bought.repeated,true);assert.deepEqual(bought.receipt,legacyAccepted);assert.equal(bought.balance,wallet-15);assert.equal(bought.delivered,true);
 assert.equal(held((await saveOf(A)).state,'MOSS_FIBER'),mossBefore+40);
 assert.equal((await ok(A,{action:'buy',requestId:'request-a-buy-1',itemId:'WBS_BASIC_SUPPLY_CRATE',optionId:'moss_fiber'})).repeated,true);
 assert.equal(held((await saveOf(A)).state,'MOSS_FIBER'),mossBefore+40,'an old purchase still delivers once');
 assert.deepEqual(await call(A,{action:'buy',requestId:'request-a-buy-1',itemId:'WBS_BONDSTONE'}),{ok:false,code:'world_sigil_shop_v108_request_reused'});
 for(const [i,itemId] of ['WBS_BASIC_SUPPLY_CRATE','WBS_ADVANCED_RESOURCE_CRATE','WBS_COMPANION_ESSENCE_CACHE','WBS_BONDSTONE'].entries()){
  assert.deepEqual(await call(A,{action:'buy',requestId:'retired-utility-'+i,itemId,optionId:i===0?'moss_fiber':i===1?'wolf_pelt':null}),{ok:false,code:'world_sigil_shop_v108_closed'});
 }
 assert.equal((await ok(A,{action:'overview'})).walletBalance,wallet-15);
 // Synthetic historical earnings only in this disposable fixture, to exercise the exact collection price.
 await runtime.store.transaction({eventId:E,accountId:A},async tx=>{let w=await tx.wallet();w=creditWorldSigilsV108(w,'fixture-earlier-1',100);w=creditWorldSigilsV108(w,'fixture-earlier-2',100);await tx.putWallet(w);});
 const collectionBalance=(await ok(A,{action:'overview'})).walletBalance;
 const collect=await ok(A,{action:'buy',requestId:'collection-buy-1',itemId:'WBS_HOLLOWROOT_BORDER'});
 assert.equal(collect.balance,collectionBalance-180);assert.equal(collect.delivered,true);
 assert.ok((await saveOf(A)).state.account.unlockedProfileBorderIds.includes('WBS_HOLLOWROOT_BORDER'));
 assert.equal((await ok(A,{action:'buy',requestId:'collection-buy-1',itemId:'WBS_HOLLOWROOT_BORDER'})).repeated,true);
 const collectedView=await ok(A,{action:'overview'});assert.equal(collectedView.walletBalance,collectionBalance-180);
 assert.equal(collectedView.shop.featured.find(o=>o.item.itemId==='WBS_HOLLOWROOT_BORDER').state,'owned');
 assert.deepEqual(await call(A,{action:'buy',requestId:'collection-buy-2',itemId:'WBS_HOLLOWROOT_BORDER'}),{ok:false,code:'world_sigil_shop_v108_owned'});
 assert.deepEqual(await call(A,{action:'buy',requestId:'collection-wrong-boss',itemId:'WBS_SUNSCAR_PET'}),{ok:false,code:'world_sigil_shop_v108_preview_only'});

 // 8. Rankings carry both accounts under their character names.
 const board=await ok(A,{action:'rankings',board:'damage'});
 assert.equal(board.totalRanked,2);
 assert.equal(board.top[0].displayName,a.character.name);assert.equal(board.top[1].displayName,b.character.name);
 assert.equal(board.viewer.rank,1);
 // A row shows the party of the latest attempt: class and level of every character.
 // The latest attempt was the chosen pair, so that is the party the row shows.
 assert.deepEqual(board.viewer.party,[{classId:'RAVAGER',level:25},{classId:'IRONWARDEN',level:25}]);
 assert.deepEqual(board.top[1].party.map(p=>p.classId),['KNIFE_DANCER','DAWNKEEPER']);
 // Season damage adds the earlier boss of the same rotation; name and party come from the latest attempt.
 const season=await ok(A,{action:'rankings',board:'season'});
 assert.equal(season.totalRanked,2);assert.equal(season.viewer.creditedDamage,board.viewer.creditedDamage+1000000);
 assert.equal(season.viewer.displayName,a.character.name);assert.equal(season.viewer.attempts,6);assert.equal(season.viewer.party.length,2);
 assert.equal(season.top[1].creditedDamage,board.top[1].creditedDamage);
 // The opt-in modern board carries only live public social identity + score. Old clients retain their original wire.
 await db.exec(`alter table public.characters add column created_at timestamptz not null default now();
 create table public.player_profiles(account_id uuid primary key,social_name text,display_name text);
 create table public.player_profile_extensions(account_id uuid primary key,visibility text);
 create table public.player_blocks(blocker_id uuid,blocked_id uuid);
 create table public.guild_members(account_id uuid,guild_id uuid);
 create function public.guild_identities(p_account_ids uuid[]) returns table(account_id uuid,guild_tag text,guild_tag_color_id text,player_name_style jsonb)
 language sql stable as $$ select id,'ARC'::text,'tag_gold'::text,'{"mode":"solid","solidColor":"#61C7FF","animation":"none"}'::jsonb from unnest(p_account_ids) id
 where nullif(current_setting('request.jwt.claim.sub',true),'') is not null $$;`);
 await db.query('insert into public.player_profiles values($1,$2,$2),($3,$4,$4)',[A,'A Social',B,'B Social']);
 const publicDamage=await ok(A,{action:'rankings',board:'damage',presentation:'wb_public_ranks_v114'});
 assert.equal(publicDamage.schema,'wb_public_ranks_v114');assert.equal(publicDamage.top[0].displayName,'A Social');
 assert.equal(publicDamage.viewer.nameStyle.solidColor,'#61C7FF');assert.equal(publicDamage.viewer.guildTag,'ARC');
 assert.equal(publicDamage.top[1].displayName,'B Social');assert.doesNotMatch(JSON.stringify(publicDamage),/accountId|party/);
 const publicSeason=await ok(A,{action:'rankings',board:'season',presentation:'wb_public_ranks_v114'});
 assert.equal(publicSeason.viewer.creditedDamage,season.viewer.creditedDamage);assert.equal(publicSeason.viewer.displayName,'A Social');
 assert.deepEqual(await ok(A,{action:'rankings',board:'damage'}),board);
 for(let i=0;i<30;i++){
  const id='90000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),score=board.viewer.creditedDamage+1000+i;
  await db.query('insert into world_boss_v110.rankings(event_id,account_id,display_name,attempts,credited_damage,impact,best_attempt_damage,reached_at_ms) values($1,$2,$3,1,$4,1,$4,$5)',[E,id,'Fixture '+i,score,START+i]);
 }
 const top25=await ok(A,{action:'rankings',board:'damage',limit:50,presentation:'wb_public_ranks_v114'});
 assert.equal(top25.top.length,25);assert.equal(top25.viewer.rank,31);assert.equal(top25.viewer.creditedDamage,board.viewer.creditedDamage);
 assert.ok(top25.aroundViewer.some(r=>r.isViewer));assert.doesNotMatch(JSON.stringify(top25),/accountId|party/);
 const legacyPage=await ok(A,{action:'rankings',board:'damage',limit:50});assert.equal(legacyPage.top.length,32);assert.equal(legacyPage.viewer.rank,31);


 assert.deepEqual(await call(A,{action:'rankings',board:'impact'}),{ok:false,code:'world_boss_v109_invalid_board'});

 // 9. Gathering equipment and cosmetics land where the game reads them.
 let gearChest=null;
 for(let n=0;n<400&&!gearChest;n++){const o=openWorldBossChestV108({secret:new Uint8Array(32).fill(7),sourceKey:'world-boss:probe:chest:'+String(n).padStart(6,'0'),bossId:'hollowroot',kind:'three_attempts',ownedSlots:[]});if(o.gear)gearChest=o;}
 assert.ok(gearChest,'a gathering piece drops within 400 chests');
 const fresh=(await saveOf(A)).state;
 const geared=applyWorldBossGrantV112(fresh,{kind:'chest',loot:{resources:[],gear:gearChest.gear}}).state;
 const piece=geared.bank.stacks.find(s=>s.instanceId===gearChest.gear.instanceId);
 assert.ok(piece&&piece.quantity===1&&/^WB64_/.test(piece.itemId),'the piece is a unique copy in the shared bank');
 const record=geared.account.craftedGearInstances.find(r=>r.id===gearChest.gear.instanceId);
 assert.ok(record&&record.gatheringRoll&&record.gatheringRoll.bonusStats.length>=1,'its rolled gathering bonuses are kept with the copy');
 assert.equal(applyWorldBossGrantV112(geared,{kind:'chest',loot:{resources:[],gear:gearChest.gear}}).state.bank.stacks.filter(s=>s.instanceId===gearChest.gear.instanceId).length,1,'the same copy is never added twice');
  // A tonic handed back from an attempt that could never be fought lands in the shared bank, where the next attempt finds it.
  const refunded=applyWorldBossGrantV112(fresh,{kind:'refund',itemId:'GREATER_VIGOR_TONIC',quantity:1}).state;
  assert.equal(held(refunded,'GREATER_VIGOR_TONIC'),held(fresh,'GREATER_VIGOR_TONIC')+1);
  assert.throws(()=>applyWorldBossGrantV112(fresh,{kind:'refund',itemId:'GREATER_VIGOR_TONIC',quantity:0}),/invalid_grant/);
  assert.throws(()=>applyWorldBossGrantV112(fresh,{kind:'refund',itemId:'NO_SUCH_ITEM',quantity:1}));
 const styled=applyWorldBossGrantV112(fresh,{kind:'shop',grant:{kind:'collectible',itemId:'WBS_HOLLOWROOT_BORDER',name:'x',quantity:1}}).state;
 assert.ok(styled.account.unlockedProfileBorderIds.includes('WBS_HOLLOWROOT_BORDER'));
 // 9. Every item the Sigil shop sells can be delivered to a save, and delivering it twice changes nothing more.
 const shop=require(built+'src/server/combat/v2/world-boss-sigil-shop-v108.js');
 const field={emote:'unlockedEmoteIds',border:'unlockedProfileBorderIds',background:'unlockedProfileBackgroundIds',pet:'unlockedCosmeticPetIds'};
 assert.equal(shop.WORLD_SIGIL_COLLECTIBLES_V108.length,12);
 for(const item of shop.WORLD_SIGIL_COLLECTIBLES_V108){
  const grant={kind:'shop',grant:{kind:'collectible',itemId:item.itemId,name:item.name,quantity:1}};
  const once=applyWorldBossGrantV112(fresh,grant).state,twice=applyWorldBossGrantV112(once,grant).state;
  // An emote item unlocks its chat emote; every other item is owned under its own id.
  const ownedId=item.slot==='emote'?shop.WORLD_SIGIL_EMOTE_IDS_V108[item.itemId]:item.itemId;
  assert.ok(ownedId,item.itemId+' has nothing to unlock');
  assert.equal(twice.account[field[item.slot]].filter(id=>id===ownedId).length,1,item.itemId+' is owned exactly once');
 }
 for(const item of shop.WORLD_SIGIL_UTILITY_SHELF_V108)for(const option of item.options){
  const out=applyWorldBossGrantV112(fresh,{kind:'shop',grant:{kind:option.kind,itemId:option.itemId,name:option.name,quantity:option.quantity}}).state;
  const got=option.kind==='item'?(out.bank.stacks.find(x=>x.itemId===option.itemId)?.quantity??0)-(fresh.bank?.stacks?.find(x=>x.itemId===option.itemId)?.quantity??0)
   :option.kind==='bondstones'?(out.account.bondstones??0)-(fresh.account.bondstones??0):(out.account.companionEssence??0)-(fresh.account.companionEssence??0);
  assert.equal(got,option.quantity,item.itemId+'/'+option.optionId+' delivers its full quantity');
 }
 // 10. A companion on a hosted scouting trip fights. One on an old Sanctuary Expedition in the save is named and stays out.
 {
  const at=(await ok(A,{action:'overview'})).preparation.party;
  assert.deepEqual(at.map(m=>[m.companionAway,m.buildProblem]),[[null,null],[null,null],[null,null]]);
  await db.query("insert into public.scouting_assignments_v1 values($1,'trip-1',array['UNIT_002'],'active'),($1,'trip-0',array['UNIT_003'],'claimed')",[A]);
  const away=(await ok(A,{action:'overview'})).preparation.party;
  assert.deepEqual(away.map(m=>[m.companionId,m.companionAway]),[['UNIT_001',null],['UNIT_002',null],['UNIT_003',null]]);
  // Waiting to be collected changes nothing either.
  await db.query("update public.scouting_assignments_v1 set status='completed' where assignment_id='trip-1'");
  assert.equal((await ok(A,{action:'overview'})).preparation.party[1].companionId,'UNIT_002');
  await db.query("update public.scouting_assignments_v1 set status='claimed' where assignment_id='trip-1'");
  const before=await saveOf(A),assignments=status=>JSON.stringify([{assignmentId:'old',companionIds:['UNIT_002'],status}]);
  const setAssignments=value=>db.query("update public.online_game_states set state=jsonb_set(state,'{account,companionAssignments}',$2::jsonb) where account_id=$1",[A,value]);
  await setAssignments(assignments('active'));
  const old=(await ok(A,{action:'overview'})).preparation.party;
  assert.deepEqual(old.map(m=>[m.companionId,m.companionAway]),[['UNIT_001',null],[null,'UNIT_002'],['UNIT_003',null]]);
  await setAssignments(assignments('claimed'));
  assert.equal((await ok(A,{action:'overview'})).preparation.party[1].companionId,'UNIT_002');
  await setAssignments(JSON.stringify(before.state.account.companionAssignments??[]));
 }

 // 11. The event is over and nothing is running: what is left stays within reach, for as long as it takes.
 {
  // B fought once and never looked again. One fight of B lost its worker right before the event ended, with a tonic paid.
  const pending='request-b-pending',row=await one('select doc from world_boss_v110.accounts where event_id=$1 and account_id=$2::uuid',[E,B]);
  assert.ok(row.doc);
  const fightless=createWorldBossLiveRuntimeV112({pg,chestSecret:new Uint8Array(32).fill(7),nowMs:()=>clock.now,seed:()=>'LIVE_SERVER_SEED_LOST'});
  const {attackWorldBossV109}=require(built+'src/server/combat/v2/world-boss-service-v109.js');
  void attackWorldBossV109({...fightless.ports,fight:()=>new Promise(()=>undefined)},{accountId:B,eventId:E,requestId:pending,
   characterIds:[b.character.id,b.otherCharacters[0].character.id]});
  for(let n=0;n<200&&!(await ok(B,{action:'overview'})).pendingRequestId;n++)await new Promise(resolve=>setTimeout(resolve,10));
  // The realm wins after B's last visit: the community chest is owed although B never opened the screen again.
  clock.now=END-1000;
  await db.query('update world_boss_v110.events set remaining_hp=0,revision=revision+1 where event_id=$1',[E]);
  clock.now=END+60*24*HOUR;
  const rest=await ok(B,{action:'overview'});
  assert.equal(rest.eventId,null);assert.equal(rest.waitingRewards,0);
  assert.deepEqual(rest.earlier.map(e=>[e.eventId,e.bossId,e.pendingRequestId]),[[E,'hollowroot',pending]]);
  assert.ok(rest.earlier[0].chests.length>=1&&rest.earlier[0].chests.every(c=>!c.opened),'the chest earned while away is there two months later');
  assert.ok(rest.walletBalance>0,'Sigils are shown between events');
  // The pending attempt is finished under its own event and counts there.
  const late=await ok(B,{action:'attack',eventId:E,requestId:pending});
  assert.equal(late.receipt.ordinal,2);assert.equal(late.view.eventId,null);assert.ok(late.replay.party.length===2);
  assert.equal(late.view.earlier[0].pendingRequestId,null);
  // A new attempt in the finished event is still refused, and every chest opens in one request.
  assert.deepEqual(await call(B,{action:'attack',eventId:E,requestId:'request-b-late'}),{ok:false,code:'world_boss_v109_event_closed'});
  const keys=late.view.earlier[0].chests.map(c=>c.sourceKey);
  const chests=await ok(B,{action:'open_chest',eventId:E,sourceKeys:keys});
  assert.equal(chests.receipts.length,keys.length);assert.equal(chests.delivered,true);
  assert.deepEqual(chests.view.earlier,[]);
  assert.equal((await ok(B,{action:'open_chest',eventId:E,sourceKeys:keys})).repeated,true);
  assert.deepEqual((await ok(B,{action:'overview'})).earlier,[]);
  for(const bad of [[],[keys[0],keys[0]],'all',Array.from({length:7},(_,n)=>'k'+n)])
   assert.deepEqual(await call(B,{action:'open_chest',eventId:E,sourceKeys:bad}),{ok:false,code:'world_boss_v110_invalid_request'});
  // A reward that waits is delivered by the next visit although no event is running.
  const held0=held((await saveOf(B)).state,'GREATER_VIGOR_TONIC');
  await db.query('insert into world_boss_v110.grants(grant_key,account_id,event_id,grant_doc) values($1,$2::uuid,$4,$3::jsonb)',['refund:late-1',B,JSON.stringify({kind:'refund',itemId:'GREATER_VIGOR_TONIC',quantity:1}),E]);
  const arrived=await ok(B,{action:'overview'});
  assert.equal(arrived.waitingRewards,0);assert.equal(arrived.deliveredRewards,1,'the app learns that the save changed');
  assert.equal((await ok(B,{action:'overview'})).deliveredRewards,0);
  assert.equal(held((await saveOf(B)).state,'GREATER_VIGOR_TONIC'),held0+1);
  // One that cannot be delivered is counted, so the screen can say that it is on its way; the overview still answers.
  await db.query('insert into world_boss_v110.grants(grant_key,account_id,event_id,grant_doc) values($1,$2::uuid,$4,$3::jsonb)',['refund:late-2',B,JSON.stringify({kind:'refund',itemId:'NO_SUCH_ITEM',quantity:1}),E]);
  const quiet=console.error;console.error=()=>undefined;
  assert.equal((await ok(B,{action:'overview'})).waitingRewards,1);
  console.error=quiet;
  await db.query("delete from world_boss_v110.grants where grant_key='refund:late-2'");
  assert.deepEqual(await call(B,{action:'donate',requestId:'request-b-give',track:'siegecraft'}),{ok:false,code:'world_boss_v110_no_event'});
 }

 // 12. A rule of the game's own save triggers is an answer the player can act on, not an outage.
 {
  const {writeWorldBossSaveV112,loadWorldBossSaveV112}=require(built+'online/world-boss-live-v112.js');
  await db.exec("create function public.refuse_save() returns trigger language plpgsql as $$begin raise exception 'SCOUTING_COMPANION_RESERVED';end$$;"+
   'create trigger refuse_save before update on public.online_game_states for each row execute function public.refuse_save();');
  const quiet=console.error;console.error=()=>undefined;
  await pg.transaction(async tx=>{const loaded=await loadWorldBossSaveV112(tx,A);await assert.rejects(()=>writeWorldBossSaveV112(tx,A,loaded,loaded.state,{eventId:E,what:'reward'}),/world_boss_v112_save_refused/);throw Error('undo');}).catch(error=>assert.equal(error.message,'undo'));
  console.error=quiet;
  await db.exec('drop trigger refuse_save on public.online_game_states;drop function public.refuse_save();');
 }
 // 13. Personal setup: distinct owned companions, selected bags plus bank, no activity/mission mutations.
 {
  const personalEvent='EVT_PERSONAL_V113';
  const account='44444444-4444-4444-8444-444444444444';
  const source=wbAccountState('hollowroot',[{classId:'IRONWARDEN',companionId:'UNIT_001'},{classId:'WAYFINDER',companionId:'UNIT_002'},{classId:'DAWNKEEPER',companionId:'UNIT_003'}]);
  const ids=[source.character.id,...source.otherCharacters.map(entry=>entry.character.id)];
  const ward='GREATER_WARD_TONIC';
  source.inventory.stacks.push({itemId:ward,quantity:1});source.bank.stacks.push({itemId:ward,quantity:1});
  source.otherCharacters[1].inventory.stacks.push({itemId:ward,quantity:9});
  source.account.companionAssignments=[{assignmentId:'old-trip',companionIds:['UNIT_001'],status:'active'}];
  source.scoutingCustody={reservedCompanionIds:['UNIT_002']};
  source.activity={kind:'combat',targetId:'MOSS_RAT',startedAtMs:1,lastClaimAtMs:1};
  source.otherCharacters[0].activity={kind:'mining',targetId:'COPPER_ORE',startedAtMs:1,lastClaimAtMs:1};
  for(const id of ids)await db.query('insert into public.characters values($1,$2)',[id,account]);
  await db.query('insert into public.character_wallets(character_id,gold) values($1,$2)',[ids[0],source.character.gold??0]);
  await db.query('insert into public.online_game_states(account_id,character_id,revision,state) values($1,$2,7,$3::jsonb)',[account,ids[0],JSON.stringify(source)]);
  await runtime.store.addEvent({eventId:personalEvent,bossId:'hollowroot',startsAtMs:clock.now-1000,endsAtMs:clock.now+HOUR,worldMaxHp,shopClosesAtMs:clock.now+2*HOUR});
  const initial=await ok(account,{action:'overview',eventId:personalEvent,partyIds:ids.slice(0,2)});
  assert.equal(initial.preparation.personalSetupVersion,'wb_personal_v113');
  assert.equal(initial.preparation.personalRoster.length,3);
  assert.equal(initial.preparation.personalTonics.find(t=>t.itemId===ward).quantity,2,'excluded character bag is not offered');
  assert.equal(initial.preparation.personalTonics.find(t=>t.itemId===ward).bagQuantity,1);
  assert.equal(initial.preparation.personalTonics.find(t=>t.itemId===ward).bankQuantity,1);
  const setup={schema:'wb_personal_v113',fighters:ids.slice(0,2).map((id,i)=>({characterId:id,loadoutId:null,companionId:'UNIT_00'+(i+1),tonicItemId:ward}))};
  const command=(requestId,personalSetup=setup)=>({action:'attack',eventId:personalEvent,requestId,personalSetup});
  const baseline=await saveOf(account);
  for(const [suffix,invalid] of [
   ['dupe',{...setup,fighters:[setup.fighters[0],{...setup.fighters[1],companionId:'UNIT_001'}]}],
   ['missing',{...setup,fighters:[setup.fighters[0],{...setup.fighters[1],companionId:''}]}],
   ['unowned',{...setup,fighters:[setup.fighters[0],{...setup.fighters[1],companionId:'UNIT_024'}]}],
   ['build',{...setup,fighters:[setup.fighters[0],{...setup.fighters[1],loadoutId:'forged-loadout'}]}],
  ])assert.equal((await call(account,command('personal-invalid-'+suffix,invalid))).ok,false);
  assert.equal((await call(account,{...command('personal-invalid-mixed'),tonicItemId:ward})).ok,false);
  assert.deepEqual(await saveOf(account),baseline,'refusals never spend or mutate saves');
  const first=await ok(account,command('personal-first-one'));
  assert.equal(first.replay.tonicItemId,null);
  assert.deepEqual(first.replay.party.map(p=>p.tonicItemId),[ward,ward]);
  assert.deepEqual(first.replay.party.map(p=>p.companionId),['UNIT_001','UNIT_002']);
  assert.ok(first.replay.ledger.every(p=>p.companionAssists>0),'mission-active companions actually assisted');
  for(const row of first.replay.ledger){
   assert.ok(row.companionContribution,'verified companion attribution present');
   const events=first.replay.events.filter(e=>e.actorId===row.characterId&&e.type.startsWith('companion_'));
   const total=type=>events.filter(e=>e.type===type).reduce((sum,e)=>sum+(e.amount??0),0);
   assert.ok(Math.abs(row.companionContribution.damage-total('companion_strike'))<=events.length,'active assist damage follows logged events only');
   assert.ok(Math.abs(row.companionContribution.healing-total('companion_heal'))<=events.length);
   assert.ok(Math.abs(row.companionContribution.shieldGranted-total('companion_shield'))<=events.length);
  }
  const paid=await saveOf(account);
  assert.equal(paid.revision,baseline.revision+1,'all tonics spend in one save revision');
  assert.equal(held(paid.state,ward),9,'exactly two consumed; unselected character untouched');
  assert.deepEqual(paid.state.otherCharacters[1].inventory,baseline.state.otherCharacters[1].inventory);
  assert.deepEqual(paid.state.activity,baseline.state.activity);assert.deepEqual(paid.state.otherCharacters[0].activity,baseline.state.otherCharacters[0].activity);
  assert.deepEqual(paid.state.account.companionAssignments,baseline.state.account.companionAssignments);
  assert.deepEqual(paid.state.scoutingCustody,baseline.state.scoutingCustody);
  assert.deepEqual(paid.state.character.equipment,baseline.state.character.equipment);
  const repeat=await ok(account,{action:'attack',eventId:personalEvent,requestId:'personal-first-one'});
  assert.equal(repeat.repeated,true);assert.deepEqual(repeat.receipt,first.receipt);assert.deepEqual(await saveOf(account),paid);
  assert.equal((await call(account,command('personal-no-stock'))).ok,false);
  assert.deepEqual(await saveOf(account),paid,'insufficient selected stock is atomic');
  // CAS: a changed save revision between freezing and reservation cannot charge the old setup.
  const {attackWorldBossV109}=require(built+'src/server/combat/v2/world-boss-service-v109.js');
  const commandBase={accountId:account,eventId:personalEvent,characterIds:ids.slice(0,2),tonicItemId:null,personalSetup:setup};
  await db.query("update public.online_game_states set state=jsonb_set(state,'{bank,stacks}',state#>'{bank,stacks}'||$2::jsonb),revision=revision+1 where account_id=$1",[account,JSON.stringify([{itemId:ward,quantity:2}])]);
  const funded=await saveOf(account);
  const racedPorts={...runtime.ports,freezeRoster:async input=>{const frozen=await runtime.ports.freezeRoster(input);await db.query('update public.online_game_states set revision=revision+1 where account_id=$1',[account]);return frozen;}};
  await assert.rejects(()=>attackWorldBossV109(racedPorts,{...commandBase,requestId:'personal-stale'}),/world_boss_v112_save_moved/);
  assert.equal(held((await saveOf(account)).state,ward),held(funded.state,ward));
  assert.equal((await ok(account,{action:'overview',eventId:personalEvent})).pendingRequestId,null);
  // A reserved fight that cannot run refunds both units, once, to the shared bank.
  const brokenPorts={...runtime.ports,fight:async()=>{throw Error('world_boss_v112_unknown_roster_snapshot');}};
  await assert.rejects(()=>attackWorldBossV109(brokenPorts,{...commandBase,requestId:'personal-refund'}),/attempt_released/);
  const reservedRefund=await one("select grant_doc from world_boss_v110.grants where event_id=$1 and account_id=$2 and grant_key like 'refund:%'",[personalEvent,account]);
  assert.deepEqual(reservedRefund.grant_doc,{kind:'refund',itemId:ward,quantity:2});
  const returned=await ok(account,{action:'overview',eventId:personalEvent});
  assert.equal(returned.deliveredRewards,1);assert.equal(held((await saveOf(account)).state,ward),held(funded.state,ward));
  assert.equal((await ok(account,{action:'overview',eventId:personalEvent})).deliveredRewards,0);
  // Three fighters may choose different tonics, or fight without one. Preserve the legacy dungeon lock.
  const triple={...setup,fighters:[...setup.fighters.map(f=>({...f,tonicItemId:null})),{characterId:ids[2],companionId:'UNIT_003',loadoutId:null,tonicItemId:null}]};
  const runId='77777777-7777-4777-8777-777777777777';
  await db.query("insert into public.expedition_runs(id,status) values($1,'active')",[runId]);
  await db.query("insert into public.expedition_run_members(run_id,character_id,account_id,member_kind) values($1,$2,$3,'human')",[runId,ids[2],account]);
  await db.query("insert into public.coop_account_reservations values($1,$2,'run')",[account,runId]);
  assert.equal((await call(account,command('personal-dungeon',triple))).ok,false);
  await db.query('delete from public.coop_account_reservations where account_id=$1',[account]);
  const three=await ok(account,command('personal-three',triple));assert.equal(three.replay.party.length,3);
  assert.deepEqual(three.replay.party.map(p=>p.tonicItemId),[null,null,null]);
 }
 // V116: a new normal event is open for both commands, and snapshots survive camp changes and expiry.
 {
  const {attackWorldBossV109}=require(built+'src/server/combat/v2/world-boss-service-v109.js');
  const day=24*HOUR, last=(await one('select max(shop_closes_at_ms)::text as last from world_boss_v110.events')).last;
  let start=Math.ceil(Math.max(Number(last),clock.now)/day)*day;
  while(new Date(start).getUTCDay()!==1) start+=day;
  const end=start+14*day, F='FLEXIBLE_TEST', NEXT='FLEXIBLE_NEXT';
  await db.exec("create table public.ops_remote_config(config_key text primary key,enabled boolean,current_value jsonb)");
  await db.exec(readFileSync(new URL('../supabase/migrations/20261226115540_world_boss_flexible_schedule_v116.sql',import.meta.url),'utf8'));
  await runtime.store.addEvent({eventId:F,bossId:'hollowroot',startsAtMs:start,endsAtMs:end,shopClosesAtMs:end,worldMaxHp:1});
  await runtime.store.addEvent({eventId:NEXT,bossId:'sunscar',startsAtMs:end,endsAtMs:end+14*day,shopClosesAtMs:end+14*day,worldMaxHp});
  await db.query("update world_boss_v110.events set camp_goals='{\"tier1At\":1,\"tier2At\":2}' where event_id=$1",[F]);
  await db.query("update public.online_game_states set state=jsonb_set(state,'{bank,stacks}',state#>'{bank,stacks}'||$2::jsonb) where account_id=$1",[B,JSON.stringify([{itemId:'IRONWOOD_LOG',quantity:60},{itemId:'ASTER_IRON_INGOT',quantity:10}])]);
  const cmd={accountId:A,eventId:F,characterIds:partyIds.slice(0,2)};
  const donate={action:'donate',eventId:F,requestId:'flex-donate-1',track:'fortifications'};
  clock.now=start-1;
  assert.equal((await call(A,{action:'attack',eventId:F,requestId:'flex-early'})).ok,false);
  assert.equal((await call(B,donate)).ok,false);
  clock.now=start;
  assert.equal((await ok(A,{action:'overview'})).eventId,F);
  const pauseFight=command=>{
   let seen,resume; const captured=new Promise(resolve=>{seen=resolve}), wait=new Promise(resolve=>{resume=resolve});
   const running=attackWorldBossV109({...runtime.ports,fight:async input=>{seen(input);await wait;return runtime.ports.fight(input);}},command);
   return {captured:Promise.race([captured,running.then(()=>{throw Error('fight did not pause')})]),resume,running};
  };
  const fight=pauseFight({...cmd,requestId:'flex-attack-1'});
  assert.equal((await fight.captured).campLevels.fortifications,0);
  assert.equal((await ok(B,donate)).campLevels.fortifications,1);
  assert.equal((await ok(B,donate)).repeated,true);
  fight.resume(); const first=await fight.running;
  assert.equal(first.receipt.killingBlow,true);
  const later=pauseFight({...cmd,requestId:'flex-attack-2'});
  assert.equal((await later.captured).campLevels.fortifications,1);
  later.resume(); assert.equal((await later.running).receipt.residualEcho,true);
  await runtime.store.transaction({eventId:F,accountId:A},async tx=>{let wallet=await tx.wallet();for(let n=0;n<3;n++)wallet=creditWorldSigilsV108(wallet,'fixture-flex-collection-'+n,100);await tx.putWallet(wallet);});
  const buy={action:'buy',eventId:F,requestId:'flex-collection',itemId:'WBS_HOLLOWROOT_PET'};
  const bought=await ok(A,buy);
  clock.now=end-1;
  const lastFight=pauseFight({...cmd,requestId:'flex-attack-3'});
  assert.equal((await lastFight.captured).campLevels.fortifications,1);
  clock.now=end;
  lastFight.resume(); const third=await lastFight.running;
  assert.equal(third.receipt.residualEcho,true);assert.equal(third.receipt.attemptsLeft,0);
  assert.deepEqual((await attackWorldBossV109(runtime.ports,{...cmd,requestId:'flex-attack-3'})).receipt,third.receipt);
  assert.equal((await call(A,{action:'attack',eventId:F,requestId:'flex-expired'})).ok,false);
  assert.equal((await call(B,{...donate,requestId:'flex-expired-donate'})).ok,false);
  const next=await ok(A,{action:'overview'});
  assert.equal(next.eventId,NEXT);assert.equal(next.attemptsLeft,3);
  const old=next.earlier.find(e=>e.eventId===F);
  assert.ok(old&&old.chests.length>0,'earlier chests remain collectable');
  const opened=await ok(A,{action:'open_chest',eventId:F,sourceKeys:[old.chests[0].sourceKey]});
  assert.equal(opened.delivered,true);
  const repeatedBuy=await ok(A,buy);
  assert.equal(repeatedBuy.repeated,true);assert.deepEqual(repeatedBuy.receipt,bought.receipt);
  assert.equal((await call(A,{...buy,requestId:'flex-expired-buy',itemId:'WBS_HOLLOWROOT_PET'})).ok,false);

  const rank=await one('select attempts from world_boss_v110.rankings where event_id=$1 and account_id=$2',[F,A]);
  assert.equal(rank.attempts,3);
 }
 console.log('world-boss-live-runtime-v112: PASS (legacy plus V113 personal setup, two/three fighters, atomic shared selected stock, retry, refund, CAS, missions and dungeon lock on PGlite)');
}finally{await db.close();}
