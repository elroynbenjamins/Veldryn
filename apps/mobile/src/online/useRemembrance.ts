import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import {useAuthSession} from './AuthSessionProvider';
import {supabase} from './supabase';
import {versionedFetch as fetch} from './versioned-fetch';
import {REMEMBRANCE_2026 as season,remembrancePhase,REMEMBRANCE_VOUCHERS} from '../content/remembrance-policy';
import {remembranceOffer} from '../content/remembrance-catalog';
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
 const entryRef=useRef<{scope:string;view:Payload|null}|null>(null);
 const sequence=useRef(0),visit=useRef(0);
 const flight=useRef<{scope:string;promise:Promise<void>}|null>(null);
 const [entry,setEntry]=useState<{scope:string;view:Payload|null}|null>(null);
 const [failedScope,setFailedScope]=useState<string|null>(null);
 const read=useCallback(async()=>{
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
       v.phase!==remembrancePhase(season,v.serverNowMs)||!Array.isArray(v.offers)||!v.remaining||!v.chronicle)throw Error('remembrance_invalid_view');
     if(Object.entries(REMEMBRANCE_VOUCHERS).some(([kind,max])=>{const n=v.remaining[kind as keyof typeof REMEMBRANCE_VOUCHERS];return !Number.isSafeInteger(n)||n<0||n>max;}))throw Error('remembrance_invalid_balance');
     const seen=new Set<string>();
     for(const offer of v.offers){
      if(!offer||typeof offer.rewardId!=='string'||!remembranceOffer(season.year,offer.rewardId)||seen.has(offer.rewardId)||!['available','owned','spent','closed','ineligible'].includes(offer.status))throw Error('remembrance_invalid_offer');
      seen.add(offer.rewardId);
     }
     if(v.chronicle.status==='ready'&&v.serverNowMs<season.revealAtMs)throw Error('chronicle_early_reveal');
     if(v.chronicle.status==='ready'&&(v.chronicle.year!==season.year||v.chronicle.cutoffAtMs!==season.revealAtMs||!Array.isArray(v.chronicle.metrics)))throw Error('chronicle_invalid_view');
     if(v.chronicle.status==='sealed'&&(v.chronicle.revealsAtMs!==season.revealAtMs||v.chronicle.serverNowMs!==v.serverNowMs||v.serverNowMs>=season.revealAtMs))throw Error('chronicle_invalid_view');
     if(v.chronicle.status==='pending'&&(v.chronicle.revealsAtMs!==season.revealAtMs||v.serverNowMs<season.revealAtMs))throw Error('chronicle_invalid_view');
    }else{
     const v=view as Extract<ChronicleView,{status:'ready'}>;
     if(v.status!=='ready'||v.year!==2026||v.cutoffAtMs!==season.revealAtMs||!Array.isArray(v.metrics))throw Error('chronicle_invalid_view');
    }
   }
   if(!current())throw Error('account_changed');
   entryRef.current={scope,view};setEntry(entryRef.current);setFailedScope(null);
  }catch(e){if(current()){setFailedScope(scope);}throw e;}finally{clearTimeout(timeout);}
 },[scope,accountId,mode]);
 const refresh=useCallback(async(fresh=true):Promise<void>=>{
  if(!scope||active.current!==scope)throw Error('remembrance_unavailable');
  const requestedVisit=visit.current;
  if(!fresh&&flight.current?.scope===scope)return flight.current.promise;
  // A post-write refresh may not reuse a read that began before the action.
  while(flight.current?.scope===scope){await flight.current.promise.catch(()=>{});if(active.current!==scope||visit.current!==requestedVisit)throw Error('account_changed');}
  const promise=read().finally(()=>{if(flight.current?.promise===promise)flight.current=null;});
  flight.current={scope,promise};return promise;
 },[scope,read]);
 useEffect(()=>{
  entryRef.current=null;setEntry(null);setFailedScope(null);
  if(!scope)return;
  if(AppState.currentState==='active'||AppState.currentState===null)void refresh(false).catch(()=>{});
  // Retry a failed initial read or a not-yet-released event without requiring
  // navigation away or waiting for the ordinary gameplay snapshot to change.
  // Once the festival view is visible its screen owns refresh.
  const tick=()=>{if(AppState.currentState==='active'&&active.current===scope&&!entryRef.current?.view)void refresh(false).catch(()=>{});};
  let timer:ReturnType<typeof setInterval>|undefined;
  const stop=()=>{if(timer!==undefined){clearInterval(timer);timer=undefined;}};
  const start=()=>{if(timer===undefined)timer=setInterval(tick,60000);};
  if(AppState.currentState==='active'||AppState.currentState===null)start();
  const sub=AppState.addEventListener('change',status=>{if(status==='active'){tick();start();}else stop();});
  return()=>{sequence.current++;visit.current++;if(flight.current?.scope===scope)flight.current=null;stop();sub.remove();};
 },[scope,refresh]);
 return {view:entry&&entry.scope===scope?entry.view:null,stale:!!scope&&failedScope===scope,refresh:scope?refresh:undefined};
}
