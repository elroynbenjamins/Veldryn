/**
 * Guild boss gear rule on a REAL PostgreSQL: the release candidate builds its function from the live definition of
 * attempt_guild_pve_v3, so it is tested against that definition as the migrations leave it (the November body plus
 * the small-guild cap patch), on stand-in tables holding only the columns the function reads.
 *
 * Not part of CI (needs a disposable server and the `postgres` driver):
 *   WB_PG_URL=postgres://postgres@127.0.0.1:5439/postgres WB_PG_DRIVER=<folder holding node_modules/postgres> \
 *     node backend/tests/guild-boss-gear-pg.mjs
 * It DROPS and recreates the database `guild_boss_gear` and refuses any host but localhost.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const url=new URL(process.env.WB_PG_URL||'');
if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw Error('WB_PG_URL must point at a local disposable server');
const driver=createRequire(pathToFileURL(join(resolve(process.env.WB_PG_DRIVER||'.'),'package.json')));
const postgres=(await import(pathToFileURL(driver.resolve('postgres')).href)).default;
const file=name=>readFileSync(new URL('../supabase/'+name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const quiet={onnotice:()=>{}},DB='guild_boss_gear';
{
 const admin=postgres(url.href,{max:1,...quiet});
 await admin.unsafe('drop database if exists '+DB+' with (force)');await admin.unsafe('create database '+DB+" template template0 encoding 'UTF8' locale 'C.UTF-8'");
 for(const role of ['anon','authenticated','service_role'])await admin.unsafe("do $$ begin create role "+role+"; exception when duplicate_object then null; end $$");
 await admin.end();
}
const target=new URL(url.href);target.pathname='/'+DB;
const sql=postgres(target.href,{max:1,...quiet});
const one=async(q,p=[])=>(await sql.unsafe(q,p))[0];
const between=(text,from,to)=>{const a=text.indexOf(from);assert.ok(a>=0,'source has '+from.slice(0,40));const b=text.indexOf(to,a);assert.ok(b>a);return text.slice(a,b+to.length);};
try{
 await sql.unsafe(`create schema auth;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
  create table public.guilds(id uuid primary key,level integer not null);
  create table public.guild_pve_encounters_v1(id uuid primary key,guild_id uuid not null,kind text not null,name text not null,event_id text,
   starts_at timestamptz not null,ends_at timestamptz not null,max_hp bigint not null,roster_size integer not null default 10);
  create table public.guild_pve_roster_v2(encounter_id uuid not null,account_id uuid not null);
  create table public.characters(id uuid primary key,account_id uuid not null,level integer not null,class_id text not null,base_stats jsonb not null,updated_at timestamptz not null default now());
  create table public.online_game_states(account_id uuid primary key,state jsonb not null);
  create table public.guild_pve_attempts_v3(encounter_id uuid not null,account_id uuid not null,request_id text not null,attempt_number integer not null,
   damage bigint not null,character_damage bigint not null default 0,companion_damage bigint not null default 0,companion_id text,
   created_at timestamptz not null default now(),resolves_at timestamptz not null,resolved_at timestamptz,
   guild_boss_bonus_bps integer,guild_support_bonus_bps integer,guild_defence_bonus_bps integer,primary key(encounter_id,account_id,request_id));
  create function public.guild_pve_attempt_cap_v3(timestamptz,timestamptz) returns integer language sql immutable as $$select 3$$;
  create function public.visible_live_events() returns table(event_id text,starts_at timestamptz,ends_at timestamptz) language sql as $$select null::text,null::timestamptz,null::timestamptz where false$$;
  create function public.guild_skill_effects_server_v1(uuid) returns jsonb language sql as $$select '{}'::jsonb$$;`);
 // The real role-focus function and the real attempt function, as the migrations define them.
 const roles=file('migrations/20261108003430_guild_three_role_weekly_bosses.sql');
 await sql.unsafe(between(roles,'create or replace function public.guild_pve_weekly_role_focus_v1(','$$;'));
 const november=file('migrations/20261110140000_frostfall_five_tiers_guild_access.sql');
 await sql.unsafe(between(november,'CREATE OR REPLACE FUNCTION public.attempt_guild_pve_v3(','end $function$;'));
 const caps=file('migrations/20261122113000_guild_event_activity_scaled_hp_and_small_guild_caps.sql');
 await sql.unsafe(between(caps,'do $patch_attempt$','end $patch_attempt$;'));
 const liveV3=(await one("select pg_get_functiondef('public.attempt_guild_pve_v3(uuid,text)'::regprocedure) as d")).d;

 // 1. The release candidate applies, leaves the old function byte for byte, and can be rolled back and applied again.
 const candidate=file('release-candidates/guild_boss_gear_v1.sql'),rollback=file('release-candidates/guild_boss_gear_v1_rollback.sql');
 await sql.unsafe(candidate);
 assert.equal((await one("select pg_get_functiondef('public.attempt_guild_pve_v3(uuid,text)'::regprocedure) as d")).d,liveV3,'the old function is untouched');
 await sql.unsafe(rollback);
 assert.equal((await one("select count(*)::int as n from pg_proc where proname='attempt_guild_pve_gear_server_v1'")).n,0);
 await sql.unsafe(candidate);await sql.unsafe(candidate);
 const grants=await sql.unsafe("select grantee from information_schema.routine_privileges where routine_name='attempt_guild_pve_gear_server_v1' order by 1");
 assert.deepEqual(grants.map(g=>g.grantee).filter(g=>g!=='postgres'),['service_role'],'only the service role may call it');
 assert.ok(!(await one("select pg_get_functiondef('public.attempt_guild_pve_gear_server_v1(uuid,uuid,text,integer,text)'::regprocedure) as d")).d.includes('auth.uid()'));

 // A guild of 12 with a huge weekly boss, so no cap hides the arithmetic.
 const G='99999999-9999-4999-8999-999999999999';
 await sql.unsafe('insert into public.guilds values($1,5)',[G]);
 const encounter=async(n,name='Balanced Test Boss',maxHp=10_000_000_000)=>{
  const id='eeeeeeee-0000-4000-8000-'+String(n).padStart(12,'0');
  await sql.unsafe("insert into public.guild_pve_encounters_v1(id,guild_id,kind,name,starts_at,ends_at,max_hp) values($1,$2,'weekly',$3,now()-interval '1 day',now()+interval '6 days',$4)",[id,G,name,maxHp]);
  return id;
 };
 const account=async(n,{companion=null,owned=[]}={})=>{
  const id='aaaaaaaa-0000-4000-8000-'+String(n).padStart(12,'0');
  await sql.unsafe("insert into public.characters values($1,$2,30,'IRONWARDEN',$3::text::jsonb)",[id.replace(/^a{8}/,'cccccccc'),id,JSON.stringify({attack:60,defense:40,hp:500,currentHp:500})]);
  await sql.unsafe('insert into public.online_game_states values($1,$2::text::jsonb)',[id,JSON.stringify({character:{equippedCombatCompanionId:companion??undefined},
   account:{unlockedCombatCompanionIds:owned,combatCompanionProgress:Object.fromEntries(owned.map(c=>[c,{level:20,bondLevel:5}]))}})]);
  return id;
 };
 const join=(e,a)=>sql.unsafe('insert into public.guild_pve_roster_v2 values($1,$2)',[e,a]);
 const oldAttempt=async(a,e,key)=>sql.begin(async tx=>{await tx.unsafe("select set_config('test.uid',$1,true)",[a]);return (await tx.unsafe('select public.attempt_guild_pve_v3($1,$2) as r',[e,key]))[0].r;});
 const gearAttempt=async(a,e,key,bps,companion=null)=>(await one('select public.attempt_guild_pve_gear_server_v1($1,$2,$3,$4,$5) as r',[a,e,key,bps,companion])).r;
 const row=(a,e,key)=>one('select damage::float8 as damage,character_damage::float8 as character,companion_damage::float8 as companion,companion_id,gear_bonus_bps,attempt_number from public.guild_pve_attempts_v3 where account_id=$1 and encounter_id=$2 and request_id=$3',[a,e,key]);

 // 2. Same account, same encounter, same request key: the roll is identical, so the two functions can be compared exactly.
 const KEY='guild-boss-compare-1';
 const base=await account(1),e1=await encounter(1),e2=await encounter(2),e3=await encounter(3),e4=await encounter(4);
 for(const e of [e1,e2,e3,e4])await join(e,base);
 // The roll depends on the encounter, so each comparison replays the same encounter after clearing it.
 const fresh=()=>sql.unsafe('delete from public.guild_pve_attempts_v3 where account_id=$1',[base]);
 await oldAttempt(base,e1,KEY);const old=await row(base,e1,KEY);await fresh();
 assert.equal(old.gear_bonus_bps,null,'the old function records no gear factor');
 await gearAttempt(base,e1,KEY,10_000);const same=await row(base,e1,KEY);await fresh();
 assert.equal(same.damage,old.damage,'a factor of 100% deals exactly what the old function deals');assert.equal(same.gear_bonus_bps,10000);
 await gearAttempt(base,e1,KEY,8_000);const low=await row(base,e1,KEY);await fresh();
 await gearAttempt(base,e1,KEY,12_500);const high=await row(base,e1,KEY);await fresh();
 const near=(actual,expected,what)=>assert.ok(Math.abs(actual-expected)<=2,what+': '+actual+' vs '+expected);
 near(low.damage,old.damage*.8,'80%');near(high.damage,old.damage*1.25,'125%');
 // 3. Whatever is sent, the factor stays inside the band; null means no gear rule.
 for(const [sent,stored,scale] of [[0,8000,.8],[-5,8000,.8],[999_999,12500,1.25],[null,10000,1]]){
  await gearAttempt(base,e1,KEY,sent);const got=await row(base,e1,KEY);await fresh();
  assert.equal(got.gear_bonus_bps,stored,'sent '+sent);near(got.damage,old.damage*scale,'sent '+sent);
 }
 // 4. The companion is the one named by the server, and only when the account owns it.
 const keeper=await account(2,{companion:'UNIT_001',owned:['UNIT_001','UNIT_002']});
 for(const e of [e1,e2])await join(e,keeper);
 await gearAttempt(keeper,e1,KEY,10_000,'UNIT_002');
 const helped=await row(keeper,e1,KEY);
 assert.equal(helped.companion_id,'UNIT_002','the build companion, not the one worn in the save');assert.ok(helped.companion>0);
 await gearAttempt(keeper,e2,KEY,10_000,'UNIT_404');
 const alone=await row(keeper,e2,KEY);
 assert.equal(alone.companion_id,null,'a companion the account does not own stays home');assert.equal(alone.companion,0);
 // 5. The raid rules still hold: repeats return the first receipt, the attempt cap, the roster and the one-at-a-time rule.
 const first=await gearAttempt(base,e2,'guild-boss-rules-1',12_500);
 assert.deepEqual(await gearAttempt(base,e2,'guild-boss-rules-1',8_000),first,'a repeated key returns the first receipt');
 assert.equal((await row(base,e2,'guild-boss-rules-1')).gear_bonus_bps,12500,'and does not rewrite it');
 await assert.rejects(gearAttempt(base,e2,'guild-boss-rules-2',10_000),/RAID_IN_PROGRESS/);
 await sql.unsafe('update public.guild_pve_attempts_v3 set resolved_at=now()');
 await gearAttempt(base,e2,'guild-boss-rules-2',10_000);await sql.unsafe('update public.guild_pve_attempts_v3 set resolved_at=now()');
 await gearAttempt(base,e2,'guild-boss-rules-3',10_000);await sql.unsafe('update public.guild_pve_attempts_v3 set resolved_at=now()');
 await assert.rejects(gearAttempt(base,e2,'guild-boss-rules-4',10_000),/ATTEMPT_CAP_REACHED/);
 const outsider=await account(3);
 await assert.rejects(gearAttempt(outsider,e1,'guild-boss-rules-5',10_000),/ENCOUNTER_ROSTER_REQUIRED/);
 await assert.rejects(gearAttempt(base,e3,'bad key',10_000),/INVALID_REQUEST/);
 await assert.rejects(gearAttempt(null,e3,'guild-boss-rules-6',10_000),/AUTH_REQUIRED/);
 // 6. The per-attempt cap still binds: against a small boss, the best gear cannot exceed 11% of its health.
 const small=await encounter(9,'Balanced Test Boss',100_000);await join(small,base);
 await gearAttempt(base,small,'guild-boss-cap-1',12_500);
 assert.equal((await row(base,small,'guild-boss-cap-1')).damage,11_000);
 // 7. A player session cannot call it.
 await sql.unsafe('grant usage on schema public to authenticated');
 await assert.rejects(sql.begin(async tx=>{await tx.unsafe('set local role authenticated');await tx.unsafe('select public.attempt_guild_pve_gear_server_v1($1,$2,$3,12500,null)',[base,e4,'guild-boss-direct-1']);}),/permission denied/);
 console.log('guild-boss-gear-pg: PASS (old damage '+old.damage.toLocaleString('en-US')+', bare '+low.damage.toLocaleString('en-US')+', best '+high.damage.toLocaleString('en-US')+')');
}finally{await sql.end({timeout:5});}
