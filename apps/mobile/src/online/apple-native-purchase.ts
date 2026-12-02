// Native iOS adapter for the existing pinned expo-iap dependency (5.0.1).
// Deliberately not mounted. Requires an authenticated settlement endpoint,
// real Sandbox validation, global listener owner and explicit release approval.
import {Platform} from 'react-native';
import {requestPurchase,getAvailablePurchases,finishTransaction,initConnection,endConnection,purchaseUpdatedListener,purchaseErrorListener,type Purchase} from 'expo-iap';
import {supabasePublicEndpoint} from './supabase';
import {createApplePurchaseBridge,type AppleBridgeDeps,type NativeApplePurchase} from './apple-purchase-bridge';
export const APPLE_NATIVE_PURCHASES_RELEASED=false;
const STAGING='https://iqfmmpvwanvvmxcftfxw.supabase.co';
type StorePurchase=Purchase & NativeApplePurchase;
export type ServerPort=Pick<AppleBridgeDeps<StorePurchase>,'owner'|'prepare'|'settle'>;
export function createNativeApplePurchaseBridge(server:ServerPort){
 return createApplePurchaseBridge<StorePurchase>({
  ...server,
  enabled:()=>APPLE_NATIVE_PURCHASES_RELEASED&&Platform.OS==='ios'&&supabasePublicEndpoint===STAGING,
  request:async(sku,appAccountToken)=>requestPurchase({type:sku==='supporter'?'subs':'in-app',request:{apple:{sku,appAccountToken,andDangerouslyFinishTransactionAutomatically:false}}}),
  available:async()=>await getAvailablePurchases({onlyIncludeActiveItemsIOS:true,alsoPublishToEventListenerIOS:false}) as StorePurchase[],
  finish:async purchase=>finishTransaction({purchase,isConsumable:false}),
 });
}

// One app-level owner, not one listener per Store screen. Not mounted until
// release fuse and verified backend are ready. The port owns auth refresh.
let runtimeActive=false;
export async function startNativeApplePurchaseRuntime(server:ServerPort,onResult:(result:string)=>void){
 if(!APPLE_NATIVE_PURCHASES_RELEASED||Platform.OS!=='ios'||supabasePublicEndpoint!==STAGING)throw Error('APPLE_BILLING_DISABLED');
 if(runtimeActive)throw Error('APPLE_RUNTIME_ALREADY_STARTED');
 runtimeActive=true;
 const bridge=createNativeApplePurchaseBridge(server);
 let stopped=false;let updates:ReturnType<typeof purchaseUpdatedListener>|undefined;
 let errors:ReturnType<typeof purchaseErrorListener>|undefined;
 const report=(value:string)=>{if(!stopped){try{onResult(value)}catch{/* UI callback cannot break settlement */}}};
 const stop=async()=>{
  if(stopped)return;stopped=true;bridge.invalidate();
  try{updates?.remove();errors?.remove();await endConnection()}finally{runtimeActive=false}
 };
 try{
  updates=purchaseUpdatedListener(p=>{void bridge.onPurchase(p as StorePurchase).then(report,()=>report('unresolved'))});
  errors=purchaseErrorListener(()=>report('purchase_incomplete'));
  if(!await initConnection())throw Error('APPLE_CONNECTION_FAILED');
  return {bridge,stop,invalidate:()=>bridge.invalidate()};
 }catch{await stop();throw Error('APPLE_CONNECTION_FAILED')}
}
