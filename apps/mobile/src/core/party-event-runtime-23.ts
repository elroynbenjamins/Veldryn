/** Private runtime transport; no URL, credentials, or live networking.
 * The server authenticates independently and returns an account-scoped
 * envelope. Existing command/reward adapters retain the payload checks. */
import {parsePartyEventCommand23,type PartyEventCommand23} from './party-event-command-23';
import {parsePartyChestRequest23,isPartyChestWeek23,type PartyChestRequest23} from './party-event-chest-claim-23';
export const PARTY_RUNTIME_SCHEMA_23='party-event-runtime-23-review' as const;
export type PartyRuntimeEnrollment23={kind:'status';partyId:string}|
 {kind:'propose';partyId:string;weekStartMs:number;difficulty:'standard'|'veteran'|'heroic'}|
 {kind:'accept'|'enroll';partyId:string;weekStartMs:number;revision:number};
export type PartyRuntimeExchange23={kind:'read';weekStartMs:number}|{kind:'exchange';weekStartMs:number;pieceId:string};
export type PartyRuntimeRequest23={channel:'status';payload:null}|
 {channel:'enrollment';payload:PartyRuntimeEnrollment23}|
 {channel:'command';payload:PartyEventCommand23}|
 {channel:'chest';payload:PartyChestRequest23}|
 {channel:'exchange';payload:PartyRuntimeExchange23};
export interface PartyRuntimeResponse23{
 readonly schema:typeof PARTY_RUNTIME_SCHEMA_23;readonly accountId:string;
 readonly channel:PartyRuntimeRequest23['channel'];readonly readTimeMs:number;
 readonly response:unknown;readonly reviewOnly:true;
}
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
function enrollment(v:unknown):PartyRuntimeEnrollment23|null{
 if(!record(v)||!uuid(v.partyId))return null;
 const n=Object.keys(v).length;
 if(v.kind==='status'&&n===2)return {kind:'status',partyId:v.partyId};
 if(!isPartyChestWeek23(v.weekStartMs)||n!==4)return null;
 const base={partyId:v.partyId,weekStartMs:v.weekStartMs};
 if(v.kind==='propose'&&(v.difficulty==='standard'||v.difficulty==='veteran'||v.difficulty==='heroic'))
  return {...base,kind:'propose',difficulty:v.difficulty};
 if((v.kind==='accept'||v.kind==='enroll')&&typeof v.revision==='number'&&Number.isSafeInteger(v.revision)&&v.revision>0&&v.revision<=2147483647)
  return {...base,kind:v.kind,revision:v.revision};
 return null;
}
function exchange(v:unknown):PartyRuntimeExchange23|null{
 if(!record(v)||!isPartyChestWeek23(v.weekStartMs))return null;
 const n=Object.keys(v).length;
 if(v.kind==='read'&&n===2)return {kind:'read',weekStartMs:v.weekStartMs};
 if(v.kind==='exchange'&&n===3&&typeof v.pieceId==='string'&&/^PE_[A-Z0-9_]{3,100}$/.test(v.pieceId))
  return {kind:'exchange',weekStartMs:v.weekStartMs,pieceId:v.pieceId};
 return null;
}
export function parsePartyRuntimeRequest23(v:unknown):PartyRuntimeRequest23|null{
 if(!record(v)||Object.keys(v).length!==2||!('payload'in v))return null;
 switch(v.channel){
  case 'status':return v.payload===null?{channel:'status',payload:null}:null;
  case 'enrollment':{const p=enrollment(v.payload);return p?{channel:'enrollment',payload:p}:null;}
  case 'command':{const p=parsePartyEventCommand23(v.payload);return p?{channel:'command',payload:p}:null;}
  case 'chest':{const p=parsePartyChestRequest23(v.payload);return p?{channel:'chest',payload:p}:null;}
  case 'exchange':{const p=exchange(v.payload);return p?{channel:'exchange',payload:p}:null;}
  default:return null;
 }
}
export function decodePartyRuntimeResponse23(v:unknown,accountId:string,channel:PartyRuntimeRequest23['channel'],receivedAtMs:number):PartyRuntimeResponse23|null{
 if(!record(v)||v.schema!==PARTY_RUNTIME_SCHEMA_23||v.reviewOnly!==true||
  !uuid(accountId)||v.accountId!==accountId||v.channel!==channel||!('response'in v)||
  typeof v.readTimeMs!=='number'||!Number.isSafeInteger(v.readTimeMs)||v.readTimeMs<1e12||
  !Number.isSafeInteger(receivedAtMs)||receivedAtMs-v.readTimeMs>120000||v.readTimeMs-receivedAtMs>30000)return null;
 return {schema:PARTY_RUNTIME_SCHEMA_23,accountId,channel,readTimeMs:v.readTimeMs,response:v.response,reviewOnly:true};
}
