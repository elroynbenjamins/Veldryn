import {useEffect,useMemo,useState} from 'react';
import {scoutingClient,scoutingOnlineConfigured} from './scouting-client';
/** Both staging and production require an authenticated server confirmation.
 * Bind the result to this view's scope, not a reusable account/character key. */
export function useScoutingProductionReady(input:{enabled:boolean;accountId?:string;characterId?:string;refreshKey:string}){
 const {enabled,accountId,characterId,refreshKey}=input;
 const key=enabled&&scoutingOnlineConfigured&&accountId&&characterId?accountId+':'+characterId:'';
 const owner=useMemo(()=>({key}),[key]);
 const [confirmed,setConfirmed]=useState<{owner:object;available:boolean}>();
 useEffect(()=>{
  let active=true;
  if(!key||!accountId){setConfirmed(undefined);return;}
  void scoutingClient.status(accountId).then(r=>{if(active)setConfirmed({owner,available:r.available===true});},()=>{if(active)setConfirmed({owner,available:false});});
  return ()=>{active=false;};
 },[owner,key,accountId,refreshKey]);
 return !!key&&confirmed?.owner===owner&&confirmed.available===true;
}
