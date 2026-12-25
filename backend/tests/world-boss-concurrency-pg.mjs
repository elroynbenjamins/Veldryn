/**
 * World Boss V112 on a REAL PostgreSQL with several connections: what the embedded single-connection suites
 * cannot prove. Many accounts attack, donate, open chests and buy at the same moment through the save-backed
 * runtime, on a connection pool wired exactly as the Edge function wires it (two connections, a reserved
 * connection per transaction, a four-second lock timeout).
 *
 * Not part of CI: it needs a disposable database server and the `postgres` driver, neither of which the
 * repository carries.
 *
 *   pnpm --dir backend exec tsc -p tsconfig.online.json
 *   WB_PG_URL=postgres://postgres@127.0.0.1:5439/postgres WB_PG_DRIVER=<folder holding node_modules/postgres> \
 *     node backend/tests/world-boss-concurrency-pg.mjs
 *
 * It DROPS and recreates the database `wb_concurrency` on that server and refuses any host but localhost.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url);
const built=join(resolve(process.env.WB_ONLINE_BUILD||fileURLToPath(new URL('../dist/online',import.meta.url))),'backend');
const load=name=>require(join(built,name));
const {createWorldBossLiveRuntimeV112}=load('online/world-boss-runtime-live-v112.js');
const {wbAccountState}=load('online/tests/world-boss-fixtures-v112.js');
const {worldBossRosterBenchmarkV108}=load('src/server/combat/v2/world-boss-balance-v108.js');
const {WORLD_BOSS_STUCK_ATTEMPT_MS_V109}=load('src/server/combat/v2/world-boss-service-v109.js');
const {measureWorldBossStrengthV112,readWorldBossSaveSampleV112}=load('online/world-boss-measure-strength-v112.js');
const {proposeWorldBossEventSizeV112}=load('online/world-boss-size-event-v112.js');
const ops=name=>readFileSync(new URL('../supabase/ops/'+name,import.meta.url),'utf8');
const migration=readFileSync(new URL('../supabase/migrations/20261224170100_world_boss_runtime_v110.sql',import.meta.url),'utf8');

const url=new URL(process.env.WB_PG_URL||'');
if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw Error('WB_PG_URL must point at a local disposable server');
const driver=createRequire(pathToFileURL(join(resolve(process.env.WB_PG_DRIVER||'.'),'package.json')));
const postgres=(await import(pathToFileURL(driver.resolve('postgres')).href)).default;
const DB='wb_concurrency';
const quiet={onnotice:()=>{}};
{
 const admin=postgres(url.href,{max:1,...quiet});
 await admin.unsafe('drop database if exists '+DB+' with (force)');
 await admin.unsafe('create database '+DB+" template template0 encoding 'UTF8' locale 'C.UTF-8'");
 for(const role of ['anon','authenticated','service_role'])await admin.unsafe("do $$ begin create role "+role+"; exception when duplicate_object then null; end $$");
 await admin.end();
}
const target=new URL(url.href);target.pathname='/'+DB;

/** Set by a scenario to make chosen statements fail, as a storage fault would. */
let fault=null;
/** The pool and the transaction wrapper of `supabase/functions/world-boss/index.source.ts`, statement for statement. */
function connect(max){
 const client=postgres(target.href,{prepare:false,max,connect_timeout:5,idle_timeout:5,max_lifetime:300,...quiet});
 const sqlOn=conn=>({query:async(statement,parameters=[])=>{
  if(fault)fault(statement,parameters);
  return {rows:await conn.unsafe(statement,[...parameters])};
 }});
 const pg={...sqlOn(client),
  async transaction(work){
   const conn=await client.reserve();
   try{
    await conn.unsafe('BEGIN');
    try{
     await conn.unsafe("set local lock_timeout='4s'");
     await conn.unsafe("set local statement_timeout='20s'");
     const result=await work(sqlOn(conn));
     await conn.unsafe('COMMIT');
     return result;
    }catch(error){await conn.unsafe('ROLLBACK').catch(()=>{});throw error;}
   }finally{conn.release();}
  }};
 return {client,pg};
}
const setup=postgres(target.href,{max:1,...quiet});
const one=async(sql,params=[])=>(await setup.unsafe(sql,params))[0];
await setup.unsafe('create table public.characters(id uuid primary key,account_id uuid not null,gold bigint not null default 0,updated_at timestamptz not null default now());'+
 'create table public.character_wallets(character_id uuid primary key,gold bigint not null default 0 check(gold>=0),updated_at timestamptz not null default now());'+
 'create table public.expedition_runs(id uuid primary key,status text not null default \'active\');create table public.expedition_run_members(run_id uuid not null,character_id uuid not null,account_id uuid not null,echo_profile_version bigint,member_kind text,primary key(run_id,character_id));create table public.coop_account_reservations(account_id uuid primary key,run_id uuid,reservation_kind text not null);create table public.scouting_assignments_v1(account_id uuid not null,assignment_id text not null,companion_ids text[] not null,status text not null,primary key(account_id,assignment_id));create table public.online_game_states(account_id uuid primary key,character_id uuid,revision bigint not null,state jsonb not null,updated_at timestamptz not null default now());');
