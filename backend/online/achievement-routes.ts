import {AchievementApplicationService} from '../src/server/achievements/achievement-application';
import {AchievementHttpApplication} from '../src/server/achievements/achievement-http-application';
import {SupabaseAchievementRepository,type ServiceRpcClient} from '../src/server/achievements/supabase-achievement-repository';
import {GameplayError,type GameplayServices} from './gameplay';

export function achievementRoutePath(path:string){
 const match=/^(?:\/functions\/v1)?\/coop\/achievements(?:\/(showcase|([A-Za-z0-9_-]{1,120})\/claim))?$/.exec(path);
 if(!match)return null;
 return match[1]==='showcase'?{kind:'showcase' as const}:match[2]?{kind:'claim' as const,id:match[2]}:{kind:'snapshot' as const};
}
export function makeAchievementRoutes(services:GameplayServices){
 const client:ServiceRpcClient={async rpc<T>(name:string,args:Record<string,unknown>){
  try{return {data:await services.rpc<T>(name,args),error:null}}
  catch(error){return {data:null,error:{message:error instanceof GameplayError?error.message:'database_unavailable'}}}
 }};
 const app=new AchievementHttpApplication(new AchievementApplicationService(new SupabaseAchievementRepository(client)));
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
 const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
 return async(request:Request,accountId:string):Promise<Response|null>=>{
  const url=new URL(request.url),route=achievementRoutePath(url.pathname);if(!route)return null;
  if(services.achievementReceiptsEnabled!==true)return json({error:'ACHIEVEMENTS_UNAVAILABLE'},404);
  if(!accountId)return json({error:'AUTH_REQUIRED'},401);
  if(url.searchParams.size)return json({error:'INVALID_REQUEST'},400);
  if(request.method!==(route.kind==='snapshot'?'GET':'POST'))return json({error:'METHOD_NOT_ALLOWED'},405);
  try{
   if(route.kind==='snapshot')return json(await app.get(accountId));
   const text=await request.text();if(text.length>4096)return json({error:'INVALID_REQUEST'},400);
   const body:unknown=JSON.parse(text);
   if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'INVALID_REQUEST'},400);
   const allowed=route.kind==='claim'?['requestId']:['requestId','achievementIds'];
   if(Object.keys(body).some(k=>!allowed.includes(k)))return json({error:'INVALID_REQUEST'},400);
   if(route.kind==='showcase'&&!Array.isArray((body as Record<string,unknown>).achievementIds))return json({error:'INVALID_REQUEST'},400);
   return route.kind==='claim'?json(await app.claim(accountId,route.id,body)):json(await app.showcase(accountId,body));
  }catch(error){
   const code=(error instanceof Error?error.message:'').split(':').pop()??'';
   if(['LINK_ACCOUNT_REQUIRED','AUTH_REQUIRED'].includes(code))return json({error:code},403);
   if(['INVALID_REQUEST','INVALID_REQUEST_ID','INVALID_ACHIEVEMENT_REQUEST','ACHIEVEMENT_SHOWCASE_INVALID'].includes(code)||error instanceof SyntaxError)return json({error:'INVALID_REQUEST'},400);
   if(['ACHIEVEMENT_INCOMPLETE','ACHIEVEMENT_ALREADY_CLAIMED','ACHIEVEMENT_NONCE_CONFLICT','ACHIEVEMENT_NOT_CLAIMED'].includes(code))return json({error:code},409);
   return json({error:'ACHIEVEMENTS_UNAVAILABLE'},503);
  }
 };
}
