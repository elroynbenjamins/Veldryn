import {SupabaseRankingRepository,type RankingRpcClient} from '../src/server/rankings/supabase-ranking-repository';
import {RankingApplicationService} from '../src/server/rankings/ranking-application';
import {RankingHttpApplication} from '../src/server/rankings/ranking-http-application';
import {GameplayError,type GameplayServices} from './gameplay';

type Services=Pick<GameplayServices,'authenticate'|'rpc'>;
const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info,x-veldryn-version','Access-Control-Allow-Methods':'GET,OPTIONS'};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers});

/** Read-only Leaderboards. The requester is always the verified token's account;
 * the RPC owns ranking, privacy, blocks and the level floor. */
export function rankingsHandler(services:Services){
 const client:RankingRpcClient={rpc:async<T>(name:string,args:Record<string,unknown>)=>{
  try{return {data:await services.rpc<T>(name,args),error:null};}
  catch(error){return {data:null,error:{message:error instanceof Error?error.message:'unknown'}};}
 }};
 const rankings=new RankingHttpApplication(new RankingApplicationService(new SupabaseRankingRepository(client,true)));
 return async(request:Request):Promise<Response>=>{
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  try{
   const token=request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
   if(!token)return json({error:'auth_required'},401);
   const accountId=await services.authenticate(token);if(!accountId)return json({error:'invalid_session'},401);
   if(request.method!=='GET')return json({error:'method_not_allowed'},405);
   const query=new URL(request.url).searchParams;
   return json(await rankings.board(accountId,{board:query.get('board'),limit:query.get('limit'),offset:query.get('offset'),scope:query.get('scope')},Date.now()));
  }catch(error){
   const message=error instanceof Error?error.message:'server_error';
   if(/^invalid_ranking_|^unexpected_ranking_scope$/.test(message))return json({error:message},400);
   if(message.includes('RANKINGS_NOT_READY'))return json({error:'rankings_not_ready',message:'Leaderboards are being prepared. Try again later.'},503);
   if(!(error instanceof GameplayError))console.error('rankings_unexpected_error',message);
   return json({error:'rankings_unavailable',message:'Leaderboards are temporarily unavailable. Try again.'},503);
  }
 };
}
