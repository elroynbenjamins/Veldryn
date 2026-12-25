/**
 * World Boss commands racing refunds and ordinary saves on a REAL PostgreSQL with several connections: testers attack with
 * tonics, donate, open chests and buy while their saves are changed by ordinary play and the owner refunds them again and
 * again; statements fail at random; and the test is finished in the middle of it all. Afterwards every save holds its start
 * plus its ordinary play and nothing else, and the mode keeps no record. A lock cycle fails the test.
 *
 * Not part of CI, like world-boss-concurrency-pg.mjs, and started the same way:
 *   WB_PG_URL=postgres://postgres@127.0.0.1:5439/postgres WB_PG_DRIVER=<folder holding node_modules/postgres> node backend/tests/world-boss-refund-race-pg.mjs
 * It DROPS and recreates the database `wb_refund_race` on that server and refuses any host but localhost.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),built='../dist/online/backend/',sql=path=>readFileSync(new URL('../supabase/'+path,import.meta.url),'utf8');
const {createWorldBossLiveRuntimeV112}=require(built+'online/world-boss-runtime-live-v112.js'),{wbAccountState}=require(built+'online/tests/world-boss-fixtures-v112.js');
const url=new URL(process.env.WB_PG_URL||'');
if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw Error('WB_PG_URL must point at a local disposable server');
const postgres=(await import(pathToFileURL(createRequire(pathToFileURL(join(resolve(process.env.WB_PG_DRIVER||'.'),'package.json'))).resolve('postgres')).href)).default;
const quiet={onnotice:()=>{}},DB='wb_refund_race',admin=postgres(url.href,{max:1,...quiet});
await admin.unsafe('drop database if exists '+DB+' with (force)');await admin.unsafe('create database '+DB+" template template0 encoding 'UTF8' locale 'C.UTF-8'");
const schema=sql('../tests/fixtures/live-mode-testers-schema.sql');
for(const role of ['anon','authenticated','service_role'])await admin.unsafe('do $$ begin create role '+role+' nologin;exception when duplicate_object then null;end $$');
await admin.end();
const target=new URL(url.href);target.pathname='/'+DB;
const owner=postgres(target.href,{max:1,...quiet}),saver=postgres(target.href,{max:4,prepare:false,...quiet}),client=postgres(target.href,{max:6,prepare:false,...quiet});
const one=async(text,params=[])=>(await owner.unsafe(text,params))[0];
await owner.unsafe(schema.replace(/^create role .*$/m,''));
await owner.unsafe('create table public.expedition_runs(id uuid primary key,status text not null default \'active\');create table public.expedition_run_members(run_id uuid,character_id uuid,account_id uuid,echo_profile_version bigint,member_kind text);'+
 'create table public.coop_account_reservations(account_id uuid primary key,run_id uuid,reservation_kind text not null);create table public.scouting_assignments_v1(account_id uuid not null,assignment_id text not null,companion_ids text[] not null,status text not null);');
await owner.unsafe(sql('migrations/20261224165000_live_mode_testers_v1.sql'));await owner.unsafe(sql('migrations/20261224170100_world_boss_runtime_v110.sql'));

const TESTERS=4,account=n=>'0d0d0d0d-0000-4000-8000-'+String(n).padStart(12,'0'),VIGOR='GREATER_VIGOR_TONIC',clock={now:Date.UTC(2027,0,1),seeds:0};
const START={gold:1000,[VIGOR]:200,IRONWOOD_LOG:20_000,ASTER_IRON_INGOT:5_000,ASTER_IRON_ORE:9_000,REINFORCED_FITTING:900,MOSS_FIBER:0};
const ids=[],played=Object.create(null);
for(let n=1;n<=TESTERS;n++){
 const id=account(n),state=wbAccountState('hollowroot',[{classId:'IRONWARDEN'},{classId:'WAYFINDER'},{classId:'STONECALLER'}]);
 state.character.gold=START.gold;state.bank.capacity=300;
 for(const [itemId,quantity] of Object.entries(START))if(itemId!=='gold'&&quantity)state.bank.stacks.push({itemId,quantity});
 await owner.unsafe('insert into auth.users values($1)',[id]);
 for(const [i,c] of [state.character,...state.otherCharacters.map(e=>e.character)].entries())await owner.unsafe('insert into public.characters(id,account_id,name,class_id,level) values($1,$2,$3,$4,$5)',[c.id,id,'Race'+n+(i||''),c.classId,c.level]);
 await owner.unsafe('insert into public.character_wallets(character_id,gold) values($1,$2)',[state.character.id,START.gold]);
 await owner.unsafe('insert into public.online_game_states(account_id,character_id,revision,state) values($1,$2,1,$3::text::jsonb)',[id,state.character.id,JSON.stringify(state)]);
 ids.push(id);played[id]=0;
}
await owner.unsafe("select count(*) from private.live_mode_testers_add_v1($1,'','world_boss')",[ids.map((_,i)=>'Race'+(i+1)).join(',')]);

let faults=0,faulty=true,codes={};
const note=error=>{const key=String(error?.code??error?.message??error).slice(0,60);codes[key]=(codes[key]??0)+1;return key;};
const sqlOn=conn=>({query:async(text,params=[])=>{if(faulty&&Math.random()<.006){faults++;throw Error('injected_fault');}return {rows:await conn.unsafe(text,[...params])};}});
const pg={...sqlOn(client),async transaction(work){const conn=await client.reserve();try{
 await conn.unsafe('BEGIN');
 try{await conn.unsafe("set local lock_timeout='4s'");await conn.unsafe("set local statement_timeout='20s'");const out=await work(sqlOn(conn));await conn.unsafe('COMMIT');return out;}
 catch(error){await conn.unsafe('ROLLBACK').catch(()=>{});throw error;}
}finally{conn.release();}}};
const log=console.error;console.error=(...line)=>{if(!/injected_fault|world_boss_(grant_not_delivered|delivery_failed|view_failed|save_refused|test_ledger_refused|chest_batch)/.test(line.join(' ')))log(...line);else if(/deadlock/.test(line.join(' ')))note({code:'40P01'});};
const runtime=createWorldBossLiveRuntimeV112({pg,chestSecret:new Uint8Array(32).fill(5),nowMs:()=>clock.now,seed:()=>'RACE_SEED_'+String(++clock.seeds).padStart(6,'0')});
await owner.unsafe("insert into world_boss_v110.events(event_id,boss_id,starts_at_ms,ends_at_ms,shop_closes_at_ms,world_max_hp,remaining_hp,camp_goals) values('race','hollowroot',$1,$2,$2,800000,800000,'{\"tier1At\":1,\"tier2At\":2}')",
 [clock.now-60_000,clock.now+36_000_000]);

let stop=false,over=false,settled=0;const refused={};
/** A command as the app sends it: a fault of the server is repeated with the same request. */
const call=async(id,body)=>{for(let n=0;n<12;n++){
 try{const reply=await runtime.handle({accountId:id,unlimitedAttempts:true},body);if(!reply.ok)refused[reply.code]=(refused[reply.code]??0)+1;return reply;}
 catch(error){const key=note(error);assert.notEqual(key,'40P01','no lock cycle');await new Promise(done=>setTimeout(done,20+Math.random()*60));}
}return {ok:false,code:'gave_up'};};
let turn=0;
const tester=async id=>{while(!stop){
 const n=++turn,reply=await call(id,{action:'attack',requestId:'race-attack-'+n,...(n%2?{tonicItemId:VIGOR}:{})});
 if(reply.ok)settled++;else if(/attempt_in_progress/.test(reply.code)){const seen=await call(id,{action:'overview'});if(seen.ok&&seen.data.pendingRequestId)await call(id,{action:'attack',requestId:seen.data.pendingRequestId});}
 await call(id,{action:'donate',requestId:'race-donate-'+n,track:['fortifications','siegecraft'][n%2]});
 const seen=await call(id,{action:'overview'}),closed=seen.ok?seen.data.chests.filter(c=>!c.opened).map(c=>c.sourceKey):[];
 if(closed.length)await call(id,{action:'open_chest',eventId:'race',sourceKeys:closed});
 await call(id,{action:'buy',requestId:'race-buy-'+n,itemId:'WBS_BASIC_SUPPLY_CRATE',optionId:'moss_fiber'});
}};
/** Ordinary play: read, change, write under the revision that was read. Earns 3 Gold and one GREENWOOD_LOG. */
const play=async id=>{while(!over){
 const row=(await saver.unsafe('select s.revision::text,s.state,s.character_id,w.gold::text from public.online_game_states s join public.character_wallets w using(character_id) where account_id=$1',[id]))[0],state=row.state,revision=row.revision;
 state.character.gold=Number(row.gold)+3;const log=state.bank.stacks.find(s=>s.itemId==='GREENWOOD_LOG'&&!s.instanceId);if(log)log.quantity++;else state.bank.stacks.push({itemId:'GREENWOOD_LOG',quantity:1});
 await saver.begin(async tx=>{
  const done=await tx.unsafe('update public.online_game_states set state=$2::text::jsonb,revision=revision+1 where account_id=$1 and revision=$3 returning 1',[id,JSON.stringify(state),revision]);
  if(done.length){await tx.unsafe('update public.character_wallets set gold=gold+3 where character_id=$1',[row.character_id]);return true;}return false;
 }).then(done=>{if(done)played[id]++;});
 await new Promise(done=>setTimeout(done,15+Math.random()*40));
}};
const refund=async(call_,wait)=>{for(let n=0;n<60;n++){
 const rows=await owner.unsafe(call_);if(!rows.some(r=>r.what==='NOT DONE'))return;
 for(const row of rows.filter(r=>r.what==='NOT DONE'))note('refund: '+row.note);if(!wait)return;await new Promise(done=>setTimeout(done,50));
}assert.fail('the refund never got through');};

