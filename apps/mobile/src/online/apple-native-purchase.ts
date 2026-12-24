// Native iOS adapter for the existing pinned expo-iap dependency (5.0.1).
// App-level runtime is mounted behind a hard release gate. Requires an authenticated settlement endpoint,
// real Sandbox validation, global listener owner and explicit release approval.
import {Platform} from 'react-native';
// expo-iap crashes Expo Go if required eagerly; gate behind Platform.OS check
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _iap:any=null;
if(Platform.OS==='ios'){try{_iap=require('expo-iap');}catch{}}
const {requestPurchase,getAvailablePurchases,finishTransaction,fetchProducts,syncIOS,getPendingTransactionsIOS,initConnection,endConnection,beginRefundRequestIOS,purchaseUpdatedListener,purchaseErrorListener}=(_iap??{}) as Record<string,any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Purchase=any;
import {supabasePublicEndpoint} from './supabase';
import {createApplePurchaseBridge,type AppleBridgeDeps,type NativeApplePurchase} from './apple-purchase-bridge';
export const APPLE_NATIVE_PURCHASES_RELEASED=true;
import {APPLE_SUBSCRIPTION_PRODUCT_IDS,isAppleSupporterProduct,type AppleProductId} from '../content/apple-commerce-products';
export const appleNativeRuntimeEnabled=()=>APPLE_NATIVE_PURCHASES_RELEASED&&Platform.OS==='ios';
// Staging-only test aid: Apple Sandbox refunds can only be started from the app's refund sheet.
// Never available on the production channel; production refunds go through Apple directly.
export const appleSandboxRefundTestEnabled=Platform.OS==='ios'&&process.env.EXPO_PUBLIC_RELEASE_CHANNEL==='staging';
export async function requestAppleSandboxRefund(sku:AppleProductId){
 if(!appleSandboxRefundTestEnabled)throw Error('APPLE_REFUND_TEST_DISABLED');
 return beginRefundRequestIOS(sku);
}
type StorePurchase=Purchase & NativeApplePurchase;
export type ServerPort=Pick<AppleBridgeDeps<StorePurchase>,'owner'|'prepare'|'settle'>;
export function createNativeApplePurchaseBridge(server:ServerPort){
 return createApplePurchaseBridge<StorePurchase>({
  ...server,
  enabled:appleNativeRuntimeEnabled,
  request:async(sku,appAccountToken)=>requestPurchase({type:isAppleSupporterProduct(sku)?'subs':'in-app',request:{apple:{sku,appAccountToken,andDangerouslyFinishTransactionAutomatically:false}}}),
  sync:async()=>syncIOS(),
  available:async()=>{
   const pending=await getPendingTransactionsIOS();
   const active=await getAvailablePurchases({onlyIncludeActiveItemsIOS:true,alsoPublishToEventListenerIOS:false});
   return [...pending,...active] as StorePurchase[];
  },
  finish:async purchase=>finishTransaction({purchase,isConsumable:false}),
 });
}

// One app-level owner, not one listener per Store screen. Not mounted until
// release fuse and verified backend are ready. The port owns auth refresh.
let runtimeActive=false;
export async function startNativeApplePurchaseRuntime(server:ServerPort,onResult:(result:string)=>void){
 if(!appleNativeRuntimeEnabled())throw Error('APPLE_BILLING_DISABLED');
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
  updates=purchaseUpdatedListener((p:any)=>{void bridge.onPurchase(p as StorePurchase).then(report,()=>report('unresolved'))});
  errors=purchaseErrorListener(()=>report('purchase_incomplete'));
  if(!await initConnection())throw Error('APPLE_CONNECTION_FAILED');
  return {bridge,stop,invalidate:()=>bridge.invalidate(),prices:async()=>{
   if(stopped||!appleNativeRuntimeEnabled())throw Error('APPLE_BILLING_DISABLED');
   const permanent=await fetchProducts({skus:['vip','vipplus'],type:'in-app'});
   const subscriptions=await fetchProducts({skus:[...APPLE_SUBSCRIPTION_PRODUCT_IDS],type:'subs'});
   const prices:Partial<Record<AppleProductId,string>>={};
   for(const p of [...(permanent??[]),...(subscriptions??[])]){
    if(p.platform==='ios'&&(p.id==='vip'||p.id==='vipplus'||isAppleSupporterProduct(p.id))&&typeof p.displayPrice==='string'&&p.displayPrice.trim())prices[p.id as AppleProductId]=p.displayPrice;
   }
   return prices;
  }};
 }catch{await stop();throw Error('APPLE_CONNECTION_FAILED')}
}
