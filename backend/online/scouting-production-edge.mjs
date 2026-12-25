// Production-only public path. Auth and database-owned gate are both required.
import {scoutingProductionHandler,supabaseAuthLookup} from './scouting-production-handler';
import {openScoutingProductionPool} from './scouting-production-pool.mjs';
import {supabaseJwtVerifier} from './supabase-jwt-verify';
import {releasePolicyLoader,withReleaseGate} from './release-gate';
const production='https://nyjwigipamnvpdvpauuv.supabase.co';
const env=name=>Deno.env.get(name);
const json=(code,status)=>new Response(JSON.stringify({code}),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
let handler=async()=>json('SCOUTING_UNAVAILABLE',404);
if(env('SUPABASE_URL')===production&&env('SCOUTING_PRODUCTION_ENABLED')==='true'){
 const key=env('SUPABASE_ANON_KEY'),url=env('SCOUTING_PRODUCTION_DATABASE_URL'),ca=env('SCOUTING_PRODUCTION_DATABASE_CA');
 if(!key||!url||!ca)throw Error('scouting_production_configuration_missing');
 const pool=await openScoutingProductionPool(url,ca);
 handler=withReleaseGate(scoutingProductionHandler({
  pool,
  authenticate:supabaseAuthLookup(production,key),
  // Scouting status only: a public yes/no without player data.
  verifyLocally:supabaseJwtVerifier(production),
  rotatingExpeditions:()=>env('SCOUTING_PRODUCTION_ROTATING_EXPEDITIONS')==='true',
 }),releasePolicyLoader(production,key));
}
Deno.serve(handler);