await setup.unsafe(migration);

const HOUR=3_600_000,START=1_800_000_000_000,END=START+72*HOUR,VIGOR='GREATER_VIGOR_TONIC';
const clock={now:START+HOUR,seeds:0};
const ACCOUNTS=24;
const account=n=>'0c0c0c0c-0000-4000-8000-'+n.toString(16).padStart(12,'0');
const PARTIES=[['IRONWARDEN','WAYFINDER','STONECALLER'],['RAVAGER','DAWNKEEPER'],['BASTION','HEXWEAVER','DAWNKEEPER'],['KNIFE_DANCER','STONECALLER']];
const accounts=[];
for(let n=1;n<=ACCOUNTS;n++){
 const state=wbAccountState('hollowroot',PARTIES[n%PARTIES.length].map(classId=>({classId})));
 // Every account can bring a tonic and donate one bundle to Fortifications.
 state.bank.stacks.push({itemId:VIGOR,quantity:2},{itemId:'IRONWOOD_LOG',quantity:100},{itemId:'ASTER_IRON_INGOT',quantity:15});
 const ids=[state.character.id,...(state.otherCharacters??[]).map(e=>e.character.id)];
 for(const id of ids)await setup.unsafe('insert into public.characters values($1,$2)',[id,account(n)]);
 await setup.unsafe('insert into public.character_wallets(character_id,gold) values($1,0)',[ids[0]]);
 await setup.unsafe('insert into public.online_game_states(account_id,character_id,revision,state) values($1,$2,1,$3::text::jsonb)',[account(n),ids[0],JSON.stringify(state)]);
 accounts.push(account(n));
}
const stacksOf=state=>[state.inventory.stacks,...(state.otherCharacters??[]).map(e=>e.inventory.stacks),state.bank.stacks];
const held=async(accountId,itemId)=>{
 const row=await one('select state from public.online_game_states where account_id=$1',[accountId]);
 return stacksOf(row.state).flat().reduce((n,s)=>n+(s.itemId===itemId?s.quantity:0),0);
};
const TRIO=['tank','damage','support'];
const poolFor=attempts=>Math.round(attempts*worldBossRosterBenchmarkV108('hollowroot','armored',TRIO));

const stats={calls:0,busy:0,thrown:{},slowestMs:0};
/** Everything must finish: a stuck pool or a lock cycle shows up as a timeout here, not as a hung test run. */
const within=(ms,label,promise)=>Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('TIMEOUT (pool starved or deadlocked): '+label)),ms).unref())]);

