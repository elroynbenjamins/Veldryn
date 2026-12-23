import {useCallback,useEffect,useState} from 'react';
import {AppState} from 'react-native';
import {useAuthSession} from './AuthSessionProvider';
import {partyEventsApi} from './party-events';
import {partyEventNeedsAttention,partyEventNextChangeInMs,type PartyEventStatus} from '../core/party-events-live';

/** The event changes by the clock (a fork closes, the week ends, the next event starts), so the
 * app asks at the next such moment rather than on a short timer: a random 15 seconds to 5 minutes
 * after it, so every player does not ask in the same second. With no known moment, and as an
 * upper bound, it asks once an hour. Coming back to the app asks again, at most every 10 minutes.
 * What other players do in between (a leader starting the event) shows at the next of these. */
const IDLE_MS=60*60_000,RESUME_MS=10*60_000,SPREAD_MIN_MS=15_000,SPREAD_MAX_MS=5*60_000;
const nextCheckMs=(status:PartyEventStatus|null)=>{
 const change=status?.released?partyEventNextChangeInMs(status):null;
 return change===null?IDLE_MS:Math.min(IDLE_MS,change+SPREAD_MIN_MS+Math.floor(Math.random()*(SPREAD_MAX_MS-SPREAD_MIN_MS)));
};

/**
 * Whether the Party Event has something with a deadline waiting for this player (today's fork
 * without their vote, or an uncollected reward), for the dot on the way to the Party screen.
 * `report` lets the Party screen hand over the status it has just loaded, so the dot clears the
 * moment the player votes instead of at the next check; `status` is the last one known, which
 * the Party screen starts from.
 */
export function usePartyEventAttention(enabled:boolean){
 const {session}=useAuthSession(),accountId=session?.user.id;
 const [status,setStatus]=useState<PartyEventStatus|null>(null);
 const report=useCallback((next:PartyEventStatus|null)=>setStatus(next),[]);
 useEffect(()=>{
  setStatus(null);
  if(!enabled||!accountId)return;
  let cancelled=false,timer:ReturnType<typeof setTimeout>|undefined,checkedAt=0,running=false;
  const active=()=>AppState.currentState==='active'||AppState.currentState===null;
  const check=async()=>{
   if(running)return;
   running=true;if(timer)clearTimeout(timer);
   let latest:PartyEventStatus|null=null;
   // A backgrounded app does not ask; it asks when the player comes back.
   if(active()){
    checkedAt=Date.now();
    try{const next=await partyEventsApi.status();if(cancelled)return;latest=next;setStatus(next);}
    catch{/* A failed check keeps the last answer. */}
   }
   running=false;
   if(!cancelled)timer=setTimeout(()=>void check(),nextCheckMs(latest));
  };
  void check();
  const resume=AppState.addEventListener('change',state=>{if(state==='active'&&Date.now()-checkedAt>=RESUME_MS)void check();});
  return()=>{cancelled=true;if(timer)clearTimeout(timer);resume.remove();};
 },[enabled,accountId]);
 return {attention:partyEventNeedsAttention(status),status,report};
}
