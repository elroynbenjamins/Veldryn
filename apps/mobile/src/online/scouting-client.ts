import {versionedFetch as fetch} from './versioned-fetch';
import {supabase,supabasePublicEndpoint,edgeFunctionRegionHeaders} from './supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {rememberScoutingAssignments} from '../core/scouting-reservations';
import {rememberScoutingReports} from '../core/scouting-reports';
import type {ScoutingClaimResult,ScoutingDispatchCommand,ScoutingDispatchResult,ScoutingSnapshotProjection,ScoutingResolveCommand,ScoutingResolveResult} from '../../../../backend/src/server/exploration/scouting-types';
declare const process:{env:Record<string,string|undefined>};
const production='https://nyjwigipamnvpdvpauuv.supabase.co';
const project=supabasePublicEndpoint?.replace(/\/$/,'');
const expected=project===production?production+'/functions/v1/scouting':project==='https://iqfmmpvwanvvmxcftfxw.supabase.co'?project+'/functions/v1/scouting-hosted-qa':undefined;
const base=(process.env.EXPO_PUBLIC_SCOUTING_API_URL??expected)?.replace(/\/$/,'');
// Do not send an authenticated player's bearer token to a mismatched project.
export const scoutingOnlineConfigured=Boolean(process.env.EXPO_PUBLIC_SCOUTING_2==='true'&&base&&base===expected&&supabase);
export const scoutingProductionConfigured=scoutingOnlineConfigured&&project===production;
export class ScoutingRequestError extends Error{constructor(message:string,readonly status:number){super(message);}}
async function request<T>(path:string,init?:RequestInit,expectedAccountId?:string){
 if(!scoutingOnlineConfigured||!base||!supabase)throw Error('Scouting 2.0 server is not configured.');
 const session=(await supabase.auth.getSession()).data.session;if(!session)throw Error('Sign in to use Scouting.');
 if(expectedAccountId!==undefined&&session.user.id!==expectedAccountId)throw Error('scouting_session_changed');
 // An unavailable endpoint must not leave the UI busy indefinitely. Aborting
 // a POST is ambiguous; the durable action queue retains its original nonce.
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),20_000);
 try{
  const response=await fetch(base+path,{...init,signal:controller.signal,headers:{...edgeFunctionRegionHeaders,Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json',...(init?.headers??{})}});
  let payload;try{payload=await response.json();}catch{throw new ScoutingRequestError('Scouting response unavailable.',response.status);}
  if(!response.ok)throw new ScoutingRequestError(typeof payload?.code==='string'?payload.code:'Scouting request failed.',response.status);
  if(!payload||typeof payload!=='object'||Array.isArray(payload))throw new ScoutingRequestError('Scouting response unavailable.',response.status);
  return payload as T;
 }finally{clearTimeout(timeout);}
}
// Every answer lists the assignments of all characters, so the companion screens learn from it who is away
// and Home learns when a report is waiting.
const remember=(snapshot:ScoutingSnapshotProjection|undefined)=>{if(snapshot?.account?.accountId&&Array.isArray(snapshot.assignments)){
 rememberScoutingAssignments(snapshot.account.accountId,snapshot.assignments);void rememberScoutingReports(snapshot.account.accountId,snapshot.assignments,AsyncStorage);
}};
const withSnapshot=<T extends {snapshot:ScoutingSnapshotProjection}>(result:T)=>{remember(result.snapshot);return result;};
export const scoutingClient={
 status:(expectedAccountId:string)=>request<{available:boolean}>('/scouting/status',undefined,expectedAccountId),
 snapshot:(characterId:string,expectedAccountId?:string)=>request<ScoutingSnapshotProjection>(`/scouting?characterId=${encodeURIComponent(characterId)}`,undefined,expectedAccountId).then(snapshot=>{remember(snapshot);return snapshot;}),
 dispatch:(characterId:string,command:ScoutingDispatchCommand,requestId:string,expectedAccountId?:string)=>request<ScoutingDispatchResult>(`/scouting/dispatch?characterId=${encodeURIComponent(characterId)}`,{method:'POST',body:JSON.stringify({...command,requestId})},expectedAccountId).then(withSnapshot),
 claim:(characterId:string,assignmentId:string,requestId:string,expectedAccountId?:string)=>request<ScoutingClaimResult>(`/scouting/claim?characterId=${encodeURIComponent(characterId)}`,{method:'POST',body:JSON.stringify({assignmentId,requestId})},expectedAccountId).then(withSnapshot),
 resolve:(characterId:string,command:ScoutingResolveCommand,expectedAccountId:string)=>request<ScoutingResolveResult>(`/scouting/resolve?characterId=${encodeURIComponent(characterId)}`,{method:'POST',body:JSON.stringify(command)},expectedAccountId).then(withSnapshot),
};
