/**
 * Hidden World Boss V110: the release-candidate schema, the Postgres store
 * and the assembled runtime against a disposable embedded Postgres, with real
 * shared-engine fights of REAL saved characters (V112): the production roster
 * source and tonic port read and write `public.online_game_states`.
 *
 *   pnpm --dir backend exec tsc -p tsconfig.online.json
 *   node backend/tests/world-boss-postgres-v110.mjs
 *
 * WB_ONLINE_BUILD names another output directory of that compile (default
 * backend/dist/online).
 *
 * PGlite is ONE connection: this proves the SQL, the schema and the retry
 * path, not real multi-connection locking. Run the same flow on staging
 * before release.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url);
const built=join(resolve(process.env.WB_ONLINE_BUILD||fileURLToPath(new URL('../dist/online',import.meta.url))),'backend');
const load=name=>require(join(built,name));
const {createWorldBossRuntimeV110}=load('src/server/combat/v2/world-boss-runtime-v110.js');
const {worldBossRosterBenchmarkV108}=load('src/server/combat/v2/world-boss-balance-v108.js');
const {playWorldBossAttemptV112}=load('src/server/combat/v2/world-boss-fight-v112.js');
const {createWorldBossLiveRosterSourceV112,loadWorldBossSaveV112,spendWorldBossTonicPortV112,worldBossCharacterIdsV112,worldBossPartyIdsV112,
 worldBossPartyFromStateV112,worldBossPreparationV112}=load('online/world-boss-live-v112.js');
const {wbAccountState}=load('online/tests/world-boss-fixtures-v112.js');
const read=name=>readFileSync(new URL('../supabase/'+name,import.meta.url),'utf8');
const migration=read('migrations/20261224170100_world_boss_runtime_v110.sql'),rollback=read('release-candidates/world_boss_runtime_v110.rollback.sql');

const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',NOBODY='99999999-9999-4999-8999-999999999999';
const HOUR=3_600_000,START=1_800_000_000_000,END=START+72*HOUR,E='EVT_HOLLOW_1';
const VIGOR='GREATER_VIGOR_TONIC',WARD='GREATER_WARD_TONIC';
const FIVE_ROLES=['tank','damage','support','damage','support'];
// Forty full-party attempts' worth of world HP: nothing fought here leaves the Armored phase.
const WORLD_HP=40*worldBossRosterBenchmarkV108('hollowroot','armored',FIVE_ROLES);
const state={now:START+HOUR,seeds:0};
/** The server seed handed out last (the one the attempt just reserved was given). */
const lastSeed=()=>'QA_SERVER_SEED_'+String(state.seeds).padStart(4,'0');
// The production driver double-encodes a JSON parameter cast straight to jsonb (see the note in the store). This
// database would not notice, so the source is checked: every JSON parameter goes through ::text.
for(const file of ['../src/server/combat/v2/world-boss-store-pg-v110.ts','../online/world-boss-live-v112.ts','../online/world-boss-runtime-live-v112.ts']){
 const bare=readFileSync(new URL(file,import.meta.url),'utf8').match(/\$\d+::jsonb/g);
 assert.equal(bare,null,file+' passes a JSON parameter as $n::jsonb; write $n::text::jsonb');
}
const db=await PGlite.create();
const one=async(sql,params=[])=>(await db.query(sql,params)).rows[0];
const count=async table=>Number((await one('select count(*)::int as n from world_boss_v110.'+table)).n);

// One connection: transactions queue; statements outside one run on the same session.
let chain=Promise.resolve(),intercept=null,transactions=0;
const pg={
 query:async(sql,params)=>{if(intercept)await intercept(sql);return {rows:(await db.query(sql,params)).rows};},
 transaction(work){
  const run=async()=>{
   transactions++;
   await db.query('begin');
   try{const out=await work(pg);await db.query('commit');return out;}
   catch(error){await db.query('rollback');throw error;}
  };
  const next=chain.then(run,run);
  chain=next.catch(()=>undefined);
  return next;
 },
};
const saveOf=async accountId=>{
 const row=await one('select revision::int as revision,state from public.online_game_states where account_id=$1',[accountId]);
 return {revision:row.revision,state:typeof row.state==='string'?JSON.parse(row.state):row.state};
};
/** The player (or another game command) changes the save: a new revision, as the game writes it. */
const editSave=async(accountId,edit)=>{
 const {state:save}=await saveOf(accountId);
 edit(save);
 await db.query('update public.online_game_states set state=$2::jsonb,revision=revision+1 where account_id=$1',[accountId,JSON.stringify(save)]);
};
const everyStack=save=>[save.inventory.stacks,...(save.otherCharacters??[]).map(entry=>entry.inventory.stacks),save.bank.stacks];
const held=async(accountId,itemId)=>everyStack((await saveOf(accountId)).state).flat().reduce((n,s)=>n+(s.itemId===itemId?s.quantity:0),0);
const everyCharacter=save=>[save.character,...(save.otherCharacters??[]).map(entry=>entry.character)];

