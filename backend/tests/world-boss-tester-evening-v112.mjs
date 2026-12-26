/**
 * One evening of testing World Bosses, as the runbook describes it: the small event of supabase/ops/world-boss-test-event.sql, two testers
 * without an attempt limit, all three phases, the kill, the realm chest, the shop, and afterwards the refund. Real saves,
 * real fights, the shipped runtime and schema on an embedded PostgreSQL. Build first: npx tsc -p tsconfig.online.json.
 */
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url),built='../dist/online/backend/';
const {createWorldBossLiveRuntimeV112}=require(built+'online/world-boss-runtime-live-v112.js');
const {buyWorldSigilItemV109}=require(built+'src/server/combat/v2/world-boss-service-v109.js');
const {wbAccountState}=require(built+'online/tests/world-boss-fixtures-v112.js');
const {TESTER_GATE_SQL_V1,LIVE_MODE_GATE_KEYS_V1,parseTesterGateV1,testerGateAllowsV1,testerGateTestingV1}=require(built+'online/tester-gate-v1.js');
const sql=path=>readFileSync(new URL('../supabase/'+path,import.meta.url),'utf8');
const TESTERS='migrations/20261224165000_live_mode_testers_v1.sql',shared=existsSync(new URL('../supabase/'+TESTERS,import.meta.url));

const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',P='33333333-3333-4333-8333-333333333333';
const clock={now:0,seeds:0},db=await PGlite.create();
const one=async(text,params=[])=>(await db.query(text,params)).rows[0];
let chain=Promise.resolve();
const pg={query:async(text,params)=>({rows:(await db.query(text,params)).rows}),
 transaction(work){
  const run=async()=>{await db.query('begin');try{const out=await work(pg);await db.query('commit');return out;}catch(error){await db.query('rollback');throw error;}};
  const next=chain.then(run,run);chain=next.catch(()=>undefined);return next;
 }};
const saveOf=async account=>(await one('select state from public.online_game_states where account_id=$1',[account])).state;
const stacks=state=>[state.inventory.stacks,...(state.otherCharacters??[]).map(e=>e.inventory.stacks),state.bank.stacks];
const held=(state,itemId)=>stacks(state).flat().reduce((n,s)=>n+(s.itemId===itemId?s.quantity:0),0);
/** Everything countable in a save, for comparing it before and after the test. */
const holdings=state=>{const out={gold:state.character.gold,essence:state.account.companionEssence??0,bondstones:state.account.bondstones??0,emotes:[...(state.account.unlockedEmoteIds??[])].sort(),
  gear:Object.keys(state.account.craftedGearInstances??{}).sort()};
 for(const s of stacks(state).flat())out['item:'+s.itemId]=(out['item:'+s.itemId]??0)+s.quantity;return out;};

