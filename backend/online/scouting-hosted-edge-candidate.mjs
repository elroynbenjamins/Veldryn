// Staging-only hosted scouting alias. Never register this candidate in production.
import {createScoutingHostedRuntimeCandidate,scoutingHostedQaAvailable} from './scouting-hosted-runtime-candidate';
import {releasePolicyLoader,withReleaseGate} from './release-gate';
import {normalizeScoutingAliasRequest,supportsScoutingQaClient} from './scouting-hosted-route-candidate';
import {openScoutingQaPool} from './scouting-hosted-qa-pool.mjs';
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
 const {pool}=await openScoutingQaPool(connectionString,ca);
 const authenticate=async authorization=>{
  const response=await fetch(staging+'/auth/v1/user',{headers:{apikey:publicKey,Authorization:authorization},signal:AbortSignal.timeout(5000)});
  if(!response.ok)return null;
  const user=await response.json();
  return user.id===account?{accountId:account}:null;
 };
 const runtime=createScoutingHostedRuntimeCandidate({pool,enabled:true,cutover:()=>({phase:'scouting',releaseGatesPassed:true}),authenticate});
 const reply=(payload,status=200)=>new Response(JSON.stringify(payload),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 const guarded=withReleaseGate(async request=>{
  if(!supportsScoutingQaClient(request))return reply({code:'APP_UPDATE_REQUIRED',minimumVersion:'2.0.1'},426);
  const u=new URL(request.url);
  if(u.pathname!=='/scouting/status')return runtime.handler(request);
  if(request.method!=='GET'||u.searchParams.size!==0)return reply({code:'INVALID_REQUEST'},400);
  const authorization=request.headers.get('authorization')??'';
  if(!/^Bearer [^\s]+$/.test(authorization))return reply({code:'AUTH_REQUIRED'},401);
  try{
   const owner=await authenticate(authorization);
   if(!owner)return reply({code:'AUTH_REQUIRED'},401);
   return reply({available:await scoutingHostedQaAvailable(pool,owner.accountId)});
  }catch{return reply({code:'SCOUTING_UNAVAILABLE'},503);}
 },releasePolicyLoader(staging,publicKey));
 handler=async request=>{const normalized=normalizeScoutingAliasRequest(request);return normalized?guarded(normalized):closed();};
}
Deno.serve(handler);
