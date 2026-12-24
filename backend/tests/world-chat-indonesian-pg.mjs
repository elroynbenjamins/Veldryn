/**
 * The Indonesian World chat channel on a REAL PostgreSQL: the migration against the functions and policies that
 * production has, twice, against a newer body, and against a body it must refuse; then sending and reading as players.
 *
 *   WB_PG_URL=postgres://postgres@127.0.0.1:5482/postgres WB_PG_DRIVER=<folder holding node_modules/postgres>
 *
 * It DROPS and recreates its own database and refuses any host but localhost. Synthetic accounts only.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const url=new URL(process.env.WB_PG_URL||'');
if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw Error('WB_PG_URL must point at a local disposable server');
const postgres=(await import(pathToFileURL(createRequire(pathToFileURL(join(resolve(process.env.WB_PG_DRIVER||'.'),'package.json'))).resolve('postgres')).href)).default;
const read=name=>readFileSync(new URL('../supabase/migrations/'+name,import.meta.url),'utf8');
/** One statement of a migration, from its first words to the end of the function body or to the semicolon. */
const part=(sql,start)=>{const from=sql.indexOf(start);assert.ok(from>=0,start);const rest=sql.slice(from),tag=/^create or replace function/.test(start)&&/\bas\s+(\$\w*\$)/i.exec(rest);
 return tag?rest.slice(0,rest.indexOf(tag[1],tag.index+tag[0].length)+tag[1].length)+';':rest.slice(0,rest.indexOf(';')+1);};
