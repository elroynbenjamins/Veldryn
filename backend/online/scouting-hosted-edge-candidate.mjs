// Staging-only hosted scouting alias. Never register this candidate in production.
import {createScoutingHostedRuntimeCandidate} from './scouting-hosted-runtime-candidate';
import {releasePolicyLoader,withReleaseGate} from './release-gate';
import {normalizeScoutingAliasRequest,supportsScoutingQaClient} from './scouting-hosted-route-candidate';
const staging='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const env=name=>Deno.env.get(name);
const closed=()=>new Response(JSON.stringify({code:'SCOUTING_UNAVAILABLE'}),{status:404,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
let handler=async()=>closed();
if(env('SUPABASE_URL')===staging&&env('SCOUTING_HOSTED_QA_ENABLED')==='true'){
 const account=env('SCOUTING_HOSTED_QA_ACCOUNT_ID');
 const publicKey=env('SUPABASE_ANON_KEY');
 const connectionString=env('SCOUTING_HOSTED_QA_DATABASE_URL');
 const ca=env('SCOUTING_HOSTED_QA_DATABASE_CA');
 if(!account||!publicKey||!connectionString||!ca)throw Error('scouting_qa_configuration_missing');
 const u=new URL(connectionString);
 if(!['postgres:','postgresql:'].includes(u.protocol)||!u.password||u.pathname!=='/postgres'||u.search||u.hash||
  !['veldryn_scouting_hosted_login','veldryn_scouting_hosted_login.iqfmmpvwanvvmxcftfxw'].includes(decodeURIComponent(u.username))||
  !(u.hostname==='db.iqfmmpvwanvvmxcftfxw.supabase.co'||u.hostname.endsWith('.pooler.supabase.com')))throw Error('scouting_qa_database_target');
 const {default:pg}=await import('npm:pg@8.16.3');
 const raw=new pg.Pool({connectionString,max:1,connectionTimeoutMillis:5000,idleTimeoutMillis:10000,ssl:{ca,rejectUnauthorized:true}});
 const pool={async connect(){
  const c=await raw.connect();
  return {async query(sql,params){
   const r=await c.query(sql,params);
   if(sql==='BEGIN'){
    const identity=await c.query('select current_user::text as role_name,session_user::text as login_name');
    if(identity.rows.length!==1||identity.rows[0].role_name!=='veldryn_scouting_hosted_login'||identity.rows[0].login_name!=='veldryn_scouting_hosted_login')throw Error('scouting_qa_login_identity');
    await c.query('SET LOCAL ROLE veldryn_scouting_hosted_qa');
   }
   return r;
  },release(discard){c.release(discard===true);}};
 }};
 const runtime=createScoutingHostedRuntimeCandidate({pool,enabled:true,cutover:()=>({phase:'scouting',releaseGatesPassed:true}),authenticate:async authorization=>{
  const response=await fetch(staging+'/auth/v1/user',{headers:{apikey:publicKey,Authorization:authorization},signal:AbortSignal.timeout(5000)});
  if(!response.ok)return null;
  const user=await response.json();
  return user.id===account?{accountId:account}:null;
 }});
 const guarded=withReleaseGate(request=>supportsScoutingQaClient(request)?runtime.handler(request):Promise.resolve(new Response(JSON.stringify({code:'APP_UPDATE_REQUIRED',minimumVersion:'2.0.1'}),{status:426,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})),releasePolicyLoader(staging,publicKey));
 handler=async request=>{const normalized=normalizeScoutingAliasRequest(request);return normalized?guarded(normalized):closed();};
}
Deno.serve(handler);
