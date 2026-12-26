import {useEffect,useState} from 'react';
import {AppState} from 'react-native';
import {nextEventUtcDay} from '../core/event-daily-limits';
import type {GameState} from '../core/types';
/** Update a visible contextual limit at midnight, event start/end or resumed foreground; no polling. */
export function useEventLimitClock(runtime:GameState['account']['liveEvent']){
 const [,setClock]=useState(()=>Date.now());
 useEffect(()=>{
  if(!runtime?.enabled)return;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const tick=()=>{if(timer!==undefined)clearTimeout(timer);const now=Date.now();setClock(now);
   if(AppState.currentState!=='active'&&AppState.currentState!==null)return;
   if(now>=runtime.endsAtMs)return;
   const next=now<runtime.startsAtMs?runtime.startsAtMs:Math.min(runtime.endsAtMs,nextEventUtcDay(now));
   timer=setTimeout(tick,Math.min(2_147_483_647,Math.max(1,next-now+25)));
  };
  tick();const sub=AppState.addEventListener('change',tick);
  return()=>{if(timer!==undefined)clearTimeout(timer);sub.remove();};
 },[runtime?.enabled,runtime?.eventId,runtime?.startsAtMs,runtime?.endsAtMs]);
 // State updates while foreground is active should not render an old day.
 return Date.now();
}
