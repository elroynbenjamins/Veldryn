/** One-shot protected production connection provisioning. Do not print credentials. */
import assert from 'node:assert/strict';
import {randomBytes, X509Certificate} from 'node:crypto';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

const project='nyjwigipamnvpdvpauuv';
const login='veldryn_scouting_production_login';
const token=process.env.SUPABASE_ACCESS_TOKEN;
const migrate=process.env.SCOUTING_PRODUCTION_MIGRATE==='true';
assert(token && process.env.SCOUTING_CONNECTION_CONFIRM===(migrate?'MIGRATE_SCOUTING_PRODUCTION':'CONNECT_SCOUTING_PRODUCTION'));
const base=`https://api.supabase.com/v1/projects/${project}`;
const headers={Authorization:`Bearer ${token}`,'Content-Type':'application/json'};
async function request(path,method='GET',body){
 const response=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(60000)});
 if(!response.ok)throw Error(`management_${method}_${path.split('/')[1]}_${response.status}`);
 const text=await response.text();
 return text?JSON.parse(text):null;
}
const query=async(sql,read_only=true)=>{
 const rows=await request('/database/query','POST',{query:sql,read_only});
 assert(Array.isArray(rows),'management_query_shape');
 return rows;
};

const role=(await query(`select rolname,rolcanlogin,rolsuper,rolcreatedb,rolcreaterole,rolbypassrls from pg_roles where rolname='${login}'`))[0];
assert(role?.rolname===login && (migrate || !role.rolcanlogin) && !role.rolsuper && !role.rolcreatedb && !role.rolcreaterole && !role.rolbypassrls,'restricted_login_preflight');
const gate=(await query("select g.phase,g.gates_passed,r.released from private.scouting_hosted_cutover_v1 g cross join public.scouting_runtime_config_v1 r where g.singleton and r.singleton"))[0];
assert((gate?.phase==='legacy'||(migrate && gate?.phase==='drain')) && !gate.gates_passed && !gate.released,'scouting_gate_preflight');
const poolers=await request('/config/database/pooler');
assert(Array.isArray(poolers),'pooler_config_shape');
const primary=poolers.find(p=>p.database_type==='PRIMARY' && p.db_port===5432) ?? poolers.find(p=>p.database_type==='PRIMARY');
const host=primary?.db_host;
assert(typeof host==='string' && /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host),'pooler_host');
const caResponse=await fetch('https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt',{signal:AbortSignal.timeout(30000)});
assert(caResponse.ok,'ca_download');
const ca=await caResponse.text();
assert(ca.includes('-----BEGIN CERTIFICATE-----'),'ca_pem');
const certificate=new X509Certificate(ca);
assert.equal(certificate.fingerprint256.replaceAll(':','').toLowerCase(),'807025ad50d4ed219d2c9c7d299c004f824eb00cf7f65afef607d07b72e6cafa','ca_fingerprint');
const secretNames=new Set((await request('/secrets')).map(s=>s.name));
assert(migrate || (!secretNames.has('SCOUTING_PRODUCTION_DATABASE_URL') && !secretNames.has('SCOUTING_PRODUCTION_DATABASE_CA')),'connection_already_configured');
const password=randomBytes(48).toString('hex');
const url=`postgresql://${login}.${project}:${password}@${host}:5432/postgres`;
await query(`alter role ${login} password '${password}'`,false);
await request('/secrets','POST',[
 {name:'SCOUTING_PRODUCTION_DATABASE_URL',value:url},
 {name:'SCOUTING_PRODUCTION_DATABASE_CA',value:ca},
 {name:'SCOUTING_PRODUCTION_ENABLED',value:'true'},
]);
await query(`alter role ${login} login`,false);
assert(process.env.SCOUTING_PG_ROOT,'pg_operator_dependency');
const require=createRequire(join(process.env.SCOUTING_PG_ROOT,'package.json'));
const {Client}=require('pg');
let connected=false;
for(let attempt=1;attempt<=6;attempt++){
 const client=new Client({connectionString:url,ssl:{ca,rejectUnauthorized:true},connectionTimeoutMillis:10000});
 try{
  await client.connect();
  const identity=(await client.query('select current_user::text as role_name,session_user::text as login_name')).rows[0];
  assert(identity?.role_name===login && identity?.login_name===login,'restricted_login_identity');
  await client.query('begin');
  await client.query('set local role veldryn_scouting_production');
  const delegated=(await client.query('select current_user::text as role_name')).rows[0];
  assert.equal(delegated?.role_name,'veldryn_scouting_production','restricted_role_delegation');
  await client.query('rollback');
  connected=true;
  break;
 }catch(error){
  if(error?.code!=='28P01'||attempt===6)throw Error('restricted_login_connection_failed');
  console.log(JSON.stringify({poolerPasswordRefreshAttempt:attempt}));
  await new Promise(resolve=>setTimeout(resolve,15000));
 }finally{await client.end().catch(()=>{});}
}
assert(connected,'restricted_login_connection_failed');
const enabled=(await query(`select rolcanlogin from pg_roles where rolname='${login}'`))[0];
assert(enabled?.rolcanlogin===true,'restricted_login_enable');
const names=new Set((await request('/secrets')).map(s=>s.name));
assert(['SCOUTING_PRODUCTION_DATABASE_URL','SCOUTING_PRODUCTION_DATABASE_CA','SCOUTING_PRODUCTION_ENABLED'].every(n=>names.has(n)),'connection_secrets_readback');
console.log(JSON.stringify({restrictedLogin:true,verifiedTlsConnection:true,restrictedRoleDelegation:true,connectionSecrets:true,endpointEnabled:true,phase:gate.phase,released:false}));
if(migrate){
 const preflightSql=readFileSync(new URL('../backend/supabase/release-gates/exploration_scouting_2_drain_preflight.sql',import.meta.url),'utf8');
 const census=async()=>{
  const rows=await query(preflightSql);
  assert(rows.length===1,'migration_census_shape');
  const row=rows[0];
  for(const key of ['playable_saves','unmigrated_playable_saves','unique_drain_blocked_accounts','existing_capture_projection_blockers','roster_identity_issues'])assert(Number.isSafeInteger(Number(row[key])),'migration_census_value');
  assert(Number(row.playable_saves)>0 && Number(row.unique_drain_blocked_accounts)===0 && Number(row.existing_capture_projection_blockers)===0 && Number(row.roster_identity_issues)===0,'migration_census_blocked');
  return row;
 };
 const before=await census();
 console.log(JSON.stringify({phase:gate.phase,playableSaves:Number(before.playable_saves),unmigrated:Number(before.unmigrated_playable_saves),drainBlockers:0}));
 if(gate.phase==='legacy')await query("update private.scouting_hosted_cutover_v1 set phase='drain' where singleton and phase='legacy' and gates_passed=false",false);
 const drain=(await query("select phase,gates_passed from private.scouting_hosted_cutover_v1 where singleton"))[0];
 assert(drain?.phase==='drain' && !drain.gates_passed,'migration_drain_gate');
 const directory=mkdtempSync(join(process.env.RUNNER_TEMP,'scouting-migration-'));
 try{
  const targets=async()=>(await query(`select s.account_id::text as account_id
    from public.online_game_states s where s.state->'character'->>'id' is not null and (
      not exists(select 1 from public.account_exploration_v1 e where e.account_id=s.account_id)
      or not exists(select 1 from public.character_scouting_access_v1 a where a.account_id=s.account_id and a.character_id::text=s.state->'character'->>'id')
      or exists(select 1 from jsonb_array_elements(coalesce(s.state->'otherCharacters','[]'::jsonb)) parked
        where not exists(select 1 from public.character_scouting_access_v1 a where a.account_id=s.account_id and a.character_id::text=parked->'character'->>'id'))
      or coalesce((select sum(coalesce((select (skill->>'xp')::bigint
        from jsonb_array_elements(coalesce(row->'skills','[]'::jsonb)) skill
        where skill->>'skillId'='exploration' limit 1),0))
        from jsonb_array_elements(jsonb_build_array(s.state)||coalesce(s.state->'otherCharacters','[]'::jsonb)) row),0)
        > coalesce((select e.xp from public.account_exploration_v1 e where e.account_id=s.account_id),0)
    ) order by s.account_id`)).map(r=>r.account_id);
  for(let pass=0;pass<4;pass++){
   const ids=await targets();
   if(ids.length===0)break;
   assert(ids.length<=10000 && ids.every(id=>/^[a-f0-9-]{36}$/.test(id)),'migration_scope');
   const file=join(directory,`accounts-${pass}.json`);
   writeFileSync(file,JSON.stringify(ids),{mode:0o600});
   console.log(JSON.stringify({migrationPass:pass+1,accounts:ids.length}));
   // The child receives only these named values. pg's Node compatibility code
   // also probes optional PG* environment names during client construction.
   const child=spawnSync('deno',['run','--allow-env',`--allow-net=${host}:5432`,`--allow-read=${file}`,'build/scouting-hosted-qa/production-migrate.ts'],{
    stdio:'inherit',timeout:110*60*1000,
    env:{PATH:process.env.PATH,HOME:process.env.HOME,DENO_DIR:process.env.DENO_DIR,SUPABASE_URL:`https://${project}.supabase.co`,SCOUTING_PRODUCTION_DATABASE_URL:url,SCOUTING_PRODUCTION_DATABASE_CA:ca,SCOUTING_PRODUCTION_MIGRATION_IDS_FILE:file,SCOUTING_PRODUCTION_MIGRATION_CONFIRM:'MIGRATE_DRAINED_PRODUCTION_ACCOUNTS'},
   });
   assert(child.status===0,'migration_operator_failed');
   const after=await census();
   console.log(JSON.stringify({migrationPass:pass+1,remaining:Number(after.unmigrated_playable_saves)}));
  }
  const final=await census();
  assert(Number(final.unmigrated_playable_saves)===0,'migration_incomplete');
  assert((await targets()).length===0,'migration_roster_or_progress_incomplete');
  console.log(JSON.stringify({phase:'drain',playableSaves:Number(final.playable_saves),unmigrated:0,missingRosterAccess:0,uncapturedLegacyXp:0,activated:false}));
 }finally{rmSync(directory,{recursive:true,force:true});}
}
