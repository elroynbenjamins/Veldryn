/**
 * Replay every committed migration, in order, into an in-memory PostgreSQL
 * (PGlite) and fail when one does not apply. Catches a rewrite of a missing
 * object, a drifted anchor, a bad signature and broken SQL before a deploy.
 *
 * Old files that never replayed are listed in replay-known-unreplayable.json.
 * That list may only shrink: a listed file that applies again must be removed,
 * and a new migration can never be added to it without a visible review.
 *
 *   node tools/replay-migrations-pglite.mjs                 check all migrations
 *   node tools/replay-migrations-pglite.mjs --schema-out f  also write functions/ACL as json
 *   node tools/replay-migrations-pglite.mjs --self-test     prove that a broken migration fails
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const migrationsDir=path.join(root,'backend/supabase/migrations');
const productionOnlyDirs=['docs/operations/recovered-migrations','backend/supabase/ops/hosted-production'].map(dir=>path.join(root,dir));
const knownPath=path.join(root,'tools/replay-known-unreplayable.json');
const pglite=path.join(root,'backend/node_modules/@electric-sql/pglite/dist');

// The parts of a hosted Supabase project that migrations rely on but do not create.
export const bootstrap=`
create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;create role supabase_admin nologin;create role authenticator nologin;create role supabase_auth_admin nologin;create role dashboard_user nologin;
create schema extensions;create schema auth;create schema storage;create schema cron;create schema realtime;create schema net;create schema vault;
create table auth.users(id uuid primary key default gen_random_uuid(),email text,is_anonymous boolean default false,created_at timestamptz default now(),raw_app_meta_data jsonb default '{}',raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz,last_sign_in_at timestamptz,updated_at timestamptz,deleted_at timestamptz,banned_until timestamptz,aud text,role text,phone text);
create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade,created_at timestamptz,updated_at timestamptz,not_after timestamptz);
create table auth.identities(id uuid default gen_random_uuid() primary key,provider_id text,user_id uuid references auth.users(id) on delete cascade,identity_data jsonb,provider text,created_at timestamptz,updated_at timestamptz,last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claim.role',true)$$;
grant usage on schema auth,public,extensions to anon,authenticated,service_role;
create table cron.job(jobid bigserial primary key,schedule text,command text,nodename text,nodeport int,database text,username text,active boolean default true,jobname text unique);
create table cron.job_run_details(jobid bigint,runid bigserial primary key,job_pid int,database text,username text,command text,status text,return_message text,start_time timestamptz,end_time timestamptz);
create function cron.schedule(a text,b text,c text) returns bigint language sql as $$insert into cron.job(jobname,schedule,command)values(a,b,c) on conflict(jobname) do update set schedule=excluded.schedule,command=excluded.command returning jobid$$;
create function cron.unschedule(a text) returns boolean language sql as $$delete from cron.job where jobname=a;select true$$;
create function cron.unschedule(a bigint) returns boolean language sql as $$delete from cron.job where jobid=a;select true$$;
create function cron.alter_job(job_id bigint,schedule text default null,command text default null,database text default null,username text default null,active boolean default null) returns void language sql as $$update cron.job set active=coalesce($6,active) where jobid=$1$$;
create publication supabase_realtime;
create extension if not exists pgcrypto with schema extensions;
insert into pg_catalog.pg_extension(oid,extname,extowner,extnamespace,extrelocatable,extversion) select 900001,'pg_cron',10,'cron'::regnamespace,false,'1.6';
alter default privileges in schema public grant all on tables to anon,authenticated,service_role;alter default privileges in schema public grant all on functions to anon,authenticated,service_role;alter default privileges in schema public grant all on sequences to anon,authenticated,service_role;
set search_path=public,extensions;`;

export async function openDatabase(){
 const {PGlite}=await import(pathToFileURL(path.join(pglite,'index.js')));
 const extensions={};
 for(const name of ['pgcrypto','citext','pg_trgm','uuid_ossp','btree_gist'])
  try{extensions[name]=(await import(pathToFileURL(path.join(pglite,'contrib/'+name+'.js'))))[name]}catch{}
 const db=new PGlite({extensions});
 await db.exec(bootstrap);
 return db;
}

const read=dir=>fs.readdirSync(dir).filter(name=>/^\d{14}_.+\.sql$/.test(name)).map(name=>({name,sql:fs.readFileSync(path.join(dir,name),'utf8')}));
/** Repository migrations plus the recovered SQL that only production ever ran, in version order. */
export function migrationFiles(){
 const files=new Map();
 // A recovered file replaces the empty 'reconciled_remote_history' receipt of the same version.
 for(const dir of [migrationsDir,...productionOnlyDirs])for(const file of read(dir))files.set(file.name.slice(0,14),file);
 return [...files.values()].sort((a,b)=>a.name<b.name?-1:1);
}

/** Old files that compare their base with an exact text only production had: change that text for the replay. */
export function adaptFiles(files,replayWith){
 const left=new Set(Object.keys(replayWith));
 const adapted=files.map(file=>{
  if(!left.delete(file.name))return file;
  let sql=file.sql.replace(/\r\n/g,'\n');
  for(const [from,to] of replayWith[file.name].edits){
   if(!sql.includes(from))throw Error(`replayWith: text not found in ${file.name}: ${from}`);
   sql=sql.replaceAll(from,()=>to);
  }
  return {...file,sql};
 });
 if(left.size)throw Error(`replayWith names a missing file: ${[...left].join(', ')}`);
 return adapted;
}

