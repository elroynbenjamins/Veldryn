/**
 * Hidden World Boss V110: the release-candidate schema, the Postgres store
 * and the assembled runtime against a disposable embedded Postgres, with real
 * Combat 2.0 fights of saved characters wearing the synthetic fixture's gear.
 *
 *   pnpm --dir backend exec tsc -p tsconfig.world-boss-shared.json
 *   node backend/tests/world-boss-postgres-v110.mjs
 *
 * PGlite is ONE connection: this proves the SQL, the schema and the retry
 * path, not real multi-connection locking. Run the same flow on staging
 * before release.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url);
const built='../.world-boss-shared-build/server/combat/v2/';
const {createWorldBossRuntimeV110}=require(built+'world-boss-runtime-v110.js');
const {qaWorldBossPolicyV110,qaWorldBossLoadoutV110}=require(built+'__tests__/world-boss-roster-qa-v110.js');
const read=name=>readFileSync(new URL('../supabase/release-candidates/'+name,import.meta.url),'utf8');
const migration=read('world_boss_runtime_v110.sql'),rollback=read('world_boss_runtime_v110.rollback.sql');

const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const char=n=>'33333333-3333-4333-8333-'+String(n).padStart(12,'0');
const [aTank,aDps,aHeal,aRav,bDps,bHeal]=[1,2,3,4,5,6].map(char);
const HOUR=3_600_000,START=1_800_000_000_000,END=START+72*HOUR,E='EVT_HOLLOW_1';
const state={now:START+HOUR,grade:1,seeds:0};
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
const save=(accountId,rows)=>db.query('insert into public.online_game_states(account_id,character_id,revision,state) values($1,$2,3,$3::jsonb)',
 [accountId,rows[0].id,JSON.stringify({version:11,character:rows[0],otherCharacters:rows.slice(1).map(character=>({character}))})]);

try{
 await db.exec('create role anon;create role authenticated;create role service_role;'+
  'create table public.characters(id uuid primary key,account_id uuid not null,class_id text not null);'+
  'create table public.online_game_states(account_id uuid primary key,character_id uuid,revision bigint not null,state jsonb not null,'+
  'updated_at timestamptz not null default now());');
 const roster=[[aTank,A,'Ironwarden','Aldric'],[aDps,A,'Wayfinder','Sera'],[aHeal,A,'Stonecaller','Ilsa'],[aRav,A,'Ravager','Brannoc'],
  [bDps,B,'Hexweaver','Vex'],[bHeal,B,'Dawnkeeper','Mira']];
 for(const [id,account,classId] of roster)await db.query('insert into public.characters values($1,$2,$3)',[id,account,classId]);
 for(const account of [A,B])await save(account,roster.filter(r=>r[1]===account).map(([id,,classId,name])=>({id,classId,level:25,name})));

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
 assert.equal((await one("select count(*)::int as n from pg_policies where schemaname='world_boss_v110'")).n,0);

 const policy=qaWorldBossPolicyV110('hollowroot');
 const config={enabled:true,pg,policies:[policy],currentPolicyVersion:policy.version,chestSecret:new Uint8Array(32).fill(7),
  nowMs:()=>state.now,seed:()=>'QA_SERVER_SEED_'+String(++state.seeds).padStart(4,'0'),
  loadout:qaWorldBossLoadoutV110('hollowroot',()=>state.grade),
  displayName:async accountId=>accountId===A?'Aldric':'Vex',
  // QA stand-in for the save's War Supplies: every bundle raises the track one tier (to at most II).
  supplies:async({sql,eventId,track})=>{
   const r=await sql.query('update world_boss_v110.events set camp_levels=jsonb_set(camp_levels,array[$2::text],'+
    'to_jsonb(least(2,(camp_levels->>$2)::int+1))) where event_id=$1 returning camp_levels',[eventId,track]);
   return r.rows[0].camp_levels;
  }};
 assert.throws(()=>createWorldBossRuntimeV110({...config,enabled:false}),/world_boss_v110_disabled/);
 const runtime=createWorldBossRuntimeV110(config);
 const call=(accountId,body)=>runtime.handle({accountId},body);
 const ok=async(accountId,body)=>{const r=await call(accountId,body);assert.equal(r.ok,true,JSON.stringify(r));return r.data;};
 const refused=async(accountId,body,code)=>assert.deepEqual(await call(accountId,body),{ok:false,code});

 // 2. No event yet; then an event with a full pool.
 await refused(A,{action:'overview'},'world_boss_v110_no_event');
 await runtime.store.addEvent({eventId:E,bossId:'hollowroot',startsAtMs:START,endsAtMs:END,worldMaxHp:1_000_000,shopClosesAtMs:START+14*24*HOUR});
 let view=await ok(A,{action:'overview'});
 assert.equal(view.eventId,E);assert.equal(view.attemptsLeft,3);assert.equal(view.remainingBps,10_000);assert.equal(view.pendingRequestId,null);

 // 3. Somebody else's character is refused and leaves nothing behind.
 await refused(A,{action:'attack',requestId:'req-a-foreign',characterIds:[aTank,bDps]},'world_boss_v110_character_not_owned');
 assert.equal((await ok(A,{action:'overview'})).pendingRequestId,null);
 assert.equal(await count('rosters'),0);

 // 4. A full attack with three saved characters. Every Impact roll hits, so a Damage Chest exists.
 runtime.ports.chestRoll=()=>0;
 const first=await ok(A,{action:'attack',requestId:'req-a-0001',characterIds:[aTank,aDps,aHeal]});
 assert.equal(first.repeated,false);
 assert.ok(first.receipt.creditedDamage>50_000,'three geared characters: '+first.receipt.creditedDamage);
 let event=await one('select remaining_hp::int as hp,revision::int as revision from world_boss_v110.events where event_id=$1',[E]);
 assert.equal(event.hp,1_000_000-first.receipt.worldHpDamage);assert.equal(event.revision,2);
 assert.equal(await count('rankings'),1);assert.equal(await count('replays'),1);assert.equal(await count('rosters'),1);
 const replay=await ok(A,{action:'replay',ordinal:1});
 assert.deepEqual(replay.party.map(p=>p.name),['Aldric','Sera','Ilsa'],'the saved characters\' own names');
 assert.equal(await ok(B,{action:'replay',ordinal:1}),null,'another account cannot read it');
 // The same request again changes nothing.
 const again=await ok(A,{action:'attack',requestId:'req-a-0001',characterIds:[aTank,aDps,aHeal]});
 assert.equal(again.repeated,true);assert.deepEqual(again.receipt,first.receipt);
 assert.equal((await one('select revision::int as revision from world_boss_v110.events where event_id=$1',[E])).revision,2);
 await refused(A,{action:'attack',requestId:'req-a-0001',characterIds:[aRav]},'world_boss_v109_request_reused');

 // 5. A worker dies after reserving. The attempt is not spent; the player changes gear; the SAME fight is fought on retry.
 const fight=runtime.ports.fight;
 runtime.ports.fight=async()=>{throw Error('qa_worker_crashed');};
 await assert.rejects(()=>call(A,{action:'attack',requestId:'req-a-0002',characterIds:[aTank,aDps,aHeal]}),/qa_worker_crashed/);
 runtime.ports.fight=fight;
 view=await ok(A,{action:'overview'});
 assert.equal(view.pendingRequestId,'req-a-0002');assert.equal(view.attemptsLeft,2);
 await refused(A,{action:'attack',requestId:'req-a-0003',characterIds:[aRav]},'world_boss_v109_attempt_in_progress');
 state.grade=0;
 const resumed=await ok(A,{action:'attack',requestId:'req-a-0002',characterIds:[aTank,aDps,aHeal]});
 assert.equal(resumed.repeated,false);
 assert.equal(await count('rosters'),1,'the retry fought the roster frozen before the gear change (same roster as attempt 1)');
 // The weaker current gear, frozen fresh, deals clearly less than the frozen epic gear did.
 const weak=await ok(A,{action:'attack',requestId:'req-a-0003',characterIds:[aTank,aDps,aHeal]});
 assert.ok(weak.receipt.creditedDamage<resumed.receipt.creditedDamage*.95,weak.receipt.creditedDamage+' < '+resumed.receipt.creditedDamage);
 await refused(A,{action:'attack',requestId:'req-a-0004',characterIds:[aRav]},'world_boss_v109_no_attempts_left');
 state.grade=1;

 // 6. The world moves between this command's read and its write: the write is refused and the command is repeated.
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
 const raced=await ok(B,{action:'attack',requestId:'req-b-0001',characterIds:[bDps,bHeal]});
 intercept=null;
 assert.equal(injected,1);
 const after=await one('select remaining_hp::int as hp,revision::int as revision from world_boss_v110.events where event_id=$1',[E]);
 assert.equal(transactions-transactionsBefore,3,'reserve, a refused settle, and the repeated settle');
 assert.equal(after.hp,event.hp-raced.receipt.worldHpDamage,'the damage is counted exactly once');
 assert.equal(after.revision,event.revision+1);
 assert.equal(raced.receipt.worldHpBefore,event.hp);
 assert.equal((await one('select jsonb_array_length(doc->\'attacks\') as n from world_boss_v110.accounts where account_id=$1',[B])).n,1);

 // 7. Rankings.
 const board=await ok(B,{action:'rankings',board:'damage'});
 assert.deepEqual(board.top.map(r=>r.displayName),['Aldric','Vex']);
 assert.equal(board.top[0].attempts,3);assert.equal(board.viewer.rank,2);assert.equal(board.totalRanked,2);

 // 8. Chests: opened once, one queued reward, same loot on repeat.
 view=await ok(A,{action:'overview'});
 const chest=view.chests.find(c=>!c.opened);
 assert.ok(chest,'account A earned a chest');
 const opened=await ok(A,{action:'open_chest',sourceKey:chest.sourceKey});
 assert.equal(opened.repeated,false);assert.ok(opened.receipt.resources.length>0);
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
 assert.equal(await runtime.store.markGrantDelivered(pending[0].key),true);
 assert.equal(await runtime.store.markGrantDelivered(pending[0].key),false);
 assert.equal((await runtime.store.pendingGrants(10)).length,1);

 // 11. War Camp donation: consumed through the supplies port; without one it is refused and nothing changes.
 const gave=await ok(B,{action:'donate',requestId:'req-b-give-1',track:'fortifications'});
 assert.equal(gave.campLevels.fortifications,1);assert.equal(gave.donations,1);
 assert.equal((await ok(B,{action:'donate',requestId:'req-b-give-1',track:'fortifications'})).repeated,true);
 const noSupplies=createWorldBossRuntimeV110({...config,supplies:undefined});
 assert.deepEqual(await noSupplies.handle({accountId:B},{action:'donate',requestId:'req-b-give-2',track:'siegecraft'}),
  {ok:false,code:'world_boss_v110_supplies_unavailable'});
 assert.equal((await ok(B,{action:'overview'})).campLevels.siegecraft,0);

 // 12. Without an approved Combat 2.0 policy nobody can attack, but everything else still answers.
 const closed=createWorldBossRuntimeV110({...config,policies:[],currentPolicyVersion:null});
 assert.deepEqual(await closed.handle({accountId:B},{action:'attack',requestId:'req-b-0002',characterIds:[bDps]}),
  {ok:false,code:'world_boss_v110_no_combat_policy'});
 assert.equal((await closed.handle({accountId:B},{action:'overview'})).ok,true);

 // 13. Two accounts at once (queued on this single connection): both land on the shared pool.
 const before=await one('select remaining_hp::int as hp from world_boss_v110.events where event_id=$1',[E]);
 await db.query("update world_boss_v110.accounts set doc=null where account_id=$1",[A]); // fresh attempts for A in this QA world
 const [pa,pb]=await Promise.all([call(A,{action:'attack',requestId:'req-a-par-1',characterIds:[aRav]}),
  call(B,{action:'attack',requestId:'req-b-par-1',characterIds:[bDps,bHeal]})]);
 assert.equal(pa.ok&&pb.ok,true,JSON.stringify([pa,pb]));
 const end=await one('select remaining_hp::int as hp from world_boss_v110.events where event_id=$1',[E]);
 assert.equal(end.hp,before.hp-pa.data.receipt.worldHpDamage-pb.data.receipt.worldHpDamage);

 // 14. Bad input never reaches the store.
 await refused('not-a-uuid',{action:'overview'},'world_boss_v110_invalid_scope');
 await refused(A,{action:'nonsense'},'world_boss_v110_unknown_action');
 await refused(A,{action:'attack',requestId:'short',characterIds:[aRav]},'world_boss_v109_invalid_request');
 console.log('world-boss-postgres-v110: PASS',{first:first.receipt.creditedDamage,resumed:resumed.receipt.creditedDamage,
  weak:weak.receipt.creditedDamage,raced:raced.receipt.creditedDamage,remainingHp:end.hp});
}finally{await db.close();}
