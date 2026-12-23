// iOS staging bridge policy. Native and authenticated server adapters are injected.
// No client receipt proves ownership; no local grant or automatic finishing.
export type ApplePermanentSku='vip'|'vipplus';
export type AppleSupporterSku='Supporter'|'SupporterQuarterly'|'SupporterSemiAnnual';
export type AppleSku=ApplePermanentSku|AppleSupporterSku;
export type AppleOwner={accountId:string;sessionId:string};
export type AppleContext=AppleOwner & {appAccountToken:string;checkoutAvailable:boolean;restoreAvailable:boolean;vip:boolean;vipPlus:boolean;supporter?:boolean;supporterAvailable?:boolean};
export type NativeApplePurchase={store?:string;platform?:string;id?:string;transactionId?:string;productId?:string;purchaseState?:string;purchaseToken?:string|null;appAccountToken?:string|null};
export type AppleReceipt={accountId:string;transactionId:string;productId:string;durablyCommitted:boolean;disposition:string;mayFinish:boolean};
export type AppleBridgeResult='delivered'|'pending'|'ignored'|'unresolved'|'account_changed'|'not_entitled';
export type AppleBridgeDeps<P extends NativeApplePurchase>={
 enabled:()=>boolean;owner:()=>Promise<AppleOwner|null>;
 prepare:(owner:AppleOwner,sku?:AppleSku)=>Promise<AppleContext>;
 settle:(owner:AppleOwner,jws:string)=>Promise<AppleReceipt>;
 request:(sku:AppleSku,appAccountToken:string)=>Promise<unknown>;
 sync?:()=>Promise<unknown>;available:()=>Promise<P[]>;finish:(p:P)=>Promise<unknown>;
};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const tid=/^[0-9]{1,32}$/;
const jws=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const supporterSku=(p:unknown):p is AppleSupporterSku=>p==='Supporter'||p==='SupporterQuarterly'||p==='SupporterSemiAnnual';
const sku=(p:unknown):p is AppleSku=>p==='vip'||p==='vipplus'||supporterSku(p);
const same=(a:AppleOwner,b:AppleOwner|null)=>!!b&&a.accountId===b.accountId&&a.sessionId===b.sessionId;
const fail=(code:string):never=>{throw new Error(code)};
export function createApplePurchaseBridge<P extends NativeApplePurchase>(d:AppleBridgeDeps<P>){
 let generation=0,checkoutInFlight=false,restoring=false;
 const processing=new Set<string>();
 const active=()=>{if(!d.enabled())fail('APPLE_BILLING_DISABLED')};
 const owner=async()=>{active();const o=await d.owner();if(!o||!uuid.test(o.accountId)||!uuid.test(o.sessionId))return fail('APPLE_SESSION_REQUIRED');return o};
 const current=async(o:AppleOwner,g:number)=>{active();if(g!==generation||!same(o,await d.owner())||g!==generation)fail('ACCOUNT_CHANGED')};
 const context=async(o:AppleOwner,g:number,p?:AppleSku)=>{
  const c=await d.prepare(o,p);await current(o,g);
  if(!same(o,c)||!uuid.test(c.appAccountToken)||typeof c.checkoutAvailable!=='boolean'||typeof c.restoreAvailable!=='boolean'||typeof c.vip!=='boolean'||typeof c.vipPlus!=='boolean')return fail('APPLE_CONTEXT_INVALID');
  return c;
 };
 async function handle(p:P,o:AppleOwner,g:number):Promise<AppleBridgeResult>{
  if(p.store!=='apple'||p.platform!=='ios'||!sku(p.productId))return 'ignored';
  if(p.purchaseState==='pending')return 'pending';
  if(p.purchaseState!=='purchased')return 'ignored';
  const id=p.transactionId??p.id;
  if(!id||!tid.test(id)||typeof p.purchaseToken!=='string'||p.purchaseToken.length>65536||!jws.test(p.purchaseToken))return 'unresolved';
  if(processing.has(id))return 'unresolved';
  processing.add(id);
  try{
   await current(o,g);
   const c=await context(o,g);
   if(!c.restoreAvailable||(supporterSku(p.productId)&&c.supporterAvailable!==true))return 'unresolved';
   // Require the native token to match the server binding as a local preflight.
   // The server must independently verify the signed token and transaction.
   if(typeof p.appAccountToken!=='string'||p.appAccountToken.toLowerCase()!==c.appAccountToken.toLowerCase())return 'unresolved';
   const r=await d.settle(o,p.purchaseToken);
   await current(o,g);
   if(r.durablyCommitted!==true||r.accountId!==o.accountId||r.transactionId!==id||r.productId!==p.productId)return 'unresolved';
   if(r.disposition==='not_entitled')return 'not_entitled';
   if(r.mayFinish!==true||!['delivered','already_delivered'].includes(r.disposition))return 'unresolved';
   // This is the only finish path. No consumables in this catalog.
   await d.finish(p);
   await current(o,g);
   return 'delivered';
  }catch(e){return e instanceof Error&&e.message==='ACCOUNT_CHANGED'?'account_changed':'unresolved'}
  finally{processing.delete(id)}
 }
 return {
  // Call on account/session change or disposal. No async result from the old
  // generation may start a new settlement or finish.
  invalidate(){generation++;},
  async buy(p:AppleSku){
   active();if(!sku(p))return fail('APPLE_PRODUCT_UNAVAILABLE');
   if(checkoutInFlight||restoring)return fail('APPLE_BILLING_BUSY');
   checkoutInFlight=true;const g=generation;
   try{const o=await owner();await current(o,g);const c=await context(o,g,p);
    if(!c.checkoutAvailable||!c.restoreAvailable)return fail('APPLE_BILLING_DISABLED');
    if(supporterSku(p)&&(c.supporterAvailable!==true||typeof c.supporter!=='boolean'))return fail('APPLE_PRODUCT_UNAVAILABLE');
    if(p==='vip'&&(c.vip||c.vipPlus)||p==='vipplus'&&c.vipPlus||supporterSku(p)&&c.supporter)return fail('APPLE_ALREADY_OWNED');
    await current(o,g);
    await d.request(p,c.appAccountToken); // dispatch acknowledgment is not delivery
   }finally{checkoutInFlight=false}
  },
  async onPurchase(p:P):Promise<AppleBridgeResult>{
   const g=generation;
   try{return await handle(p,await owner(),g)}catch{return 'unresolved'}
  },
  async restore(synchronize=false){
   active();if(checkoutInFlight||restoring)return fail('APPLE_BILLING_BUSY');
   restoring=true;const g=generation;
   try{
    const o=await owner();await current(o,g);const c=await context(o,g);
    if(!c.restoreAvailable)return fail('APPLE_BILLING_DISABLED');
    if(synchronize){if(!d.sync)return fail('APPLE_SYNC_UNAVAILABLE');await current(o,g);await d.sync();await current(o,g);}
    const rows=await d.available();await current(o,g);
    if(rows.length>100)return fail('APPLE_RESTORE_REVIEW_REQUIRED');
    const results:AppleBridgeResult[]=[];const seen=new Set<string>();
    for(const p of rows){
     await current(o,g);
     const id=p.transactionId??p.id;
     if(id&&seen.has(id))continue;
     if(id)seen.add(id);
     const r=await handle(p,o,g);results.push(r);
     if(r==='account_changed')return fail('ACCOUNT_CHANGED');
    }
    await current(o,g);
    return {results,complete:results.every(x=>x==='delivered'||x==='ignored'||x==='not_entitled')};
   }finally{restoring=false}
  },
 };
}
