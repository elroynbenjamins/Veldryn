// Staging-only hosted scouting alias. Never register this candidate in production.
import {createScoutingHostedRuntimeCandidate} from './scouting-hosted-runtime-candidate';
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
