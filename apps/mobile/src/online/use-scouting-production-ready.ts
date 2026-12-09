import {useEffect,useState} from 'react';
import {scoutingClient,scoutingProductionConfigured} from './scouting-client';
/** A release-build opt-in alone is insufficient: use the authenticated server
 * gate and discard readiness on account/character changes. */
export function useScoutingProductionReady(input:{enabled:boolean;accountId?:string;characterId?:string;refreshKey:string}){
 const {enabled,accountId,characterId,refreshKey}=input;
 const key=enabled&&scoutingProductionConfigured&&accountId&&characterId?accountId+':'+characterId:'';
 const [confirmed,setConfirmed]=useState<string>('');
 useEffect(()=>{
  let active=true;
  if(!key||!accountId){setConfirmed('');return;}
  void scoutingClient.status(accountId).then(r=>{if(active)setConfirmed(r.available===true?key:'');},()=>{if(active)setConfirmed('');});
  return ()=>{active=false;};
 },[key,accountId,refreshKey]);
 return !!key&&confirmed===key;
}
