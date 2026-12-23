import {useCallback,useEffect,useState} from 'react';
import {AppState} from 'react-native';
import {useAuthSession} from './AuthSessionProvider';
import {partyEventsApi} from './party-events';
import {partyEventNeedsAttention,type PartyEventStatus} from '../core/party-events-live';

/** How often the event is checked while the app is open: every five minutes once Party Events
 * are open on the server, every thirty while they are closed. Coming back to the app checks
 * again, but not more than once a minute. */
const OPEN_MS=5*60_000,CLOSED_MS=30*60_000,RESUME_MS=60_000;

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
   let open=false;
   // A backgrounded app does not ask; it asks when the player comes back.
   if(active()){
    checkedAt=Date.now();
    try{const next=await partyEventsApi.status();if(cancelled)return;open=next.released;setStatus(next);}
    catch{/* A failed check keeps the last answer. */}
   }
   running=false;
   if(!cancelled)timer=setTimeout(()=>void check(),open?OPEN_MS:CLOSED_MS);
  };
  void check();
  const resume=AppState.addEventListener('change',state=>{if(state==='active'&&Date.now()-checkedAt>=RESUME_MS)void check();});
  return()=>{cancelled=true;if(timer)clearTimeout(timer);resume.remove();};
 },[enabled,accountId]);
 return {attention:partyEventNeedsAttention(status),status,report};
}
