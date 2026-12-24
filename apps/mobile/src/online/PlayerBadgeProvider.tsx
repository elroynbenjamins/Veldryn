import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {AppState} from 'react-native';
import {useAuthSession} from './AuthSessionProvider';
import {loadPlayerBadgePreferences,updatePlayerBadgePreferences,updateProfileBadges,updatePlayerEquippedBadge,type PlayerBadgePreferences} from './player-badges';
import {guildIdentities,type SocialProfileIcon} from './social';
import {invalidatePlayerIdentity,peekPlayerIdentity,playerIdentityDetailsNeedRefresh,playerIdentityNeedsRefresh,subscribePlayerIdentityChanges} from './player-identity-cache';
import {subscribePlayerBadgeRefresh} from './badge-refresh-signal';
import type {EquippablePlayerBadgeId,PlayerBadgeIdentity} from '../core/player-badges';

/** Purchases, codes and an opened profile ask for a read themselves, see badge-refresh-signal. */
const BADGE_POLL_MS=5*60_000;
export type BadgeState=PlayerBadgePreferences&{accountId:string;loading:boolean;busy:boolean;error:string;setVisible:(visible:boolean)=>Promise<void>;setProfileBadges:(ids:readonly EquippablePlayerBadgeId[])=>Promise<void>;setEquipped:(id:EquippablePlayerBadgeId|null)=>Promise<void>;refresh:()=>Promise<void>};
type BadgeContext=BadgeState&{remote:Map<string,PlayerBadgeIdentity|undefined>;icons:Map<string,SocialProfileIcon>;watch:(id:string)=>()=>void};
const empty={accountId:'',showSupporter:true,supporterAvailable:false,vipAvailable:false,vipPlusAvailable:false,supporterTierMonths:0 as const,supporterTotalDays:0,equippedBadgeId:null,identity:undefined,loading:false,busy:false,error:''};
const Context=createContext<BadgeContext>({...empty,setVisible:async()=>{},setProfileBadges:async()=>{},setEquipped:async()=>{},refresh:async()=>{},remote:new Map(),icons:new Map(),watch:()=>()=>{}});
export function PlayerBadgeProvider({children}:{children:ReactNode}){
 const accountId=useAuthSession().session?.user.id??'';
 const [state,setState]=useState<Omit<BadgeState,'setVisible'|'setProfileBadges'|'setEquipped'|'refresh'>>(empty),generation=useRef(0),saving=useRef(0);
 const activeAccount=useRef(accountId);activeAccount.current=accountId;
 const selfRead=useRef<{accountId:string;version:number;promise:Promise<void>}|null>(null);
 const lastRead=useRef<{accountId:string;at:number}|null>(null);
 const watched=useRef(new Map<string,number>()),[watchVersion,setWatchVersion]=useState(0);
 const [remote,setRemote]=useState<{accountId:string;identities:Map<string,PlayerBadgeIdentity|undefined>;icons:Map<string,SocialProfileIcon>}>({accountId:'',identities:new Map(),icons:new Map()});
 // Several visible chat rows may watch the same sender. Only changes to the
 // unique ID set should restart the remote identity read/batch lifecycle.
 const watch=useCallback((id:string)=>{
  const count=watched.current.get(id)??0;
  watched.current.set(id,count+1);
  if(!count)setWatchVersion(value=>value+1);
  let released=false;
  return()=>{
   if(released)return;released=true;
   const remaining=(watched.current.get(id)??1)-1;
   if(remaining>0)watched.current.set(id,remaining);
   else{watched.current.delete(id);setWatchVersion(value=>value+1);}
  };
 },[]);
 useEffect(()=>{
  let alive=true,request=0;
  const showCached=(changedId:string)=>{
   const row=peekPlayerIdentity(changedId);
   if(!row)return;
   setRemote(previous=>{
    if(previous.accountId!==accountId)return previous;
    const identities=new Map(previous.identities),icons=new Map(previous.icons);
    identities.set(changedId,row.player_badges);icons.set(changedId,row);
    return {...previous,identities,icons};
   });
  };
  const load=async()=>{
   const version=++request,ids=[...watched.current.keys()];
   if(!accountId||!ids.length){
    if(alive&&version===request)setRemote(previous=>previous.accountId===accountId&&!previous.icons.size?previous:{accountId,identities:new Map(),icons:new Map()});
    return;
   }
   try{
    const rows=await guildIdentities(ids);
    if(alive&&version===request)setRemote({
     accountId,identities:new Map([...rows].map(([id,row])=>[id,row.player_badges])),icons:rows,
    });
   }catch{/* Preserve the last good public icons while offline. */}
  };
  const unsubscribe=subscribePlayerIdentityChanges(id=>{
   if(!watched.current.has(id))return;
   showCached(id);
   // An explicit invalidation fetches the fresh row; an optimistic icon
   // update is already fresh and is served from the shared cache.
   if(playerIdentityNeedsRefresh(id)||playerIdentityDetailsNeedRefresh(id))void load();
  });
  const batch=setTimeout(()=>void load(),50);
  // This timer checks the cache, not the server. Fetch only if rows expired.
  const timer=setInterval(()=>{if(AppState.currentState==='active'&&watched.current.size)void load();},5*60*1000);
  const foreground=AppState.addEventListener('change',next=>{
   if(next==='active'&&watched.current.size)void load();
   // Do not blank avatars on background/foreground transitions.
  });
  return()=>{alive=false;request++;clearTimeout(batch);clearInterval(timer);foreground.remove();unsubscribe();};
 },[accountId,watchVersion]);
 const refresh=useCallback((force=true)=>{
  if(activeAccount.current!==accountId||saving.current)return Promise.resolve();
  if(!accountId){setState(empty);return Promise.resolve();}
  const existing=selfRead.current;
  // A manual refresh may follow an external entitlement write. Never reuse a
  // read that could predate it; only automatic polls may join the current read.
  if(!force&&existing?.accountId===accountId&&existing.version===generation.current)return existing.promise;
  const version=++generation.current;
  const current=()=>version===generation.current&&activeAccount.current===accountId;
  const promise=(async()=>{
   try{
    const data=await loadPlayerBadgePreferences();
    if(current()){
     lastRead.current={accountId,at:Date.now()};
     const next={...data,accountId,loading:false,busy:false,error:''};
     // Badge payloads contain only small normalized preferences and ID arrays.
     setState(previous=>JSON.stringify(previous)===JSON.stringify(next)?previous:next);
    }
   }catch(e){if(current())setState({...empty,accountId,error:e instanceof Error?e.message:'Could not load badges.'});}
  })().finally(()=>{if(selfRead.current?.version===version)selfRead.current=null;});
  selfRead.current={accountId,version,promise};
  return promise;
 },[accountId]);
 useEffect(()=>{
  saving.current=0;selfRead.current=null;setState({...empty,accountId,loading:!!accountId});void refresh(false);
  const timer=setInterval(()=>{if(AppState.currentState==='active')void refresh(false);},BADGE_POLL_MS);
  const foreground=AppState.addEventListener('change',next=>{if(next==='active')void refresh(false);else{generation.current++;setState(value=>({...value,identity:undefined}));}});
  return()=>{generation.current++;selfRead.current=null;clearInterval(timer);foreground.remove();};
 },[accountId,refresh]);
 useEffect(()=>subscribePlayerBadgeRefresh((changedId,maxAgeMs)=>{
  if(changedId!==accountId)return;
  const age=lastRead.current?.accountId===accountId?Date.now()-lastRead.current.at:-1;
  if(!(age>=0&&age<maxAgeMs))void refresh();
 }),[accountId,refresh]);
 const setVisible=useCallback(async(visible:boolean)=>{
  if(!accountId||saving.current)return;
  const version=++generation.current;saving.current=version;setState(value=>({...value,busy:true,error:''}));
  try{const data=await updatePlayerBadgePreferences(visible);if(version===generation.current){setState({...data,accountId,loading:false,busy:false,error:''});invalidatePlayerIdentity(accountId);}}
  catch(e){if(version===generation.current)setState(value=>({...value,busy:false,error:e instanceof Error?e.message:'Could not save badge visibility.'}));}
  finally{if(saving.current===version)saving.current=0;}
 },[accountId]);
 const setEquipped=async(id:EquippablePlayerBadgeId|null)=>{
  if(!accountId||saving.current)return;
  const version=++generation.current;saving.current=version;setState(value=>({...value,busy:true,error:''}));
  try{const data=await updatePlayerEquippedBadge(id);if(version===generation.current){
   setState({...data,accountId,loading:false,busy:false,error:''});invalidatePlayerIdentity(accountId);
  }}
  catch(e){if(version===generation.current)setState(value=>({...value,busy:false,error:e instanceof Error?e.message:'Could not equip badge.'}));}
  finally{if(saving.current===version)saving.current=0;}
 };
 const setProfileBadges=async(ids:readonly EquippablePlayerBadgeId[])=>{
  if(!accountId||saving.current)return;
  const version=++generation.current;saving.current=version;setState(value=>({...value,busy:true,error:''}));
  try{const data=await updateProfileBadges(ids);if(version===generation.current){setState({...data,accountId,loading:false,busy:false,error:''});invalidatePlayerIdentity(accountId);}}
  catch(e){if(version===generation.current)setState(value=>({...value,busy:false,error:e instanceof Error?e.message:'Could not save profile badges.'}));}
  finally{if(saving.current===version)saving.current=0;}
 };
 return <Context.Provider value={{...(state.accountId===accountId?state:empty),setVisible,setProfileBadges,setEquipped,refresh,watch,remote:remote.accountId===accountId?remote.identities:new Map(),icons:remote.accountId===accountId?remote.icons:new Map()}}>{children}</Context.Provider>;
}
export const usePlayerBadges=()=>useContext(Context);
export function useIdentityBadges(accountId:string|undefined,initial:PlayerBadgeIdentity|undefined){
 const context=usePlayerBadges(),watch=context.watch;
 useEffect(()=>accountId?watch(accountId):undefined,[accountId,watch]);
 return accountId&&context.accountId===accountId?context.identity:accountId&&context.remote.has(accountId)?context.remote.get(accountId):initial;
}

export function useIdentityIcon(accountId:string|undefined){
 const context=usePlayerBadges(),watch=context.watch;
 useEffect(()=>accountId?watch(accountId):undefined,[accountId,watch]);
 return accountId?context.icons.get(accountId):undefined;
}

/** Dev and store-capture fixtures only: fixed profile icons for sample players, no network. */
export function PlayerBadgeReviewProvider({icons,children}:{icons:Map<string,SocialProfileIcon>;children:ReactNode}){
 return <Context.Provider value={{...empty,setVisible:async()=>{},setProfileBadges:async()=>{},setEquipped:async()=>{},refresh:async()=>{},remote:new Map(),icons,watch:()=>()=>{}}}>{children}</Context.Provider>;
}