const DB='world_chat_indonesian',MIGRATION=read('20261224200000_world_chat_indonesian_v1.sql'),ok=text=>console.log('ok: '+text);
const admin=postgres(url.href,{max:1,onnotice:()=>{}});
await admin.unsafe(`drop database if exists ${DB} with (force)`);await admin.unsafe(`create database ${DB}`);
for(const role of ['anon','authenticated','service_role'])await admin.unsafe(`do $$ begin create role ${role} nologin; exception when duplicate_object then null; end $$`);
await admin.end();
const target=new URL(url.href);target.pathname='/'+DB;
const sql=postgres(target.href,{max:1,onnotice:()=>{}}),run=text=>sql.unsafe(text),value=async(q,p=[])=>Object.values((await sql.unsafe(q,p))[0]??{})[0];
const SEND='public.send_world_chat(text,text,text)',SEND2='public.send_world_chat_v2(text,text,text,text)';
const body=signature=>value('select pg_get_functiondef($1::regprocedure)',[signature]);
const policies=async()=>[...await run("select policyname,permissive,roles::text,cmd,qual,with_check from pg_policies where tablename='chat_messages' order by policyname")].map(row=>({...row}));
const grants=()=>run("select oid::regprocedure::text as f,proowner,proacl::text,prosecdef,proconfig from pg_proc where proname like 'send_world_chat%' order by 1");
const A='00000000-0000-4000-8000-00000000000a',B='00000000-0000-4000-8000-00000000000b';
const as=(account,work)=>sql.begin(async tx=>{await tx.unsafe("select set_config('request.jwt.claim.sub',$1,true)",[account]);await tx.unsafe('set local role authenticated');return work(tx);});
const send=(channel,text,key)=>as(A,async tx=>(await tx.unsafe('select public.send_world_chat_v2($1,$2,$3,$4) as id',[channel,text,'Ayu',key]))[0].id);
const seen=(account,channel)=>as(account,async tx=>(await tx.unsafe("select body from public.chat_messages where channel_type='world' and channel_id=$1 order by created_at",[channel])).map(row=>row.body));
const rested=()=>run("update public.chat_messages set created_at=created_at-interval '5 minutes'");
try{
 await run(`create schema auth;grant usage on schema auth,public to anon,authenticated,service_role;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create table auth.users(id uuid primary key);
  create table public.characters(id uuid primary key,account_id uuid,name text);
  create table public.player_profiles(account_id uuid primary key,display_name text,active_character_id uuid);
  create table public.server_action_receipts(account_id uuid,action text,idempotency_key text,response jsonb not null,primary key(account_id,action,idempotency_key));
  insert into auth.users values('${A}'),('${B}');insert into public.player_profiles values('${A}','Ayu',null),('${B}','Budi',null);`);
 await run(read('20260831000300_chat_moderation.sql'));
 const social=read('20260907000000_online_social.sql');
 for(const start of ['alter table public.chat_messages','create policy "world chat readable"','create policy "world chat sender can post"'])await run(part(social,start));
 // Production holds the faster form of this policy (hash in tools/production-functions.json), not the text of the file.
 await run(`alter policy "world chat sender can post" on public.chat_messages with check (account_id=(select auth.uid()) and channel_type='world' and channel_id in ('world-1','world-2','world-3','world-4') and char_length(body) between 1 and 300)`);
 await run(part(read('20261025000005_chat_guild_identity_authority.sql'),'create or replace function public.send_world_chat('));
 await run(part(read('20261102000001_chat_delivery_read_cursors.sql'),'create or replace function public.send_world_chat_v2('));
 await run(`revoke all on function ${SEND},${SEND2} from public,anon;grant execute on function ${SEND},${SEND2} to authenticated;grant select on public.chat_messages to authenticated;`);
 const before={send:await body(SEND),send2:await body(SEND2),policies:await policies(),grants:await grants()};
 await assert.rejects(send('world-5','halo','indonesian-0001'),/INVALID_WORLD_CHANNEL/);assert.equal((await send('world-4','hello','world-key-0001')).length,36);await rested();
 ok('before the migration: world-5 is refused with an ordinary error, world-4 works');

 const refused=async(change,undo,pattern)=>{await run(change);const now=[await body(SEND),await body(SEND2),await policies()];await assert.rejects(run(MIGRATION),pattern);assert.deepEqual([await body(SEND),await body(SEND2),await policies()],now,'a refused migration changes nothing');await run(undo);};
 await refused(before.send2.replace("'world-3','world-4'","'world-3'"),before.send2,/Unexpected World chat channel list in public\.send_world_chat_v2/);
 await refused(before.send.replace("'world-4') then","'world-4') and p_channel_id<>'world-4' then"),before.send,/Unexpected World chat channel list in public\.send_world_chat\(/);
 await refused('alter policy "world chat readable" on public.chat_messages rename to "world chat hidden"','alter policy "world chat hidden" on public.chat_messages rename to "world chat readable"',/is missing/);
 ok('an unexpected function or policy is refused, and nothing is half done');

 // Production may be newer than the files: a line added there must survive.
 const newer=before.send.replace("v_body text:=trim(p_body);","v_body text:=trim(p_body); -- newer than the repository");assert.notEqual(newer,before.send);await run(newer);
 await run(MIGRATION);
 const expected=text=>text.replace("'world-4')","'world-4','world-5')");
 assert.equal(await body(SEND),expected(newer));assert.equal(await body(SEND2),expected(before.send2));assert.deepEqual(await grants(),before.grants);
 const after=await policies(),list=text=>text?.replace("'world-4'::text]","'world-4'::text, 'world-5'::text]")??text;
 assert.deepEqual(after,before.policies.map(row=>({...row,qual:list(row.qual),with_check:list(row.with_check)})));
 assert.equal(after.filter(row=>JSON.stringify(row).includes('world-5')).length,2);
 await run(MIGRATION);assert.equal(await body(SEND),expected(newer));assert.deepEqual(await policies(),after);
 ok('only the channel list changes; owner, grants, search path and newer lines stay; a second run changes nothing');

 const first=await send('world-5','halo semua','indonesian-0002');assert.equal(await send('world-5','halo semua','indonesian-0002'),first,'a repeated request is one message');await rested();
 await assert.rejects(send('world-4','halo semua','indonesian-0002'),/idempotency_key_conflict/);
 for(const channel of ['world-0','world-6','world-55','World-5',"world-5'",'',null])await assert.rejects(send(channel,'x','indonesian-0003'),/INVALID_WORLD_CHANNEL/);
 assert.deepEqual([await seen(B,'world-5'),await seen(B,'world-4')],[['halo semua'],['hello']],'each channel holds its own messages');
 assert.deepEqual((await run('select distinct sender_name from public.chat_messages')).map(row=>row.sender_name),['Ayu']);
 for(let i=0;i<3;i++)await send(i%2?'world-4':'world-5','message '+i,'indonesian-01'+i);await assert.rejects(send('world-5','too fast','indonesian-0200'),/CHAT_COOLDOWN/);await rested();
 await run(`insert into public.chat_account_sanctions(account_id,muted_until) values('${A}',now()+interval '1 hour')`);await assert.rejects(send('world-5','muted','indonesian-0201'),/CHAT_MUTED/);
 ok('players write and read world-5; limits, mutes and repeated requests work across all channels');

 await run('grant insert on public.chat_messages to authenticated');
 const insert=channel=>as(B,tx=>tx.unsafe("insert into public.chat_messages(account_id,channel_type,channel_id,body) values($1,'world',$2,'direct')",[B,channel]));
 await insert('world-5');await assert.rejects(insert('world-6'),/row-level security/);
 await run(`insert into public.chat_messages(account_id,channel_type,channel_id,body) values('${A}','world','world-6','hidden'),('${A}','guild','world-5','hidden')`);
 assert.deepEqual([await seen(B,'world-6'),await as(B,async tx=>(await tx.unsafe("select 1 from public.chat_messages where channel_type='guild'")).length)],[[],0]);
 ok('row security opens world-5 for World chat only');
}finally{await sql.end();}
console.log('PASS: Indonesian World chat channel on a real PostgreSQL');
