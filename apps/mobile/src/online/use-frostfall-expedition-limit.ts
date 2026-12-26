import {useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import type {GameState} from '../core/types';
import {frostfallExpeditionLimitFromEntry,eventLimitBudgetSameDay,type FrostfallDailyLimitView,type ExpeditionLimitStatus} from '../core/event-daily-limits';
import {coopEntryMutationRevision} from '../core/coop-dungeon-browse-cache';
import {coopOnlineConfigured} from './coop-client';
import {realCoopEntrySource} from './coop-entry-source';

/** One account+character-scoped entry read per event visit, resume, date change or explicit retry.
 * Shared existing entry cache; no interval or global polling and no reads during preview/claim phases. */
export function useFrostfallExpeditionLimit(state:GameState,view:FrostfallDailyLimitView|null,canOpen:boolean){
 const accountId=state.account.longTermAccountScopeId,characterId=state.character?.id,characterLevel=state.character?.level;
 const key=view?.expeditionEnabled&&accountId&&characterId&&canOpen&&coopOnlineConfigured?JSON.stringify([accountId,characterId,view.eventId,view.day]):null;
 const [foreground,setForeground]=useState(AppState.currentState==='active'||AppState.currentState===null);
 const [refresh,setRefresh]=useState(0);
 const [result,setResult]=useState<{key:string;revision:number;status:ExpeditionLimitStatus}>();
 const revision=coopEntryMutationRevision(),first=useRef(true);
 useEffect(()=>{const sub=AppState.addEventListener('change',status=>setForeground(status==='active'));return()=>sub.remove();},[]);
 useEffect(()=>{
  if(!key||!foreground||!accountId||!characterId||!view)return;
  let alive=true;
  const force=!first.current||refresh>0;
  first.current=false;
  setResult({key,revision,status:{kind:'loading'}});
  const read=async()=>{
   try{
    const options={characterId,characterLevel,expectedAccountId:accountId};
    let entry=await realCoopEntrySource.load({...options,force});
    // A cached result or request spanning midnight must not masquerade as today's allowance.
    if(!force&&!eventLimitBudgetSameDay(entry.serverNow,view.day))entry=await realCoopEntrySource.load({...options,force:true});
    if(alive&&revision===coopEntryMutationRevision())setResult({key,revision,status:frostfallExpeditionLimitFromEntry(entry,view.eventId,view.day)});
   }catch{if(alive)setResult({key,revision,status:{kind:'unavailable'}});}
  };
  void read();return()=>{alive=false;};
 // Only scope/date, foreground, mutation revision and explicit refresh trigger a read.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key,foreground,revision,refresh]);
 const status:ExpeditionLimitStatus=!key?{kind:'unavailable'}:!foreground||result?.key!==key||result.revision!==revision?{kind:'loading'}:result.status;
 return {status,canRefresh:!!key&&foreground,refresh:()=>setRefresh(value=>value+1)};
}
