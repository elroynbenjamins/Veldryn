import {useEffect,useMemo,useRef,useState} from 'react';
import {starterHandoffPreferences} from '../storage/starter-handoff-preferences-review';
import type {StarterHandoffScope} from '../core/starter-companion-handoff-review';
/** Ignore late preference loads after character/account switches or unmounts. */
export function useStarterHandoffPreferenceReview(scope:StarterHandoffScope,enabled:boolean){
 const owner=useMemo(()=>({accountId:scope.accountId,characterId:scope.characterId,enabled}),[scope.accountId,scope.characterId,enabled]);
 const current=useRef<typeof owner|null>(null);
 const [loaded,setLoaded]=useState<{owner:typeof owner;acknowledged:boolean}>();
 useEffect(()=>{
  current.current=owner;
  let active=true;
  if(owner.enabled&&owner.accountId&&owner.characterId)void starterHandoffPreferences.load(owner.accountId).then(acknowledged=>{
   if(active&&current.current===owner)setLoaded({owner,acknowledged});
  });
  return ()=>{active=false;if(current.current===owner)current.current=null;};
 },[owner]);
 const ready=enabled&&loaded?.owner===owner;
 return {ready,acknowledged:ready&&loaded.acknowledged,
  acknowledge:()=>{
   if(!ready||current.current!==owner)return;
   setLoaded({owner,acknowledged:true});
   void starterHandoffPreferences.acknowledge(owner.accountId);
  }
 };
}