async function run(label,max,work){
 const {client,pg}=connect(max);
 const runtime=createWorldBossLiveRuntimeV112({pg,chestSecret:new Uint8Array(32).fill(7),nowMs:()=>clock.now,
  seed:()=>'CONCURRENT_SEED_'+String(++clock.seeds).padStart(6,'0')});
 /** One command as the app sends it: a "busy" answer or a lock timeout is retried with the SAME request, as the app does. */
 const call=async(accountId,body)=>{
  for(let attempt=0;;attempt++){
   const started=Date.now();
   stats.calls++;
   try{
    const reply=await runtime.handle({accountId},body);
    stats.slowestMs=Math.max(stats.slowestMs,Date.now()-started);
    if(reply.ok||!/busy|world_moved|save_moved/.test(reply.code)||attempt>=8)return reply;
    stats.busy++;
   }catch(error){
    // A storage fault (lock timeout, serialisation) reaches the app as a 5xx; it repeats the request.
    const key=String(error?.code??error?.message??error).slice(0,60);
    stats.thrown[key]=(stats.thrown[key]??0)+1;
    if(attempt>=8)throw error;
   }
   await new Promise(done=>setTimeout(done,20+Math.random()*60));
  }
 };
 const ok=async(accountId,body)=>{const reply=await call(accountId,body);assert.equal(reply.ok,true,label+' '+JSON.stringify(body)+' -> '+JSON.stringify(reply));return reply.data;};
 const started=Date.now();
 try{await within(240_000,label,work({runtime,call,ok}));}
 finally{await client.end({timeout:5});}
 console.log(`  ${label}: ${((Date.now()-started)/1000).toFixed(1)} s on ${max} connection${max>1?'s':''}`);
}
const reset=async(eventId,worldMaxHp)=>{
 await setup.unsafe('truncate world_boss_v110.events cascade');
 for(const table of ['wallets','rosters','grants','replays'])await setup.unsafe('delete from world_boss_v110.'+table);
 const {client,pg}=connect(1);
 const runtime=createWorldBossLiveRuntimeV112({pg,chestSecret:new Uint8Array(32).fill(7),nowMs:()=>clock.now});
 await runtime.store.addEvent({eventId,bossId:'hollowroot',startsAtMs:START,endsAtMs:END,worldMaxHp,shopClosesAtMs:END+14*24*HOUR});
 await client.end({timeout:5});
};
/** What must hold after any interleaving. */
async function invariants(label,eventId,expect){
 const event=await one('select world_max_hp::text as max,remaining_hp::text as remaining from world_boss_v110.events where event_id=$1',[eventId]);
 const rows=await setup.unsafe('select account_id::text as account_id,doc from world_boss_v110.accounts where event_id=$1',[eventId]);
 let removed=0,attempts=0;
 for(const row of rows){
  const doc=typeof row.doc==='string'?JSON.parse(row.doc):row.doc;
  assert.equal(doc.reservation,null,label+': no attempt is left pending');
  assert.ok(doc.account.attempts.length<=3,label+': never more than three attempts');
  assert.deepEqual(doc.account.attempts.map(a=>a.ordinal),doc.account.attempts.map((_,i)=>i+1),label+': attempts are numbered without gaps');
  assert.equal(doc.attacks.length,doc.account.attempts.length,label+': one recorded request per attempt');
  assert.equal(new Set(doc.attacks.map(a=>a.requestId)).size,doc.attacks.length,label+': no request settled twice');
  removed+=doc.account.attempts.reduce((n,a)=>n+a.worldHpDamage,0);attempts+=doc.account.attempts.length;
  const earned=doc.account.sigils.reduce((n,e)=>n+e.sigils,0);
  assert.ok(earned<=100,label+': the Sigil cap holds');
  const ranking=await one('select attempts::int as attempts,credited_damage::text as damage from world_boss_v110.rankings where event_id=$1 and account_id=$2::uuid',[eventId,row.account_id]);
  if(doc.account.attempts.length){
   assert.equal(ranking.attempts,doc.account.attempts.length,label+': the board shows every attempt');
   assert.equal(Number(ranking.damage),doc.account.attempts.reduce((n,a)=>n+a.creditedDamage,0),label+': the board total is the sum of the attempts');
  }
 }
 // The heart of it: every point of health that left the pool is in exactly one account's record.
 // Everything the runtime wrote is real JSON, not JSON text inside a JSON string: the rest of the game reads the save as an object.
 for(const [what,sql] of [['saves','select jsonb_typeof(state) as t from public.online_game_states'],['account records','select jsonb_typeof(doc) as t from world_boss_v110.accounts'],
  ['wallets',"select jsonb_typeof(doc) as t from world_boss_v110.wallets where doc<>'null'::jsonb"],['recorded fights','select jsonb_typeof(replay) as t from world_boss_v110.replays'],
  ['frozen parties','select jsonb_typeof(snapshots) as t from world_boss_v110.rosters'],['rewards','select jsonb_typeof(grant_doc) as t from world_boss_v110.grants'],
  ['board parties','select jsonb_typeof(party) as t from world_boss_v110.rankings'],['camp levels','select jsonb_typeof(camp_levels) as t from world_boss_v110.events']])
  assert.deepEqual([...new Set((await setup.unsafe(sql)).map(r=>r.t))].filter(t=>t!=='object'&&t!=='array'),[],label+': '+what+' are stored as JSON objects');
 assert.equal(Number(event.max)-Number(event.remaining),removed,label+': world health removed equals the sum of what the accounts dealt');
 assert.ok(Number(event.remaining)>=0);
 if(expect?.attempts!==undefined)assert.equal(attempts,expect.attempts,label+': attempts settled');
 const replays=Number((await one('select count(*)::int as n from world_boss_v110.replays where event_id=$1',[eventId])).n);
 assert.equal(replays,attempts,label+': one recorded fight per attempt');
 return {remaining:Number(event.remaining),removed,attempts};
}

