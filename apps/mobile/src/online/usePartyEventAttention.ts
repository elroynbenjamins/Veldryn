import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import {useAuthSession} from './AuthSessionProvider';
import {partyEventsApi} from './party-events';
import {partyEventNeedsAttention,partyEventNextChangeInMs,type PartyEventStatus} from '../core/party-events-live';

/** Only for a server that does not send the flag with the social answer. The event changes by the
 * clock (a fork closes, the week ends, the next event starts), so the app asks at the next such
 * moment: a random 15 seconds to 5 minutes after it, so every player does not ask in the same
 * second. With no known moment, and as an upper bound, it asks once an hour. Coming back to the
 * app asks again, at most every 10 minutes. */
const IDLE_MS=60*60_000,RESUME_MS=10*60_000,SPREAD_MIN_MS=15_000,SPREAD_MAX_MS=5*60_000;
/** How long the Party screen's own answer outranks the social answer, which is a poll behind. */
const REPORT_MS=2*60_000;
const nextCheckMs=(status:PartyEventStatus|null)=>{
 const change=status?.released?partyEventNextChangeInMs(status):null;
 return change===null?IDLE_MS:Math.min(IDLE_MS,change+SPREAD_MIN_MS+Math.floor(Math.random()*(SPREAD_MAX_MS-SPREAD_MIN_MS)));
};

/**
 * Whether the Party Event has something with a deadline waiting for this player (today's fork
 * without their vote, or an uncollected reward), for the dot on the way to the Party screen.
 *
 * `serverFlag` is the flag the social answer carries: with it this hook sends nothing. Only when
 * it is null (the server does not send it) does the hook ask for the event itself.
 * `report` lets the Party screen hand over the status it has just loaded, so the dot clears the
 * moment the player votes; `onReported` then refreshes the social answer. `status` is the last
 * one known, which the Party screen starts from; `released` is whether the social answer says
 * Party Events are open.
 */
export function usePartyEventAttention(enabled:boolean,serverFlag:boolean|null|undefined,onReported?:()=>void,released?:boolean,partyScope?:string){
 const {session}=useAuthSession(),accountId=session?.user.id;
 const scope=enabled&&accountId&&released===true&&partyScope?accountId+':'+partyScope:null;
 const currentScope=useRef(scope);currentScope.current=scope;
 const [stored,setStored]=useState<{scope:string;status:PartyEventStatus|null}|null>(null);
 const status=scope&&stored?.scope===scope?stored.status:null;
 const [reported,setReported]=useState<{attention:boolean;at:number;flag:boolean|null|undefined}|null>(null);
 const flag=useRef(serverFlag),refresh=useRef(onReported);
 flag.current=serverFlag;refresh.current=onReported;
 const report=useCallback((next:PartyEventStatus|null)=>{
  if(!scope||currentScope.current!==scope)return;
  setStored({scope,status:next});
  const attention=partyEventNeedsAttention(next);
  setReported(current=>current&&current.attention===attention&&current.flag===flag.current?current:{attention,at:Date.now(),flag:flag.current});
  // The Party screen knows better than the last poll: ask for a fresh social answer.
  if(typeof flag.current==='boolean'&&flag.current!==attention)refresh.current?.();
 },[scope]);
 useEffect(()=>{setStored(null);setReported(null);fetchedFor.current=null;},[scope]);
 // The Party screen's Overview card should be there on its first frame. So once the social answer
 // says Party Events are open, the event is fetched one time per session and account; while they
 // are closed nothing is fetched at all. The Party screen keeps it fresh from then on.
 const fetchedFor=useRef<string|null>(null);
 useEffect(()=>{
  if(!scope||typeof serverFlag!=='boolean'||fetchedFor.current===scope)return;
  fetchedFor.current=scope;
  let cancelled=false;
  void partyEventsApi.status().then(next=>{if(!cancelled&&currentScope.current===scope){setStored({scope,status:next});if(!next.released)fetchedFor.current=null;}}).catch(()=>{if(!cancelled&&currentScope.current===scope){setStored(null);fetchedFor.current=null;}});
  return()=>{cancelled=true;};
 },[scope,serverFlag]);
 const polling=!!scope&&serverFlag===null;
 useEffect(()=>{
  if(!polling||!scope)return;
  let cancelled=false,timer:ReturnType<typeof setTimeout>|undefined,checkedAt=0,running=false;
  const active=()=>AppState.currentState==='active'||AppState.currentState===null;
  const check=async()=>{
   if(running)return;
   running=true;if(timer)clearTimeout(timer);
   let latest:PartyEventStatus|null=null;
   // A backgrounded app does not ask; it asks when the player comes back.
   if(active()){
    checkedAt=Date.now();
    try{const next=await partyEventsApi.status();if(cancelled||currentScope.current!==scope)return;latest=next;setStored({scope,status:next});}
    catch{if(!cancelled&&currentScope.current===scope)setStored(null);}
   }
   running=false;
   if(!cancelled)timer=setTimeout(()=>void check(),nextCheckMs(latest));
  };
  void check();
  const resume=AppState.addEventListener('change',state=>{if(state==='active'&&Date.now()-checkedAt>=RESUME_MS)void check();});
  return()=>{cancelled=true;if(timer)clearTimeout(timer);resume.remove();};
 },[polling,scope]);
 // With the server's flag: it decides, except right after the Party screen reported something the
 // poll has not caught up with yet. Without it: the last status the app holds.
 const attention=status?.released===true&&(typeof serverFlag!=='boolean'?partyEventNeedsAttention(status)
  :reported&&reported.flag===serverFlag&&Date.now()-reported.at<REPORT_MS?reported.attention:serverFlag);
 return {attention,status,report};
}
