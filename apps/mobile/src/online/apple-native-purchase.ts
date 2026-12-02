// Native iOS adapter for the existing pinned expo-iap dependency (5.0.1).
// Deliberately not mounted. Requires an authenticated settlement endpoint,
// real Sandbox validation, global listener owner and explicit release approval.
import {Platform} from 'react-native';
import {requestPurchase,getAvailablePurchases,finishTransaction,type Purchase} from 'expo-iap';
import {supabasePublicEndpoint} from './supabase';
import {createApplePurchaseBridge,type AppleBridgeDeps,type NativeApplePurchase} from './apple-purchase-bridge';
export const APPLE_NATIVE_PURCHASES_RELEASED=false;
const STAGING='https://iqfmmpvwanvvmxcftfxw.supabase.co';
type StorePurchase=Purchase & NativeApplePurchase;
type ServerPort=Pick<AppleBridgeDeps<StorePurchase>,'owner'|'prepare'|'settle'>;
export function createNativeApplePurchaseBridge(server:ServerPort){
 return createApplePurchaseBridge<StorePurchase>({
  ...server,
  enabled:()=>APPLE_NATIVE_PURCHASES_RELEASED&&Platform.OS==='ios'&&supabasePublicEndpoint===STAGING,
  request:async(sku,appAccountToken)=>requestPurchase({type:'in-app',request:{apple:{sku,appAccountToken,andDangerouslyFinishTransactionAutomatically:false}}}),
  available:async()=>await getAvailablePurchases({onlyIncludeActiveItemsIOS:true,alsoPublishToEventListenerIOS:false}) as StorePurchase[],
  finish:async purchase=>finishTransaction({purchase,isConsumable:false}),
 });
}
