import {confirmUltraLuxeFullSetReadback,type FullSetPlan} from '../core/ultra-luxe-full-set-name';
import {ultraLuxeFullSetCommand,ultraLuxeUndoCommand,type LuxeUndoToken} from '../core/ultra-luxe-full-set-command';
import {invalidatePlayerIdentity} from './player-identity-cache';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {AppState} from 'react-native';
import {useAuthSession} from './AuthSessionProvider';
import {createOnlineGameRepository,serverGameplayEnabled} from './gameplay';
import {supabase} from './supabase';
import {fetchActiveEventRuntime} from './live-events';
import {requestPlayerBadgeRefresh} from './badge-refresh-signal';
import {eventScheduleRefreshNeededV2} from '../core/event-schedule-refresh-v2';
import type {GameCommand} from '../core/game-commands';
import {shouldObserveLiveStatTreeV2,type OnlineSnapshot,type OnlineCommandPrecondition} from '../core/online-game-repository';
import type {ConfirmedChoiceWriteV2} from '../core/choice-loadout-repository-v2';
import {saveAndRefreshPlayerNameStyle} from '../core/player-name-style-save';
import type {PlayerNameStylePreference} from '../core/player-name-style';
import {updateOnlinePlayerNameStyle} from './social';
import {rememberOnlineSnapshot} from '../core/online-snapshot-cache';
import {serverClockAnchor,serverClockNow,type ServerClockAnchor} from '../core/server-clock';
import {previewCombatEquipmentCommand} from '../core/combat-equipment-optimistic';
declare const process:{env:Record<string,string|undefined>};
// Closed until the unified server authority and generated Edge build are deployed.
const fullSetReleased=typeof process!=='undefined'&&process.env.EXPO_PUBLIC_ULTRA_LUXE_FULL_SET==='true';
// Presentation-only metadata: never written to the repository or persisted.
type PresentedSnapshot=OnlineSnapshot&{optimisticEquipmentSource?:OnlineSnapshot};
export function useOnlineGame(){
 const {session}=useAuthSession(),accountId=session?.user.id;
 const repo=useMemo(()=>serverGameplayEnabled&&accountId?createOnlineGameRepository(accountId):null,[accountId]);
 const active=useRef(repo);active.current=repo;
 const nameStyleSaving=useRef<typeof repo>(null);
 const commandSaving=useRef<typeof repo>(null);
 const refreshInFlight=useRef<{repo:typeof repo;promise:Promise<OnlineSnapshot|undefined>}|null>(null);
 const [foregroundRevision,setForegroundRevision]=useState(0);
 const [snapshot,setSnapshot]=useState<PresentedSnapshot|null>(null),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[pending,setPending]=useState(false);
 const refresh=useCallback(async()=>{if(!repo)return;if(refreshInFlight.current?.repo===repo)return refreshInFlight.current.promise;const promise=(async()=>{try{const next=await repo.refresh();const hasPending=await repo.hasPending();if(active.current===repo){rememberOnlineSnapshot(next);if(commandSaving.current!==repo)setSnapshot(repo.snapshot??next);setPending(hasPending);setError('');return next;}}catch(e){if(active.current===repo)setError(e instanceof Error?e.message:'Online service unavailable.');}})();refreshInFlight.current={repo,promise};try{return await promise;}finally{if(refreshInFlight.current?.promise===promise)refreshInFlight.current=null;}},[repo]);
 const refreshCommerce=useCallback(async(expectedAccountId:string)=>{
  const current=()=>Boolean(repo&&active.current===repo&&repo.accountId===expectedAccountId);
  if(!repo||!current())throw new Error('Account changed while refreshing purchases.');
  // Paid badges change with the same purchase, even if the game read below fails.
  requestPlayerBadgeRefresh(expectedAccountId);
  try{
   const next=await repo.refresh();
   if(!current()||next.accountId!==expectedAccountId)throw new Error('Account changed while refreshing purchases.');
   const hasPending=await repo.hasPending();
   if(!current())throw new Error('Account changed while refreshing purchases.');
   rememberOnlineSnapshot(next);setSnapshot(repo.snapshot??next);setPending(hasPending);setError('');
  }catch(e){if(current())setError(e instanceof Error?e.message:'Unable to refresh your account benefits.');throw e;}
 },[repo]);
 useEffect(()=>{setSnapshot(repo?.snapshot??null);setError('');setPending(false);setBusy(false);setLoading(Boolean(repo&&!repo.snapshot));if(!repo)return;void refresh().finally(()=>{if(active.current===repo)setLoading(false);});},[repo,refresh]);
 useEffect(()=>{let previous=AppState.currentState;const sub=AppState.addEventListener('change',next=>{const returned=previous!=='active'&&next==='active';previous=next;if(returned)void refresh().then(value=>{if(value&&active.current===repo)setForegroundRevision(revision=>revision+1);});});return()=>sub.remove();},[refresh,repo]);
 useEffect(()=>{
  const client=supabase;
  if(!serverGameplayEnabled||!accountId||!client)return;
  let foreground=AppState.currentState==='active'||AppState.currentState===null,lastPresenceAt=0;
  let timer:ReturnType<typeof setInterval>|undefined;
  // Best-effort presence while foregrounded. Keep older-client compatibility
  // with the existing 5-minute presence buckets, but refresh more frequently.
  const heartbeat=()=>{if(!foreground)return;const now=Date.now();if(now-lastPresenceAt<60_000)return;lastPresenceAt=now;void client.rpc('record_player_presence_v1').then(()=>{},()=>{});};
  // Do not leave newly signed-in players invisible until their first timer tick.
  const stop=()=>{if(timer!==undefined){clearInterval(timer);timer=undefined;}};
  const start=()=>{if(timer!==undefined)return;heartbeat();timer=setInterval(heartbeat,2*60_000);};
  if(foreground)start();
  const sub=AppState.addEventListener('change',next=>{foreground=next==='active';if(foreground)start();else stop();});
  return()=>{foreground=false;stop();sub.remove();};
 },[accountId]);
 // Poll the lightweight public event window only while foregrounded. Refresh the
 // authoritative account snapshot when its schedule or lifecycle changes;
 // never inject a public RPC response into a saved account snapshot.
 useEffect(()=>{
  if(!repo||!supabase)return;
  let disposed=false,inFlight=false;
  const poll=async()=>{
   if(disposed||inFlight||AppState.currentState!=='active'||active.current!==repo||refreshInFlight.current?.repo===repo||commandSaving.current===repo||nameStyleSaving.current===repo)return;
   inFlight=true;
   try{
    const current=repo.snapshot;
    if(!current)return;
    // A recent authoritative gameplay read/command already includes the event
    // window. Do not add an immediate duplicate public schedule request.
    const age=Date.now()-current.serverNow;
    if(age>=0&&age<30_000)return;
    const runtime=await fetchActiveEventRuntime(Date.now(),true);
    if(disposed||AppState.currentState!=='active'||active.current!==repo||refreshInFlight.current?.repo===repo||commandSaving.current===repo||nameStyleSaving.current===repo)return;
    const previous=repo.snapshot;
    if(!previous)return;
    const stored=previous.state.account.liveEvent;
    if(eventScheduleRefreshNeededV2(stored,runtime,previous.serverNow,Date.now()))await refresh();
   }catch{/* Retry on next foreground tick; never clear ownership on a network error. */}
   finally{inFlight=false;}
  };
  let timer:ReturnType<typeof setInterval>|undefined;
  const stop=()=>{if(timer!==undefined){clearInterval(timer);timer=undefined;}};
  const start=()=>{if(timer===undefined)timer=setInterval(()=>void poll(),120_000);};
  // Initial load and foreground return already perform an authoritative GET.
  // The independent schedule check is only needed during continued play.
  if(AppState.currentState==='active')start();
  const sub=AppState.addEventListener('change',next=>{if(next==='active')start();else stop();});
  return()=>{disposed=true;stop();sub.remove();};
 },[repo,refresh]);
 const execute=async(command?:GameCommand,returnClaim=false,precondition?:OnlineCommandPrecondition)=>{if(!repo)throw new Error('Sign in before playing online.');if(nameStyleSaving.current===repo)throw new Error('Your name style is still saving. Please wait.');if(commandSaving.current===repo)throw new Error('A gameplay action is already being saved.');// Reserve the per-account command slot synchronously; the repository serializes and safely replays durable actions.
 commandSaving.current=repo;setBusy(true);setError('');
 // Preview only a validated equipment swap while a hunt is running. This is NOT
 // written to the repository, pending-command store or server; a failed
 // command restores the previous authoritative snapshot in catch.
 const authoritative=repo.snapshot;
 const projected=command&&!pending&&authoritative?.state?previewCombatEquipmentCommand(authoritative.state,command):null;
 if(projected&&authoritative&&active.current===repo)setSnapshot({...authoritative,state:projected,reward:undefined,optimisticEquipmentSource:authoritative});
 try{const next=await repo.execute(command,returnClaim,precondition);if(active.current!==repo)throw new Error('Account changed while saving.');rememberOnlineSnapshot(next);setSnapshot(next);setPending(false);return next;}catch(e){if(active.current===repo){setPending(await repo.hasPending());if(repo.snapshot)setSnapshot(repo.snapshot);setError(e instanceof Error?e.message:'Unable to save. Retry the pending action.');}throw e;}finally{if(commandSaving.current===repo)commandSaving.current=null;if(active.current===repo)setBusy(false);}};
 const saveNameStyle=async(style:PlayerNameStylePreference)=>{
  if(!repo||active.current!==repo)throw new Error('Sign in before changing your name style.');
  if(busy||commandSaving.current===repo||nameStyleSaving.current===repo)throw new Error('Another change is still saving. Please wait.');
  nameStyleSaving.current=repo;setBusy(true);setError('');
  try{return await saveAndRefreshPlayerNameStyle(style,{
   accountId:repo.accountId,isCurrent:()=>active.current===repo,
   write:preference=>updateOnlinePlayerNameStyle(preference,repo.accountId),refresh:()=>repo.refresh(),accept:next=>{rememberOnlineSnapshot(next);setSnapshot(next)},
  });}
  catch(e){if(active.current===repo)setError(e instanceof Error?e.message:'Could not save name style.');throw e;}
  finally{if(nameStyleSaving.current===repo)nameStyleSaving.current=null;if(active.current===repo)setBusy(false);}
 };
 const equipUltraLuxeFullSet=async(plan:FullSetPlan)=>{
  if(!fullSetReleased||!repo||active.current!==repo||repo.accountId!==plan.scope.accountId||
   repo.snapshot?.state.character?.id!==plan.scope.characterId)throw new Error('Full set equip unavailable for this character.');
  const next=await execute(ultraLuxeFullSetCommand(plan));
  if(active.current!==repo)throw new Error('Account changed while saving.');
  invalidatePlayerIdentity(repo.accountId);
  const scope={accountId:repo.accountId,characterId:repo.snapshot?.state.character?.id??''};
  const result=confirmUltraLuxeFullSetReadback(plan,scope,{replayed:next.ultraLuxeFullSetReplayed,gameplay:next,nameSelection:next.ultraLuxeNameSelection,badgeSelection:next.ultraLuxeBadgeSelection});
  if(result!=='confirmed')throw new Error(result==='superseded'?'Full set selection has since changed.':'Full set equip could not be confirmed.');
  return next;
 };
 const undoUltraLuxeFullSet=async(token:LuxeUndoToken)=>{
  if(!fullSetReleased||!repo||active.current!==repo||repo.accountId!==token.accountId||repo.snapshot?.state.character?.id!==token.characterId)throw Error('Full set undo unavailable for this character.');
  const next=await execute(ultraLuxeUndoCommand(token));
  if(active.current!==repo||next.accountId!==token.accountId||next.state.character?.id!==token.characterId||next.ultraLuxeNameSelection?.accountId!==token.accountId||next.ultraLuxeBadgeSelection?.accountId!==token.accountId)throw Error('Full set undo could not be confirmed.');
  invalidatePlayerIdentity(repo.accountId);
  return next;
 };
 const serverClock=useRef<ServerClockAnchor|null>(null);serverClock.current=repo?serverClockAnchor(serverClock.current,snapshot?.serverNow,Date.now()):null;
 const serverTime=useCallback((deviceNow:number)=>serverClockNow(serverClock.current,deviceNow),[]);
 const refreshSnapshot=useCallback(async()=>{await refresh();},[refresh]);
 // External event/guild writes need a fresh read; only a confirmed choice receipt may trigger a combat claim.
 const refreshAfterExternalWrite=useCallback(async(receipt?:ConfirmedChoiceWriteV2)=>{
  if(refreshInFlight.current?.repo===repo)await refreshInFlight.current.promise;
  if(!repo||(receipt&&repo.accountId!==receipt.accountId)||active.current!==repo||commandSaving.current===repo)throw new Error('Gameplay state is changing. Refresh again.');
  const next=await refresh();if(!next||active.current!==repo||await repo.hasPending())throw new Error('Inventory refresh was not confirmed.');
  if(!receipt)return; // Inventory-only refresh, never a choice-driven claim.
  // Choice writes are already committed. Observe the revision immediately
  // through the normal durable claim/CAS path rather than waiting for login.
  if(active.current!==repo||commandSaving.current===repo||nameStyleSaving.current===repo||!shouldObserveLiveStatTreeV2(next,receipt))return;
  commandSaving.current=repo;setBusy(true);
  try{
   const settled=await repo.execute({type:'claim'},true);
   if(active.current===repo){rememberOnlineSnapshot(settled);setSnapshot(settled);setPending(false);}
   // POST receipts need not carry the new character-sheet read projection.
   // Keep the committed state even if the follow-up display read fails.
   try{const readback=await repo.refresh();if(active.current===repo){rememberOnlineSnapshot(readback);setSnapshot(readback);}}catch{/* Next normal refresh reconciles display. */}
  }
  catch(e){if(active.current===repo){setPending(await repo.hasPending());if(repo.snapshot)setSnapshot(repo.snapshot);setError(e instanceof Error?e.message:'Unable to refresh combat.');}throw e;}
  finally{if(commandSaving.current===repo)commandSaving.current=null;if(active.current===repo)setBusy(false);}
 },[repo,refresh]);
 return {snapshot:snapshot?.accountId===accountId? snapshot:null,loading,busy,error,pending,foregroundRevision,serverTime,refresh:refreshSnapshot,refreshAfterExternalWrite,refreshCommerce,execute,saveNameStyle,equipUltraLuxeFullSet:fullSetReleased?equipUltraLuxeFullSet:undefined,undoUltraLuxeFullSet:fullSetReleased?undoUltraLuxeFullSet:undefined};
}
