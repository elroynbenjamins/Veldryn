import {versionedFetch as fetch} from './versioned-fetch';
import {supabase} from './supabase';
import {RequestSingleflight} from '../core/request-singleflight';
declare const process:{env:Record<string,string|undefined>};
import type {AchievementClaimResult,AchievementShowcaseResult,AchievementSnapshotProjection} from '../core/achievement-types';
const base=(process.env.EXPO_PUBLIC_ACHIEVEMENTS_API_URL??process.env.EXPO_PUBLIC_PROFILE_API_URL??process.env.EXPO_PUBLIC_ARENA_API_URL??process.env.EXPO_PUBLIC_COOP_API_URL)?.replace(/\/$/,'');
export const achievementsOnlineConfigured=Boolean(process.env.EXPO_PUBLIC_ACHIEVEMENTS_V1==='true'&&base&&supabase);
const reads=new RequestSingleflight<AchievementSnapshotProjection>();
let generation=0;
async function sessionForRequest(){if(!base||!supabase)throw new Error('Achievements server is not configured.');const {data:{session},error}=await supabase.auth.getSession();if(error)throw error;if(!session)throw new Error('Sign in to view Achievements.');return session;}
async function request<T>(path:string,session:Awaited<ReturnType<typeof sessionForRequest>>,init?:RequestInit){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),25000);
 try{
  const response=await fetch(`${base}${path}`,{...init,signal:controller.signal,headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json',...(init?.headers??{})}});
  const payload=await response.json();if(!response.ok)throw new Error(payload?.message??payload?.code??'Achievement request failed.');
  const current=await sessionForRequest();if(current.user.id!==session.user.id||current.access_token!==session.access_token)throw new Error('account_changed');
  return payload as T;
 }finally{clearTimeout(timeout);}
}
async function snapshot(force=false){
 const session=await sessionForRequest(),epoch=generation;
 const read=async()=>{const result=await request<AchievementSnapshotProjection>('/achievements',session);if(epoch!==generation)throw new Error('achievement_read_invalidated');return result;};
 // Only passive simultaneous reads share work. No completed reward state is cached.
 return force?read():reads.run(JSON.stringify([session.user.id,epoch]),read);
}
async function mutate<T>(path:string,body:unknown){
 const session=await sessionForRequest();
 generation++;
 try{return await request<T>(path,session,{method:'POST',body:JSON.stringify(body)});}
 finally{generation++;}
}
export const achievementsClient={snapshot,claim:(id:string,requestId:string)=>mutate<AchievementClaimResult>(`/achievements/${encodeURIComponent(id)}/claim`,{requestId}),showcase:(ids:string[],requestId:string)=>mutate<AchievementShowcaseResult>('/achievements/showcase',{achievementIds:ids,requestId})};
