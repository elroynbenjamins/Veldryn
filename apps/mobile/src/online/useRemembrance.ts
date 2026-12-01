import {useCallback,useEffect,useRef,useState} from 'react';
import {useAuthSession} from './AuthSessionProvider';
import {supabase} from './supabase';
import {versionedFetch as fetch} from './versioned-fetch';
import {REMEMBRANCE_2026 as season} from '../content/remembrance-policy';
import type {RemembranceFestivalView,ChronicleView} from '../content/remembrance-view';
declare const process:{env:Record<string,string|undefined>};
export const remembranceEnabled=process.env.EXPO_PUBLIC_REMEMBRANCE_2026==='true';
const url=process.env.EXPO_PUBLIC_SUPABASE_URL,key=process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
type Mode='remembrance'|'remembrance-archive';
type Payload=RemembranceFestivalView|Extract<ChronicleView,{status:'ready'}>;
/** Private, screen-scoped read. Nothing written to disk or gameplay cache. */
export function useRemembrance(mode:Mode,visible:boolean){
 const {session}=useAuthSession(),accountId=session?.user.id;
 const scope=remembranceEnabled&&visible&&accountId?accountId+':'+mode:null;
 const active=useRef(scope);active.current=scope;
 const sequence=useRef(0);
 const [entry,setEntry]=useState<{scope:string;view:Payload|null}|null>(null);
 const refresh=useCallback(async()=>{
  if(!scope||!accountId||!supabase||!url||!key)throw Error('remembrance_unavailable');
  const requestId=++sequence.current;
  const current=()=>active.current===scope&&sequence.current===requestId;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),25000);
  try{
   const {data:{session:verified},error}=await supabase.auth.getSession();
   if(error||verified?.user.id!==accountId||!current())throw Error('account_changed');
   const response=await fetch(url+'/functions/v1/gameplay?view='+mode,{method:'GET',signal:controller.signal,headers:{Authorization:'Bearer '+verified.access_token,apikey:key,'Cache-Control':'no-store'}});
   const payload=await response.json();
   if(!response.ok||payload?.accountId!==accountId||!current())throw Error('remembrance_read_failed');
   const view=payload.view as Payload|null;
   if(view!==null){
    if(mode==='remembrance'){
     const v=view as RemembranceFestivalView;
     if(v.accountId!==accountId||v.year!==2026||!Number.isSafeInteger(v.serverNowMs)||v.serverNowMs<season.startsAtMs||v.serverNowMs>=season.claimsEndAtMs||v.claimsEndAtMs!==season.claimsEndAtMs||
       !['festival','claiming'].includes(v.phase)||!Array.isArray(v.offers)||!v.remaining||!v.chronicle)throw Error('remembrance_invalid_view');
     if(v.chronicle.status==='ready'&&v.serverNowMs<season.revealAtMs)throw Error('chronicle_early_reveal');
    }else{
     const v=view as Extract<ChronicleView,{status:'ready'}>;
     if(v.status!=='ready'||v.year!==2026||v.cutoffAtMs!==season.revealAtMs||!Array.isArray(v.metrics))throw Error('chronicle_invalid_view');
    }
   }
   if(!current())throw Error('account_changed');
   setEntry({scope,view});
  }catch(e){if(current())setEntry(null);throw e;}finally{clearTimeout(timeout);}
 },[scope,accountId,mode]);
 useEffect(()=>{
  setEntry(null);
  if(scope)void refresh().catch(()=>{});
  return()=>{sequence.current++;};
 },[scope,refresh]);
 return {view:entry&&entry.scope===scope?entry.view:null,refresh:scope?refresh:undefined};
}
