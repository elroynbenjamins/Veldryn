import {COMPACT_WIRE_MODE_V1,COMPACT_WIRE_HEADER_V1,COMPACT_WIRE_TOKEN_HEADER_V1,decodeWireSnapshotV1,type WireBaselineV1} from '../core/compact-gameplay-wire-v1';
import {isLuxeCommand,validLuxeEquipReceipt} from '../core/ultra-luxe-full-set-command';
import {versionedFetch as fetch} from './versioned-fetch';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {OnlineCommandError,OnlineGameRepository,type OnlineSnapshot,type PendingGameCommand} from '../core/online-game-repository';
import {supabase,edgeFunctionRegionHeaders} from './supabase';
import {rememberLiveModes} from '../core/live-modes';
import {peekOnlineSnapshot} from '../core/online-snapshot-cache';
import {SessionPendingStore} from '../core/session-pending-store';
import {parseStoredJsonObject} from '../core/stored-json';
declare const process:{env:Record<string,string|undefined>};
export const serverGameplayEnabled=process.env.EXPO_PUBLIC_SERVER_GAMEPLAY==='true';
const url=process.env.EXPO_PUBLIC_SUPABASE_URL;
const key=process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
export function createOnlineGameRepository(accountId:string){
 const pendingKey=`veldryn.online.pending.${accountId}`;
 const compactEnabled=process.env.EXPO_PUBLIC_GAMEPLAY_COMPACT_WIRE_V1==='true';
 let wireBaseline:WireBaselineV1|null=null,wireGeneration=0;
 // A resource-limited worker cannot confirm whether a write committed. Keep
 // the durable request ID and give the worker a brief recovery interval.
 let resourceRetryAfter=0;
 const resourceMessage='Server temporarily unavailable. Retry the pending action.';
 async function request(body?:PendingGameCommand,allowCompact=true):Promise<OnlineSnapshot>{
  if(!supabase||!url||!key)throw new Error('Online services are not configured.');
  const {data:{session},error}=await supabase.auth.getSession();if(error)throw error;
  if(!session||session.user.id!==accountId){wireBaseline=null;wireGeneration++;throw new Error('Please sign in again.');}
  if(body&&Date.now()<resourceRetryAfter)throw new OnlineCommandError(resourceMessage,false);
  const generation=++wireGeneration,negotiated=compactEnabled&&allowCompact&&!isLuxeCommand(body?.command?.type);
  const base=negotiated?wireBaseline:null;
  // Any failed/ambiguous command must recover via its original full receipt.
  if(body)wireBaseline=null;
  const compactHeaders:Record<string,string>=negotiated?{[COMPACT_WIRE_HEADER_V1]:COMPACT_WIRE_MODE_V1,...(base?{[COMPACT_WIRE_TOKEN_HEADER_V1]:base.token}:{})}:{};
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),25000);
  try{const response=await fetch(`${url}/functions/v1/gameplay${body&&!isLuxeCommand(body.command?.type)?'?conflict=lean-v1':''}`,{method:body?'POST':'GET',signal:controller.signal,headers:{...edgeFunctionRegionHeaders,Authorization:`Bearer ${session.access_token}`,apikey:key,'Content-Type':'application/json',...compactHeaders},body:body?JSON.stringify(body):undefined});
   // Supabase may terminate the worker before a JSON response is produced.
   // Treat 546 as uncertain, never as a rejected command or a new request.
   if(response.status===546||response.headers.get('sb-error-code')==='WORKER_RESOURCE_LIMIT'){
    if(body)resourceRetryAfter=Math.max(resourceRetryAfter,Date.now()+15000);
    throw new OnlineCommandError(body?resourceMessage:'Online service temporarily unavailable. Try again.',false);
   }
   const payload=await response.json();if(!response.ok)throw new OnlineCommandError(payload.error??payload.message??'Online service unavailable.',response.status>=400&&response.status<500&&![408,426,429].includes(response.status));if(isLuxeCommand(body?.command?.type)){
    if(!payload?.gameplay||payload.gameplay.accountId!==accountId||payload.nameSelection?.accountId!==accountId||payload.badgeSelection?.accountId!==accountId||typeof payload.replayed!=='boolean')throw new Error('Full set readback unavailable. Retry the pending action.');
    return {...payload.gameplay,ultraLuxeNameSelection:payload.nameSelection,ultraLuxeBadgeSelection:payload.badgeSelection,ultraLuxeFullSetReplayed:payload.replayed,ultraLuxeUndoEquipRequestId:validLuxeEquipReceipt(payload.undoEquipRequestId)&&payload.undoEquipRequestId===body?.requestId?payload.undoEquipRequestId:null} as OnlineSnapshot;
   }
   if(!negotiated){
    if(compactEnabled){if(payload?.snapshotDeltaV1!==undefined)throw Error('unexpected_compact_snapshot');return decodeWireSnapshotV1(payload,accountId,null,!!body).snapshot as unknown as OnlineSnapshot;}
    return payload as OnlineSnapshot;
   }
   try{
    const decoded=decodeWireSnapshotV1(payload,accountId,base,!!body);
    if(generation===wireGeneration)wireBaseline=decoded.baseline;
    return decoded.snapshot as unknown as OnlineSnapshot;
   }catch(error){
    if(generation===wireGeneration)wireBaseline=null;
    // One ordinary GET may recover a lost baseline. Never automatically resend a POST.
    if(!body){clearTimeout(timeout);return request(undefined,false);}
    throw error;
   }
  }catch(error){if(generation===wireGeneration)wireBaseline=null;throw error;}finally{clearTimeout(timeout);}
 }
 const durablePending=new SessionPendingStore<PendingGameCommand>({
  read:async()=>{const raw=await AsyncStorage.getItem(pendingKey),value=parseStoredJsonObject<PendingGameCommand>(raw);if(raw&&!value)await AsyncStorage.removeItem(pendingKey);return value;},
  write:async value=>{if(value)await AsyncStorage.setItem(pendingKey,JSON.stringify(value));else await AsyncStorage.removeItem(pendingKey);},
 });
 const repository=new OnlineGameRepository(accountId,{read:async()=>{const loaded=await request();rememberLiveModes(accountId,loaded);return loaded;},send:request},durablePending,()=>`game-${Date.now()}-${Math.random().toString(36).slice(2,12)}`);
 // Display-only state from this same account; the hook immediately revalidates it.
 repository.snapshot=peekOnlineSnapshot(accountId);
 return repository;
}
