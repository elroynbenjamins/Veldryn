import {versionedFetch as fetch} from './versioned-fetch';
import {supabase,supabasePublicEndpoint} from './supabase';
import type {ScoutingClaimResult,ScoutingDispatchCommand,ScoutingDispatchResult,ScoutingSnapshotProjection,ScoutingResolveCommand,ScoutingResolveResult} from '../../../../backend/src/server/exploration/scouting-types';
declare const process:{env:Record<string,string|undefined>};
const production='https://nyjwigipamnvpdvpauuv.supabase.co';
const project=supabasePublicEndpoint?.replace(/\/$/,'');
const base=(process.env.EXPO_PUBLIC_SCOUTING_API_URL??(project===production?production+'/functions/v1/scouting':undefined))?.replace(/\/$/,'');
const expected=project===production?production+'/functions/v1/scouting':project==='https://iqfmmpvwanvvmxcftfxw.supabase.co'?project+'/functions/v1/scouting-hosted-qa':undefined;
// Do not send an authenticated player's bearer token to a mismatched project.
export const scoutingOnlineConfigured=Boolean(process.env.EXPO_PUBLIC_SCOUTING_2==='true'&&base&&base===expected&&supabase);
export const scoutingProductionConfigured=scoutingOnlineConfigured&&project===production;
export class ScoutingRequestError extends Error{constructor(message:string,readonly status:number){super(message);}}
async function request<T>(path:string,init?:RequestInit,expectedAccountId?:string){
 if(!scoutingOnlineConfigured||!base||!supabase)throw Error('Scouting 2.0 server is not configured.');
 const session=(await supabase.auth.getSession()).data.session;if(!session)throw Error('Sign in to use Scouting.');
 if(expectedAccountId!==undefined&&session.user.id!==expectedAccountId)throw Error('scouting_session_changed');
 const response=await fetch(base+path,{...init,headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json',...(init?.headers??{})}});
 const payload=await response.json();if(!response.ok)throw new ScoutingRequestError(payload?.message??payload?.code??'Scouting request failed.',response.status);return payload as T;
}
export const scoutingClient={
 status:(expectedAccountId:string)=>request<{available:boolean}>('/scouting/status',undefined,expectedAccountId),
 snapshot:(characterId:string,expectedAccountId?:string)=>request<ScoutingSnapshotProjection>(`/scouting?characterId=${encodeURIComponent(characterId)}`,undefined,expectedAccountId),
 dispatch:(characterId:string,command:ScoutingDispatchCommand,requestId:string,expectedAccountId?:string)=>request<ScoutingDispatchResult>(`/scouting/dispatch?characterId=${encodeURIComponent(characterId)}`,{method:'POST',body:JSON.stringify({...command,requestId})},expectedAccountId),
 claim:(characterId:string,assignmentId:string,requestId:string,expectedAccountId?:string)=>request<ScoutingClaimResult>(`/scouting/claim?characterId=${encodeURIComponent(characterId)}`,{method:'POST',body:JSON.stringify({assignmentId,requestId})},expectedAccountId),
 resolve:(characterId:string,command:ScoutingResolveCommand,expectedAccountId:string)=>request<ScoutingResolveResult>(`/scouting/resolve?characterId=${encodeURIComponent(characterId)}`,{method:'POST',body:JSON.stringify(command)},expectedAccountId),
};