try{
 // The tables of the game: the shared tester foundation's own fixture when it is in the tree, else the few columns read here.
 if(shared)await db.exec(sql('../tests/fixtures/live-mode-testers-schema.sql'));
 else await db.exec("create role anon;create role authenticated;create role service_role;create schema private;create schema auth;create table auth.users(id uuid primary key);"+
  'create table public.characters(id uuid primary key,account_id uuid not null,name text,class_id text,level integer,gold bigint not null default 0,updated_at timestamptz not null default now());'+
  'create table public.character_wallets(character_id uuid primary key,gold bigint not null default 0,updated_at timestamptz not null default now());'+
  'create table public.online_game_states(account_id uuid primary key,character_id uuid,revision bigint not null,state jsonb,updated_at timestamptz not null default now());'+
  "create table public.ops_remote_config(config_key text primary key,category text,label text,value_type text,default_value jsonb,current_value jsonb,enabled boolean default true,exposure text default 'server_only',rollout_percent numeric default 100,active_from timestamptz,active_until timestamptz,updated_at timestamptz);");
 await db.exec('create table public.expedition_runs(id uuid primary key,status text not null default \'active\');create table public.expedition_run_members(run_id uuid,character_id uuid,account_id uuid,echo_profile_version bigint,member_kind text);'+
  'create table public.coop_account_reservations(account_id uuid primary key,run_id uuid,reservation_kind text not null);create table public.scouting_assignments_v1(account_id uuid not null,assignment_id text not null,companion_ids text[] not null,status text not null);');
 if(shared)await db.exec(sql(TESTERS));
 else await db.exec('create table private.recorded(mode text,run text,account uuid,receipt text,before jsonb,after jsonb,unique(account,receipt));'+
  "create function private.live_mode_test_record_save_v1(text,text,uuid,text,jsonb,jsonb) returns void language sql as 'insert into private.recorded values($1,$2,$3,$4,$5,$6)';");
 await db.exec(sql('migrations/20261224170100_world_boss_runtime_v110.sql'));
 assert.equal((await one("select count(*)::int as n from public.ops_remote_config where config_key like 'feature.world_boss%'")).n,0,'no migration opens the mode');

 for(const [account,members,name] of [[A,[{classId:'IRONWARDEN',companionId:'UNIT_001'},{classId:'WAYFINDER'},{classId:'STONECALLER'}],'Tester'],[B,[{classId:'KNIFE_DANCER'},{classId:'DAWNKEEPER'}],'Other']]){
  const state=wbAccountState('hollowroot',members);
  state.bank.stacks.push({itemId:'GREATER_VIGOR_TONIC',quantity:3},{itemId:'IRONWOOD_LOG',quantity:100},{itemId:'ASTER_IRON_INGOT',quantity:30},{itemId:'ASTER_IRON_ORE',quantity:60},{itemId:'REINFORCED_FITTING',quantity:5});state.character.gold=500;
  await db.query('insert into auth.users values($1)',[account]);
  const all=[state.character,...(state.otherCharacters??[]).map(e=>e.character)];
  for(const [i,c] of all.entries())await db.query('insert into public.characters(id,account_id,name,class_id,level) values($1,$2,$3,$4,$5)',[c.id,account,name+(i||''),c.classId,c.level]);
  await db.query('insert into public.character_wallets(character_id,gold) values($1,500)',[state.character.id]);
  await db.query('insert into public.online_game_states(account_id,character_id,revision,state) values($1,$2,7,$3::jsonb)',[account,state.character.id,JSON.stringify(state)]);
 }
 const start={[A]:holdings(await saveOf(A)),[B]:holdings(await saveOf(B))};

 // The event of the runbook, exactly as the owner pastes it.
 await db.exec(sql('ops/world-boss-test-event.sql'));
 const event=await one('select event_id,starts_at_ms::text as s,ends_at_ms::text as e,world_max_hp::int as hp from world_boss_v110.events'),E=event.event_id,HP=event.hp;
 clock.now=Number(event.s)+60_000;
 await assert.rejects(()=>db.exec(sql('ops/world-boss-test-event.sql')),/EVENT_OVERLAPS/,'one event at a time');
 await db.exec('rollback');

 // The gate, as the owner's function writes it. The Edge function turns it into the principal exactly like this.
 if(shared)await db.query("select * from private.live_mode_testers_add_v1('Tester, Other','','world_boss')");
 else await db.query("insert into public.ops_remote_config(config_key,value_type,default_value,current_value) values('feature.world_boss.live','json','{}',$1::jsonb)",
  [JSON.stringify({mode:'accounts',accounts:[A,B],testing:{unlimitedAttempts:true,refundable:true}})]);
 const runtime=createWorldBossLiveRuntimeV112({pg,chestSecret:new Uint8Array(32).fill(7),nowMs:()=>clock.now,seed:()=>'EVENING_SEED_'+String(++clock.seeds).padStart(6,'0')});
 const call=async(accountId,body)=>{
  const gate=parseTesterGateV1((await db.query(TESTER_GATE_SQL_V1,[LIVE_MODE_GATE_KEYS_V1.world_boss])).rows);
  if(!testerGateAllowsV1(gate,accountId))return {ok:false,code:'feature_disabled'};
  return runtime.handle({accountId,unlimitedAttempts:testerGateTestingV1(gate,accountId).unlimitedAttempts===true},body);
 };
 const ok=async(accountId,body)=>{const r=await call(accountId,body);assert.equal(r.ok,true,JSON.stringify(r));return r.data;};
 assert.deepEqual(await call(P,{action:'overview'}),{ok:false,code:'feature_disabled'},'a player who is not on the list sees nothing');

 // Both fight in turns until the boss is down, then a few more times. The War Camp gets supplies, one attack uses a tonic.
 for(const [n,track] of [[1,'fortifications'],[2,'siegecraft']])await ok(A,{action:'donate',requestId:'donate-a-'+n,track});
 const phases=new Set();let kills=0,fights=0,latest;
 for(let n=1;n<=60&&(kills===0||fights<26);n++)for(const who of [A,B]){
  if(kills&&who===B)continue;
  latest=await ok(who,{action:'attack',requestId:'evening-'+(who===A?'a':'b')+'-'+n,...(n===1?{tonicItemId:'GREATER_VIGOR_TONIC'}:{})});
  phases.add(latest.receipt.phaseBefore);if(latest.receipt.killingBlow)kills++;
  assert.ok(latest.replay,'the recorded fight comes with every attack');
  if(who===A){fights++;assert.equal(latest.receipt.ordinal,fights);assert.equal(latest.view.unlimitedAttempts,true);assert.ok(latest.view.attemptsLeft>=1);}
 }
 assert.deepEqual([...phases],['armored','exposed','enraged'],'all three phases');assert.equal(kills,1);assert.ok(fights>=26);
 console.log('evening: boss of '+HP+' HP, tester A fought '+fights+' times');

 const over=await ok(A,{action:'overview'});
 assert.equal(over.defeated,true);assert.equal(over.attemptsUsed,fights);assert.equal(over.attempts.length,20);
 const kinds=over.chests.map(c=>c.kind);
 for(const kind of ['three_attempts','community_damage_goal','donations_goal'])assert.equal(kinds.filter(k=>k===kind).length,1,kind);
 assert.ok(over.chests.length<=6&&over.sigilsThisEvent<=100&&over.walletBalance===over.sigilsThisEvent);
 assert.equal((await one('select count(*)::int as n from world_boss_v110.replays where account_id=$1',[A])).n,20,'only the kept fights are stored');
 assert.ok(Number((await one('select length(doc::text) as n from world_boss_v110.accounts where account_id=$1',[A])).n)<60_000);
 assert.ok(await ok(A,{action:'replay',ordinal:fights}));assert.equal(await ok(A,{action:'replay',ordinal:1}),null);
 const board=await ok(A,{action:'rankings',board:'damage'});
 assert.equal(board.top.find(r=>r.accountId===A).attempts,fights);
 assert.equal(board.top.find(r=>r.accountId===A).creditedDamage,over.creditedTotal);
 // A client cannot ask for the exemption, and turning the option off closes it without touching what was done.
 const testing=on=>db.query("update public.ops_remote_config set current_value=jsonb_set(current_value,'{testing,unlimitedAttempts}',to_jsonb($1::boolean)) where config_key='feature.world_boss.live'",[on]);
 await testing(false);
 assert.deepEqual(await call(A,{action:'attack',requestId:'evening-a-extra',unlimitedAttempts:true}),{ok:false,code:'world_boss_v109_no_attempts_left'});
 const off=await ok(A,{action:'overview',unlimitedAttempts:true});
 assert.deepEqual([off.attemptsLeft,off.attemptsUsed,off.unlimitedAttempts,off.creditedTotal],[0,fights,false,over.creditedTotal]);
 await testing(true);

 // Chests and shop.
 const opened=await ok(A,{action:'open_chest',eventId:E,sourceKeys:over.chests.map(c=>c.sourceKey)});
 assert.equal(opened.receipts.length,over.chests.length);assert.equal(opened.delivered,true);
 // Model a purchase accepted by the real pre-V115 service before it reached the save.
 // V115 has no schema change and the live runtime is never switched back to Supplies.
 const moss=held(await saveOf(A),'MOSS_FIBER'),purchase={eventId:E,requestId:'evening-buy-1',itemId:'WBS_BASIC_SUPPLY_CRATE',optionId:'moss_fiber'};
 const accepted=await buyWorldSigilItemV109({...runtime.ports,collectionOnlyShop:false},{accountId:A,...purchase});
 assert.equal(accepted.repeated,false);assert.equal(held(await saveOf(A),'MOSS_FIBER'),moss,'accepted legacy grant remains pending delivery');
 const bought=await ok(A,{action:'buy',...purchase});
 assert.equal(bought.repeated,true);assert.deepEqual(bought.receipt,accepted.receipt);assert.equal(bought.balance,accepted.balance);
 assert.equal(bought.delivered,true);assert.equal(held(await saveOf(A),'MOSS_FIBER'),moss+40);
 const delivered=await saveOf(A);
 assert.equal((await ok(A,{action:'buy',...purchase})).repeated,true);assert.deepEqual(await saveOf(A),delivered,'exact replay delivers only once');
 assert.deepEqual(await call(A,{action:'buy',...purchase,requestId:'evening-buy-new'}),{ok:false,code:'world_sigil_shop_v108_closed'});
 assert.deepEqual(await saveOf(A),delivered,'a retired new purchase cannot change the save');

 // Every change of a save is in the test ledger; what the mode keeps itself is removed by its cleanup function.
 if(shared){
  const lines=await db.query("select kind,item_id,sum(quantity)::int as n from private.live_mode_test_ledger_v1 where account_id=$1 group by 1,2",[A]);
  assert.equal(lines.rows.find(r=>r.item_id==='GREATER_VIGOR_TONIC')?.n,-1);assert.ok(lines.rows.some(r=>r.item_id==='MOSS_FIBER'&&r.n>=40));
  await db.query("select * from private.live_mode_test_finish_v1('world_boss')");
  for(const account of [A,B])assert.deepEqual(holdings(await saveOf(account)),start[account],'everything gained and spent is undone');
  assert.deepEqual(await call(A,{action:'overview'}),{ok:false,code:'feature_disabled'},'the test is over');
 }else{
  const rows=(await db.query('select * from private.recorded where account=$1 order by receipt',[A])).rows,save=await saveOf(A);
  assert.equal(new Set(rows.map(r=>r.receipt)).size,rows.length);assert.ok(rows.every(r=>r.mode==='world_boss'&&r.run===E));
  assert.deepEqual(['tonic','supplies','reward'].map(what=>rows.some(r=>r.receipt.startsWith(what+':'))),[true,true,true]);
  // The recorded pairs form an unbroken chain from the save before the test to the save now.
  const steps=rows.sort((x,y)=>Number(x.receipt.split(':r')[1])-Number(y.receipt.split(':r')[1]));
  assert.deepEqual(holdings(steps[0].before),start[A]);assert.deepEqual(holdings(steps.at(-1).after),holdings(save));
  for(let i=1;i<steps.length;i++)assert.deepEqual(holdings(steps[i].before),holdings(steps[i-1].after));
  const cleared=(await one('select private.live_mode_test_wipe_world_boss_v1($1::uuid[]) as r',[[A,B]])).r;
  assert.equal(cleared.events,2);assert.ok(cleared.sigils>0);
 }
 for(const table of ['accounts','wallets','rankings','replays','rosters','grants'])
  assert.equal((await one('select count(*)::int as n from world_boss_v110.'+table)).n,0,table+' is empty again');
 // After the release the cleanup refuses: from then on it is real progress.
 await db.query("update public.ops_remote_config set current_value='{\"mode\":\"all\"}',enabled=true where config_key='feature.world_boss.live'").catch(()=>undefined);
 if((await one("select current_value->>'mode' as m from public.ops_remote_config where config_key='feature.world_boss.live'")).m==='all')
  await assert.rejects(()=>db.query('select private.live_mode_test_wipe_world_boss_v1($1::uuid[])',[[A]]),/WORLD_BOSS_IS_RELEASED/);
 console.log('world-boss-tester-evening-v112: PASS ('+(shared?'with the shared refund':'with a recording ledger')+')');
}finally{await db.close();}
