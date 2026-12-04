import {versionedFetch as fetch} from './versioned-fetch';
import {supabase} from './supabase';
import type {ScoutingClaimResult,ScoutingDispatchCommand,ScoutingDispatchResult,ScoutingSnapshotProjection,ScoutingResolveCommand,ScoutingResolveResult} from '../../../../backend/src/server/exploration/scouting-types';
declare const process:{env:Record<string,string|undefined>};
const base=(process.env.EXPO_PUBLIC_SCOUTING_API_URL??process.env.EXPO_PUBLIC_PROFILE_API_URL??process.env.EXPO_PUBLIC_COOP_API_URL)?.replace(/\/$/,'');
export const scoutingOnlineConfigured=Boolean(process.env.EXPO_PUBLIC_SCOUTING_2==='true'&&base&&supabase);
export class ScoutingRequestError extends Error{constructor(message:string,readonly status:number){super(message);}}
async function request<T>(path:string,init?:RequestInit,expectedAccountId?:string){
 if(!scoutingOnlineConfigured||!base||!supabase)throw Error('Scouting 2.0 server is not configured.');
 const session=(await supabase.auth.getSession()).data.session;if(!session)throw Error('Sign in to use Scouting.');
 if(expectedAccountId!==undefined&&session.user.id!==expectedAccountId)throw Error('scouting_session_changed');
 const response=await fetch(base+path,{...init,headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json',...(init?.headers??{})}});
 const payload=await response.json();if(!response.ok)throw new ScoutingRequestError(payload?.message??payload?.code??'Scouting request failed.',response.status);return payload as T;
}
export const scoutingClient={
 snapshot:(characterId:string,expectedAccountId?:string)=>request<ScoutingSnapshotProjection>(`/scouting?characterId=${encodeURIComponent(characterId)}`,undefined,expectedAccountId),
 dispatch:(characterId:string,command:ScoutingDispatchCommand,requestId:string,expectedAccountId?:string)=>request<ScoutingDispatchResult>(`/scouting/dispatch?characterId=${encodeURIComponent(characterId)}`,{method:'POST',body:JSON.stringify({...command,requestId})},expectedAccountId),
 claim:(characterId:string,assignmentId:string,requestId:string,expectedAccountId?:string)=>request<ScoutingClaimResult>(`/scouting/claim?characterId=${encodeURIComponent(characterId)}`,{method:'POST',body:JSON.stringify({assignmentId,requestId})},expectedAccountId),
 resolve:(characterId:string,command:ScoutingResolveCommand,expectedAccountId:string)=>request<ScoutingResolveResult>(`/scouting/resolve?characterId=${encodeURIComponent(characterId)}`,{method:'POST',body:JSON.stringify(command)},expectedAccountId),
};
