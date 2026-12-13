import * as SecureStore from 'expo-secure-store';
import {createClient,processLock,type SupabaseClient} from '@supabase/supabase-js';
import {Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {chunkedAuthStorage} from '../core/auth-callback';
import {iosSmokeGuestMetadata} from '../core/ios-smoke-guest';
import {currentNetworkMetricsRoute,networkRequestCategory,networkRequestMetricsEnabled,beginNetworkRequestMeasurement} from '../core/network-request-metrics';

declare const process:{env:Record<string,string|undefined>};

const PRODUCTION_SUPABASE_URL='https://nyjwigipamnvpdvpauuv.supabase.co';
const PRODUCTION_SUPABASE_ANON_KEY='sb_publishable_EBP2NTN1cNnwDFFg3idkwg_DiNu5zRo';
// EXPO_PUBLIC values are normally inlined by Metro. Release builds must not
// silently fall back to the demo/offline social UI if EAS fails to inject them.
const livingOffline=process.env.EXPO_PUBLIC_LIVING_PREVIEW==='1'&&process.env.EXPO_PUBLIC_SERVER_GAMEPLAY!=='true';
const url=livingOffline?undefined:process.env.EXPO_PUBLIC_SUPABASE_URL??(!__DEV__?PRODUCTION_SUPABASE_URL:undefined);
const key=livingOffline?undefined:process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY??(!__DEV__?PRODUCTION_SUPABASE_ANON_KEY:undefined);
/** Publishable client configuration for authenticated custom Edge GET routes. */
export const supabasePublicEndpoint=url;
export const supabasePublicKey=key;
export const iosSmokeSignupMetadata=iosSmokeGuestMetadata(Platform?.OS,process.env.EXPO_PUBLIC_RELEASE_CHANNEL,url,process.env.EXPO_PUBLIC_IOS_SMOKE_RUN_ID);
// A marked QA binary must never fall back to an untagged signup or production.
if(process.env.EXPO_PUBLIC_IOS_SMOKE_RUN_ID&&!iosSmokeSignupMetadata)throw new Error('Invalid iOS staging smoke configuration');
/**
 * Region the custom Edge Functions run in.
 *
 * By default Supabase runs a function in the region nearest the player, but ours make
 * about ten sequential calls to Auth and the database for one gameplay command. Run from
 * far away, every one of those calls crosses the world: production logs show a 3.0 s
 * median per command via Singapore against 1.2 s via Frankfurt. Running the function
 * beside the database makes those calls local, so the player pays for one long trip.
 *
 * Must match the project's database region. Set EXPO_PUBLIC_SUPABASE_FUNCTION_REGION to
 * another region to move it, or to an empty string to restore nearest-region routing.
 * Web is left on default routing: `x-region` is not in the functions' CORS allow-list.
 */
const functionRegion=process.env.EXPO_PUBLIC_SUPABASE_FUNCTION_REGION??'eu-west-2';
export const edgeFunctionRegionHeaders:Readonly<Record<string,string>>=Platform.OS!=='web'&&functionRegion?{'x-region':functionRegion}:{};

const secureStorage={
  getItem:(storageKey:string)=>SecureStore.getItemAsync(storageKey),
  setItem:(storageKey:string,value:string)=>SecureStore.setItemAsync(storageKey,value),
  removeItem:(storageKey:string)=>SecureStore.deleteItemAsync(storageKey),
};

/** Counts actual Supabase HTTP requests during an explicitly enabled QA capture.
 * Category and aggregate latency only; never records endpoint parameters or payloads.
 */
const monitoredSupabaseFetch:typeof fetch=(input,init)=>{
 if(!networkRequestMetricsEnabled())return fetch(input,init);
 const source=typeof input==='string'?input:typeof input==='object'&&input&&'url'in input?String(input.url):String(input);
 const finish=beginNetworkRequestMeasurement(networkRequestCategory(source),currentNetworkMetricsRoute());
 return fetch(input,init).then(response=>{
  finish?.(response.ok,response.headers.get('content-length'));
  return response;
 },error=>{
  finish?.(false);
  throw error;
 });
};

/** Undefined until the public Expo environment variables have been supplied. */
export const supabase:SupabaseClient|undefined=url&&key?createClient(url,key,{
  // In the pinned v2 SDK, updateUser can overwrite tokens from an overlapping
  // automatic refresh. This lock protects SDK-internal session writes; account.ts
  // also orders explicit auth intents, including sign-in paths that bypass it.
  auth:{storage:Platform.OS==='web'?AsyncStorage:chunkedAuthStorage(secureStorage),flowType:'pkce',autoRefreshToken:true,persistSession:true,detectSessionInUrl:false,lock:processLock},
  global:{fetch:monitoredSupabaseFetch},
}):undefined;

export const onlineConfigured=Boolean(supabase);
