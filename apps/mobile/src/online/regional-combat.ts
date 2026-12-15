import AsyncStorage from '@react-native-async-storage/async-storage';
import {versionedFetch as fetch} from './versioned-fetch';
import {supabase,edgeFunctionRegionHeaders} from './supabase';
declare const process:{env:Record<string,string|undefined>};
const url=process.env.EXPO_PUBLIC_SUPABASE_URL;
const key=process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export {SUNSCAR_REGIONAL_ENCOUNTERS_V1,FROST_WYRM_REGIONAL_ENCOUNTER_V171} from '../core/regional-combat-catalog-v1';
export type {RegionalCombatEncounterV1,RegionalCombatKindV1} from '../core/regional-combat-catalog-v1';
import type {RegionalCombatCadenceStatusV1,RegionalCombatKindV1} from '../core/regional-combat-catalog-v1';

export interface RegionalPendingReceiptV173{receiptId:string;characterId:string;encounterId:string;requestId:string;tonicId?:string|null;}
export interface RegionalCombatCadenceProjectionV1{
 serverNow:number;
 encounters:RegionalCombatCadenceStatusV1[];
 recoverySupported?:true;
 pendingReceipts?:RegionalPendingReceiptV173[];
}
export interface RegionalCombatResultV1{
 receiptId:string;
 result:{receiptId:string;victory:boolean;reason:'victory'|'wipe'|'timeout';durationMs:number;eventDigest:string;damageDone:number;healingDone:number;playerHp:number;playerMaxHp:number;playerName:string;enemyHp:number;enemyMaxHp:number;enemyName:string;replayCues:Array<{atMs:number;type:'cast'|'phase'|'interrupt'|'damage'|'heal'|'shield'|'down'|'victory'|'wipe'|'timeout';actorName?:string;targetName?:string;abilityName?:string;amount?:number;critical?:boolean;absorbed?:number}>};
 reward:null|{eligible:boolean;duplicate?:boolean;sourceId?:string;gemItemId?:string;pityTriggered?:boolean;recipeUnlockedId?:string;duplicateRecipeDust?:number;regionalCatalysts?:number};
 duplicate:boolean;
 frostmarchProgress?:{storyCompleted:number;bossMasteryTier:number};
}
class RegionalRequestError extends Error{constructor(message:string,readonly code:string,readonly status:number){super(message);}}
async function token(expectedAccountId?:string){
 if(!supabase||!url||!key)throw new Error('Online services are not configured.');
 const {data:{session},error}=await supabase.auth.getSession();if(error)throw error;
 if(!session||expectedAccountId&&session.user.id!==expectedAccountId)throw new Error('Please sign in again with the original account.');
 return session.access_token;
}
async function request(path:string,init:RequestInit,expectedAccountId?:string){
 const accessToken=await token(expectedAccountId),controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);
 try{
  const response=await fetch(`${url}/functions/v1/gameplay${path}`,{...init,signal:controller.signal,headers:{...edgeFunctionRegionHeaders,Authorization:`Bearer ${accessToken}`,apikey:key!,'Content-Type':'application/json',...(init.headers??{})}});
  const payload=await response.json();if(!response.ok){const code=String(payload.error??'');const friendly:Record<string,string>={regional_story_locked:'Advance the regional story before challenging this encounter.',regional_zone_not_active:'This regional zone is not active on the server yet.',regional_encounter_not_active:'This regional encounter is not active on the server yet.',character_below_level:'Raise your character level before challenging this encounter.',illegal_equipment:'Your current equipment loadout is not eligible for this encounter.',character_not_owned:'Switch back to the selected character and retry.',regional_combat_cooldown:'This encounter is recovering. Try again shortly.',regional_boss_daily_cap:'Today’s regional boss clears are complete. The shared limit resets at 00:00 UTC.',tonic_not_carried:'That buff tonic is no longer carried. Choose another and retry.',invalid_tonic_selection:'That buff tonic cannot be used in this encounter.'};throw new RegionalRequestError(friendly[code]??payload.error??'Regional combat unavailable.',code,response.status);}
  return payload;
 }finally{clearTimeout(timeout);}
}
export async function fetchRegionalCombatCadenceV1(){return request('/regional-combat/status',{method:'GET'}) as Promise<RegionalCombatCadenceProjectionV1>;}
const newRegionalRequestId=()=>`regional-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
export async function startRegionalCombatV1(characterId:string,encounterId:string,tonicId?:string,requestId=newRegionalRequestId(),accountId?:string){
 return request('/regional-combat',{method:'POST',body:JSON.stringify({requestId,characterId,encounterId,...(tonicId?{tonicId}:{})})},accountId) as Promise<{receiptId:string;encounterId:string;zoneId:string;kind:RegionalCombatKindV1;contentId:string;status:'ready_to_resolve';tonicId?:string|null}>;
}
export async function resolveRegionalCombatV1(receiptId:string,accountId?:string){return request('/regional-combat/'+encodeURIComponent(receiptId),{method:'POST'},accountId) as Promise<RegionalCombatResultV1>;}
/** A tonic is only ever sent for the regional boss; the server spends it with the attempt. */
export async function runRegionalCombatV1(characterId:string,encounterId:string,tonicId?:string){const started=await startRegionalCombatV1(characterId,encounterId,tonicId);return resolveRegionalCombatV1(started.receiptId);}

/** Candidate-only explicit recovery. No auto-resubmit on mount and no tokens,
 * saves or rewards persisted. Scope by authenticated account and endpoint. */
export type RegionalIntentV173={version:173;accountId:string;characterId:string;encounterId:string;requestId:string;tonicId?:string;receiptId?:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idPattern=/^[A-Za-z0-9_-]{8,128}$/;
const validIntent=(r:RegionalIntentV173,accountId:string)=>r&&r.version===173&&r.accountId===accountId&&uuid.test(r.characterId)&&idPattern.test(r.encounterId)&&idPattern.test(r.requestId)&&(r.tonicId===undefined||/^[A-Z_]{2,64}$/.test(r.tonicId))&&(r.receiptId===undefined||uuid.test(r.receiptId));
const locks=new Set<string>();
async function scopeV173(){if(!supabase||!url)throw Error('Online services are not configured.');const {data,error}=await supabase.auth.getSession();if(error)throw error;const accountId=data.session?.user.id;if(!accountId||!uuid.test(accountId))throw Error('Please sign in again.');return {accountId,key:'veldryn:regional-intent-v173:'+accountId+':'+encodeURIComponent(url)};}
async function readIntentV173(scope:Awaited<ReturnType<typeof scopeV173>>){const raw=await AsyncStorage.getItem(scope.key);if(raw===null)return null;const r=JSON.parse(raw) as RegionalIntentV173;if(!validIntent(r,scope.accountId))throw Error('Regional attempt recovery data is invalid.');return r;}
export async function readRegionalIntentV173(){return readIntentV173(await scopeV173());}
export async function recoverableRegionalCombatV173(characterId:string,requested?:{encounterId:string;tonicId?:string},remote?:RegionalPendingReceiptV173){
 const scope=await scopeV173();if(locks.has(scope.key))throw Error('Regional attempt is already resolving.');locks.add(scope.key);
 try{
  let intent=await readIntentV173(scope);
  if(intent&&intent.characterId!==characterId||remote&&remote.characterId!==characterId)throw Error('Switch to the original character to recover the regional attempt.');
  if(intent&&remote&&(intent.requestId!==remote.requestId||intent.encounterId!==remote.encounterId||intent.receiptId&&intent.receiptId!==remote.receiptId))throw Error('Recover the saved regional attempt before starting another.');
  if(intent&&requested)throw Error('Recover the saved regional attempt before starting another.');
  if(!intent){
   if(!remote&&!requested)throw Error('No regional attempt to recover.');
   intent={version:173,accountId:scope.accountId,characterId,encounterId:remote?.encounterId??requested!.encounterId,requestId:remote?.requestId??newRegionalRequestId(),...(remote?.tonicId||requested?.tonicId?{tonicId:remote?.tonicId??requested?.tonicId}:{}),...(remote?{receiptId:remote.receiptId}:{})};
   if(!validIntent(intent,scope.accountId))throw Error('Regional attempt recovery data is invalid.');
   await AsyncStorage.setItem(scope.key,JSON.stringify(intent));
  }
  if(!intent.receiptId){
   let started:Awaited<ReturnType<typeof startRegionalCombatV1>>;
   try{started=await startRegionalCombatV1(intent.characterId,intent.encounterId,intent.tonicId,intent.requestId,scope.accountId);}
   catch(e){if(e instanceof RegionalRequestError&&[400,403,429].includes(e.status)&&['regional_story_locked','regional_zone_not_active','regional_encounter_not_active','character_below_level','illegal_equipment','regional_combat_cooldown','regional_boss_daily_cap','tonic_not_carried','invalid_tonic_selection'].includes(e.code))await AsyncStorage.removeItem(scope.key);throw e;}
   if(!uuid.test(started.receiptId)||started.encounterId!==intent.encounterId||started.status!=='ready_to_resolve')throw Error('Regional reservation response could not be verified.');
   intent={...intent,receiptId:started.receiptId};await AsyncStorage.setItem(scope.key,JSON.stringify(intent));
  }
  const result=await resolveRegionalCombatV1(intent.receiptId!,scope.accountId);
  if(result.receiptId!==intent.receiptId||result.result?.receiptId!==intent.receiptId||typeof result.result.victory!=='boolean')throw Error('Regional result could not be verified.');
  await AsyncStorage.removeItem(scope.key);
  return {encounterId:intent.encounterId,result};
 }finally{locks.delete(scope.key);}
}
