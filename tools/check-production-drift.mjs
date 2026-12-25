/**
 * Report production database code that nobody recorded in the repository: function
 * bodies, SECURITY DEFINER, search_path, execute grants, row level security policies,
 * triggers and migrations without a file. Read-only; it never sees rows of a table.
 *
 * Compared with tools/production-functions.json. A difference is also accepted when the
 * repository's own migrations produce it, so a normal deploy raises no alarm.
 *
 *   VELDRYN_READONLY_DATABASE_URL=postgres://... node tools/check-production-drift.mjs
 *   node tools/check-production-drift.mjs --export snapshot.json   result of tools/production-snapshot.sql
 *   ... --write        record the current production state after reviewing it
 *   ... --self-test
 */
import {spawnSync} from 'node:child_process';
import {existsSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {FILES as RELEASE_207} from './release-207-database.manifest.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const recordedPath=path.join(root,'tools/production-functions.json');
const sqlPath=path.join(root,'tools/production-snapshot.sql');
const kinds={functions:'function',policies:'policy',triggers:'trigger'};
const migrationDirs=['backend/supabase/migrations','docs/operations/recovered-migrations','backend/supabase/ops/hosted-production'];

/** Accept the bare object, [{snapshot:{...}}] as the SQL editor exports it, or psql text. */
export function parseSnapshot(text){
 let value=JSON.parse(text);
 while(Array.isArray(value)||value?.snapshot){
  value=Array.isArray(value)?value[0]:value.snapshot;
  if(typeof value==='string')value=JSON.parse(value);
 }
 if(!value?.functions||!value.policies||!value.triggers)throw Error('This is not a result of tools/production-snapshot.sql');
 return value;
}

// Grants differ between a fresh replay and production defaults, so a deploy is recognised by everything else.
const withoutGrants=value=>value?.replace(/ exec=.*/,'');

/** Every difference between production and the record that the repository does not explain. */
export function compare(live,recorded,replayed={}){
 const problems=[];
 for(const [kind,label] of Object.entries(kinds)){
  const now=live[kind],old=recorded[kind],repo=replayed[kind]??{};
  for(const key of [...new Set([...Object.keys(now),...Object.keys(old)])].sort()){
   if(now[key]===old[key])continue;
   if(!(key in now)){if(key in repo||!replayed[kind])problems.push(`${label} ${key} was removed from production`);continue}
   const sameGrants=!(key in old)||now[key].match(/ exec=.*/)?.[0]===old[key].match(/ exec=.*/)?.[0];
   if(sameGrants&&key in repo&&withoutGrants(repo[key])===withoutGrants(now[key]))continue;
   if(!(key in old))problems.push(`${label} ${key} is new in production and not in the repository`);
   else if(withoutGrants(now[key])===withoutGrants(old[key]))problems.push(`${label} ${key} has other execute grants: ${old[key].match(/exec=.*/)?.[0]} -> ${now[key].match(/exec=.*/)?.[0]}`);
   else problems.push(`${label} ${key} has another definition in production than recorded`);
  }
 }
 const open=new Set(recorded.tables_without_rls??[]);
 for(const table of live.tables_without_rls??[])if(!open.has(table))problems.push(`table ${table} has no row level security`);
 return problems;
}

/** Production versions often differ from the file names, so a migration is recognised by either one. */
export function unrecordedMigrations(live,fileNames,reviewed=[]){
 const plain=name=>name.replace(/\.sql$/,'').replace(/^(\d{14}_)+/,'').replace(/_\d{14}$/,'').replace(/_v\d+$/,''),versions=new Set(),names=new Set(),known=new Set(reviewed);
 for(const file of fileNames){versions.add(file.slice(0,14));names.add(plain(file))}
 return live.filter(row=>{const [version,...rest]=row.split(' '),name=rest.join(' ');return !known.has(row)&&!versions.has(version)&&!names.has(plain(name))});
}

function readProduction(){
 const at=process.argv.indexOf('--export');
 if(at>=0)return parseSnapshot(readFileSync(process.argv[at+1],'utf8'));
 const url=process.env.VELDRYN_READONLY_DATABASE_URL;
 if(!url)return null;
 const target=new URL(url);
 // Through the environment, so that the password is on no command line and in no error text.
 const result=spawnSync('psql',['-X','-A','-t','-q','-v','ON_ERROR_STOP=1','-f',sqlPath],{encoding:'utf8',maxBuffer:64*1024*1024,env:{...process.env,VELDRYN_READONLY_DATABASE_URL:'',
  PGHOST:target.hostname,PGPORT:target.port||'5432',PGUSER:decodeURIComponent(target.username),PGPASSWORD:decodeURIComponent(target.password),PGDATABASE:target.pathname.slice(1)||'postgres',
  PGSSLMODE:target.searchParams.get('sslmode')??'require',PGOPTIONS:'-c search_path=public,extensions -c default_transaction_read_only=on -c statement_timeout=60000',PGCONNECT_TIMEOUT:'15'}});
 if(result.error)throw Error(`psql could not start: ${result.error.code}`);
 if(result.status!==0)throw Error(`Reading production failed: ${result.stderr.trim().split('\n').at(-1)}`);
 return parseSnapshot(result.stdout);
}

async function replayRepository(){
 const {openDatabase,replay,replayPlan}=await import('./replay-migrations-pglite.mjs');
 const db=await openDatabase();
 await replay(db,replayPlan());
 await db.exec('create schema if not exists supabase_migrations;create table supabase_migrations.schema_migrations(version text,name text)');
 return (await db.query(readFileSync(sqlPath,'utf8'))).rows[0].snapshot;
}

// The Market activation files are not migrations but are recorded as such, see that manifest.
const files=()=>[...RELEASE_207.map(file=>`${file.version}_${file.name}.sql`),...migrationDirs.filter(dir=>existsSync(path.join(root,dir))).flatMap(dir=>readdirSync(path.join(root,dir))).filter(name=>/^\d{14}_.+\.sql$/.test(name))];
const sorted=object=>Object.fromEntries(Object.entries(object).sort(([a],[b])=>a<b?-1:1));

function selfTest(){
 const row=(hash,exec)=>`${hash} definer path=public exec=${exec}`;
 const recorded={functions:{'public.a()':row('1','authenticated'),'public.b()':row('2','service_role')},policies:{'public.t p':'x'},triggers:{},tables_without_rls:[]};
 const live=change=>({...structuredClone(recorded),...change});
 const count=(change,replayed)=>compare(live(change),recorded,replayed).length;
 const expect=(condition,message)=>{if(!condition)throw Error('SELF-TEST: '+message)};
 expect(count({})===0,'an unchanged database was reported');
 const patched={functions:{...recorded.functions,'public.a()':row('9','authenticated')}};
 expect(count(patched)===1,'a hand-changed function was not reported');
 expect(count(patched,{functions:{'public.a()':row('9','')},policies:{},triggers:{}})===0,'a deployed migration was reported as drift');
 expect(count({functions:{...recorded.functions,'public.b()':row('2','PUBLIC,service_role')}},{functions:recorded.functions})===1,'an opened grant was not reported');
 expect(count({policies:{}},undefined)===1,'a removed policy was not reported');
 expect(count({tables_without_rls:['public.t']})===1,'a table without row level security was not reported');
 expect(unrecordedMigrations(['20990101000001 known','20990101000002 20980101000000_known','20990101000003 by_hand'],['20970101000000_known.sql']).length===1,'an unrecorded migration was not reported');
 expect(unrecordedMigrations(['20990101000003 by_hand'],[],['20990101000003 by_hand']).length===0,'a reviewed migration was reported');
 expect(parseSnapshot(JSON.stringify([{snapshot:JSON.stringify(recorded)}])).functions['public.a()'],'an SQL editor export was not read');
 console.log('PASS: production drift self-test.');
}

async function main(){
 if(process.argv.includes('--self-test'))return selfTest();
 const live=readProduction();
 if(!live){console.log('SKIPPED: set VELDRYN_READONLY_DATABASE_URL or pass --export <file>.');return}
 if(process.argv.includes('--write')){
  const record={note:'Recorded state of the production database code. Written by tools/check-production-drift.mjs --write; no player data.',functions:sorted(live.functions),policies:sorted(live.policies),triggers:sorted(live.triggers),tables_without_rls:live.tables_without_rls,
   reviewed_migrations_without_file:unrecordedMigrations(live.migrations??[],files())};
  writeFileSync(recordedPath,JSON.stringify(record,null,1)+'\n');
  console.log(`Recorded ${Object.keys(live.functions).length} functions, ${Object.keys(live.policies).length} policies and ${Object.keys(live.triggers).length} triggers.`);
 }
 const recorded=JSON.parse(readFileSync(recordedPath,'utf8'));
 const problems=[...compare(live,recorded,await replayRepository()),
  ...unrecordedMigrations(live.migrations??[],files(),recorded.reviewed_migrations_without_file).map(row=>`migration ${row} ran in production but has no file in the repository`)];
 for(const problem of problems)console.error('DRIFT: '+problem);
 if(problems.length){console.error(`${problems.length} unrecorded difference(s). Bring the change into the repository as a migration file, or review it and record it with --write.`);process.exitCode=1}
 else console.log('PASS: production matches the recorded state and the repository.');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