const seconds=Number(process.env.WB_RACE_SECONDS||30),until=Date.now()+seconds*1000,saves=Promise.all(ids.map(play));
const work=Promise.all(ids.flatMap(id=>[tester(id),tester(id)]));
let refunds=0;
while(Date.now()<until){await new Promise(done=>setTimeout(done,700));await refund("select * from private.live_mode_test_refund_v1('','','world_boss')",false);refunds++;}
// The end, while commands are running. They go on for a moment: none of them may leave anything.
await refund("select * from private.live_mode_test_finish_v1('world_boss')",true);
await new Promise(done=>setTimeout(done,1500));stop=true;await work;over=true;await saves;faulty=false;

for(const id of ids){
 const row=await one('select s.state,w.gold::int as gold from public.online_game_states s join public.character_wallets w using(character_id) where account_id=$1',[id]),state=row.state,n=played[id];
 const held=itemId=>[state.inventory.stacks,...state.otherCharacters.map(e=>e.inventory.stacks),state.bank.stacks].flat().reduce((sum,s)=>sum+(s.itemId===itemId?s.quantity:0),0);
 assert.equal(row.gold,START.gold+3*n,'Gold: the start and ordinary play');assert.equal(state.character.gold,row.gold);
 for(const itemId of [VIGOR,'IRONWOOD_LOG','ASTER_IRON_INGOT','ASTER_IRON_ORE','REINFORCED_FITTING','MOSS_FIBER'])assert.equal(held(itemId),START[itemId],itemId);
 assert.equal(held('GREENWOOD_LOG'),n);assert.equal((state.account.craftedGearInstances??[]).length,0);assert.equal((state.account.companionEssence??0)+(state.account.bondstones??0),0);
}
for(const table of ['accounts','wallets','rankings','replays','grants'])assert.equal((await one('select count(*)::int as n from world_boss_v110.'+table)).n,0,table);
assert.equal((await one('select count(*)::int as n from private.live_mode_test_ledger_v1 where settlement_id is null')).n,0);
assert.ok(settled>0&&refunds>0&&!codes['40P01'],JSON.stringify(codes));
console.log('world-boss-refund-race-pg: PASS ('+settled+' attacks, '+refunds+' refunds, '+Object.values(played).reduce((a,b)=>a+b,0)+' ordinary saves, '+faults+' injected faults)',JSON.stringify({codes,refused}));
await Promise.all([owner.end(),saver.end(),client.end()]);
