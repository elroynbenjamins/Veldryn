/**
 * World Boss server commands. One POST per command to `/functions/v1/world-boss`;
 * the account is the signed-in session, and the whole account fights (the party
 * is never sent). Rule refusals come back as `WorldBossRequestError` with the
 * server's code; `feature_disabled` means the feature is not released for this account.
 */
import {versionedFetch as fetch} from './versioned-fetch';
import {supabase,edgeFunctionRegionHeaders} from './supabase';
import type {WorldBossLiveBoard,WorldBossLiveChestReceipt,WorldBossLiveView,WorldBossLiveReceipt,WorldBossLiveReplay,
 WorldBossLiveShopReceipt,WorldBossLiveTrack,WorldBossPersonalSetup} from '../core/world-boss-live';
declare const process:{env:Record<string,string|undefined>};
const url=process.env.EXPO_PUBLIC_SUPABASE_URL;
const key=process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export class WorldBossRequestError extends Error{
 constructor(readonly code:string,readonly status:number){super(code);this.name='WorldBossRequestError';}
}
async function command<T>(body:Record<string,unknown>):Promise<T>{
 if(!supabase||!url||!key)throw new WorldBossRequestError('feature_disabled',404);
 const {data:{session}}=await supabase.auth.getSession();
 if(!session)throw new WorldBossRequestError('auth_required',401);
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),45000);
 try{
  let response:Response;
  try{
   response=await fetch(`${url}/functions/v1/world-boss`,{method:'POST',signal:controller.signal,body:JSON.stringify(body),
    headers:{...edgeFunctionRegionHeaders,Authorization:`Bearer ${session.access_token}`,apikey:key,'Content-Type':'application/json'}});
  }catch{throw new WorldBossRequestError('network',0);}
  let payload:{ok?:boolean;data?:T;error?:unknown}|null=null;
  try{payload=await response.json();}catch{/* a gateway page is not an answer */}
  if(response.ok&&payload?.ok===true)return payload.data as T;
  // A function that is not deployed answers 404 without our body: the feature is simply not there.
  throw new WorldBossRequestError(typeof payload?.error==='string'?payload.error:response.status===404?'feature_disabled':'world_boss_unavailable',response.status);
 }finally{clearTimeout(timeout);}
}
/** `partyIds` is the player's choice of who fights, for accounts with more characters than a party holds; the server checks it. */
export const worldBossOverview=(partyIds?:readonly string[]|null)=>command<WorldBossLiveView>({action:'overview',...(partyIds?{partyIds:[...partyIds]}:{})});
/** The refreshed screen that comes with the answer to a command; null when the server could not read it. */
type Refreshed={view:WorldBossLiveView|null};
const party=(partyIds?:readonly string[]|null)=>partyIds?{partyIds:[...partyIds]}:{};
/** The whole account attacks. `requestId` must be reused when retrying the same tap. The recorded fight comes with the answer. */
export const worldBossAttack=(eventId:string,requestId:string,tonicItemId:string|null,partyIds?:readonly string[]|null,personalSetup?:WorldBossPersonalSetup)=>
 command<{receipt:WorldBossLiveReceipt;repeated:boolean;replay:WorldBossLiveReplay|null}&Refreshed>({action:'attack',eventId,requestId,...(tonicItemId?{tonicItemId}:{}),...party(partyIds),...(personalSetup?{personalSetup}:{})});
export const worldBossReplay=(eventId:string,ordinal:number)=>command<WorldBossLiveReplay|null>({action:'replay',eventId,ordinal});
export const worldBossDonate=(eventId:string,requestId:string,track:WorldBossLiveTrack,partyIds?:readonly string[]|null)=>
 command<{campLevels:Record<WorldBossLiveTrack,0|1|2>;donations:number}&Refreshed>({action:'donate',eventId,requestId,track,...party(partyIds)});
/** Opens chests of one event, the current one or an earlier one. `receipts` holds the ones that were opened. */
export const worldBossOpenChests=(eventId:string,sourceKeys:readonly string[],partyIds?:readonly string[]|null)=>
 command<{receipts:WorldBossLiveChestReceipt[];delivered:boolean}&Refreshed>({action:'open_chest',eventId,sourceKeys:[...sourceKeys],...party(partyIds)});
export const worldBossBuy=(eventId:string,requestId:string,itemId:string,optionId:string|null,partyIds?:readonly string[]|null)=>
 command<{receipt:WorldBossLiveShopReceipt;balance:number;repeated:boolean;delivered:boolean}&Refreshed>({action:'buy',eventId,requestId,itemId,...(optionId?{optionId}:{}),...party(partyIds)});
export async function worldBossRankings(eventId:string,board:'damage'|'season'):Promise<WorldBossLiveBoard>{
 const reply=await command<WorldBossLiveBoard>({action:'rankings',eventId,board,limit:25,presentation:'wb_public_ranks_v114'});
 if(reply.schema==='wb_public_ranks_v114')return {...reply,top:reply.top.slice(0,25)};
 // An older deployed Edge may ignore the additive selector. Keep scores/ranks but never display its stale character name/party/id.
 const strip=(row:WorldBossLiveBoard['top'][number])=>({rank:row.rank,isViewer:row.isViewer,creditedDamage:row.creditedDamage,displayName:'Adventurer'});
 return {schema:'wb_public_ranks_v114',board:reply.board,totalRanked:reply.totalRanked,viewerTopPercent:reply.viewerTopPercent,top:reply.top.slice(0,25).map(strip),viewer:reply.viewer?strip(reply.viewer):null,aroundViewer:reply.aroundViewer.map(strip)};
}