try{
 console.log('world-boss-concurrency-pg: '+ACCOUNTS+' accounts on '+(await one('select version() as v')).v.split(',')[0]);

 // 1. Everyone attacks at the same moment, on the three connections the function has.
 await reset('EVT_BARRAGE',poolFor(400));
 await run('24 simultaneous first attacks',2,async({ok})=>{
  const receipts=await Promise.all(accounts.map((id,i)=>ok(id,{action:'attack',requestId:'barrage-1-'+i,tonicItemId:i%2?VIGOR:null})));
  assert.equal(receipts.filter(r=>r.repeated).length,0);
  assert.ok(receipts.every(r=>r.receipt.ordinal===1&&r.receipt.creditedDamage>0));
 });
 await invariants('barrage',  'EVT_BARRAGE',{attempts:ACCOUNTS});
 for(let i=0;i<ACCOUNTS;i++)assert.equal(await held(accounts[i],VIGOR),i%2?1:2,'one tonic for a tonic attempt, none otherwise');

 // 2. The same thing on ONE connection. A command that used the pool while holding a transaction would hang here.
 await run('24 simultaneous attacks on one connection',1,async({ok})=>{
  await Promise.all(accounts.map((id,i)=>ok(id,{action:'attack',requestId:'barrage-2-'+i})));
 });
 await invariants('one connection','EVT_BARRAGE',{attempts:2*ACCOUNTS});

 // 3. Duplicates and rivals: every account sends its third attack five times at once, plus a different request.
 await run('duplicate and competing requests',2,async({call})=>{
  const replies=await Promise.all(accounts.flatMap((id,i)=>[
   ...[1,2,3,4,5].map(()=>call(id,{action:'attack',requestId:'barrage-3-'+i,tonicItemId:i%2?VIGOR:null})),
   call(id,{action:'attack',requestId:'barrage-3-rival-'+i})]));
  for(let i=0;i<ACCOUNTS;i++){
   const mine=replies.slice(i*6,i*6+6),same=mine.slice(0,5),rival=mine[5];
   const settled=same.filter(r=>r.ok);
   // Exactly one account-level attempt came out of the six requests.
   const winners=[...settled,...(rival.ok?[rival]:[])].filter(r=>!r.data.repeated);
   assert.equal(winners.length,1,'account '+i+': one attempt from six requests, got '+JSON.stringify(mine.map(r=>r.ok?(r.data.repeated?'repeat':'new'):r.code)));
   for(const r of settled)assert.deepEqual(r.data.receipt,settled[0].data.receipt,'every copy of a request gets the same receipt');
   for(const r of mine.filter(r=>!r.ok))assert.match(r.code,/attempt_in_progress|no_attempts_left/,'a refusal is a rule, not a fault: '+r.code);
  }
 });
 await invariants('duplicates','EVT_BARRAGE',{attempts:3*ACCOUNTS});
 for(let i=0;i<ACCOUNTS;i++){
  const left=await held(accounts[i],VIGOR);
  // Two bought, one spent in round 1 by odd accounts, at most one more in round 3 (none if the rival request won).
  assert.ok(i%2?left===0||left===1:left===2,'account '+i+' holds '+left+' tonics: never spent twice');
 }

 // 4. Everything else at once: donations (same request three times), chest openings twice, purchases, reads.
 await run('donations, chests, shop and boards together',2,async({ok,call})=>{
  const views=await Promise.all(accounts.map(id=>ok(id,{action:'overview'})));
  const work=[];
  accounts.forEach((id,i)=>{
   for(let copy=0;copy<3;copy++)work.push(call(id,{action:'donate',requestId:'donate-request-'+i,track:'fortifications'}));
   for(const chest of views[i].chests.filter(c=>!c.opened))for(let copy=0;copy<2;copy++)work.push(call(id,{action:'open_chest',sourceKey:chest.sourceKey}));
   for(let copy=0;copy<3;copy++)work.push(call(id,{action:'buy',requestId:'buy-request-'+i,itemId:'WBS_BASIC_SUPPLY_CRATE',optionId:'moss_fiber'}));
   work.push(call(id,{action:'rankings',board:'damage'}),call(id,{action:'rankings',board:'season'}),call(id,{action:'overview'}));
  });
  const replies=await Promise.all(work);
  const faults=replies.filter(r=>!r.ok&&!/insufficient|supplies|sold_out|limit|already|closed|not_earned|unknown_chest/.test(r.code));
  assert.deepEqual(faults.map(r=>r.code),[],'only rule refusals');
  const after=await Promise.all(accounts.map(id=>ok(id,{action:'overview'})));
  after.forEach((view,i)=>{
   assert.ok(view.walletBalance>=0,'a wallet never goes negative');
   assert.equal(view.donationsLeft,views[i].donationsLeft-1,'three copies of one donation count once');
   assert.ok(view.chests.every(c=>c.opened),'every chest that was opened twice is opened');
  });
 });
 await invariants('mixed','EVT_BARRAGE',{attempts:3*ACCOUNTS});
 {
  const camp=await one("select camp_bundles from world_boss_v110.events where event_id='EVT_BARRAGE'");
  const bundles=typeof camp.camp_bundles==='string'?JSON.parse(camp.camp_bundles):camp.camp_bundles;
  assert.equal(bundles.fortifications,ACCOUNTS,'one bundle per account reached the camp');
  const grants=await setup.unsafe("select grant_key,count(*)::int as n,bool_and(delivered_at is not null) as delivered from world_boss_v110.grants group by 1");
  assert.ok(grants.length>0&&grants.every(g=>g.n===1&&g.delivered),'every reward exists once and was delivered');
  for(const id of accounts){
   const balance=await one('select balance::text as balance,doc from world_boss_v110.wallets where account_id=$1::uuid',[id]);
   assert.ok(Number(balance.balance)>=0);
  }
 }

 // 5. A pool that dies in the middle of the barrage: it stops at zero, and the rest fight the Residual Echo.
 await reset('EVT_KILL',poolFor(10));
 await run('the boss dies mid-barrage',2,async({ok})=>{
  const receipts=await Promise.all(accounts.map((id,i)=>ok(id,{action:'attack',requestId:'kill-1-'+i})));
  assert.ok(receipts.some(r=>r.receipt.worldHpDamage===0&&r.receipt.creditedDamage>0),'late attempts are credited but remove nothing');
  assert.ok(receipts.every(r=>r.receipt.worldHpAfter>=0));
 });
 const killed=await invariants('kill','EVT_KILL',{attempts:ACCOUNTS});
 assert.equal(killed.remaining,0);assert.equal(killed.removed,poolFor(10));

 // 6. Every remaining command and reward kind through the real driver.
 // Even-numbered accounts still hold both tonics.
 const first=accounts[0],second=accounts[2],third=accounts[4];
 await run('replay, season board, every reward kind, released attempt',2,async({ok,runtime})=>{
  const replay=await ok(first,{action:'replay',ordinal:1});
  assert.ok(Array.isArray(replay.party)&&replay.party.length>=2,'a recorded fight comes back as data');
  for(const board of ['damage','season']){
   const page=await ok(first,{action:'rankings',board,limit:5});
   const text=JSON.stringify(page);
   assert.ok(!/"\[\{|"\{\\"/.test(text),board+' board: no JSON text inside the reply');
   assert.ok(text.includes('classId'),board+' board rows carry the party');
  }

  // Rewards of every kind, queued as the shop and the release queue them, delivered into the save by the next read.
  const queue=(key,doc)=>setup.unsafe('insert into world_boss_v110.grants(grant_key,account_id,event_id,grant_doc) values($1,$2::uuid,$3,$4::text::jsonb)',[key,first,'EVT_KILL',JSON.stringify(doc)]);
  const collectible=itemId=>({kind:'shop',grant:{kind:'collectible',itemId,name:itemId,quantity:1}});
  for(const slot of ['EMOTE','BORDER','BACKGROUND','PET'])await queue('qa:'+slot,collectible('WBS_HOLLOWROOT_'+slot));
  await queue('qa:refund',{kind:'refund',itemId:VIGOR,quantity:1});
  const tonicsBefore=await held(first,VIGOR);
  await ok(first,{action:'overview'});
  const save=await one('select jsonb_typeof(state) as kind,state from public.online_game_states where account_id=$1',[first]);
  assert.equal(save.kind,'object');
  assert.ok(save.state.account.unlockedEmoteIds.includes('emote_rooted'),'the emote is owned through the chat emote list');
  assert.equal(await held(first,VIGOR),tonicsBefore+1,'the refunded tonic is back in the bank');
  assert.equal(Number((await one("select count(*)::int as n from world_boss_v110.grants where grant_key like 'qa:%' and delivered_at is null")).n),0,'all five rewards delivered');

  // An attempt whose fight keeps failing: the frozen party cannot be read. Three failures and ten minutes later the
  // attempt is released and the tonic comes back, all on the real driver.
  await reset('EVT_STUCK',poolFor(400));
  const tonics=await held(second,VIGOR);
  fault=(statement,parameters)=>{if(/select snapshots from/.test(statement)&&parameters[0]===second)throw Error('qa_storage_fault');};
  const attack=()=>runtime.handle({accountId:second},{action:'attack',requestId:'stuck-request-1',tonicItemId:VIGOR});
  await assert.rejects(attack,/qa_storage_fault/);
  assert.equal(await held(second,VIGOR),tonics-1,'the tonic was paid when the attempt was reserved');
  assert.equal((await ok(second,{action:'overview'})).pendingRequestId,'stuck-request-1');
  await assert.rejects(attack,/qa_storage_fault/);
  clock.now+=WORLD_BOSS_STUCK_ATTEMPT_MS_V109+1;
  assert.deepEqual(await attack(),{ok:false,code:'world_boss_v109_attempt_released'});
  fault=null;
  const freed=await ok(second,{action:'overview'});
  assert.equal(freed.pendingRequestId,null);assert.equal(freed.attemptsLeft,3);
  assert.equal(await held(second,VIGOR),tonics,'released: the tonic is back');
  // Another account was never affected, and the released account can fight again.
  assert.equal((await ok(third,{action:'attack',requestId:'stuck-request-other'})).receipt.ordinal,1);
  assert.equal((await ok(second,{action:'attack',requestId:'stuck-request-2'})).receipt.ordinal,1);
  clock.now=START+HOUR;
 });
 await invariants('remaining commands','EVT_STUCK',{attempts:2});

 // 7. The three sizing queries on a real server, through to a proposal measured on these saves.
 {
  await setup.unsafe('create table public.player_activity_daily(account_id uuid not null,activity_date date not null,primary key(account_id,activity_date))');
  for(const [i,id] of accounts.entries())
   await setup.unsafe("insert into public.player_activity_daily select $1::uuid,(now() at time zone 'UTC')::date-d from unnest($2::int[]) d",[id,i%3?[1,9]:[2,16,23]]);
  const activity=await setup.unsafe(ops('world-boss-sizing-activity-preview.sql'));
  assert.equal(activity.length,1);assert.equal(activity[0].sizing.weeklyEligible[0],ACCOUNTS);
  const sample=await setup.unsafe(ops('world-boss-sizing-save-sample-preview.sql'));
  assert.equal(sample.length,ACCOUNTS);
  const strength=measureWorldBossStrengthV112({bossIds:['hollowroot'],saves:readWorldBossSaveSampleV112([...sample])});
  assert.equal(strength.measuredParties,ACCOUNTS);assert.equal(strength.skippedSaves,0);
  // The event that ended last: push the stuck event into the past, then read its turnout.
  await setup.unsafe("update world_boss_v110.events set starts_at_ms=$1,ends_at_ms=$2,shop_closes_at_ms=$2 where event_id='EVT_STUCK'",[Date.now()-8*24*HOUR,Date.now()-5*24*HOUR]);
  const previous=await setup.unsafe(ops('world-boss-sizing-previous-event-preview.sql'));
  assert.equal(previous.length,1);assert.equal(previous[0].previous.eventId,'EVT_STUCK');
  assert.equal(previous[0].previous.participants,2);assert.equal(previous[0].previous.attempts,2);
  const sized=proposeWorldBossEventSizeV112({bossId:'hollowroot',activity:[...activity],strength,previous:[...previous]});
  assert.equal(sized.proposal.strengthBasis,'measured');assert.equal(sized.basis,'previous_event');assert.ok(sized.proposal.worldMaxHp>0);
  console.log('  sizing queries on a real server: '+strength.measuredParties+' parties measured, proposal '+sized.proposal.worldMaxHp.toLocaleString('en-US'));
 }

 assert.deepEqual(Object.keys(stats.thrown).filter(k=>/deadlock|40P01/i.test(k)),[],'no deadlock was reported');
 console.log(JSON.stringify({calls:stats.calls,retriedBusy:stats.busy,storageFaultsRetried:stats.thrown,slowestCallMs:stats.slowestMs}));
 console.log('world-boss-concurrency-pg: PASS');
}finally{await setup.end({timeout:5});}
