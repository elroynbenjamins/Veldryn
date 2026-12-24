import {useEffect,useMemo,useRef,useState} from 'react';
import {ScoutingRequestError,scoutingClient,scoutingOnlineConfigured} from './scouting-client';
import {runWhileForeground} from './foreground-tasks';
import {scoutingStatusAfterFailure,scoutingStatusDue,type ScoutingStatusRecord} from '../core/scouting-status-policy';
/** Both staging and production require an authenticated server confirmation.
 * Bind the result to this view's scope, not a reusable account/character key. */
export function useScoutingProductionReady(input:{enabled:boolean;accountId?:string;characterId?:string;refreshKey:string}){
 const {enabled,accountId,characterId,refreshKey}=input;
 const key=enabled&&scoutingOnlineConfigured&&accountId&&characterId?accountId+':'+characterId:'';
 // The record and the running request live on the scope object, so a new account
 // or character always starts unconfirmed.
 const owner=useMemo<{key:string;record?:ScoutingStatusRecord;pending?:boolean}>(()=>({key}),[key]);
 const currentOwner=useRef(owner);currentOwner.current=owner;
 const [confirmed,setConfirmed]=useState<{owner:object;available:boolean}>();
 useEffect(()=>{
  if(!key||!accountId){setConfirmed(undefined);return;}
  // Tab changes and resumes re-check only when the last answer is old.
  return runWhileForeground(()=>{
   if(owner.pending||!scoutingStatusDue(owner.record,Date.now()))return;
   owner.pending=true;
   const settle=(record:ScoutingStatusRecord)=>{
    owner.pending=false;owner.record=record;
    // A late answer for an earlier account or character is dropped.
    if(currentOwner.current===owner)setConfirmed({owner,available:record.available});
   };
   void scoutingClient.status(accountId).then(
    r=>settle({available:r.available===true,checkedAtMs:Date.now()}),
    error=>settle(scoutingStatusAfterFailure(owner.record,error instanceof ScoutingRequestError?error.status:undefined,Date.now()))
   );
  });
 },[owner,key,accountId,refreshKey]);
 return !!key&&confirmed?.owner===owner&&confirmed.available===true;
}
