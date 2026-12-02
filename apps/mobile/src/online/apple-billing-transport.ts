// Authenticated mobile transport contract. Not mounted; no deployed endpoint assumed.
import {Platform} from 'react-native';
import {supabase,supabasePublicEndpoint} from './supabase';
import {APPLE_NATIVE_PURCHASES_RELEASED,type ServerPort} from './apple-native-purchase';
import type {AppleOwner,AppleSku,AppleContext,AppleReceipt} from './apple-purchase-bridge';
const STAGE='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const same=(a:AppleOwner,b:AppleOwner)=>a.accountId===b.accountId&&a.sessionId===b.sessionId;
function client(){if(!APPLE_NATIVE_PURCHASES_RELEASED||Platform.OS!=='ios'||supabasePublicEndpoint!==STAGE||!supabase)throw Error('APPLE_BILLING_DISABLED');return supabase}
async function credential(){
 const c=client(),{data,error}=await c.auth.getSession();
 if(error||!data.session||data.session.user.is_anonymous)throw Error('APPLE_SESSION_REQUIRED');
 const token=data.session.access_token;
 const verified=await c.auth.getClaims(token);
 const claims=verified.data?.claims;
 if(verified.error||!claims||claims.sub!==data.session.user.id||typeof claims.session_id!=='string'||!uuid.test(claims.session_id)||!uuid.test(claims.sub))throw Error('APPLE_SESSION_REQUIRED');
 return {owner:{accountId:claims.sub,sessionId:claims.session_id},token};
}
async function invoke(owner:AppleOwner,body:Record<string,unknown>){
 const c=client(),before=await credential();
 if(!same(owner,before.owner))throw Error('ACCOUNT_CHANGED');
 const {data,error}=await c.functions.invoke('apple-billing',{body,headers:{Authorization:'Bearer '+before.token}});
 const after=await credential();
 if(!same(owner,after.owner))throw Error('ACCOUNT_CHANGED');
 if(error||!object(data)||data.accountId!==owner.accountId||data.sessionId!==owner.sessionId)throw Error('APPLE_RESPONSE_UNAVAILABLE');
 return data;
}
export function createAppleBillingServerPort():ServerPort{
 return {
  owner:async()=>{try{return (await credential()).owner}catch{return null}},
  prepare:async(owner,sku?:AppleSku):Promise<AppleContext>=>{
   const d=await invoke(owner,{action:'context',...(sku?{productId:sku}:{})});
   if(typeof d.appAccountToken!=='string'||!uuid.test(d.appAccountToken)||typeof d.checkoutAvailable!=='boolean'||typeof d.restoreAvailable!=='boolean'||typeof d.vip!=='boolean'||typeof d.vipPlus!=='boolean'||typeof d.supporter!=='boolean'||typeof d.supporterAvailable!=='boolean')throw Error('APPLE_CONTEXT_INVALID');
   return {...owner,appAccountToken:d.appAccountToken,checkoutAvailable:d.checkoutAvailable,restoreAvailable:d.restoreAvailable,vip:d.vip,vipPlus:d.vipPlus,supporter:d.supporter,supporterAvailable:d.supporterAvailable};
  },
  settle:async(owner,signedTransaction):Promise<AppleReceipt>=>{
   const d=await invoke(owner,{action:'settle',signedTransaction});
   if(d.durablyCommitted!==true||typeof d.transactionId!=='string'||!/^\d{1,32}$/.test(d.transactionId)||typeof d.productId!=='string'||!['vip','vipplus','supporter'].includes(d.productId)||typeof d.disposition!=='string'||!['delivered','already_delivered','not_entitled','review'].includes(d.disposition)||typeof d.mayFinish!=='boolean')throw Error('APPLE_RECEIPT_INVALID');
   return {accountId:owner.accountId,transactionId:d.transactionId,productId:d.productId,durablyCommitted:true,disposition:d.disposition,mayFinish:d.mayFinish};
  },
 };
}
