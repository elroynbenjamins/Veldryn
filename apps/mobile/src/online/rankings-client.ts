import {versionedFetch as fetch} from './versioned-fetch';
import {supabase} from './supabase';
import {RANKING_SCOPE_PATTERN} from '../core/rankings';
import type {RankingBoardId,RankingBoardSnapshot} from '../core/rankings';
declare const process:{env:Record<string,string|undefined>};
const apiBase=(process.env.EXPO_PUBLIC_RANKINGS_API_URL??process.env.EXPO_PUBLIC_PROFILE_API_URL??process.env.EXPO_PUBLIC_ARENA_API_URL??process.env.EXPO_PUBLIC_COOP_API_URL)?.replace(/\/$/,'');
export const rankingsOnlineConfigured=Boolean(process.env.EXPO_PUBLIC_RANKINGS_V1==='true'&&apiBase&&supabase);
async function request<T>(path:string,expectedAccount?:string):Promise<T>{if(!supabase||!apiBase)throw new Error('Leaderboards server is not configured.');const session=(await supabase.auth.getSession()).data.session;if(!session||(expectedAccount&&session.user.id!==expectedAccount))throw new Error('Sign in to view Leaderboards.');const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),25000);try{const response=await fetch(`${apiBase}${path}`,{signal:controller.signal,headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'}});const payload=await response.json();if(!response.ok)throw new Error(payload?.message??payload?.code??'Leaderboards request failed.');const current=(await supabase.auth.getSession()).data.session;if(current?.user.id!==session.user.id||current.access_token!==session.access_token)throw new Error('account_changed');return payload as T;}finally{clearTimeout(timeout);}}
export const rankingsClient={
  board:(board:RankingBoardId,limit=50,offset=0,expectedAccount?:string,scope?:string)=>request<RankingBoardSnapshot>(
    `/rankings?board=${encodeURIComponent(board)}&limit=${Math.max(1,Math.min(100,Math.floor(limit)))}&offset=${Math.max(0,Math.min(10000,Math.floor(offset)))}`
      // A scope only reaches the server when the board takes one, and only in
      // the shape the server accepts; anything else is dropped here.
      +(scope&&RANKING_SCOPE_PATTERN.test(scope)?`&scope=${encodeURIComponent(scope)}`:''),
    expectedAccount),
};
