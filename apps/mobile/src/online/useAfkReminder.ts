import {useEffect,useMemo,useRef} from 'react';
import {AppState} from 'react-native';
import {offlineCapBreakdown} from '../core/game';
import {gameAlert} from '../core/game-alerts';
import {recentScreenText} from '../i18n/recent-screens';
import type {GameState} from '../core/types';
import {claimAfkReminder,pendingAfkReminder,registerAfkReminderCap} from './notification-preferences';
import {supabase} from './supabase';

/** Online, opt-in AFK inbox consumer. Never schedules a speculative local timer. */
export function useAfkReminder(
 accountId:string|undefined,state:GameState|null|undefined,onOpenCharacter:()=>void
):void {
 const openRef=useRef(onOpenCharacter);openRef.current=onOpenCharacter;
 const characterId=state?.character?.id;
 const scope=accountId&&characterId?accountId+':'+characterId:undefined;
 const scopeRef=useRef(scope);scopeRef.current=scope;
 const capHours=useMemo(()=>state?.character?offlineCapBreakdown(state).hours:undefined,[state]);
 const language=state?.settings.language??'en';
 const shownRef=useRef(new Set<string>());
 useEffect(()=>{
  if(!accountId||!characterId||!capHours||!supabase)return;
  let disposed=false,registered=false,busy=false;
  const current=()=>!disposed&&scopeRef.current===scope;
  const ensureRegistered=async()=>{
   if(registered)return;
   await registerAfkReminderCap(accountId,characterId,capHours);
   registered=true;
  };
  const check=async()=>{
   if(!current()||busy||AppState.currentState!=='active')return;
   busy=true;
   try{
    await ensureRegistered();
    if(!current())return;
    const reminder=await pendingAfkReminder(accountId);
    if(!current()||!reminder||reminder.characterId!==characterId||AppState.currentState!=='active')return;
    const key=accountId+':'+reminder.characterId+':'+reminder.lastClaimAtMs;
    if(shownRef.current.has(key))return;
    // Only the winning device may present. A lost response fails closed.
    const claimed=await claimAfkReminder(accountId,reminder);
    if(!claimed)return;
    if(!current()||AppState.currentState!=='active')return;
    shownRef.current.add(key);
    if(shownRef.current.size>256)shownRef.current.delete(shownRef.current.values().next().value!);
    const text=reminder.isFull
     ?recentScreenText(language,'{name} has filled a {hours}-hour AFK reserve. Return to collect the rewards.',{name:reminder.characterName,hours:reminder.capHours})
     :recentScreenText(language,"{name}'s AFK reserve will be full in about {minutes} minutes.",{name:reminder.characterName,minutes:reminder.minutesLeft});
    gameAlert.alert(recentScreenText(language,'AFK rewards ready'),text,[
     {text:recentScreenText(language,'Later'),style:'cancel'},
     {text:recentScreenText(language,'Open Character'),onPress:()=>{if(current())openRef.current();}},
    ],{cancelable:true});
   }catch{
    // A notification is advisory; never block a save, foreground resume, or login.
   }finally{busy=false;}
  };
  void check();
  const timer=setInterval(()=>void check(),5*60*1000);
  const subscription=AppState.addEventListener('change',next=>{
   if(next==='active')void check();
  });
  return()=>{disposed=true;clearInterval(timer);subscription.remove();};
 },[accountId,characterId,capHours,language,scope]);
}
