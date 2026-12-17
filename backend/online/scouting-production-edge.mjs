// Production-only public path. Auth and database-owned gate are both required.
import {createScoutingProductionRuntime,scoutingProductionAvailable} from './scouting-production-runtime';
import {openScoutingProductionPool} from './scouting-production-pool.mjs';
import {supportsScoutingQaClient,supportsRotatingExpeditionClient} from './scouting-hosted-route-candidate';
import {releasePolicyLoader,withReleaseGate} from './release-gate';
const production='https://nyjwigipamnvpdvpauuv.supabase.co';
const env=name=>Deno.env.get(name);
const json=(code,status)=>new Response(JSON.stringify({code}),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
let handler=async()=>json('SCOUTING_UNAVAILABLE',404);
if(env('SUPABASE_URL')===production&&env('SCOUTING_PRODUCTION_ENABLED')==='true'){
 const key=env('SUPABASE_ANON_KEY'),url=env('SCOUTING_PRODUCTION_DATABASE_URL'),ca=env('SCOUTING_PRODUCTION_DATABASE_CA');
 if(!key||!url||!ca)throw Error('scouting_production_configuration_missing');
 const pool=await openScoutingProductionPool(url,ca);
 handler=withReleaseGate(async request=>{
  if(!supportsScoutingQaClient(request))return json('APP_UPDATE_REQUIRED',426);
  const u=new URL(request.url);
  for(const prefix of ['/functions/v1/scouting','/scouting']){
   if(u.pathname.startsWith(prefix+'/scouting')){u.pathname=u.pathname.slice(prefix.length);break;}
  }
  if(!/^\/scouting(?:\/(?:dispatch|claim|resolve|status))?$/.test(u.pathname))return json('NOT_FOUND',404);
  const auth=request.headers.get('authorization')??'';
  if(!/^Bearer [^\s]+$/.test(auth))return json('AUTH_REQUIRED',401);
  let owner;
  try{
   const r=await fetch(production+'/auth/v1/user',{headers:{apikey:key,Authorization:auth},signal:AbortSignal.timeout(5000)});
   if(!r.ok)return json('AUTH_REQUIRED',401);
   owner=(await r.json()).id;
   if(typeof owner!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(owner))return json('AUTH_REQUIRED',401);
  }catch{return json('AUTH_UNAVAILABLE',503);}
  const scoped=pool.forAccount(owner);
  if(u.pathname==='/scouting/status'){
   if(request.method!=='GET'||u.searchParams.size!==0)return json('INVALID_REQUEST',400);
   try{return new Response(JSON.stringify({available:await scoutingProductionAvailable(scoped)}),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});}
   catch{return json('SCOUTING_UNAVAILABLE',503);}
  }
  const rotatingExpeditions=env('SCOUTING_PRODUCTION_ROTATING_EXPEDITIONS')==='true'&&supportsRotatingExpeditionClient(request);
  const runtime=createScoutingProductionRuntime({pool:scoped,accountId:owner,rotatingExpeditions,authenticate:async value=>value===auth?{accountId:owner}:null});
  return runtime(new Request(u,request));
 },releasePolicyLoader(production,key));
}
Deno.serve(handler);
