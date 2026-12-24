/** Unmounted review adapter. Consumers must supply the authenticated account and
 * the quest host bound to that same character. No network request by default. */
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import type {ScoutingSnapshotProjection} from '../../../../backend/src/server/exploration/scouting-types';
import {scoutingClient,scoutingOnlineConfigured} from '../online/scouting-client';
import {createScoutRecoveryLoader,projectLoadedScoutRecovery,type ScoutRecoveryLoad,type ScopedQuestHost} from '../core/scouting-story-recovery-loader-review';
export function useScoutingStoryRecoveryReview(input:{enabled:boolean;accountId:string;characterId:string;quest?:ScopedQuestHost;nowMs:number;onGameplayRevisionChanged?:()=>void}){
 const {accountId,characterId,quest,nowMs}=input;
 const enabled=input.enabled&&scoutingOnlineConfigured&&!!accountId&&!!characterId;
 const scope=useMemo(()=>({accountId,characterId}),[accountId,characterId]);
 // A new loader instance for each scope prevents A -> B -> A responses from
 // being accepted by a later view of A. No previous snapshot is rendered.
 const [entry,setEntry]=useState<{owner:object;load:ScoutRecoveryLoad;displaySnapshot?:ScoutingSnapshotProjection}>();
 const owner=useMemo(()=>({scope,enabled}),[scope,enabled]);
 const revisionChanged=useRef(input.onGameplayRevisionChanged);revisionChanged.current=input.onGameplayRevisionChanged;
 const loader=useMemo(()=>createScoutRecoveryLoader(characterId=>scoutingClient.snapshot(characterId,owner.scope.accountId),load=>setEntry(previous=>({owner,load,displaySnapshot:load.status==='ready'?load.snapshot:load.status==='loading'&&previous?.owner===owner?previous.displaySnapshot:undefined})),()=>revisionChanged.current?.()),[owner]);
 const load:ScoutRecoveryLoad=enabled&&entry?.owner===owner?entry.load:{status:'idle',scope};
 const recovery=projectLoadedScoutRecovery(scope,quest,load,nowMs);
 const refreshing=useRef<object|null>(null);
 const activeOwner=useRef<object|null>(null);
 const refresh=useCallback(()=>{
  if(!enabled||activeOwner.current!==owner||refreshing.current===owner)return;
  refreshing.current=owner;
  void loader.refresh(scope).finally(()=>{if(refreshing.current===owner)refreshing.current=null;});
 },[enabled,loader,owner,scope]);
 useEffect(()=>{
  activeOwner.current=owner;refresh();
  return ()=>{if(activeOwner.current===owner)activeOwner.current=null;if(refreshing.current===owner)refreshing.current=null;loader.invalidate();};
 },[owner,refresh,loader]);
 const acceptSnapshot=useCallback((snapshot:ScoutingSnapshotProjection)=>enabled&&activeOwner.current===owner&&loader.accept(scope,snapshot),[enabled,loader,scope,owner]);
 return {loadStatus:load.status,snapshot:load.status==='ready'?load.snapshot:undefined,displaySnapshot:enabled&&entry?.owner===owner?entry.displaySnapshot:undefined,recovery,canRefresh:enabled&&load.status!=='loading',refresh,acceptSnapshot};
}