/** Everything the replay needs, in the order and form it is applied. */
export function replayPlan(){
 const {replayAfter,replayWith}=JSON.parse(fs.readFileSync(knownPath,'utf8'));
 return orderFiles(adaptFiles(migrationFiles(),replayWith),replayAfter);
}

/** Old files whose version number is earlier than what they depend on: replay them where production did. */
export function orderFiles(files,replayAfter){
 const byName=new Map(files.map(file=>[file.name,file])),ordered=[];
 for(const [name,after] of Object.entries(replayAfter))if(!byName.has(name)||!byName.has(after))throw Error(`replayAfter names a missing file: ${name} -> ${after}`);
 for(const file of files){
  if(!(file.name in replayAfter))ordered.push(file);
  for(const [name,after] of Object.entries(replayAfter))if(after===file.name)ordered.push(byName.get(name));
 }
 return ordered;
}

// PostgreSQL takes its clock from Date.now. Each file sees the moment in its own version number, so a
// date guard inside a migration gives the same result on every day this check runs.
const systemNow=Date.now.bind(Date);let clock=null;
const versionTime=name=>{const n=(from,to)=>Number(name.slice(from,to));return Date.UTC(n(0,4),n(4,6)-1,n(6,8),n(8,10),n(10,12),n(12,14))};

/** Apply files in order. Every failure is recorded; the replay always continues. */
export async function replay(db,files){
 const failures=new Map();
 Date.now=()=>clock??systemNow();
 for(const {name,sql} of files){
  clock=Math.max(clock??0,versionTime(name));
  try{await db.exec(sql.replace(/create\s+extension(?:\s+if\s+not\s+exists)?\s+"?pg_cron"?[^;]*;/gi,''))}
  catch(error){failures.set(name,String(error.message));try{await db.exec('rollback')}catch{}}
  // One file must not change role or search_path for the next one.
  await db.exec('reset all;reset role;reset session authorization;set search_path=public,extensions');
 }
 Date.now=systemNow;clock=null;
 return failures;
}

export async function describeFunctions(db){
 const {rows}=await db.query(`select n.nspname||'.'||p.proname as name,pg_get_function_identity_arguments(p.oid) as args,has_function_privilege('authenticated',p.oid,'execute') as authenticated,has_function_privilege('service_role',p.oid,'execute') as service from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in('public','private') and p.prokind='f' and not exists(select 1 from pg_depend d where d.objid=p.oid and d.deptype='e') order by 1,2`);
 return rows;
}

export function judge(failures,known,files){
 const present=new Set(files.map(file=>file.name));
 return {
  unexpected:[...failures].filter(([name])=>!(name in known)),
  healed:Object.keys(known).filter(name=>present.has(name)&&!failures.has(name)),
  gone:Object.keys(known).filter(name=>!present.has(name)),
 };
}

async function selfTest(){
 const db=await openDatabase();
 const files=[
  {name:'20990101000001_ok.sql',sql:'create table public.guard_a(id int);'},
  {name:'20990101000002_missing_object.sql',sql:'create table public.guard_half(id int);alter table public.guard_missing add column x int;'},
  {name:'20990101000003_after_failure.sql',sql:'create function public.guard_fn() returns int language sql as $$select count(*)::int from public.guard_a$$;'},
 ];
 const failures=await replay(db,files);
 const verdict=judge(failures,{},files);
 const half=await db.query("select to_regclass('public.guard_half') is null as clean");
 if(verdict.unexpected.length!==1||verdict.unexpected[0][0]!==files[1].name)throw Error('SELF-TEST: the broken migration was not reported');
 if(!half.rows[0].clean)throw Error('SELF-TEST: a failed migration left objects behind');
 if(judge(new Map(),{[files[0].name]:'x'},files).healed.length!==1)throw Error('SELF-TEST: a repaired file stayed on the exception list');
 if(adaptFiles(files,{[files[0].name]:{reason:'x',edits:[['guard_a','guard_b']]}})[0].sql.includes('guard_a'))throw Error('SELF-TEST: a text was not adapted');
 if(!(await describeFunctions(db)).some(row=>row.name==='public.guard_fn'))throw Error('SELF-TEST: replay stopped at the first failure');
 console.log('PASS: replay self-test (a broken migration fails the check).');
}

async function main(){
 const args=process.argv.slice(2);
 if(args.includes('--self-test'))return selfTest();
 const started=Date.now(),{files:known}=JSON.parse(fs.readFileSync(knownPath,'utf8')),files=replayPlan();
 const db=await openDatabase(),failures=await replay(db,files),{unexpected,healed,gone}=judge(failures,known,files);
 const out=args.indexOf('--schema-out');
 if(out>=0)fs.writeFileSync(args[out+1],JSON.stringify(await describeFunctions(db)));
 console.log(`Replayed ${files.length} migrations in ${((Date.now()-started)/1000).toFixed(1)} s: ${files.length-failures.size} applied, ${failures.size} failed.`);
 if(args.includes('--print-failures'))console.log(JSON.stringify(Object.fromEntries(failures),null,1));
 for(const [name,message] of unexpected)console.error(`FAIL: ${name} does not apply: ${message}`);
 for(const name of healed)console.error(`FAIL: ${name} applies now; remove it from tools/replay-known-unreplayable.json.`);
 for(const name of gone)console.error(`FAIL: ${name} is listed in tools/replay-known-unreplayable.json but does not exist.`);
 if(unexpected.length||healed.length||gone.length)process.exitCode=1;
 else console.log('PASS: every migration outside the known list applies.');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
