/** Request handling of the public scouting function; the Edge file only supplies configuration. */
import {createScoutingProductionRuntime,scoutingProductionAvailable} from './scouting-production-runtime';
import type {ScoutingPgPool} from './scouting-hosted-db-candidate';
import {supportsExpeditionRequirementsClient,supportsRotatingExpeditionClient,supportsScoutingQaClient} from './scouting-hosted-route-candidate';
import {scoutingStatusCache} from './scouting-status-cache';
import type {LocalJwtResult} from './supabase-jwt-verify';
export type AuthLookup={accountId:string}|'invalid'|'unavailable';
export type ScoutingProductionHandlerInput={
 pool:{forAccount(accountId:string):ScoutingPgPool};
 /** The live Auth answer. Everything that reads or changes a save uses it. */
 authenticate:(authorization:string)=>Promise<AuthLookup>;
 /** Local token check, for the public yes/no status only. */
 verifyLocally:(token:string)=>Promise<LocalJwtResult>;
 rotatingExpeditions?:()=>boolean;
 now?:()=>number;
};
const headers={'Content-Type':'application/json','Cache-Control':'no-store'};
const json=(code:string,status:number)=>new Response(JSON.stringify({code}),{status,headers});
export function scoutingProductionHandler(input:ScoutingProductionHandlerInput){
 const status=scoutingStatusCache(input.now);
 return async(request:Request):Promise<Response>=>{
  if(!supportsScoutingQaClient(request))return json('APP_UPDATE_REQUIRED',426);
  const u=new URL(request.url);
  for(const prefix of ['/functions/v1/scouting','/scouting']){
   if(u.pathname.startsWith(prefix+'/scouting')){u.pathname=u.pathname.slice(prefix.length);break;}
  }
  if(!/^\/scouting(?:\/(?:dispatch|claim|resolve|status))?$/.test(u.pathname))return json('NOT_FOUND',404);
  const auth=request.headers.get('authorization')??'';
  if(!/^Bearer [^\s]+$/.test(auth))return json('AUTH_REQUIRED',401);
  if(u.pathname==='/scouting/status'){
   if(request.method!=='GET'||u.searchParams.size!==0)return json('INVALID_REQUEST',400);
   let player:AuthLookup|LocalJwtResult=await input.verifyLocally(auth.slice(7)).catch(()=>'unknown' as const);
   if(player==='unknown')player=await input.authenticate(auth);
   if(player==='unavailable')return json('AUTH_UNAVAILABLE',503);
   if(typeof player==='string')return json('AUTH_REQUIRED',401);
   const {accountId}=player;
   try{return new Response(JSON.stringify({available:await status(async()=>scoutingProductionAvailable(input.pool.forAccount(accountId)))}),{headers});}
   catch{return json('SCOUTING_UNAVAILABLE',503);}
  }
  const player=await input.authenticate(auth);
  if(player==='unavailable')return json('AUTH_UNAVAILABLE',503);
  if(player==='invalid')return json('AUTH_REQUIRED',401);
  const {accountId}=player;
  const rotatingExpeditions=input.rotatingExpeditions?.()===true&&supportsRotatingExpeditionClient(request);
  const runtime=createScoutingProductionRuntime({pool:input.pool.forAccount(accountId),accountId,rotatingExpeditions,expeditionRequirements:supportsExpeditionRequirementsClient(request),authenticate:async value=>value===auth?{accountId}:null});
  return runtime(new Request(u,request));
 };
}
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function supabaseAuthLookup(projectUrl:string,publicKey:string){
 return async(authorization:string):Promise<AuthLookup>=>{
  try{
   const response=await fetch(projectUrl+'/auth/v1/user',{headers:{apikey:publicKey,Authorization:authorization},signal:AbortSignal.timeout(5000)});
   if(!response.ok)return 'invalid';
   const {id}=await response.json() as {id?:unknown};
   return typeof id==='string'&&uuid.test(id)?{accountId:id}:'invalid';
  }catch{return 'unavailable';}
 };
}
