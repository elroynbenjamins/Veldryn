import {useEffect,useMemo,useState} from 'react';
import {scoutingClient,scoutingOnlineConfigured} from './scouting-client';
import {runWhileForeground} from './foreground-tasks';
/** Both staging and production require an authenticated server confirmation.
 * Bind the result to this view's scope, not a reusable account/character key. */
export function useScoutingProductionReady(input:{enabled:boolean;accountId?:string;characterId?:string;refreshKey:string}){
 const {enabled,accountId,characterId,refreshKey}=input;
 const key=enabled&&scoutingOnlineConfigured&&accountId&&characterId?accountId+':'+characterId:'';
 const owner=useMemo(()=>({key}),[key]);
 const [confirmed,setConfirmed]=useState<{owner:object;available:boolean}>();
 useEffect(()=>{
  if(!key||!accountId){setConfirmed(undefined);return;}
  // Existing foreground scheduler refreshes on resume and ignores responses
  // from a previous foreground visit. No background polling.
  let serial=0;
  return runWhileForeground(isCurrent=>{
   const request=++serial;
   void scoutingClient.status(accountId).then(
    r=>{if(isCurrent()&&request===serial)setConfirmed({owner,available:r.available===true});},
    ()=>{if(isCurrent()&&request===serial)setConfirmed({owner,available:false});}
   );
  });
 },[owner,key,accountId,refreshKey]);
 return !!key&&confirmed?.owner===owner&&confirmed.available===true;
}
