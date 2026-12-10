/** One-shot protected production connection provisioning. Do not print credentials. */
import assert from 'node:assert/strict';
import {randomBytes, X509Certificate} from 'node:crypto';
import {createRequire} from 'node:module';
import {join} from 'node:path';

const project='nyjwigipamnvpdvpauuv';
const login='veldryn_scouting_production_login';
const token=process.env.SUPABASE_ACCESS_TOKEN;
assert(token && process.env.SCOUTING_CONNECTION_CONFIRM==='CONNECT_SCOUTING_PRODUCTION');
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
assert(role?.rolname===login && !role.rolcanlogin && !role.rolsuper && !role.rolcreatedb && !role.rolcreaterole && !role.rolbypassrls,'restricted_login_preflight');
const gate=(await query("select g.phase,g.gates_passed,r.released from private.scouting_hosted_cutover_v1 g cross join public.scouting_runtime_config_v1 r where g.singleton and r.singleton"))[0];
assert(gate?.phase==='legacy' && !gate.gates_passed && !gate.released,'scouting_gate_preflight');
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
assert(!secretNames.has('SCOUTING_PRODUCTION_DATABASE_URL') && !secretNames.has('SCOUTING_PRODUCTION_DATABASE_CA'),'connection_already_configured');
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
}finally{await client.end().catch(()=>{});}
const enabled=(await query(`select rolcanlogin from pg_roles where rolname='${login}'`))[0];
assert(enabled?.rolcanlogin===true,'restricted_login_enable');
const names=new Set((await request('/secrets')).map(s=>s.name));
assert(['SCOUTING_PRODUCTION_DATABASE_URL','SCOUTING_PRODUCTION_DATABASE_CA','SCOUTING_PRODUCTION_ENABLED'].every(n=>names.has(n)),'connection_secrets_readback');
console.log(JSON.stringify({restrictedLogin:true,verifiedTlsConnection:true,restrictedRoleDelegation:true,connectionSecrets:true,endpointEnabled:true,phase:'legacy',released:false}));
