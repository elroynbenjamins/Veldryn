/** The two request-saving migrations on a real PostgreSQL engine. Run from the backend folder. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const file=(name:string)=>readFileSync('supabase/'+name,'utf8');
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;

async function indexes(){
 const db=new PGlite();
 await db.exec(`create table public.expedition_runs(id uuid primary key,coop_mode text,status text);
  create table public.expedition_run_members(run_id uuid,character_id uuid,account_id uuid,primary key(run_id,character_id));
  create table public.expedition_currency_ledger(id uuid primary key default gen_random_uuid(),account_id uuid,run_id uuid,currency text,amount integer,reason text);
  create table public.guild_pve_receipts(id uuid primary key default gen_random_uuid(),account_id uuid,week_key date,kind text,amount integer);
  insert into expedition_runs select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'live','completed' from generate_series(1,3000) n;
  insert into expedition_run_members select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,gen_random_uuid(),('00000000-0000-4000-8000-'||lpad((n%500)::text,12,'0'))::uuid from generate_series(1,9000) n;
  insert into expedition_currency_ledger(account_id,run_id,currency,amount,reason) select ('00000000-0000-4000-8000-'||lpad((n%500)::text,12,'0'))::uuid,('00000000-0000-4000-8000-'||lpad((n%3000)::text,12,'0'))::uuid,'expedition_mark',5,'coop_combat_room' from generate_series(1,22000) n;
  insert into guild_pve_receipts(account_id,week_key,kind,amount) select ('00000000-0000-4000-8000-'||lpad((n%300)::text,12,'0'))::uuid,date '2026-12-21'-7*(n%8),'project',1 from generate_series(1,2400) n;
  analyze;`);
 const plan=async(sql:string)=>(await db.query<{'QUERY PLAN':string}>('explain '+sql)).rows.map(row=>row['QUERY PLAN']).join('\n');
 const reads:[string,string][]=[
  ['expedition_runs_live_active_idx',"select id from expedition_runs where coop_mode='live' and status='active' order by id limit 16"],
  ['expedition_currency_ledger_run_account_idx',`select sum(amount) from expedition_currency_ledger where account_id='${id(7)}' and run_id='${id(7)}' and currency='expedition_mark'`],
  ['expedition_run_members_account_idx',`select run_id from expedition_run_members where account_id='${id(7)}'`],
  ['guild_pve_receipts_account_week_kind_idx',`select sum(amount) from guild_pve_receipts where account_id='${id(7)}' and week_key='2026-12-21' and kind='project'`],
 ];
 const migration=file('migrations/20261224160000_server_request_indexes_v1.sql');
 for(const [name,sql] of reads)assert.ok(!(await plan(sql)).includes(name));
 await db.exec(migration);await db.exec(migration);await db.exec('analyze');
 for(const [name,sql] of reads)assert.ok((await plan(sql)).includes(name),name+' is not used:\n'+await plan(sql));
 await db.exec(file('release-candidates/20261224160000_server_request_indexes_v1.rollback.sql'));
 assert.deepEqual((await db.query("select indexname from pg_indexes where schemaname='public' and indexname like '%_idx'")).rows,[]);
 await db.close();
}

async function snapshot(){
 const db=new PGlite();
 const leader=id(1),officer=id(2),member=id(3),solo=id(4),applicant=id(5),guild=id(100),other=id(200);
 // The two table policies are copied from production; v1 and the reward count are the repository migrations.
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
  create schema auth;create schema private;grant usage on schema auth,private to authenticated,anon,service_role;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create table guild_members(guild_id uuid,account_id uuid,role text,primary key(guild_id,account_id));
  create table guild_applications(id uuid primary key default gen_random_uuid(),guild_id uuid,account_id uuid,status text);
  create function private.is_current_user_guild_member(p uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.guild_members m where m.guild_id=p and m.account_id=auth.uid())$$;
  alter table guild_members enable row level security;alter table guild_applications enable row level security;
  create policy guild_members_visible on guild_members for select using(account_id=(select auth.uid()) or private.is_current_user_guild_member(guild_id));
  create policy leaders_read on guild_applications for select using(exists(select 1 from guild_members gm where gm.guild_id=guild_applications.guild_id and gm.account_id=(select auth.uid()) and gm.role=any(array['leader','officer'])));
  create policy own_read on guild_applications for select using(account_id=(select auth.uid()));
  create table guild_project_instances(id uuid primary key,guild_id uuid,template_id text,slot_index integer,cycle_key text,status text,personal_reward_threshold integer,ends_at timestamptz);
  create table guild_project_member_progress(project_instance_id uuid,account_id uuid,raw_points integer);
  create table guild_project_reward_claims(project_instance_id uuid,account_id uuid,reward_key text);
  grant select on guild_members,guild_applications,guild_project_instances,guild_project_member_progress,guild_project_reward_claims to authenticated;
  create function friend_request_list() returns table(direction text) language sql as $$select 'incoming' union all select 'incoming' union all select 'outgoing'$$;
  create function social_invitation_state_v1() returns jsonb language sql as $$select '{"party":[],"guild":[]}'::jsonb$$;
  create function social_chat_attention_state_v1() returns jsonb language sql as $$select '{"guild":{"unread":2},"party":{"unread":0}}'::jsonb$$;
  insert into guild_members values('${guild}','${leader}','leader'),('${guild}','${officer}','officer'),('${guild}','${member}','member');
  insert into guild_applications(guild_id,account_id,status) values('${guild}','${applicant}','pending'),('${guild}','${solo}','pending'),('${guild}','${id(6)}','declined'),('${other}','${id(7)}','pending');
  insert into guild_project_instances values('${id(900)}','${guild}','guild_weekly_shared_effort',1,'week','completed',10,now()-interval '1 hour');
  insert into guild_project_member_progress values('${id(900)}','${member}',12);`);
 await db.exec(file('migrations/20261130093130_social_notification_snapshot_v1.sql'));
 await db.exec(file('migrations/20261130094103_guild_project_reward_attention_v1.sql'));
 await db.exec(file('migrations/20261224160100_social_notification_snapshot_v2.sql'));
 const as=async(account:string|null,role='authenticated')=>{
  await db.exec(`begin;set local role ${role};select set_config('request.jwt.claim.sub','${account??''}',true)`);
  try{
   const row=(await db.query<{v1:Record<string,unknown>;v2:Record<string,unknown>}>('select social_notification_snapshot_v1() as v1,social_notification_snapshot_v2() as v2')).rows[0];
   const {guild:mine,...rest}=row.v2;assert.deepEqual(rest,row.v1,'the friend, invitation and chat sections are those of v1');return mine;
  }finally{await db.exec('rollback');}
 };
 assert.deepEqual(await as(leader),{accountId:leader,guildId:guild,role:'leader',projectRewards:0,applications:2});
 assert.deepEqual(await as(officer),{accountId:officer,guildId:guild,role:'officer',projectRewards:0,applications:2});
 assert.deepEqual(await as(member),{accountId:member,guildId:guild,role:'member',projectRewards:1,applications:0});
 assert.deepEqual(await as(solo),{accountId:solo,guildId:null,role:null,projectRewards:0,applications:0},'no guild is a confirmed zero; own applications are not counted');
 // Closed to everyone else, exactly like v1.
 await assert.rejects(as(null),/authentication_required/);
 for(const role of ['anon','service_role'])await assert.rejects(as(leader,role),/permission denied/);
 const security=await db.query("select prosecdef,proconfig::text,array_to_string(proacl,',') acl from pg_proc where proname in ('social_notification_snapshot_v1','social_notification_snapshot_v2') order by proname");
 assert.deepEqual(security.rows[0],security.rows[1],'same rights, invoker mode and search_path as v1');
 // A failing part is null, not zero, and never hides the others.
 await db.exec('alter function guild_project_reward_attention_v1(uuid) rename to hidden_attention');
 assert.deepEqual(await as(leader),{accountId:leader,guildId:guild,role:'leader',projectRewards:null,applications:2});
 await db.exec('alter table guild_applications rename to hidden_applications');
 assert.deepEqual(await as(leader),{accountId:leader,guildId:guild,role:'leader',projectRewards:null,applications:null});
 await db.exec('alter table guild_members rename to hidden_members');
 assert.equal(await as(leader),null);
 await db.exec(file('release-candidates/20261224160100_social_notification_snapshot_v2.rollback.sql'));
 assert.equal((await db.query("select 1 from pg_proc where proname='social_notification_snapshot_v2'")).rows.length,0);
 await db.close();
}
async function main(){await indexes();await snapshot();console.log('PASS server request migrations: indexes are used, badge snapshot rights and partial failures, both rollbacks');}
main().catch(error=>{console.error(error);process.exitCode=1;});
