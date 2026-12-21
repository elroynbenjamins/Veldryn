/** Executes the real adaptive weekly Guild Boss HP migration against disposable PostgreSQL.
 * No Supabase project connection, account mutation, or network access.
 *
 * The deployed creation function is reconstructed as a fixture in the shape production
 * reached before 2026-12-14 (event activity bracket + Frostfall HP case). The two real
 * migration files are then applied on top, exactly as a deployment would apply them.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';

const backendRequire=createRequire(new URL('../backend/package.json',import.meta.url));
const {PGlite}=await import(pathToFileURL(backendRequire.resolve('@electric-sql/pglite')).href);
const db=new PGlite();
const migration=name=>readFileSync(new URL(`../backend/supabase/migrations/${name}`,import.meta.url),'utf8');
const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];

const guild=n=>`00000000-0000-4000-8000-0000000001${String(n).padStart(2,'0')}`;
const account=(g,n)=>`00000000-0000-4000-8000-0000${String(g).padStart(2,'0')}${String(n).padStart(6,'0')}`;
const WEEK=604800000;
const RESET=Date.UTC(2026,11,28); // first adaptive weekly reset
const iso=ms=>new Date(ms).toISOString();

await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
create table auth.users(id uuid primary key);
create table public.guilds(id uuid primary key,level integer not null default 10);
create table public.guild_members(account_id uuid primary key,guild_id uuid references public.guilds(id),joined_at timestamptz not null default now()-interval '120 days');
create table public.characters(id uuid primary key default gen_random_uuid(),account_id uuid not null,level integer not null default 30,updated_at timestamptz not null default now());
create table public.player_presence_5m(account_id uuid not null,bucket_start timestamptz not null,primary key(account_id,bucket_start));
create table public.live_events(event_id text,name text,starts_at timestamptz,ends_at timestamptz,claim_ends_at timestamptz,enabled boolean default true);
create function public.visible_live_events() returns setof public.live_events language sql as $$select * from public.live_events where enabled$$;

create table public.guild_pve_encounters_v1(
 id uuid primary key default gen_random_uuid(),
 guild_id uuid not null references public.guilds(id) on delete cascade,
 scope_key text not null,event_id text,kind text not null check(kind in('weekly','event')),name text not null,
 starts_at timestamptz not null,ends_at timestamptz not null,claim_ends_at timestamptz not null,
 max_hp bigint not null default 500000 check(max_hp>0),damage bigint not null default 0 check(damage>=0),
 roster_size integer not null default 5,personal_cap bigint not null default 30000,daily_cap bigint not null default 6000,
 unique(guild_id,scope_key),check(starts_at<ends_at and ends_at<=claim_ends_at));
create table public.guild_pve_roster_v2(
 encounter_id uuid not null references public.guild_pve_encounters_v1(id) on delete cascade,
 account_id uuid not null references auth.users(id) on delete cascade,eligible_since timestamptz not null,
 primary key(encounter_id,account_id));
create table public.guild_pve_attempts_v3(
 encounter_id uuid not null references public.guild_pve_encounters_v1(id) on delete cascade,
 account_id uuid not null references auth.users(id) on delete cascade,
 request_id text not null,attempt_number integer not null check(attempt_number>0),
 damage bigint not null check(damage>=0),created_at timestamptz not null default now(),
 resolves_at timestamptz not null default(now()+interval '3 minutes'),resolved_at timestamptz,
 primary key(encounter_id,account_id,request_id),unique(encounter_id,account_id,attempt_number));

create function public.guild_pve_attempt_cap_v3(p_start timestamptz,p_end timestamptz)
returns integer language sql immutable set search_path=public as $cap$
 select least(9,greatest(3,ceil(extract(epoch from p_end-p_start)/604800.0*3)::integer))
$cap$;

-- Deployed shape before the 2026-12-14 weekly HP migration.
create function public.create_guild_pve_encounter_v2(p_guild uuid,p_scope text,p_kind text,p_name text,p_start timestamptz,p_end timestamptz,p_claim_end timestamptz,p_event text default null)
returns void language plpgsql security definer set search_path=public as $create$
declare v_id uuid;v_count integer;v_bracket integer;v_weeks numeric;
begin
 perform 1 from public.guild_members where guild_id=p_guild for share;
 select count(*) into v_count from public.guild_members where guild_id=p_guild;
 v_bracket:=case when p_kind='event' then public.guild_pve_event_active_count_v1(p_guild,p_start) else case when v_count<=5 then 5 when v_count<=8 then 8 when v_count<=12 then 12 when v_count<=16 then 16 else 20 end end;
 v_weeks:=greatest(1,least(4,extract(epoch from p_end-p_start)/604800));
 insert into public.guild_pve_encounters_v1(guild_id,scope_key,event_id,kind,name,starts_at,ends_at,claim_ends_at,max_hp,roster_size,personal_cap,daily_cap)
 values(p_guild,p_scope,p_event,p_kind,p_name,p_start,p_end,p_claim_end,ceil(ceil(v_bracket*15000*v_weeks)*(case when p_kind='event' and p_event='EVT_ANNUAL_012_2026' and p_start=timestamptz '2026-12-03 00:00:00+00' then 3 else 1 end)),v_bracket,ceil(30000*v_weeks),6000)
 on conflict do nothing returning id into v_id;
 if v_id is not null then
  insert into public.guild_pve_roster_v2 select v_id,account_id,greatest(p_start,joined_at) from public.guild_members where guild_id=p_guild;
 end if;
end $create$;

-- Deployed board shape, reduced to the fields this migration touches.
create function public.guild_pve_board_v1() returns jsonb language plpgsql security definer set search_path=public as $board$
declare result jsonb;
begin
 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'kind',e.kind,'name',e.name,'maxHp',e.max_hp,'damage',e.damage,'rosterSize',e.roster_size) order by e.starts_at desc),'[]'::jsonb) into result
 from public.guild_pve_encounters_v1 e;
 return result;
end $board$;`);

// The real active-participant counter, taken from its own migration.
await db.exec(migration('20261122113000_guild_event_activity_scaled_hp_and_small_guild_caps.sql')
 .split('-- Patch only the bracket calculation')[0].replace(/^begin;/m,''));
await db.exec(migration('20261214051519_weekly_guild_boss_active_hp_20261221.sql'));
await db.exec(migration('20261221120000_guild_weekly_boss_adaptive_hp_20261228.sql'));

/** Creates `members` accounts in a guild, all recently active and level 30. */
async function makeGuild(n,members){
 const id=guild(n);
 await db.query('insert into public.guilds(id) values($1)',[id]);
 for(let i=0;i<members;i++){
  const uid=account(n,i);
  await db.query('insert into auth.users values($1)',[uid]);
  await db.query('insert into public.guild_members(account_id,guild_id) values($1,$2)',[uid,id]);
  await db.query('insert into public.characters(account_id,level) values($1,30)',[uid]);
  // Presence across the whole history window, so every week has an active roster.
  for(let b=1;b<=72;b++)await db.query('insert into public.player_presence_5m values($1,$2)',
   [uid,iso(RESET-b*86400000+3600000)]);
 }
 return id;
}
/** Records a finished weekly encounter and the attempts that cleared it. */
async function pastWeek(guildId,weeksAgo,{raiders,attemptsEach,defeated=true,maxHp=200000}){
 const start=RESET-weeksAgo*WEEK,end=start+WEEK;
 const id=await scalar(`insert into public.guild_pve_encounters_v1(guild_id,scope_key,kind,name,starts_at,ends_at,claim_ends_at,max_hp,damage)
  values($1,$2,'weekly','Rootbound Colossus',$3,$4,$5,$6,$7) returning id`,
  [guildId,'weekly:'+iso(start).slice(0,10),iso(start),iso(end),iso(end+WEEK),maxHp,defeated?maxHp:Math.floor(maxHp*0.4)]);
 // Attempts land round-robin; the clearing blow is the last one when defeated.
 const total=raiders*attemptsEach,per=Math.ceil((defeated?maxHp:Math.floor(maxHp*0.4))/total);
 let n=0;
 for(let a=1;a<=attemptsEach;a++)for(let r=0;r<raiders;r++){
  const at=iso(start+3600000*(++n));
  await db.query(`insert into public.guild_pve_attempts_v3(encounter_id,account_id,request_id,attempt_number,damage,created_at,resolves_at,resolved_at)
   values($1,$2,$3,$4,$5,$6,$6,$6)`,[id,account(Number(guildId.slice(-2)),r),`req-${weeksAgo}-${a}-${r}`,a,per,at]);
 }
 return id;
}
const createWeekly=(guildId,startMs)=>scalar(
 `select public.create_guild_pve_encounter_v2($1,$2,'weekly','Rootbound Colossus',$3,$4,$5)`,
 [guildId,'weekly:'+iso(startMs).slice(0,10),iso(startMs),iso(startMs+WEEK),iso(startMs+2*WEEK)]);
