/**
 * World Boss server commands. One POST per command to `/functions/v1/world-boss`;
 * the account is the signed-in session, and the whole account fights (the party
 * is never sent). Rule refusals come back as `WorldBossRequestError` with the
 * server's code; `feature_disabled` means the feature is not released for this account.
 */
import {versionedFetch as fetch} from './versioned-fetch';
import {supabase,edgeFunctionRegionHeaders} from './supabase';
import type {WorldBossLiveBoard,WorldBossLiveChestReceipt,WorldBossLiveOverview,WorldBossLiveReceipt,WorldBossLiveReplay,
 WorldBossLiveShopReceipt,WorldBossLiveTrack} from '../core/world-boss-live';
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
export const worldBossOverview=(partyIds?:readonly string[]|null)=>command<WorldBossLiveOverview>({action:'overview',...(partyIds?{partyIds:[...partyIds]}:{})});
/** The whole account attacks. `requestId` must be reused when retrying the same tap. */
export const worldBossAttack=(requestId:string,tonicItemId:string|null,partyIds?:readonly string[]|null)=>
 command<{receipt:WorldBossLiveReceipt;repeated:boolean}>({action:'attack',requestId,...(tonicItemId?{tonicItemId}:{}),...(partyIds?{partyIds:[...partyIds]}:{})});
export const worldBossReplay=(ordinal:number)=>command<WorldBossLiveReplay|null>({action:'replay',ordinal});
export const worldBossDonate=(requestId:string,track:WorldBossLiveTrack)=>
 command<{campLevels:Record<WorldBossLiveTrack,0|1|2>;donations:number}>({action:'donate',requestId,track});
export const worldBossOpenChest=(sourceKey:string)=>command<{receipt:WorldBossLiveChestReceipt;repeated:boolean;delivered:boolean}>({action:'open_chest',sourceKey});
export const worldBossBuy=(requestId:string,itemId:string,optionId:string|null)=>
 command<{receipt:WorldBossLiveShopReceipt;balance:number;repeated:boolean;delivered:boolean}>({action:'buy',requestId,itemId,...(optionId?{optionId}:{})});
export const worldBossRankings=(board:'damage'|'season')=>command<WorldBossLiveBoard>({action:'rankings',board,limit:50});
