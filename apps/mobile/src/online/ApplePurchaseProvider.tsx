import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {AppState} from 'react-native';
import {useAuthSession} from './AuthSessionProvider';
import {appleNativeRuntimeEnabled,startNativeApplePurchaseRuntime} from './apple-native-purchase';
import {createAppleBillingServerPort} from './apple-billing-transport';
import type {AppleProductId} from '../content/apple-commerce-products';
export type AppleStoreRuntime={
 accountId:string;checkoutAvailable:boolean;restoreAvailable:boolean;supporterAvailable:boolean;
 prices:Partial<Record<AppleProductId,string>>;
 buy:(sku:AppleProductId)=>Promise<void>;restore:()=>Promise<{complete:boolean}>;
};
type Delivery={accountId:string;revision:number};
type RuntimeContext={port?:AppleStoreRuntime;delivery?:Delivery;reconnect:()=>void};
const Context=createContext<RuntimeContext>({reconnect:()=>{}});
export const useApplePurchaseRuntime=()=>useContext(Context);
export function ApplePurchaseProvider({children}:{children:ReactNode}){
 const auth=useAuthSession();
 const accountId=auth.loading||auth.recovering||auth.session?.user.is_anonymous?undefined:auth.session?.user.id;
 const viewer=useRef(accountId);viewer.current=accountId;
 const [port,setPort]=useState<AppleStoreRuntime>();
 const [delivery,setDelivery]=useState<Delivery>();
 const [connectionRevision,setConnectionRevision]=useState(0);
 const liveGeneration=useRef(0);
 const reconnect=useCallback(()=>{
  // Retire synchronously, including callers holding the old port before effect cleanup.
  liveGeneration.current++;
  setPort(undefined);setDelivery(undefined);setConnectionRevision(value=>value+1);
 },[]);
 const sequence=useRef(0);
 // Serialize asynchronous connection cleanup before starting another account.
 const tail=useRef<Promise<void>>(Promise.resolve());
 useEffect(()=>{
  setPort(undefined);setDelivery(undefined);
  if(!accountId||!appleNativeRuntimeEnabled())return;
  const ownerId=accountId,generation=liveGeneration.current;
  let alive=true,stop:undefined|(()=>Promise<void>),invalidate:undefined|(()=>void),foreground:undefined|{remove:()=>void};
  let refreshing=false,operation=false;
  const current=()=>alive&&viewer.current===ownerId&&liveGeneration.current===generation;
  const delivered=()=>{if(current())setDelivery({accountId:ownerId,revision:++sequence.current})};
  const server=createAppleBillingServerPort();
  const boot=tail.current.catch(()=>{}).then(async()=>{
   if(!current())return;
   const owner=await server.owner();
   if(!current()||owner?.accountId!==ownerId)return;
   // Bind this native listener generation to the original verified session.
   const boundServer={...server,owner:async()=>{
    const now=await server.owner();
    return current()&&now?.accountId===ownerId&&now.sessionId===owner.sessionId?now:null;
   }};
   const runtime=await startNativeApplePurchaseRuntime(boundServer,result=>{
    if(result==='delivered'||result==='not_entitled')delivered();
   });
   stop=runtime.stop;invalidate=runtime.invalidate;
   if(!current()){await stop();return;}
   const assertCurrent=async()=>{
    if(!current()||!await boundServer.owner()||!current())throw Error('ACCOUNT_CHANGED');
   };
   const run=async<T,>(fn:()=>Promise<T>):Promise<T>=>{
    if(operation)throw Error('APPLE_BILLING_BUSY');operation=true;
    try{await assertCurrent();const result=await fn();await assertCurrent();return result;}
    finally{operation=false;}
   };
   const refresh=async()=>{
    if(!current()||refreshing||operation)return;
    refreshing=true;setPort(undefined);
    try{
     // A refreshed access token can belong to a different Auth session for
     // the same account UUID. Never reuse its old StoreKit listener or port.
     const latest=await server.owner();
     if(current()&&latest?.accountId===ownerId&&latest.sessionId!==owner.sessionId){reconnect();return;}
     await assertCurrent();
     const context=await server.prepare(owner);
     const prices=await runtime.prices();
     await assertCurrent();
     // Passive recovery never invokes StoreKit sync (which may prompt).
     // An incomplete recovery does not erase benefits or silently finish.
     if(context.restoreAvailable){
      const recovery=await run(()=>runtime.bridge.restore(false));
      if(recovery.results.some(x=>x==='delivered'||x==='not_entitled'))delivered();
     }
     await assertCurrent();
     setPort({
      accountId:ownerId,checkoutAvailable:context.checkoutAvailable,restoreAvailable:context.restoreAvailable,
      supporterAvailable:context.supporterAvailable===true,prices,
      buy:async sku=>{if(refreshing)throw Error('APPLE_BILLING_BUSY');await run(()=>runtime.bridge.buy(sku));},
      restore:async()=>{if(refreshing)throw Error('APPLE_BILLING_BUSY');
       const result=await run(()=>runtime.bridge.restore(true));
       if(result.results.some(x=>x==='delivered'||x==='not_entitled'))delivered();
       return result;},
     });
    }catch{if(current())setPort(undefined)}
    finally{refreshing=false}
   };
   foreground=AppState.addEventListener('change',next=>{if(next==='active')void refresh()});
   await refresh();
  }).catch(()=>{if(current())setPort(undefined)});
  tail.current=boot;
  return()=>{
   alive=false;invalidate?.();foreground?.remove();
   tail.current=boot.catch(()=>{}).then(async()=>{foreground?.remove();await stop?.()}).catch(()=>{});
  };
 },[accountId,connectionRevision,reconnect]);
 return <Context.Provider value={{port:port?.accountId===accountId?port:undefined,delivery:delivery?.accountId===accountId?delivery:undefined,reconnect}}>{children}</Context.Provider>;
}