const hpOf=(guildId,startMs)=>scalar('select max_hp from public.guild_pve_encounters_v1 where guild_id=$1 and starts_at=$2 and kind=$3',
 [guildId,iso(startMs),'weekly']);
const base=active=>Math.max(75000,40000*Math.min(20,active)-100000);

try{
 // 1. No history: the standard active-participant HP, unchanged by this migration.
 const fresh=await makeGuild(1,10);
 await createWeekly(fresh,RESET);
 assert.equal(Number(await hpOf(fresh,RESET)),base(10),'fresh guild keeps standard HP');
 assert.equal(Number(await scalar('select public.guild_pve_weekly_difficulty_v1($1,$2)',[fresh,iso(RESET)])),1);

 // 2. Ten raiders clearing on a third of their attempts: capped at 1.75x.
 const easy=await makeGuild(2,10);
 for(const w of [1,2,3])await pastWeek(easy,w,{raiders:10,attemptsEach:1});
 assert.equal(Number(await scalar('select public.guild_pve_weekly_clear_pressure_v1($1,$2)',[easy,iso(RESET)])),1/3);
 assert.equal(Number(await scalar('select public.guild_pve_weekly_difficulty_v1($1,$2)',[easy,iso(RESET)])),1.75);
 await createWeekly(easy,RESET);
 assert.equal(Number(await hpOf(easy,RESET)),Math.ceil(base(10)*1.75),'easy clears raise HP to the cap');

 // 3. Five raiders spending 10 of 15 attempts: .85/(2/3) rounded down to .05 steps.
 const steady=await makeGuild(3,5);
 for(const w of [1,2,3])await pastWeek(steady,w,{raiders:5,attemptsEach:2});
 assert.equal(Number(await scalar('select public.guild_pve_weekly_difficulty_v1($1,$2)',[steady,iso(RESET)])),1.25);
 await createWeekly(steady,RESET);
 assert.equal(Number(await hpOf(steady,RESET)),Math.ceil(base(5)*1.25));

 // 4. A guild that needs every attempt keeps standard HP.
 const strained=await makeGuild(4,5);
 for(const w of [1,2,3])await pastWeek(strained,w,{raiders:5,attemptsEach:3});
 assert.equal(Number(await scalar('select public.guild_pve_weekly_difficulty_v1($1,$2)',[strained,iso(RESET)])),1);
 await createWeekly(strained,RESET);
 assert.equal(Number(await hpOf(strained,RESET)),base(5));

 // 5. One missed kill in the window cancels the increase outright.
 const slipped=await makeGuild(5,10);
 await pastWeek(slipped,1,{raiders:10,attemptsEach:1,defeated:false});
 await pastWeek(slipped,2,{raiders:10,attemptsEach:1});
 await pastWeek(slipped,3,{raiders:10,attemptsEach:1});
 assert.equal(await scalar('select public.guild_pve_weekly_clear_pressure_v1($1,$2)',[slipped,iso(RESET)]),null);
 await createWeekly(slipped,RESET);
 assert.equal(Number(await hpOf(slipped,RESET)),base(10),'a failed week keeps standard HP');

 // 6. A single easy week is not evidence; two are.
 const thin=await makeGuild(6,10);
 await pastWeek(thin,1,{raiders:10,attemptsEach:1});
 assert.equal(Number(await scalar('select public.guild_pve_weekly_difficulty_v1($1,$2)',[thin,iso(RESET)])),1);
 await pastWeek(thin,2,{raiders:10,attemptsEach:1});
 assert.equal(Number(await scalar('select public.guild_pve_weekly_difficulty_v1($1,$2)',[thin,iso(RESET)])),1.75);

 // 7. Members who never raid do not raise anyone's HP: 20 members, 5 raiders at full stretch.
 const quiet=await makeGuild(7,20);
 for(const w of [1,2,3])await pastWeek(quiet,w,{raiders:5,attemptsEach:3});
 assert.equal(Number(await scalar('select public.guild_pve_weekly_difficulty_v1($1,$2)',[quiet,iso(RESET)])),1,
  'inactive members never inflate the multiplier');

 // 8. Stale history outside 35 days is ignored.
 const stale=await makeGuild(8,10);
 for(const w of [6,7,8])await pastWeek(stale,w,{raiders:10,attemptsEach:1});
 assert.equal(Number(await scalar('select public.guild_pve_weekly_difficulty_v1($1,$2)',[stale,iso(RESET)])),1);

 // 9. Only the 2026-12-28 reset onward scales; the live 12-21 week is untouched.
 const before=await makeGuild(9,10);
 for(const w of [2,3,4])await pastWeek(before,w,{raiders:10,attemptsEach:1});
 assert.equal(Number(await scalar('select public.guild_pve_weekly_difficulty_v1($1,$2)',[before,iso(RESET)])),1.75);
 await createWeekly(before,RESET-WEEK);
 assert.equal(Number(await hpOf(before,RESET-WEEK)),base(10),'the 2026-12-21 week keeps its HP');

 // 10. Event encounters are untouched by weekly difficulty.
 const festival=await makeGuild(10,10);
 for(const w of [1,2,3])await pastWeek(festival,w,{raiders:10,attemptsEach:1});
 await scalar(`select public.create_guild_pve_encounter_v2($1,'event:EVT_TEST','event','Frostbell Herald',$2,$3,$4,'EVT_TEST')`,
  [festival,iso(RESET),iso(RESET+WEEK),iso(RESET+2*WEEK)]);
 assert.equal(Number(await scalar(`select max_hp from public.guild_pve_encounters_v1 where guild_id=$1 and kind='event'`,[festival])),
  10*15000,'event HP keeps its own activity scaling');

 // 11. HP is frozen at creation and the migration is idempotent.
 const frozen=Number(await hpOf(easy,RESET));
 await db.exec(migration('20261221120000_guild_weekly_boss_adaptive_hp_20261228.sql'));
 await createWeekly(easy,RESET);
 assert.equal(Number(await hpOf(easy,RESET)),frozen,'re-running the migration never moves live HP');
 const def=await scalar(`select pg_get_functiondef('public.create_guild_pve_encounter_v2(uuid,text,text,text,timestamptz,timestamptz,timestamptz,text)'::regprocedure)`);
 // Twice: once scaling HP, once recording the factor the encounter was created with.
 assert.equal((def.match(/guild_pve_weekly_difficulty_v1/g)||[]).length,2,'patched exactly once');
 const boardDef=await scalar(`select pg_get_functiondef('public.guild_pve_board_v1()'::regprocedure)`);
 assert.equal((boardDef.match(/hpMultiplier/g)||[]).length,1,'board patched exactly once');

 // 12. The applied multiplier is recorded on the encounter and reported by the board,
 // so the Raid Hall explains the boss it actually faces rather than recomputing one.
 assert.equal(Number(await scalar('select hp_multiplier from public.guild_pve_encounters_v1 where guild_id=$1 and starts_at=$2',[easy,iso(RESET)])),1.75);
 assert.equal(Number(await scalar('select hp_multiplier from public.guild_pve_encounters_v1 where guild_id=$1 and starts_at=$2',[strained,iso(RESET)])),1);
 assert.equal(Number(await scalar(`select hp_multiplier from public.guild_pve_encounters_v1 where guild_id=$1 and kind='event'`,[festival])),1,'event encounters record no weekly multiplier');
 const board=await scalar('select public.guild_pve_board_v1()');
 const card=board.find(entry=>Number(entry.maxHp)===Math.ceil(base(10)*1.75));
 assert.ok(card&&Number(card.hpMultiplier)===1.75,'the board reports the recorded multiplier');

 console.log('PASS adaptive weekly Guild Boss HP: evidence gates, 1.00x-1.75x scaling, event and pre-reset isolation');
}finally{
 await db.close();
}
