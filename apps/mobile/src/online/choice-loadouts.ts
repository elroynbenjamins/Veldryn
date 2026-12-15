/** Native wiring for the combined loadout repository. The caller must pass the
 * deployed, approved Edge function name and exact policy version. Do not mount
 * before the authoritative server route and migration are ready. */
import {randomUUID} from 'expo-crypto';
import {CHOICE_STAGING_URL_V2,CHOICE_PRODUCTION_URL_V2,productionChoiceClientEnabledV2} from '../core/choice-staging-scope-v2';
import {CONSTELLATION_POLICY_VERSION_V2} from '../core/stat-tree-concept-v2';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {supabase,edgeFunctionRegionHeaders} from './supabase';
import {versionedFetch} from './versioned-fetch';
import {SessionPendingStore} from '../core/session-pending-store';
import {ChoiceLoadoutRepositoryV2,type PendingLoadoutV2,type ConfirmedChoiceWriteV2} from '../core/choice-loadout-repository-v2';
import {createChoiceLoadoutTransportV2} from '../core/choice-loadout-transport-v2';
declare const process:{env:Record<string,string|undefined>};
export function createOnlineChoiceLoadoutRepositoryV2(scope:{accountId:string;characterId:string;classId:string;policyVersion:string;functionName:string;newRequestId:()=>string;onConfirmedWrite?:(receipt:ConfirmedChoiceWriteV2)=>Promise<void>}){
 const url=process.env.EXPO_PUBLIC_SUPABASE_URL,key=process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
 if(!url||!key||!supabase||!/^[a-z0-9][a-z0-9-]*$/.test(scope.functionName))throw Error('loadout_transport_config');
 const {accountId,characterId,classId,policyVersion,newRequestId,onConfirmedWrite}=scope;
 const pendingKey='veldryn.choice-loadout.pending.'+JSON.stringify([url,scope.functionName,accountId,characterId,policyVersion]);
 const pending=new SessionPendingStore<PendingLoadoutV2>({
  read:async()=>{const raw=await AsyncStorage.getItem(pendingKey);if(raw===null)return null;const value:unknown=JSON.parse(raw);if(!value||typeof value!=='object'||Array.isArray(value))throw Error('loadout_pending_corrupt');return value as PendingLoadoutV2;},
  write:async value=>{if(value===null)await AsyncStorage.removeItem(pendingKey);else await AsyncStorage.setItem(pendingKey,JSON.stringify(value));},
 });
 const endpoint=url+'/functions/v1/'+scope.functionName;
 const transport=createChoiceLoadoutTransportV2({accountId,characterId,policyVersion,
  session:async()=>{const result=await supabase!.auth.getSession();if(result.error)throw result.error;const s=result.data.session;return s?{accountId:s.user.id,accessToken:s.access_token}:null;},
  post:async(body,token)=>{const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),25000);try{
   const response=await versionedFetch(endpoint,{method:'POST',signal:controller.signal,headers:{...edgeFunctionRegionHeaders,Authorization:'Bearer '+token,apikey:key,'Content-Type':'application/json'},body:JSON.stringify(body)});
   // Read within the timeout as well; do not retry an uncertain mutation here.
   const payload:unknown=await response.json();return {status:response.status,ok:response.ok,json:async()=>payload};
  }finally{clearTimeout(timeout);}},
 });
 return new ChoiceLoadoutRepositoryV2(accountId,characterId,classId,policyVersion,transport,pending,newRequestId,onConfirmedWrite);
}

/** App's opt-in test route; not a production feature flag. */
export function createStagingChoiceRepositoryV2(scope:{accountId:string;characterId:string;classId:string;onConfirmedWrite?:(receipt:ConfirmedChoiceWriteV2)=>Promise<void>}){
 if(process.env.EXPO_PUBLIC_SUPABASE_URL!==CHOICE_STAGING_URL_V2||process.env.EXPO_PUBLIC_STAGING_CHOICE_SAVE!=='true')throw Error('choice_staging_disabled');
 return createOnlineChoiceLoadoutRepositoryV2({...scope,policyVersion:CONSTELLATION_POLICY_VERSION_V2,functionName:'choice-loadouts-staging',newRequestId:randomUUID});
}

/** Production candidate uses a separate function and pending-command namespace.
 * Do not enable a store build until the backend and combat release gates pass. */
export function createProductionChoiceRepositoryV2(scope:{accountId:string;characterId:string;classId:string;onConfirmedWrite?:(receipt:ConfirmedChoiceWriteV2)=>Promise<void>}){
 if(process.env.EXPO_PUBLIC_SUPABASE_URL!==CHOICE_PRODUCTION_URL_V2||!productionChoiceClientEnabledV2(process.env.EXPO_PUBLIC_PRODUCTION_CHOICE_SAVE))throw Error('choice_production_disabled');
 return createOnlineChoiceLoadoutRepositoryV2({...scope,policyVersion:CONSTELLATION_POLICY_VERSION_V2,functionName:'choice-loadouts',newRequestId:randomUUID});
}
