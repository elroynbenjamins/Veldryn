// Claim all in the Rewards Inbox with far more dungeon assistance than one request could claim one by one.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const migration=name=>readFileSync(new URL('../supabase/migrations/'+name,import.meta.url),'utf8').replaceAll('\r\n','\n');
const inbox=migration('20261003202408_reward_inbox.sql'),fix=migration('20261225131500_reward_inbox_claim_all_batches_v1.sql');
const cut=(text,from,to)=>{const a=text.indexOf(from),b=text.indexOf(to,a+from.length);assert.ok(a>=0&&b>a,from);return text.slice(a,b);};
const db=await PGlite.create();
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema private;
create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create table public.online_game_states(account_id uuid primary key,character_id uuid,state jsonb,revision bigint default 1,updated_at timestamptz default now());
create table public.character_wallets(character_id uuid primary key,gold bigint not null default 0,updated_at timestamptz);
create table public.expedition_runs(id uuid primary key default gen_random_uuid(),coop_mode text,phase text);
create table public.coop_reward_entitlements(id uuid primary key default gen_random_uuid(),run_id uuid,recipient_account_id uuid,character_id uuid,entitlement_kind text,reward_stage text,period_date_key date,period_week_key date,reward_json jsonb,claimed_at timestamptz,claim_request_id text);
create table public.coop_reward_charge_balances(account_id uuid primary key,charges smallint default 3,next_charge_at timestamptz,week_key date,weekly_used smallint default 0,updated_at timestamptz);
create table public.coop_failure_consolation_weekly(account_id uuid,week_key date,used smallint,updated_at timestamptz,primary key(account_id,week_key));
create table public.coop_live_fellowship_weekly(account_id uuid,week_key date,used smallint,updated_at timestamptz,primary key(account_id,week_key));
create table public.expedition_wallets(account_id uuid primary key,expedition_marks bigint not null default 0,updated_at timestamptz);
create table public.expedition_currency_ledger(id uuid primary key default gen_random_uuid(),account_id uuid,run_id uuid,currency text,amount integer not null,reason text not null,idempotency_key text not null unique);
create table public.server_action_receipts(account_id uuid,action text,idempotency_key text,created_at timestamptz);
create table public.party_contract_instances_v16(id uuid primary key,definition_id text,season_key text);
create table public.party_contract_reward_entitlements_v16(id uuid primary key,instance_id uuid,account_id uuid,reward_key text,reward_json jsonb,created_at timestamptz,claimed_at timestamptz);
create table public.guild_project_instances(id uuid primary key,template_id text,status text,personal_reward_threshold integer);
create table public.guild_project_member_progress(project_instance_id uuid,account_id uuid,raw_points integer);
create table public.guild_project_reward_claims(project_instance_id uuid,account_id uuid,reward_key text,claimed_at timestamptz default now(),primary key(project_instance_id,account_id,reward_key));`);
await db.exec(cut(inbox,'create table private.reward_inbox_v1','create table private.reward_gift_catalog_v1'));
const claimCoop=migration('20261104000012_coop_failed_run_consolation_v1.sql');
const start=claimCoop.toLowerCase().indexOf('create or replace function public.claim_coop_reward');assert.ok(start>=0);
await db.exec(claimCoop.slice(start));
const fn=name=>{const at=inbox.indexOf('create function '+name);assert.ok(at>=0,name);const open=inbox.indexOf('$$',at);return inbox.slice(at,inbox.indexOf('$$',open+2)+2)+';';};
for(const name of ['private.reward_inbox_sync_v1','public.reward_inbox_state_v1','public.reward_inbox_claim_v1','public.reward_inbox_claim_all_v1'])await db.exec(fn(name));

const as=id=>db.query("select set_config('test.uid',$1,false)",[id]);
const rows=async(sql,args=[])=>(await db.query(sql,args)).rows,one=async(sql,args=[])=>Object.values((await rows(sql,args))[0])[0];
const claimAll=()=>one('select public.reward_inbox_claim_all_v1()'),inboxState=()=>one('select public.reward_inbox_state_v1()');
let n=0;
const player=async()=>{const id=`00000000-0000-4000-8000-${String(++n).padStart(12,'0')}`,character=`00000000-0000-4000-9000-${String(n).padStart(12,'0')}`;
 await db.query('insert into auth.users values($1)',[id]);await db.query('insert into public.character_wallets values($1,100,now())',[character]);
 await db.query('insert into public.online_game_states(account_id,character_id,state) values($1,$2,$3)',[id,character,{character:{gold:100},inventory:{stacks:[],gear:[],capacity:1}}]);return id;};
const help=(id,count,marks,kind='echo_assistance',phase='completed')=>db.query(`with r as (insert into public.expedition_runs(coop_mode,phase) select 'qmode',$5 from generate_series(1,$2) returning id)
 insert into public.coop_reward_entitlements(run_id,recipient_account_id,entitlement_kind,reward_stage,period_date_key,period_week_key,reward_json)
 select id,$1,$4,'final','2026-12-20','2026-12-14',case when $4='participant' then jsonb_build_object('enhanced_marks',$3::int) else jsonb_build_object('marks',$3::int) end from r`,[id,count,marks,kind,phase]);
const wallet=id=>one('select coalesce((select expedition_marks from public.expedition_wallets where account_id=$1),0)::int',[id]);
const saves=id=>one('select revision::int from public.online_game_states where account_id=$1',[id]);

// One by one, as before the fix: the amounts the new step has to match.
const before=await player();await as(before);await help(before,3,7);await help(before,1,4,'echo_assistance','failed');await help(before,2,0);
assert.deepEqual(await claimAll(),{claimed:6,blocked:0});assert.equal(await wallet(before),25);

const busy=await player(),other=await player();
await help(busy,120,7);await help(busy,5,4,'echo_assistance','failed');await help(busy,1000,0);await help(busy,2,50,'participant');await help(other,3,7);
await as(busy);assert.equal((await inboxState()).pendingCount,1127);
await db.exec(fix);
assert.equal((await inboxState()).pendingCount,127,'entries without value are gone and do not come back');
assert.equal(await one("select count(*)::int from public.coop_reward_entitlements where recipient_account_id=$1",[busy]),1127,'the entitlements stay');
const savesBefore=await saves(busy);
assert.deepEqual(await claimAll(),{claimed:127,blocked:0});
assert.equal(await wallet(busy),120*7+5*4+2*50);
assert.equal(await saves(busy)-savesBefore,2,'only the two own runs write the save');
assert.equal((await inboxState()).pendingCount,0);
assert.equal(await one('select sum(amount)::int from public.expedition_currency_ledger where account_id=$1',[busy]),120*7+5*4+2*50);
assert.equal(await one("select charges::int from public.coop_reward_charge_balances where account_id=$1",[busy]),1,'help spends no reward charges');
assert.deepEqual(await claimAll(),{claimed:0,blocked:0});assert.equal(await wallet(busy),960,'nothing is paid twice');
assert.equal((await one('select public.reward_inbox_state_v1(true)')).total,127);
assert.equal(await wallet(other),0,'another player is untouched');
await as(other);const single=(await inboxState()).entries[0].id;await one('select public.reward_inbox_claim_v1($1)',[single]);
assert.equal(await wallet(other),7);assert.deepEqual(await claimAll(),{claimed:2,blocked:0});assert.equal(await wallet(other),21);

// Other rewards go 40 at a time; a reward that does not fit never stops the ones behind it.
const gifts=await player();await as(gifts);
const gift=(attachments,at)=>db.query("insert into private.reward_inbox_v1(account_id,source_key,source_kind,source_id,title,attachments,created_at) values($1,'gift:'||gen_random_uuid(),'gift',gen_random_uuid(),'Gift',$2,$3)",[gifts,JSON.stringify(attachments),at]);
await db.query("update public.online_game_states set state=jsonb_set(state,'{inventory,capacity}','0') where account_id=$1",[gifts]);
for(let i=0;i<45;i++)await gift([{kind:'item',resourceId:'DEWLEAF',quantity:1}],'2026-12-01');
for(let i=0;i<50;i++)await gift([{kind:'gold',resourceId:'gold',quantity:10}],'2026-12-02');
// The loop of the app, from RewardsInboxScreen.
let claimed=0,pages=0,result;do{result=await claimAll();claimed+=result.claimed;pages++;}while(result.claimed>0&&result.claimed+result.blocked>=40&&pages<10);
assert.equal(claimed,50);assert.equal(result.blocked,45);assert.equal(await one('select gold::int from public.character_wallets w join public.online_game_states g using(character_id) where account_id=$1',[gifts]),600);

await as('');await assert.rejects(claimAll(),/AUTH_REQUIRED/);
const empty=await player();await db.query('update public.online_game_states set character_id=null where account_id=$1',[empty]);await as(empty);await assert.rejects(claimAll(),/Sync a character/);
for(const [role,allowed] of [['anon',false],['authenticated',true]])assert.equal(await one("select has_function_privilege($1,'public.reward_inbox_claim_all_v1()','execute')",[role]),allowed);
assert.equal(await one("select has_function_privilege('authenticated','private.reward_inbox_sync_v1(uuid)','execute')"),false);
await db.exec(fix);
await db.close();console.log('reward-inbox-claim-all: ok');
