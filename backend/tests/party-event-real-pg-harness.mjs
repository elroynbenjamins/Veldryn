/** Explicit local PostgreSQL only. No Supabase credentials; creates and drops only a
 * random synthetic database that this run owns. A fresh cluster is required.
 * PARTY_PG_URL=postgres://partytest@127.0.0.1:55439/postgres
 * PARTY_PG_DISPOSABLE=I_UNDERSTAND_LOCAL_SYNTHETIC_ONLY
 * PARTY_PG_DRIVER=/tmp/party-pg-bin  (directory containing node_modules/postgres)
 */
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
export async function installRealPartyLeaveFixture(db){
 // The exact persistent-party departure endpoint, including receipt and lock order.
 await db.exec(`alter table public.parties add column if not exists updated_at timestamptz default now();
 alter table public.party_members add column if not exists role text;
 alter table public.party_members add unique(party_id,character_id);
 create table public.server_action_receipts(account_id uuid,action text,idempotency_key text,response jsonb,primary key(account_id,action,idempotency_key));`);
 const social=readFileSync(new URL('../supabase/migrations/20261010000000_parties_contracts_guild_seekers_v1.sql',import.meta.url),'utf8');
 const leave=social.match(/create or replace function public\.leave_persistent_party_v16\([\s\S]*?\n\$\$;/i)?.[0];assert.ok(leave);
 const join=social.match(/create or replace function public\.join_persistent_party_v16\([\s\S]*?\n\$\$;/i)?.[0];assert.ok(join);
 await db.exec(leave+'\n'+join+'\nrevoke all on function public.leave_persistent_party_v16(uuid,text),public.join_persistent_party_v16(uuid,uuid,text,text) from public,anon; grant execute on function public.leave_persistent_party_v16(uuid,text),public.join_persistent_party_v16(uuid,uuid,text,text) to authenticated;');
}
export async function makeRealPartyPg(){
 if(!process.env.PARTY_PG_URL)return null;
 if(process.env.PARTY_PG_DISPOSABLE!=='I_UNDERSTAND_LOCAL_SYNTHETIC_ONLY')throw Error('Explicit disposable PostgreSQL consent required');
 const url=new URL(process.env.PARTY_PG_URL);
 if(url.protocol!=='postgres:'||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||!url.port||url.pathname!=='/postgres'||url.search||url.hash)throw Error('PARTY_PG_URL must point to a dedicated local disposable server on explicit port');
 const driver=createRequire(pathToFileURL(join(resolve(process.env.PARTY_PG_DRIVER||'.'),'package.json')));
 const postgres=(await import(pathToFileURL(driver.resolve('postgres')).href)).default;
 const name='party_event_test_'+randomBytes(8).toString('hex');
 const bigint={to:20,from:[20],serialize:x=>String(x),parse:x=>Number(x)};
 const opts={max:12,onnotice:()=>{},types:{bigint},connect_timeout:5,idle_timeout:15};
 const admin=postgres(url.href,{...opts,max:1});
 let created=false,sql,setup;
 const value=async(tx,q,p=[])=>Object.values((await tx.unsafe(q,p))[0]??{})[0];
 try{
  const version=await value(admin,'show server_version');
  assert.match(version,/^17\./,'use the same PostgreSQL major as Supabase rehearsal');
  assert.equal(await value(admin,'select rolsuper from pg_roles where rolname=current_user'),true);
  // Refuse existing game data in the administrative DB. A local tunnel is not a disposable cluster.
  assert.equal(await value(admin,"select count(*)::int from pg_database where datname not in ('postgres','template0','template1')"),0,'fresh dedicated cluster required');
  assert.equal(await value(admin,"select to_regclass('public.online_game_states') is null and to_regnamespace('auth') is null"),true);
  for(const role of ['anon','authenticated','service_role'])await admin.unsafe(`do $$ begin create role ${role}${role==='service_role'?' bypassrls':''}; exception when duplicate_object then null; end $$`);
  await admin.unsafe(`create database ${name} template template0 encoding 'UTF8'`);created=true;
  const target=new URL(url.href);target.pathname='/'+name;
  sql=postgres(target.href,opts);setup=postgres(target.href,{...opts,max:1});
  assert.equal(await value(sql,'select current_database()'),name);
  console.log('REAL POSTGRESQL',version,'fresh isolated database',name);
 }catch(error){if(setup)await setup.end();if(sql)await sql.end();if(created)await admin.unsafe(`drop database ${name} with (force)`);await admin.end();throw error;}
 // postgres.js infers JSONB serializer from SQL parameter type. The older
 // PGlite fixture uses pre-serialized JSON strings; normalize those exactly once.
 const params=p=>p.map(x=>{if(typeof x==='string'&&/^[{[]/.test(x)){try{return JSON.parse(x);}catch{}}return x;});
 const db={exec:async q=>setup.unsafe(q),query:async(q,p=[])=>({rows:[...await sql.unsafe(q,params(p))]}),close:async()=>{await setup.end();await sql.end();await admin.unsafe(`drop database ${name} with (force)`);await admin.end();}};
 // A controlled rendezvous inside *different* transactions proves that an SQL
 // lock race isn't just two requests scheduled sequentially by a one-session driver.
 let gate;
 function arm(names,n=2){
  assert.equal(gate,undefined,'one controlled race at a time');const allowed=new Set(Array.isArray(names)?names:[names]);let release,reject;
  const ready=new Promise((yes,no)=>{release=yes;reject=no;});ready.catch(()=>{});
  const pids=[],timer=setTimeout(()=>reject(Error('Concurrent RPC rendezvous timed out: '+[...allowed])),8000);
  gate={allowed,n,pids,ready,release,timer};const own=gate;
  return ()=>{clearTimeout(timer);assert.equal(own.pids.length,n,'every expected RPC reached the rendezvous');assert.equal(new Set(own.pids).size,n,'separate PostgreSQL backend PIDs');console.log('PARALLEL', [...allowed].join(' / '),own.pids.join(','));if(gate===own)gate=undefined;};
 }
 const rendezvous=async(tx,name)=>{const racing=gate;
  if(racing?.allowed.has(name)&&racing.pids.length<racing.n){racing.pids.push(await value(tx,'select pg_backend_pid()'));if(racing.pids.length===racing.n){clearTimeout(racing.timer);racing.release();}await racing.ready;}};
 const service=async(name,args)=>sql.begin(async tx=>{
  await tx.unsafe("set local statement_timeout='15s'; set local lock_timeout='8s'; set local role service_role");
  await rendezvous(tx,name);
  const keys=Object.keys(args);assert.match(name,/^[a-z0-9_]+$/);for(const key of keys)assert.match(key,/^[a-z0-9_]+$/);
  return value(tx,'select public.'+name+'('+keys.map((key,i)=>key+'=>$'+(i+1)).join(',')+')',params(keys.map(k=>args[k])));
 });
 const memberLeave=async(account,party,key)=>sql.begin(async tx=>{
  await tx.unsafe("select set_config('app.test_uid',$1,true)",[account]);await tx.unsafe("set local statement_timeout='15s'; set local lock_timeout='8s'; set local role authenticated");
  await rendezvous(tx,'leave_persistent_party_v16');return value(tx,'select public.leave_persistent_party_v16($1,$2)',[party,key]);
 });
 const memberJoin=async(account,party,character,role,key)=>sql.begin(async tx=>{
  await tx.unsafe("select set_config('app.test_uid',$1,true)",[account]);await tx.unsafe("set local statement_timeout='15s'; set local lock_timeout='8s'; set local role authenticated");
  return value(tx,'select public.join_persistent_party_v16($1,$2,$3,$4)',[party,character,role,key]);
 });
 const query=async(q,p=[])=>value(sql,q,params(p));
 return {db,sql,arm,service,memberLeave,memberJoin,value:query};
}