try{
 await db.exec('create role anon;create role authenticated;create role service_role;'+
  'create table public.characters(id uuid primary key,account_id uuid not null,gold bigint not null default 0,updated_at timestamptz not null default now());'+
  'create table public.expedition_runs(id uuid primary key,status text not null default \'active\');create table public.expedition_run_members(run_id uuid not null,character_id uuid not null,account_id uuid not null,echo_profile_version bigint,member_kind text,primary key(run_id,character_id));create table public.coop_account_reservations(account_id uuid primary key,run_id uuid,reservation_kind text not null);create table public.scouting_assignments_v1(account_id uuid not null,assignment_id text not null,companion_ids text[] not null,status text not null,primary key(account_id,assignment_id));create table public.online_game_states(account_id uuid primary key,character_id uuid,revision bigint not null,state jsonb not null,'+
  'updated_at timestamptz not null default now());');
 // Account A owns five characters (the largest party), two of them with a companion; two Vigor tonics lie in its bank.
 // Account B owns two characters and no tonic.
 const saveA=wbAccountState('hollowroot',[{classId:'IRONWARDEN',companionId:'UNIT_001'},{classId:'WAYFINDER',companionId:'UNIT_002'},
  {classId:'STONECALLER'},{classId:'RAVAGER'},{classId:'DAWNKEEPER'}]);
 saveA.bank.stacks.push({itemId:VIGOR,quantity:2});
 const saveB=wbAccountState('hollowroot',[{classId:'HEXWEAVER'},{classId:'DAWNKEEPER'}]);
 for(const [accountId,save] of [[A,saveA],[B,saveB]]){
  const ids=worldBossCharacterIdsV112(save);
  for(const id of ids)await db.query('insert into public.characters values($1,$2)',[id,accountId]);
  await db.query('insert into public.online_game_states(account_id,character_id,revision,state) values($1,$2,3,$3::jsonb)',[accountId,ids[0],JSON.stringify(save)]);
 }
 const idsA=worldBossCharacterIdsV112(saveA),idsB=worldBossCharacterIdsV112(saveB);
 const namesA=everyCharacter(saveA).map(c=>c.name);
 assert.equal(idsA.length,5);assert.equal(idsB.length,2);
 // Three characters fight for now: the active one and the next two; the account's other two sit out.
 const partyA=worldBossPartyIdsV112(saveA),partyNamesA=namesA.slice(0,3);
 assert.deepEqual(partyA,idsA.slice(0,3));

 // 1. The release candidate applies cleanly, can be undone, and applies again.
 await db.exec(migration);
 await db.exec(rollback);
 assert.equal((await one("select count(*)::int as n from pg_namespace where nspname='world_boss_v110'")).n,0);
 await db.exec(migration);
 // No client role can reach it, and every table has row-level security with no policy.
 for(const role of ['anon','authenticated']){
  assert.equal((await one("select has_schema_privilege($1,'world_boss_v110','usage') as ok",[role])).ok,false);
  for(const table of ['events','accounts','wallets','rankings','replays','rosters','grants'])
   assert.equal((await one('select has_table_privilege($1,$2,\'select\') as ok',[role,'world_boss_v110.'+table])).ok,false);
 }
 assert.equal((await one("select count(*)::int as n from pg_class c join pg_namespace n on n.oid=c.relnamespace "+
  "where n.nspname='world_boss_v110' and c.relkind='r' and c.relrowsecurity")).n,7);
 assert.equal((await one("select count(*)::int as n from pg_class c join pg_namespace n on n.oid=c.relnamespace "+
  "where n.nspname='world_boss_v110' and c.relkind='r' and not c.relrowsecurity")).n,0);
 assert.equal((await one("select count(*)::int as n from pg_policies where schemaname='world_boss_v110'")).n,0);

 const config={enabled:true,pg,chestSecret:new Uint8Array(32).fill(7),
  nowMs:()=>state.now,seed:()=>'QA_SERVER_SEED_'+String(++state.seeds).padStart(4,'0'),
  // The production roster source and tonic port, on the account save.
  roster:parties=>createWorldBossLiveRosterSourceV112({sql:pg,parties}),
  characterIds:async accountId=>worldBossPartyIdsV112((await loadWorldBossSaveV112(pg,accountId)).state),
  preparation:async accountId=>worldBossPreparationV112(accountId,await loadWorldBossSaveV112(pg,accountId)),
  spendTonic:spendWorldBossTonicPortV112,
  displayName:async accountId=>accountId===A?'Aldric':'Vex',
  // QA stand-in for the save's War Supplies: every bundle raises the track one tier (to at most II).
  supplies:async({sql,eventId,track})=>{
   const r=await sql.query('update world_boss_v110.events set camp_levels=jsonb_set(camp_levels,array[$2::text],'+
    'to_jsonb(least(2,(camp_levels->>$2)::int+1))) where event_id=$1 returning camp_levels',[eventId,track]);
   return r.rows[0].camp_levels;
  }};
 assert.throws(()=>createWorldBossRuntimeV110({...config,enabled:false}),/world_boss_v110_disabled/);
 // Without a roster source, or without the account's character list, there is no runtime at all.
 assert.throws(()=>createWorldBossRuntimeV110({...config,roster:undefined}),/world_boss_v110_roster_required/);
 assert.throws(()=>createWorldBossRuntimeV110({...config,characterIds:undefined}),/world_boss_v110_roster_required/);
 const runtime=createWorldBossRuntimeV110(config);
 const call=(accountId,body)=>runtime.handle({accountId},body);
 const ok=async(accountId,body)=>{const r=await call(accountId,body);assert.equal(r.ok,true,JSON.stringify(r));return r.data;};
 const refused=async(accountId,body,code)=>assert.deepEqual(await call(accountId,body),{ok:false,code});

 // 2. No event yet; then an event with a full pool. The screen now opens between events as well, so the overview is an
 // answer (nothing running, what is left over) and no longer a refusal; every other action is still refused.
 assert.deepEqual(await ok(A,{action:'overview'}),{eventId:null,walletBalance:0,earlier:[],waitingRewards:0,deliveredRewards:0});
 await refused(A,{action:'attack',requestId:'request-a-none'},'world_boss_v110_no_event');
 await runtime.store.addEvent({eventId:E,bossId:'hollowroot',startsAtMs:START,endsAtMs:END,worldMaxHp:WORLD_HP,shopClosesAtMs:START+14*24*HOUR});
 // Event setup is guarded: no second event inside another one's window (start to shop close), a season is each boss once.
 {
  const DAYS=24*HOUR,SHOP=START+14*DAYS,add=input=>runtime.store.addEvent({worldMaxHp:WORLD_HP,...input});
  const rejects=(input,code)=>assert.rejects(()=>add(input),error=>error.message==='world_boss_v110_'+code,code);
  await rejects({eventId:'EVT_OVER_1',bossId:'sunscar',startsAtMs:START+DAYS,endsAtMs:START+2*DAYS,shopClosesAtMs:START+3*DAYS},'event_overlaps');
  await rejects({eventId:'EVT_OVER_2',bossId:'sunscar',startsAtMs:SHOP-1,endsAtMs:SHOP+DAYS,shopClosesAtMs:SHOP+2*DAYS},'event_overlaps');
  await rejects({eventId:'EVT_OVER_3',bossId:'sunscar',startsAtMs:START-DAYS,endsAtMs:START+1,shopClosesAtMs:START+1},'event_overlaps');
  await rejects({eventId:'EVT_OVER_4',bossId:'sunscar',startsAtMs:START-DAYS,endsAtMs:SHOP+DAYS,shopClosesAtMs:SHOP+DAYS},'event_overlaps');
  // Back to back is fine: one window ends where the next begins. Four bosses of one season are not.
  const season=(n,bossId,seasonId='QA_SEASON')=>({eventId:'EVT_QA_SEASON_'+n,bossId,startsAtMs:SHOP+n*DAYS,endsAtMs:SHOP+n*DAYS+HOUR,shopClosesAtMs:SHOP+(n+1)*DAYS,seasonId});
  await add(season(0,'sunscar'));
  await rejects(season(1,'sunscar'),'season_boss_repeated');
  await add(season(1,'frostmarch'));await add(season(2,'hollowroot'));
  await rejects(season(3,'sunscar'),'season_full');
  await add(season(3,'sunscar','QA_SEASON_2'));
  assert.equal(await count('events'),5);
  await db.query("delete from world_boss_v110.events where event_id like 'EVT_QA_SEASON_%'");
 }
 let view=await ok(A,{action:'overview'});
 assert.equal(view.eventId,E);assert.equal(view.attemptsLeft,3);assert.equal(view.remainingBps,10_000);assert.equal(view.pendingRequestId,null);
 // What the screen shows before an attempt: the whole party with its companions, and the tonics the account holds.
 assert.deepEqual(view.preparation.party.map(p=>[p.characterId,p.name,p.role,p.level,p.companionId]),
  partyA.map((id,i)=>[id,namesA[i],FIVE_ROLES[i],25,[`UNIT_001`,`UNIT_002`,null][i]]));
 assert.deepEqual(view.preparation.tonics.map(t=>[t.itemId,t.quantity]),[[VIGOR,2]]);

 // 3. A character the ownership table gives to another account is refused, and leaves nothing behind.
 await db.query('update public.characters set account_id=$2 where id=$1',[idsA[2],B]);
 await refused(A,{action:'attack',requestId:'req-a-foreign'},'world_boss_v112_character_not_owned');
 await db.query('update public.characters set account_id=$2 where id=$1',[idsA[2],A]);
 assert.equal((await ok(A,{action:'overview'})).pendingRequestId,null);
 assert.equal(await count('rosters'),0);
 // A tonic the account does not hold: refused, no attempt consumed, nothing reserved, the save untouched.
 const revisionBefore=(await saveOf(A)).revision;
 await refused(A,{action:'attack',requestId:'req-a-notonic',tonicItemId:WARD},'world_boss_v112_tonic_not_carried');
 await refused(A,{action:'attack',requestId:'req-a-notonic',tonicItemId:'HEALING_POTION'},'world_boss_v110_invalid_tonic');
 await refused(B,{action:'attack',requestId:'req-b-notonic',tonicItemId:VIGOR},'world_boss_v112_tonic_not_carried');
 // A runtime that cannot take tonics from the save refuses the attempt instead of giving the tonic away for free.
 const noTonicPort=createWorldBossRuntimeV110({...config,spendTonic:undefined});
 assert.deepEqual(await noTonicPort.handle({accountId:A},{action:'attack',requestId:'req-a-noport1',tonicItemId:VIGOR}),{ok:false,code:'world_boss_v110_tonic_unavailable'});
 view=await ok(A,{action:'overview'});
 assert.equal(view.attemptsLeft,3);assert.equal(view.pendingRequestId,null);assert.equal((await ok(B,{action:'overview'})).attemptsLeft,3);
 // The party is frozen before the attempt is reserved, so the refused tonic attempt left its snapshot behind.
 // It holds no attempt and costs nothing; the same party with the same tonic reuses it.
 assert.equal(await count('rosters'),1);assert.equal(await count('replays'),0);
 assert.equal((await saveOf(A)).revision,revisionBefore);assert.equal(await held(A,VIGOR),2);

 // 4. A full attack. The party is every character of the account; a party named by the client is ignored.
 //    Every Impact roll hits, so a Damage Chest exists.
 runtime.ports.chestRoll=()=>0;
 const first=await ok(A,{action:'attack',requestId:'req-a-0001',characterIds:[idsB[0]]});
 const firstSeed=lastSeed();
 assert.equal(first.repeated,false);
 assert.ok(first.receipt.impact>=.5&&first.receipt.impact<=1.4,'three on-band characters land near their benchmark: '+first.receipt.impact);
 let event=await one('select remaining_hp::int as hp,revision::int as revision from world_boss_v110.events where event_id=$1',[E]);
 assert.equal(event.hp,WORLD_HP-first.receipt.worldHpDamage);assert.equal(event.revision,2);
 assert.equal(await count('rankings'),1);assert.equal(await count('replays'),1);assert.equal(await count('rosters'),2);
 const replay=await ok(A,{action:'replay',ordinal:1});
 assert.deepEqual(replay.party.map(p=>p.name),partyNamesA,'the saved characters\' own names, the three that fight');
 assert.deepEqual(replay.party.map(p=>p.companionId),['UNIT_001','UNIT_002',null]);
 assert.equal(replay.tonicItemId,null);assert.equal(await held(A,VIGOR),2,'an attempt without a tonic takes none');
 // The stored fight is exactly the fight of the save's characters under the reserved seed.
 const fightersA=worldBossPartyFromStateV112(A,(await saveOf(A)).state,3,partyA);
 const expectedFirst=playWorldBossAttemptV112({bossId:'hollowroot',phase:'armored',fighters:fightersA,seed:firstSeed,eventId:E,
  camp:{fortifications:0,fieldProvisions:0,siegecraft:0}});
 assert.equal(first.receipt.creditedDamage,Math.floor(expectedFirst.result.matchedSubsetMaximum));
 assert.deepEqual(replay,JSON.parse(JSON.stringify(expectedFirst.replay)));
 assert.equal(await ok(B,{action:'replay',ordinal:1}),null,'another account cannot read it');
 // The same request again changes nothing.
 const again=await ok(A,{action:'attack',requestId:'req-a-0001'});
 assert.equal(again.repeated,true);assert.deepEqual(again.receipt,first.receipt);
 assert.equal((await one('select revision::int as revision from world_boss_v110.events where event_id=$1',[E])).revision,2);
 // A repeat that names a tonic is still the same request: answered from the record, nothing spent.
 const named=await ok(A,{action:'attack',requestId:'req-a-0001',tonicItemId:VIGOR});
 assert.equal(named.repeated,true);assert.deepEqual(named.receipt,first.receipt);
 assert.equal(await held(A,VIGOR),2);

 // 5. A worker dies after reserving an attempt with a tonic. The attempt is not spent and the tonic is paid once;
 //    the player changes gear; the SAME fight is fought on retry, and no second tonic is taken.
 const fight=runtime.ports.fight;
 runtime.ports.fight=async()=>{throw Error('qa_worker_crashed');};
 await assert.rejects(()=>call(A,{action:'attack',requestId:'req-a-0002',tonicItemId:VIGOR}),/qa_worker_crashed/);
 const pendingSeed=lastSeed();
 view=await ok(A,{action:'overview'});
 assert.equal(view.pendingRequestId,'req-a-0002');assert.equal(view.attemptsLeft,2);
 assert.equal(await held(A,VIGOR),1,'paid when the attempt was reserved');
 assert.equal((await saveOf(A)).revision,revisionBefore+1,'the save moved exactly once');
 assert.deepEqual(view.preparation.tonics.map(t=>[t.itemId,t.quantity]),[[VIGOR,1]]);
 assert.equal(await count('rosters'),2,'the party with the tonic is frozen as its own snapshot');
 await refused(A,{action:'attack',requestId:'req-a-0003'},'world_boss_v109_attempt_in_progress');
 // A second crash on the retry costs nothing more. The retry names no tonic: the pending attempt keeps the one it was reserved with.
 await assert.rejects(()=>call(A,{action:'attack',requestId:'req-a-0002'}),/qa_worker_crashed/);
 assert.equal(await held(A,VIGOR),1);
 runtime.ports.fight=fight;
 // Cleanup of old parties. During the event, and for a day after it, nothing is deleted. After that every frozen
 // party goes except the one a reserved attempt still needs, so that attempt can still be finished below.
 assert.equal(await runtime.store.pruneRosters(END),0);assert.equal(await runtime.store.pruneRosters(END+24*HOUR),0);
 assert.equal(await runtime.store.pruneRosters(END+25*HOUR),1,'the settled attempt\'s party is deleted');
 assert.equal(await count('rosters'),1,'the reserved attempt keeps its party');
 assert.equal(await runtime.store.pruneRosters(END+25*HOUR),0,'nothing left to delete');
 assert.equal(await count('replays'),1,'replays are not touched');
 // Both damage dealers take their gear off, and the last Vigor tonic leaves the account.
 const gearBefore=everyCharacter((await saveOf(A)).state).map(c=>c.equipment);
 await editSave(A,save=>{
  everyCharacter(save).forEach((c,i)=>{if(FIVE_ROLES[i]==='damage')c.equipment={};});
  save.bank.stacks=save.bank.stacks.filter(s=>s.itemId!==VIGOR);
 });
 const resumed=await ok(A,{action:'attack',requestId:'req-a-0002',tonicItemId:VIGOR});
 assert.equal(resumed.repeated,false);assert.equal(lastSeed(),pendingSeed,'a resumed attempt keeps its seed');
 assert.equal(await count('rosters'),1,'the retry fought the roster frozen before the gear change');
 const expectedResumed=playWorldBossAttemptV112({bossId:'hollowroot',phase:'armored',fighters:fightersA,tonicItemId:VIGOR,seed:pendingSeed,eventId:E,
  camp:{fortifications:0,fieldProvisions:0,siegecraft:0}});
 assert.equal(resumed.receipt.creditedDamage,Math.floor(expectedResumed.result.matchedSubsetMaximum),'the frozen characters, under the tonic that was paid for');
 assert.equal((await ok(A,{action:'replay',ordinal:2})).tonicItemId,VIGOR);
 assert.equal((await ok(A,{action:'attack',requestId:'req-a-0002',tonicItemId:VIGOR})).repeated,true);
 assert.equal(await held(A,VIGOR),0,'the retry took no tonic of its own (the player removed the last one)');
 // The party as it is now, frozen fresh, deals clearly less than the frozen geared one did.
 const weak=await ok(A,{action:'attack',requestId:'req-a-0003'});
 assert.equal(await count('rosters'),2);
 assert.ok(weak.receipt.creditedDamage>0&&weak.receipt.creditedDamage<resumed.receipt.creditedDamage*.8,weak.receipt.creditedDamage+' < '+resumed.receipt.creditedDamage);
 await editSave(A,save=>{everyCharacter(save).forEach((c,i)=>{c.equipment=gearBefore[i];});save.bank.stacks.push({itemId:VIGOR,quantity:1});});
 // No attempt left: refused before a tonic is taken.
 await refused(A,{action:'attack',requestId:'req-a-0004',tonicItemId:VIGOR},'world_boss_v109_no_attempts_left');
 assert.equal(await held(A,VIGOR),1);

 // 6. The world moves between this command's read and its write: the write is refused and the command is repeated.
 // With real connections the settle holds the event row, so this cannot happen; the revision check stays as the backstop.
 // (On this single connection the injected change is part of the refused transaction and is rolled back with it;
 // with real connections it would be another attempt's committed damage.)
 const transactionsBefore=transactions;
 event=await one('select remaining_hp::int as hp,revision::int as revision from world_boss_v110.events where event_id=$1',[E]);
 let injected=0;
 intercept=async sql=>{
  if(injected===0&&sql.startsWith('update world_boss_v110.events set remaining_hp')){
   injected++;
   await db.query('update world_boss_v110.events set remaining_hp=remaining_hp-1000,revision=revision+1 where event_id=$1',[E]);
  }
 };
 const raced=await ok(B,{action:'attack',requestId:'req-b-0001'});
 intercept=null;
 assert.equal(injected,1);
 const after=await one('select remaining_hp::int as hp,revision::int as revision from world_boss_v110.events where event_id=$1',[E]);
 assert.equal(transactions-transactionsBefore,5,'reserve in two passes (the party is frozen between them), a refused settle, the repeated settle, and the refreshed screen that now travels with the reply');
 assert.equal(after.hp,event.hp-raced.receipt.worldHpDamage,'the damage is counted exactly once');
 assert.equal(after.revision,event.revision+1);
 assert.equal(raced.receipt.worldHpBefore,event.hp);
 assert.equal((await one('select jsonb_array_length(doc->\'attacks\') as n from world_boss_v110.accounts where account_id=$1',[B])).n,1);
 assert.equal((await ok(B,{action:'replay',ordinal:1})).party.length,2);

 // 7. Rankings.
 const board=await ok(B,{action:'rankings',board:'damage'});
 assert.deepEqual(board.top.map(r=>r.displayName),['Aldric','Vex']);
 assert.equal(board.top[0].attempts,3);assert.equal(board.viewer.rank,2);assert.equal(board.totalRanked,2);
 assert.equal(board.top[0].creditedDamage,first.receipt.creditedDamage+resumed.receipt.creditedDamage+weak.receipt.creditedDamage);
 // The page is ranked in the database. It must be the very page the in-memory rules produce from every row:
 // ties share a rank, the earlier score wins a tie, the viewer's neighbours come along when they are off the page.
 {
  const {worldBossBoardViewV108}=load('src/server/combat/v2/world-boss-rankings-v108.js');
  const DAYS=24*HOUR,far=START+400*DAYS,uid=n=>'aaaaaaaa-aaaa-4aaa-8aaa-'+n.toString(16).padStart(12,'0');
  for(const [eventId,bossId,n] of [['EVT_BOARD_1','hollowroot',0],['EVT_BOARD_2','sunscar',1]])
   await runtime.store.addEvent({eventId,bossId,startsAtMs:far+n*DAYS,endsAtMs:far+n*DAYS+HOUR,shopClosesAtMs:far+(n+1)*DAYS,worldMaxHp:WORLD_HP,seasonId:'BOARD_SEASON'});
  const put=(eventId,n,damage,reached)=>db.query('insert into world_boss_v110.rankings(event_id,account_id,display_name,attempts,credited_damage,impact,'+
   'best_attempt_damage,reached_at_ms,party) values($1,$2::uuid,$3,2,$4,1.25,$4,$5,$6::jsonb)',
   [eventId,uid(n),'Player '+n,damage,reached,JSON.stringify(n%3?[{classId:'RAVAGER',level:20+n%30}]:[])]);
  // 137 accounts in the first event with many equal scores, 60 of them also in the second.
  for(let n=1;n<=137;n++)await put('EVT_BOARD_1',n,1_000_000-Math.floor(n/4)*5_000,far+(n*7919)%1000);
  for(let n=90;n<=149;n++)await put('EVT_BOARD_2',n,300_000+(n%5)*40_000,far+DAYS+(n*104729)%1000);
  let compared=0;
  for(const [eventId,board,all] of [['EVT_BOARD_1','damage',()=>runtime.store.rankings('EVT_BOARD_1')],
   ['EVT_BOARD_2','damage',()=>runtime.store.rankings('EVT_BOARD_2')],['EVT_BOARD_2','season',()=>runtime.store.seasonRankings('EVT_BOARD_2')]]){
   const rows=await all();
   for(const pageSize of [1,3,50,200])for(const viewer of [uid(1),uid(3),uid(4),uid(52),uid(53),uid(95),uid(137),uid(149),uid(9999),B]){
    const expected=worldBossBoardViewV108(rows,board,viewer,pageSize);
    assert.deepEqual(await runtime.store.boardPage({eventId,board,viewerAccountId:viewer,pageSize}),expected,[eventId,board,pageSize,viewer].join(' '));
    compared++;
   }
  }
  assert.equal(compared,120);
  const season=await runtime.store.boardPage({eventId:'EVT_BOARD_2',board:'season',viewerAccountId:uid(95),pageSize:3});
  assert.equal(season.totalRanked,149);assert.equal(season.viewer.attempts,4);assert.equal(season.aroundViewer.length,5);
  // An event nobody has attacked yet, and a page size out of range.
  assert.deepEqual(await runtime.store.boardPage({eventId:'EVT_NOBODY',board:'damage',viewerAccountId:A,pageSize:50}),
   {board:'damage',totalRanked:0,top:[],viewer:null,aroundViewer:[],viewerTopPercent:null});
  await assert.rejects(()=>runtime.store.boardPage({eventId:E,board:'damage',viewerAccountId:A,pageSize:201}),/invalid_page/);
  assert.deepEqual(await call(A,{action:'rankings',board:'damage',limit:0}),{ok:false,code:'world_boss_v109_invalid_page'});
  await db.query("delete from world_boss_v110.events where event_id like 'EVT_BOARD_%'");
 }

 // 8. Chests: opened once, one queued reward, same loot on repeat.
 view=await ok(A,{action:'overview'});
 const chest=view.chests.find(c=>!c.opened);
 assert.ok(chest,'account A earned a chest');
 const opened=await ok(A,{action:'open_chest',sourceKey:chest.sourceKey});
 assert.equal(opened.repeated,false);assert.ok(opened.receipt.resources.length>0);
 assert.equal(opened.delivered,false,'no delivery port: the reward waits in the outbox');
 const reopened=await ok(A,{action:'open_chest',sourceKey:chest.sourceKey});
 assert.equal(reopened.repeated,true);assert.deepEqual(reopened.receipt,opened.receipt);
 assert.equal(await count('grants'),1);
 await refused(B,{action:'open_chest',sourceKey:chest.sourceKey},'world_boss_v109_unknown_chest');

 // 9. Shop: the wallet was credited by the attempts; buy the cheapest affordable item once.
 view=await ok(A,{action:'overview'});
 assert.ok(view.walletBalance>0);
 assert.equal(Number((await one('select balance::int as balance from world_boss_v110.wallets where account_id=$1',[A])).balance),view.walletBalance);
 const offer=[...view.shop.utility,...view.shop.featured].filter(o=>o.state==='available').sort((x,y)=>x.item.price-y.item.price)[0];
 assert.ok(offer,'something is affordable with '+view.walletBalance+' Sigils');
 const purchase={action:'buy',requestId:'req-a-buy-1',itemId:offer.item.itemId,optionId:offer.item.options?.[0]?.optionId??offer.item.options?.[0]?.id??null};
 const bought=await ok(A,purchase);
 assert.equal(bought.repeated,false);assert.equal(bought.balance,view.walletBalance-offer.item.price);
 const rebought=await ok(A,purchase);
 assert.equal(rebought.repeated,true);assert.equal(rebought.balance,bought.balance);
 assert.equal(await count('grants'),2);

 // 10. The reward outbox hands each queued reward over exactly once.
 const pending=await runtime.store.pendingGrants(10);
 assert.deepEqual(pending.map(g=>g.grant.kind).sort(),['chest','shop']);
 assert.ok(pending.every(g=>g.accountId===A&&g.eventId===E));
 // Delivery into the save: a delivery that fails leaves the reward waiting, with whatever it wrote undone,
 // and is stepped over so the reward behind it is still tried.
 const handed=[],tried=[];
 const quiet=console.error;console.error=()=>{};
 assert.equal(await runtime.store.deliverGrants(A,async({sql,accountId,key})=>{
  tried.push(key);
  await sql.query('update public.online_game_states set revision=revision+100 where account_id=$1::uuid',[accountId]);
  throw Error('qa_delivery_failed');
 }),0);
 assert.deepEqual([...tried].sort(),pending.map(g=>g.key).sort(),'each waiting reward was tried once');
 // One reward that keeps failing does not hold back the other.
 const stuck=pending[0].key;
 assert.equal(await runtime.store.deliverGrants(A,async({key})=>{if(key===stuck)throw Error('qa_delivery_failed');}),1);
 console.error=quiet;
 await db.query('update world_boss_v110.grants set delivered_at=null where account_id=$1::uuid',[A]);
 assert.equal((await runtime.store.pendingGrants(10)).length,2);
 assert.equal((await saveOf(A)).revision<100,true,'the failed delivery wrote nothing');
 const record=async({accountId,eventId,key,grant})=>{handed.push({accountId,eventId,key,kind:grant.kind});};
 assert.equal(await runtime.store.deliverGrants(B,record),0,'another account has nothing waiting');
 assert.equal(await runtime.store.deliverGrants(A,record,1),1,'at most `limit` per call');
 assert.equal((await runtime.store.pendingGrants(10)).length,1);
 assert.equal(await runtime.store.deliverGrants(A,record),1);
 assert.equal(await runtime.store.deliverGrants(A,record),0,'nothing is delivered twice');
 assert.deepEqual(handed.map(h=>h.key).sort(),pending.map(g=>g.key).sort());
 assert.ok(handed.every(h=>h.accountId===A&&h.eventId===E));
 assert.equal(await runtime.store.markGrantDelivered(pending[0].key),false);
 assert.equal((await runtime.store.pendingGrants(10)).length,0);
 // With a delivery port the runtime hands a reward over right after the command that earned it.
 const delivering=createWorldBossRuntimeV110({...config,deliver:record});
 const second=(await ok(A,{action:'overview'})).chests.find(c=>!c.opened);
 assert.ok(second,'account A has a second chest');
 const openedSecond=(await delivering.handle({accountId:A},{action:'open_chest',sourceKey:second.sourceKey})).data;
 assert.equal(openedSecond.delivered,true);assert.equal(handed.length,3);assert.equal(handed[2].key,'chest:'+second.sourceKey);
 assert.equal((await delivering.handle({accountId:A},{action:'open_chest',sourceKey:second.sourceKey})).data.repeated,true);
 assert.equal(handed.length,3);assert.equal((await runtime.store.pendingGrants(10)).length,0);

 // 11. War Camp donation: consumed through the supplies port; without one it is refused and nothing changes.
 const gave=await ok(B,{action:'donate',requestId:'req-b-give-1',track:'fortifications'});
 assert.equal(gave.campLevels.fortifications,1);assert.equal(gave.donations,1);
 assert.equal((await ok(B,{action:'donate',requestId:'req-b-give-1',track:'fortifications'})).repeated,true);
 const noSupplies=createWorldBossRuntimeV110({...config,supplies:undefined});
 assert.deepEqual(await noSupplies.handle({accountId:B},{action:'donate',requestId:'req-b-give-2',track:'siegecraft'}),
  {ok:false,code:'world_boss_v110_supplies_unavailable'});
 assert.equal((await ok(B,{action:'overview'})).campLevels.siegecraft,0);

 // 12. An account without a save cannot attack, but the event still answers.
 await refused(NOBODY,{action:'attack',requestId:'req-n-0001'},'world_boss_v112_account_save_missing');
 assert.equal((await createWorldBossRuntimeV110({...config,preparation:undefined}).handle({accountId:NOBODY},{action:'overview'})).ok,true);
 assert.equal(Number((await one('select count(*)::int as n from world_boss_v110.accounts where account_id=$1 and doc is not null',[NOBODY])).n),0);

 // 13. Two accounts at once (queued on this single connection): both land on the shared pool.
 //     Account A fights with its last Vigor tonic, account B without one.
 const before=await one('select remaining_hp::int as hp from world_boss_v110.events where event_id=$1',[E]);
 await db.query("update world_boss_v110.accounts set doc=null where account_id=$1",[A]); // fresh attempts for A in this QA world
 const [pa,pb]=await Promise.all([call(A,{action:'attack',requestId:'req-a-par-1',tonicItemId:VIGOR}),
  call(B,{action:'attack',requestId:'req-b-par-1'})]);
 assert.equal(pa.ok&&pb.ok,true,JSON.stringify([pa,pb]));
 const end=await one('select remaining_hp::int as hp from world_boss_v110.events where event_id=$1',[E]);
 assert.equal(end.hp,before.hp-pa.data.receipt.worldHpDamage-pb.data.receipt.worldHpDamage);
 assert.equal(await held(A,VIGOR),0);
 assert.ok(end.hp>WORLD_HP*.7,'this scenario stays in the Armored phase');

 // 14. Bad input never reaches the store.
 await refused('not-a-uuid',{action:'overview'},'world_boss_v110_invalid_scope');
 await refused(A,{action:'nonsense'},'world_boss_v110_unknown_action');
 await refused(A,{action:'attack',requestId:'short'},'world_boss_v109_invalid_request');
 console.log('world-boss-postgres-v110: PASS',{first:first.receipt.creditedDamage,resumed:resumed.receipt.creditedDamage,
  weak:weak.receipt.creditedDamage,raced:raced.receipt.creditedDamage,remainingHp:end.hp});
}finally{await db.close();}
