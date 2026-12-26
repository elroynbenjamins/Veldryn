import {eventLimitBudgetSameDay,FROSTFALL_EXPEDITION_ID,utcEventDay} from '../core/event-daily-limits';
import {useEventLimitClock} from '../components/useEventLimitClock';
import {DUNGEONS_UNAVAILABLE} from '../online/coop-error-message';
import {gameErrorText} from '../i18n/game-error-text';
import {profileIconSource} from '../components/ProfileIcon';
import {dungeonHealingPotionView} from '../core/coop-potion-view';
import {dungeonTonicView} from '../core/coop-tonic-view';
import {rememberedDungeonTonic,rememberDungeonTonic,subscribeDungeonTonicPreference,autoDungeonTonicForRun,type DungeonTonicPreference} from '../core/coop-dungeon-tonic-preference';
import {useSocialText} from '../i18n/social';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {AppState,BackHandler,View,Text} from 'react-native';
import {CoopDungeonDetails,CoopDungeonList,CoopEventExpeditionDetails} from '../components/coop/CoopDungeonBrowser';
import {CoopLoadoutSelection} from '../components/coop/CoopLoadoutSelection';
import {presentCoopLoadout,type CoopLoadoutIntent} from '../core/coop-loadout-presentation';
import {CoopRunOverview,type CoopRewardDisplay,type DungeonEffectRecipeUnlock} from '../components/coop/CoopRunOverview';
import {mobileGemFamilyV1} from '../content/gems-v1';
import {CoopLiveRematchPanel} from '../components/coop/CoopLiveRematchPanel';
import {CoopLiveLobby} from '../components/coop/CoopLiveLobby';
import {CoopLiveRecruitmentBoard} from '../components/coop/CoopLiveRecruitmentBoard';
import {presentCoopDungeon,validateCoopDungeonView,type CoopDungeonView,type CoopTier,type CoopDungeonProjection} from '../core/coop-dungeon-browsing';import {rememberDungeonScopes} from '../core/dungeon-scope-options';
import {rememberedCoopTier,rememberCoopTier} from '../core/coop-dungeon-tier-memory';
import type {CoopMode,CoopRunView} from '../core/coop-presentation';
import type {DungeonCombatMarks} from '../core/dungeon-reward-display';
import type {Language} from '../i18n';
import {coopClient,coopLiveReadyEnabled,coopRequestId,type CoopEntryData,type CoopLiveRematchState} from '../online/coop-client';
import {presentQModeRun,type CoopQModeServerProjection} from '../core/coop-qmode';
import {realCoopQModeSource} from '../online/coop-qmode-source';
import {COOP_CHAT_REFRESH_MS,type CoopSyncUrgency} from '../core/coop-sync-policy';
import {useCoopRunSync} from '../online/useCoopRunSync';
import {GameButton} from '../components/GameButton';
import {useGameTheme} from '../theme/ThemeContext';
import {realCoopEntrySource,type CoopEntrySource} from '../online/coop-entry-source';
import type {GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import {clt,ct} from '../i18n';
import {presentEventExpeditionRun,validateCoopEventExpeditionPreview,type CoopEventExpeditionPreview,type CoopEventRunServerProjection} from '../core/coop-event-expeditions';
import type {CoopChatMessage} from '../online/coop-client';
import {noCoopProfileIcon,useCoopProfileIcons} from '../online/coop-profile-icons';
import {combatPowerRating} from '../core/combat-power';
import {accountEntitlementBenefits} from '../core/account-entitlements';
import {rememberedDungeonPlaybackSpeed,rememberDungeonPlaybackSpeed} from '../core/coop-dungeon-playback-preference';
import {ExpeditionShopPanel} from '../components/ExpeditionShopPanel';
import {DungeonMarksShopView,type DungeonMarksShopSnapshot} from '../components/coop/DungeonMarksShopView';
import {DungeonWeeklyQuestPanel} from '../components/coop/DungeonWeeklyQuestPanel';
import {DUNGEON_SHOP_CATALOG_V1} from '../../../../backend/src/server/expeditions/dungeon-shop-catalog-v1';
import {droppedSocialEchoNames,validateSocialEchoCandidates,type SocialEchoCandidate} from '../core/coop-social-echoes';
import {dungeonEchoPickerText} from '../i18n/dungeon-social-echo-copy';
import {validateDungeonWeeklyQuestSnapshot,type DungeonWeeklyQuestSnapshot} from '../core/dungeon-weekly-quests';
// Preview is development-only and requires explicit opt-in; server purchases remain off.
declare const process:{env:Record<string,string|undefined>};
const dungeonMarksShopPreview=typeof __DEV__!=='undefined'&&__DEV__&&process.env.EXPO_PUBLIC_DUNGEON_MARKS_SHOP_PREVIEW==='true';

export function CoopExpeditionScreen({onClose,onOpenChat,language,state,entrySource=realCoopEntrySource,initialDungeonId,onInitialDungeonHandled,initialEventLiveId,initialEventPractice,onInitialEventHandled,onRewardsChanged,onRunActiveChange,onCommand}:{onClose:()=>void;language:Language;state:GameState;entrySource?:CoopEntrySource;initialDungeonId?:string;onInitialDungeonHandled?:()=>void;initialEventLiveId?:string;initialEventPractice?:true;onInitialEventHandled?:()=>void;onRewardsChanged?:()=>void|Promise<void>;onRunActiveChange?:(active:boolean)=>void;onCommand?:(command:GameCommand)=>Promise<void>;onOpenChat?:()=>void}){
 const st=useSocialText();
  const C=useGameTheme();
  const [entry,setEntry]=useState<CoopEntryData>();
  // Disk-backed browse previews only: no loadouts, rewards or running state.
  const characterId=state.character?.id;
  const frostfallRuntime=state.account.liveEvent?.eventId.startsWith('EVT_ANNUAL_012_')?state.account.liveEvent:undefined;
  const capNow=useEventLimitClock(frostfallRuntime),capDay=utcEventDay(capNow);
  const [savedTonic,setSavedTonic]=useState<{characterId:string;preference:DungeonTonicPreference}>();
  const tonicPreference=savedTonic&&savedTonic.characterId===characterId?savedTonic.preference:undefined;
  useEffect(()=>{
   let cancelled=false;setSavedTonic(undefined);
   void rememberedDungeonTonic(characterId).then(preference=>{if(!cancelled&&characterId)setSavedTonic({characterId,preference});});
   return()=>{cancelled=true;};
  },[characterId]);
  useEffect(()=>subscribeDungeonTonicPreference((updatedCharacterId,preference)=>{
   if(updatedCharacterId===characterId)setSavedTonic({characterId:updatedCharacterId,preference});
  }),[characterId]);
  const updateTonicPreference=(preference:DungeonTonicPreference)=>{
   if(!characterId||!tonicPreference)return;
   setSavedTonic({characterId,preference});
   void rememberDungeonTonic(characterId,preference);
  };
  const autoTonicAttempted=useRef<Set<string>>(new Set());
  const [cachedBrowse,setCachedBrowse]=useState<{characterId:string;dungeons:CoopDungeonProjection[]}>();
  const [selected,setSelected]=useState<CoopDungeonView>();
  const [selectedEvent,setSelectedEvent]=useState<CoopEventExpeditionPreview>();
  const selectedEventScope=JSON.stringify([state.account.longTermAccountScopeId,characterId]);
  const previousEventScope=useRef(selectedEventScope);
  useEffect(()=>{if(previousEventScope.current!==selectedEventScope){previousEventScope.current=selectedEventScope;setSelectedEvent(undefined);}},[selectedEventScope]);
  const [mode,setMode]=useState<CoopMode>('qmode');
   const [dungeonPlaybackSpeed,setDungeonPlaybackSpeed]=useState<1|2>(1);
   useEffect(()=>{let alive=true;void rememberedDungeonPlaybackSpeed().then(value=>{if(alive)setDungeonPlaybackSpeed(value);});return()=>{alive=false;};},[]);
   const updateDungeonPlaybackSpeed=(speed:1|2)=>{setDungeonPlaybackSpeed(speed);void rememberDungeonPlaybackSpeed(speed);};
   const vipPlus=accountEntitlementBenefits(state).vipPlus;
  const [tier,setTier]=useState<CoopTier>();
  const [run,setRun]=useState<CoopRunView>();
  const [eventRun,setEventRun]=useState<CoopEventRunServerProjection>();
  // Active runs occupy the dungeon stage without the World tabs or global HUD.
  // Report transitions and reset the shell when navigating away or unmounting.
  const isActiveRun=Boolean(run||eventRun);
  useEffect(()=>{
    onRunActiveChange?.(isActiveRun);
    return ()=>onRunActiveChange?.(false);
  },[isActiveRun,onRunActiveChange]);
  const [showLive,setShowLive]=useState(false);
  const [showShop,setShowShop]=useState(false);
  const [marksShopOpen,setMarksShopOpen]=useState(false);
  const [marksShopSnapshot,setMarksShopSnapshot]=useState<DungeonMarksShopSnapshot|null>(null);
  const [marksShopError,setMarksShopError]=useState('');
  const [marksShopLoading,setMarksShopLoading]=useState(false);
  const [foreground,setForeground]=useState(AppState.currentState==='active'||AppState.currentState===null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [syncError,setSyncError]=useState('');
  const [notice,setNotice]=useState('');
  const loadRequestId=useRef(0);
  const [showLoadouts,setShowLoadouts]=useState(false);
  const [socialEchoes,setSocialEchoes]=useState<SocialEchoCandidate[]>([]);
  const [socialEchoLoading,setSocialEchoLoading]=useState(false);
  const [socialEchoError,setSocialEchoError]=useState('');
  const socialEchoRequestId=useRef(0);
  const refreshSocialEchoes=useCallback(async(minimum:number)=>{
   if(entrySource.kind!=='real')return;
   const requestId=++socialEchoRequestId.current;
   setSocialEchoLoading(true);setSocialEchoError('');
   try{
    const candidates=validateSocialEchoCandidates(await coopClient.socialEchoes(minimum));
    if(requestId!==socialEchoRequestId.current)return;
    setSocialEchoes(candidates);return candidates;
   }catch(error){
    if(requestId===socialEchoRequestId.current){
     setSocialEchoes([]);
     setSocialEchoError(gameErrorText(language,error,'Unable to load available friends and guild allies.'));
    }
   }finally{if(requestId===socialEchoRequestId.current)setSocialEchoLoading(false);}
  },[entrySource.kind]);
  // A chosen ally can switch character or leave after the list loaded. Reload it,
  // which also drops them from the picker, so the next start is not rejected too.
  const rejectStaleEchoStart=async(reason:unknown,selectedIds:readonly string[],minimum:number):Promise<never>=>{
   if(!(reason instanceof Error)||reason.message!=='social_echo_unavailable'||!selectedIds.length)throw reason;
   const latest=await refreshSocialEchoes(minimum);
   const names=latest?droppedSocialEchoNames(selectedIds,socialEchoes,latest):[];
   if(!names.length)throw reason;
   throw new Error(dungeonEchoPickerText(language,'droppedOut').replace('{name}',()=>names.join(', ')));
  };
  const [busy,setBusy]=useState(false),[pending,setPending]=useState(false);
  useEffect(()=>{
   // Ignore a previous dungeon's candidates if its network response arrives
   // after a mode/tier change, account switch, or closing loadout selection.
   socialEchoRequestId.current++;
   setSocialEchoes([]);setSocialEchoError('');setSocialEchoLoading(false);
   if(showLoadouts&&mode==='qmode'&&tier&&selected&&entrySource.kind==='real')
    void refreshSocialEchoes(selected.tierMinLevels[tier]);
   return()=>{socialEchoRequestId.current++;};
  },[showLoadouts,mode,tier,selected?.id,entrySource.kind,refreshSocialEchoes]);
  const [myLiveVote,setMyLiveVote]=useState<{runId:string;decisionId:string;optionId:string}|null>(null);
  const displayRun=useMemo(()=>eventRun?presentEventExpeditionRun(eventRun):run,[eventRun,run]);
  const selectableLoadouts=useMemo(()=>state.character?(entry?.loadouts??[]).map(loadout=>presentCoopLoadout(loadout,state.character!.id)).filter(loadout=>loadout.selectable):[],[entry,state.character]);
  const runIcons=useCoopProfileIcons('run',displayRun?[displayRun.runId]:[],entrySource.kind==='real',displayRun?.roleSlots.map(slot=>slot.memberId??'').sort().join(','));
  const runWithIcons=useMemo(()=>displayRun&&entrySource.kind==='real'?{...displayRun,roleSlots:displayRun.roleSlots.map(slot=>({...slot,...(runIcons.get(slot.memberId??'')??noCoopProfileIcon)}))}:displayRun,[displayRun,entrySource.kind,runIcons]);
  const browseVisible=!showLive&&!showLoadouts&&!selected&&!selectedEvent&&!run&&!eventRun&&!showShop&&!(dungeonMarksShopPreview&&marksShopOpen);
  const showRecruitment=foreground&&browseVisible&&mode==='live'&&coopLiveReadyEnabled&&entrySource.kind==='real';
  const recruitmentIcons=useCoopProfileIcons('lfg',(entry?.liveRecruitment??[]).map(post=>post.id),showRecruitment);
  const recruitmentWithIcons=useMemo(()=>(entry?.liveRecruitment??[]).map(post=>({...post,...(recruitmentIcons.get(post.id)??noCoopProfileIcon)})),[entry?.liveRecruitment,recruitmentIcons]);
  const activeRunId=useRef<string|undefined>(undefined);activeRunId.current=run?.runId;
  const activeEventRunId=useRef<string|undefined>(undefined);activeEventRunId.current=eventRun?.runId;
  const initialDungeonHandled=useRef(false);
  const initialEventHandled=useRef(false);
  const [rewards,setRewards]=useState<CoopRewardDisplay[]>([]);
   const [combatMarkReceipt,setCombatMarkReceipt]=useState<{runId:string;marks:DungeonCombatMarks}>();
  const [recipeUnlocks,setRecipeUnlocks]=useState<DungeonEffectRecipeUnlock[]>([]);
  const pendingRecipeClaim=useRef<{runId:string;baselineState:GameState;knownIds:readonly string[]}|undefined>(undefined);
  useEffect(()=>{setRecipeUnlocks([]);pendingRecipeClaim.current=undefined;},[run?.runId]);
  // The claim RPC awards recipe knowledge inside the server-side settlement
  // trigger, not as an inventory item or an entitlement JSON field. Only show
  // named unlocks after the refreshed, authoritative account snapshot confirms
  // an ID that was absent immediately before a successful claim.
  useEffect(()=>{
    const pending=pendingRecipeClaim.current;
    if(!pending||pending.runId!==run?.runId||state===pending.baselineState)return;
    pendingRecipeClaim.current=undefined;
    const known=new Set(pending.knownIds);
    const discovered=(state.account.unlockedKnowledgeIds??[]).filter(id=>id.startsWith('recipe_gem_')&&!known.has(id))
      .flatMap(id=>{
        const family=mobileGemFamilyV1('effect_'+id.slice('recipe_gem_'.length));
        return family?.kind==='effect'?[{familyId:family.familyId,name:family.name}]:[];
      });
    if(discovered.length)setRecipeUnlocks(previous=>{const knownFamilies=new Set(previous.map(item=>item.familyId));return [...previous,...discovered.filter(item=>!knownFamilies.has(item.familyId))];});
  },[state,run?.runId]);
  const [rematchOpen,setRematchOpen]=useState(false);
  const [weeklyQuest,setWeeklyQuest]=useState<DungeonWeeklyQuestSnapshot>();
  const [weeklyQuestLoading,setWeeklyQuestLoading]=useState(false);
  const [weeklyQuestError,setWeeklyQuestError]=useState('');
  const [weeklyQuestClaiming,setWeeklyQuestClaiming]=useState(false);
  const weeklyQuestCharacterRef=useRef(characterId);weeklyQuestCharacterRef.current=characterId;
  const weeklyQuestEligible=(state.character?.level??0)>=10;
  const weeklyQuestRequest=useRef(0);
  const refreshDungeonWeeklyQuest=useCallback(async()=>{
   if(entrySource.kind!=='real'||!characterId||!weeklyQuestEligible)return;
   const request=++weeklyQuestRequest.current;
   const current=()=>weeklyQuestCharacterRef.current===characterId&&weeklyQuestRequest.current===request;
   setWeeklyQuestLoading(true);setWeeklyQuestError('');
   try{
    const snapshot=validateDungeonWeeklyQuestSnapshot(await coopClient.dungeonWeeklyQuest());
    if(current())setWeeklyQuest(snapshot);
   }catch(reason){
    if(current()){setWeeklyQuest(undefined);setWeeklyQuestError(gameErrorText(language,reason,'Could not verify weekly dungeon quest.'));}
   }finally{if(current())setWeeklyQuestLoading(false);}
  },[entrySource.kind,characterId,weeklyQuestEligible]);
  useEffect(()=>{setWeeklyQuest(undefined);setWeeklyQuestError('');setWeeklyQuestLoading(false);},[characterId,entrySource.kind]);
  useEffect(()=>{
   if(!foreground||!browseVisible||entrySource.kind!=='real'||!characterId||!weeklyQuestEligible)return;
   void refreshDungeonWeeklyQuest();
   return()=>{weeklyQuestRequest.current++;};
  },[foreground,browseVisible,entrySource.kind,characterId,weeklyQuestEligible,refreshDungeonWeeklyQuest]);
  // Keep the dungeon card correct if a player leaves this screen open over
  // Monday's UTC reset; only the server decides the new weekly objective.
  useEffect(()=>{
   if(!weeklyQuest||!foreground||!browseVisible||entrySource.kind!=='real')return;
   const remaining=weeklyQuest.resetAtMs-Date.now();
   const timer=setTimeout(()=>void refreshDungeonWeeklyQuest(),Math.max(1000,remaining+1000));
   return()=>clearTimeout(timer);
  },[weeklyQuest?.resetAtMs,foreground,browseVisible,entrySource.kind,refreshDungeonWeeklyQuest]);
  const claimDungeonWeeklyQuest=async()=>{
   if(!weeklyQuest||weeklyQuest.claimed||weeklyQuest.progress<weeklyQuest.target||weeklyQuestClaiming||busy)return;
   setWeeklyQuestClaiming(true);setNotice('');
   try{
    const next=validateDungeonWeeklyQuestSnapshot(await coopClient.claimDungeonWeeklyQuest(weeklyQuest.weekKey,coopRequestId()));
    if(weeklyQuestCharacterRef.current===characterId)setWeeklyQuest(next);
    setNotice(''); // Claimed state on the card is the confirmation; no danger-colored toast.
    // A failed UI refresh cannot reverse an already committed reward.
    void Promise.resolve().then(()=>onRewardsChanged?.()).catch(()=>{});
   }catch(error){
    setNotice(gameErrorText(language,error,'Could not claim the weekly dungeon reward.'));
    void refreshDungeonWeeklyQuest();
   }finally{setWeeklyQuestClaiming(false);}
  };
  const [rematchState,setRematchState]=useState<CoopLiveRematchState>();
  const [rematchError,setRematchError]=useState('');
  const [rematchBusy,setRematchBusy]=useState(false);
  const rematchEntered=useRef<string|undefined>(undefined);
  const [chatMessages,setChatMessages]=useState<CoopChatMessage[]>([]);
  useEffect(()=>{const listener=AppState.addEventListener('change',status=>setForeground(status==='active'));return()=>listener.remove();},[]);
  const acceptRun=useCallback((projection:CoopQModeServerProjection)=>{const next=presentQModeRun(projection);setRun(current=>current&&current.runId===next.runId&&(current.stateVersion??0)>(next.stateVersion??0)?current:next);},[]);
  const acceptEventRun=useCallback((projection:CoopEventRunServerProjection)=>{setEventRun(current=>current&&current.runId===projection.runId&&current.stateVersion>projection.stateVersion?current:projection);},[]);
  const refreshRun=useCallback(async(runId:string)=>{
    const value=await coopClient.run(runId);if(!('team' in value))throw new Error("Invalid run response.");
    if(activeRunId.current!==runId)return;
    const next=presentQModeRun(value);setRun(current=>current?.runId===runId&&(current.stateVersion??0)<=(next.stateVersion??0)?next:current);
  },[]);
  const refreshEventRun=useCallback(async(runId:string)=>{
    const next=await coopClient.eventRun(runId);if(activeEventRunId.current!==runId)return;
    setEventRun(current=>current?.runId===runId&&current.stateVersion<=next.stateVersion?next:current);
  },[]);
  const action=async(work:()=>Promise<void>)=>{if(busy)return;setBusy(true);setNotice('');try{await work();}catch(reason){setNotice(gameErrorText(language,reason,DUNGEONS_UNAVAILABLE));}finally{setBusy(false);if(entrySource.kind==='real')setPending(await coopClient.hasPending().catch(()=>false));}};
  // Dungeon progression must unlock after the authoritative consumable response.
  // Refresh the account inventory independently; a slow account sync must not
  // keep the room-choice buttons disabled or require another potion to proceed.
  const refreshConsumableInventory=()=>{
    void Promise.resolve().then(()=>onRewardsChanged?.()).catch(()=>{});
  };
  // Auto-preparation happens only when the server opens the first-room window.
  // A failed request is not retried blindly: the player keeps manual controls.
  useEffect(()=>{
   if(!foreground||busy||pending||eventRun||entrySource.kind!=='real'||!tonicPreference||!run)return;
   const potionId=autoDungeonTonicForRun(run,state,tonicPreference);
   if(!potionId)return;
   const attemptKey=(characterId??'')+':'+run.runId;
   if(autoTonicAttempted.current.has(attemptKey))return;
   autoTonicAttempted.current.add(attemptKey);
   void action(async()=>{
    const updated=await coopClient.prepareTonic(run.runId,potionId);
    if(activeRunId.current!==run.runId)return;
    acceptRun(updated);
    refreshConsumableInventory();
    setNotice(st('Selected tonic prepared automatically for this dungeon.'));
   });
  },[run,state,tonicPreference,characterId,foreground,busy,pending,eventRun,entrySource.kind]);
  const load=useCallback(async(force=true)=>{
    const requestId=++loadRequestId.current;
    setLoading(true);setError('');
    try{
      const accountScope=entrySource.kind==='real'?state.account.longTermAccountScopeId:undefined;
      const options={characterId,characterLevel:state.character?.level,expectedAccountId:accountScope};
      let next=await entrySource.load({...options,force});
      if(entrySource.kind==='real'&&!force&&next.eventExpeditions?.some(item=>item.id===FROSTFALL_EXPEDITION_ID&&item.rewardedClearsRemaining!==undefined)&&!eventLimitBudgetSameDay(next.serverNow,utcEventDay(Date.now())))next=await entrySource.load({...options,force:true});
      next.dungeons.forEach(source=>validateCoopDungeonView(presentCoopDungeon(source)));
      next.eventExpeditions?.forEach(validateCoopEventExpeditionPreview);
      if(requestId===loadRequestId.current){setEntry(next);setCachedBrowse(undefined);return true;}
      return false;
    }catch(reason){if(requestId===loadRequestId.current)setError(gameErrorText(language,reason,DUNGEONS_UNAVAILABLE));return false;}
    finally{if(requestId===loadRequestId.current)setLoading(false)}
  },[entrySource,characterId,state.character?.level,state.account.longTermAccountScopeId]);
  const capRefreshKey=useRef<string|null>(null),capWasBackground=useRef(false);
  const freshSelectedEvent=selectedEvent&&entry?.eventExpeditions?.find(item=>item.id===selectedEvent.id&&item.liveEventId===selectedEvent.liveEventId&&Boolean(item.prelaunchPractice)===Boolean(selectedEvent.prelaunchPractice));
  const selectedEventView=selectedEvent?.id===FROSTFALL_EXPEDITION_ID&&entrySource.kind==='real'&&!selectedEvent.prelaunchPractice?
    {...(freshSelectedEvent??selectedEvent),rewardedClearsRemaining:foreground&&!capWasBackground.current&&!loading&&!error&&freshSelectedEvent&&eventLimitBudgetSameDay(entry?.serverNow,capDay)&&(!frostfallRuntime||capNow<frostfallRuntime.endsAtMs)?freshSelectedEvent.rewardedClearsRemaining:undefined,
     ...(frostfallRuntime&&selectedEvent.liveEventId===frostfallRuntime.eventId&&capNow>=frostfallRuntime.endsAtMs?{status:'preview' as const}: {})}:freshSelectedEvent??selectedEvent;
  // Refresh only for a selected Frostfall expedition after resume or a UTC day change.
  useEffect(()=>{
   if(!foreground){capWasBackground.current=true;capRefreshKey.current=null;return;}
   if(entrySource.kind!=='real'||selectedEvent?.id!==FROSTFALL_EXPEDITION_ID||selectedEvent.prelaunchPractice||!frostfallRuntime||capNow>=frostfallRuntime.endsAtMs){capRefreshKey.current=null;return;}
   const key=selectedEvent.liveEventId+':'+capDay;
   if(capRefreshKey.current===key)return;
   const had=capRefreshKey.current;capRefreshKey.current=key;
   // Initial detail can reuse the already fresh entry; resume and day transitions recheck once.
   if(capWasBackground.current||had!==null||!eventLimitBudgetSameDay(entry?.serverNow,capDay)||Date.now()-(entry?.serverNow??0)>60_000)void load(true);capWasBackground.current=false;
  },[foreground,entrySource.kind,selectedEvent?.id,selectedEvent?.liveEventId,selectedEvent?.prelaunchPractice,capDay,frostfallRuntime?.endsAtMs,load]);
  // Server-owned ready checks are polled only while this modal is open.
  const enterRematch=useCallback(async(nextRunId:string)=>{
   if(rematchEntered.current===nextRunId)return;
   const value=await coopClient.run(nextRunId);
   if(!('team' in value))throw new Error('Invalid Live rematch response.');
   rematchEntered.current=nextRunId;
   setRematchOpen(false);setRematchError('');setRewards([]);setChatMessages([]);setNotice('');
   acceptRun(value);void load();
  },[acceptRun,load]);
  useEffect(()=>{
   if(!rematchOpen||!run||run.mode!=='live'||!foreground)return;
   let stopped=false,inFlight=false;const oldRunId=run.runId;
   const poll=async()=>{
    if(stopped||inFlight)return;
    inFlight=true;
    try{
     const next=await coopClient.liveRematch(oldRunId);
     if(stopped||activeRunId.current!==oldRunId)return;
     setRematchState(next);setRematchError('');
     if(next.status==='committed'&&next.runId)await enterRematch(next.runId);
    }catch(error){if(!stopped)setRematchError(gameErrorText(language,error));}
    finally{inFlight=false;}
   };
   void poll();const interval=setInterval(()=>void poll(),2400);
   return()=>{stopped=true;clearInterval(interval);};
  },[rematchOpen,run?.runId,run?.mode,foreground,enterRematch]);
  const respondRematch=(accept:boolean)=>{if(!run||rematchBusy)return;const oldRunId=run.runId;setRematchBusy(true);setRematchError('');
   void coopClient.respondLiveRematch(oldRunId,accept).then(next=>{
    if(activeRunId.current!==oldRunId)return;
    setRematchState(next);
    if(next.status==='committed'&&next.runId)void enterRematch(next.runId).catch(error=>setRematchError(gameErrorText(language,error)));
   }).catch(error=>setRematchError(gameErrorText(language,error))).finally(()=>setRematchBusy(false));
  };
  useEffect(()=>{
    let cancelled=false;
    setEntry(undefined);setCachedBrowse(undefined);
    if(characterId&&entrySource.cachedDungeons){
      void entrySource.cachedDungeons(characterId).then(catalog=>{
        if(!cancelled&&catalog?.dungeons.length)setCachedBrowse({characterId,dungeons:catalog.dungeons});
      }).catch(()=>{});
    }
    // A recent authorized in-memory response saves this GET entirely.
    // Otherwise the saved browse catalog remains visible during the refresh.
    void load(false);
    return()=>{cancelled=true;loadRequestId.current++;};
  },[load,entrySource,characterId]);
  useEffect(()=>{
    if(initialEventHandled.current||!initialEventLiveId||!entry)return;
    initialEventHandled.current=true;onInitialEventHandled?.();
    const expedition=entry.eventExpeditions?.find(item=>item.liveEventId===initialEventLiveId&&item.status==='available'&&Boolean(item.prelaunchPractice)===Boolean(initialEventPractice));
    if(expedition){setSelectedEvent(expedition);setSelected(undefined);setShowLoadouts(false);setNotice('');return;}
    setNotice(st("This active event does not currently offer a launchable seasonal expedition."));
  },[entry,initialEventLiveId,initialEventPractice,onInitialEventHandled]);
  useEffect(()=>{let cancelled=false;if(coopLiveReadyEnabled&&entrySource.kind==='real')void coopClient.liveQueue().then(value=>{if(!cancelled&&value.ticket&&['queued','reserved'].includes(value.ticket.status))setShowLive(true);}).catch(()=>{});return()=>{cancelled=true;};},[entrySource]);
  useEffect(()=>{if(entrySource.kind==='real')void coopClient.hasPending().then(setPending).catch(()=>{});},[entrySource]);
  useEffect(()=>{
    if(!showRecruitment)return;
    let stopped=false,inFlight=false;
    const refreshBoard=async()=>{if(stopped||inFlight||(AppState.currentState!=='active'&&AppState.currentState!==null))return;inFlight=true;try{const posts=await coopClient.liveRecruitment();if(!stopped)setEntry(current=>current?{...current,liveRecruitment:posts}:current);}catch{}finally{inFlight=false;}};
    void refreshBoard();const timer=setInterval(()=>void refreshBoard(),15_000);return()=>{stopped=true;clearInterval(timer);};
  },[showRecruitment]);
  const syncRunId=eventRun?.runId??run?.runId;
  const syncMode=eventRun?'event':run?.mode??'qmode';
  const syncPhase=eventRun?.phase??run?.phase;
  const syncDecisionId=eventRun?.decisionId??run?.decisionId;
  const syncUrgency:CoopSyncUrgency=syncPhase==='resolving_node'?'combat':syncPhase!=='completed'&&syncPhase!=='failed'&&syncDecisionId?'decision':'idle';
  const refreshActiveRun=useCallback(async(id:string)=>{
    if(activeEventRunId.current===id)await refreshEventRun(id);
    else if(activeRunId.current===id)await refreshRun(id);
  },[refreshEventRun,refreshRun]);
  useCoopRunSync({
    runId:syncRunId,mode:syncMode,urgency:syncUrgency,
    enabled:foreground&&entrySource.kind==='real',
    refresh:refreshActiveRun,setError:message=>setSyncError(message&&gameErrorText(language,message,DUNGEONS_UNAVAILABLE)),
  });
  // The terminal result does not render a chat bar. Keep run/reward sync intact.
  const liveChatVisible=run?.mode==='live'&&run.phase!=='completed'&&run.phase!=='failed'&&!eventRun;
  // Chat has its own bounded cadence and never rides on every battle/vote update.
  useEffect(()=>{
    const id=run?.runId;
    if(!foreground||!id||!liveChatVisible||entrySource.kind!=='real')return;
    let stopped=false,inFlight=false;
    const update=async()=>{
      if(stopped||inFlight||(AppState.currentState!=='active'&&AppState.currentState!==null))return;
      inFlight=true;
      try{const chat=await coopClient.partyChat(id);if(!stopped&&activeRunId.current===id)setChatMessages(chat.messages);}
      catch{/* Chat retry is best-effort and must not mark a healthy dungeon as unavailable. */}
      finally{inFlight=false;}
    };
    void update();
    const timer=setInterval(()=>void update(),COOP_CHAT_REFRESH_MS);
    return()=>{stopped=true;clearInterval(timer);};
  },[foreground,run?.runId,liveChatVisible,entrySource.kind]);
  // Final rewards are immutable until claimed, not a per-frame polling dependency.
  const terminalRunId=run&&['completed','failed'].includes(run.phase)?run.runId:undefined;
  useEffect(()=>{
    if(!terminalRunId||!foreground||entrySource.kind!=='real')return;
    let stopped=false,attempts=0;
    let retryTimer:ReturnType<typeof setTimeout>|undefined;
    const fetchRewards=async()=>{
      attempts++;
      let ready=false;
      try{
        const items=await coopClient.rewards(terminalRunId);
        if(stopped||activeRunId.current!==terminalRunId)return;
        setRewards(items);
        ready=items.length>0;
      }catch{/* A newly finished run may not have its reward projection ready yet. */}
      finally{
        if(!stopped&&!ready&&attempts<3)retryTimer=setTimeout(()=>void fetchRewards(),attempts===1?5_000:15_000);
      }
    };
    void fetchRewards();
    return()=>{stopped=true;if(retryTimer!==undefined)clearTimeout(retryTimer);};
  },[terminalRunId,foreground,entrySource.kind]);
  // Read the settled wallet ledger, not the route estimate. Combat Marks were
  // deposited per room and must never be re-claimed with the final reward.
  useEffect(()=>{
    if(!terminalRunId||!foreground||entrySource.kind!=='real')return;
    let cancelled=false;
    void coopClient.combatMarks(terminalRunId).then(marks=>{
      if(!cancelled&&activeRunId.current===terminalRunId)setCombatMarkReceipt({runId:terminalRunId,marks});
    }).catch(()=>{/* Older backends can omit the read-only receipt; never fabricate totals. */});
    return ()=>{cancelled=true;};
  },[terminalRunId,foreground,entrySource.kind]);
  useEffect(()=>{if(!showLive&&!showLoadouts&&!selected&&!selectedEvent&&!run&&!eventRun)return;const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{if(showLive){onClose();return true}if(eventRun){setEventRun(undefined);return true}if(run){setRun(undefined);return true}if(showLoadouts){setShowLoadouts(false);setNotice('');return true}if(selectedEvent){setSelectedEvent(undefined);setNotice('');return true}if(selected){setSelected(undefined);setNotice('');return true}return false});return()=>subscription.remove()},[showLive,showLoadouts,selected,selectedEvent,run,eventRun,onClose]);
  const dungeonCombatPower=typeof entry?.characterCombatPower==='number'&&Number.isFinite(entry.characterCombatPower)?entry.characterCombatPower:combatPowerRating(state).total;
  const cachedDungeons=cachedBrowse&&cachedBrowse.characterId===characterId?cachedBrowse.dungeons:undefined;
  const dungeons=useMemo(()=>(entry?.dungeons??cachedDungeons??[]).map(presentCoopDungeon),[entry,cachedDungeons]);
  // Dungeon names belong to this catalogue, so the scoped Leaderboards take
  // their options from whatever the player last browsed here rather than
  // inventing names or asking the server for the list a second time.
  useEffect(()=>{rememberDungeonScopes(dungeons);},[dungeons]);
  useEffect(()=>{
    if(!entry)return;
    // A cached detail card must reflect the fresh server catalog once loaded.
    setSelected(previous=>previous?dungeons.find(item=>item.id===previous.id):undefined);
  },[entry,dungeons]);
  const activeEventExpeditions=useMemo(()=>(entry?.eventExpeditions??[]).filter(expedition=>expedition.status==='available').map(expedition=>entrySource.kind==='real'&&expedition.id===FROSTFALL_EXPEDITION_ID&&!expedition.prelaunchPractice&&!eventLimitBudgetSameDay(entry?.serverNow,capDay)?{...expedition,rewardedClearsRemaining:undefined}:expedition),[entry,entrySource.kind,capDay]);
  useEffect(()=>{
    if(initialDungeonHandled.current||!initialDungeonId||(!entry&&!cachedDungeons?.length))return;
    initialDungeonHandled.current=true;onInitialDungeonHandled?.();
    const dungeon=dungeons.find(item=>item.id===initialDungeonId);
    if(dungeon){setSelectedEvent(undefined);setEventRun(undefined);setRun(undefined);setSelected(dungeon);setTier(dungeon.difficulties[0]);setShowLoadouts(false);setNotice('');return;}
    setNotice(st("That dungeon source is not currently available in the dungeon catalog."));
  },[dungeons,entry,cachedDungeons,initialDungeonId,onInitialDungeonHandled]);
  const verifiedLoadout=()=>selectableLoadouts.find(item=>item.id==='current')??selectableLoadouts[0];
  const startWithLoadout=(intent:CoopLoadoutIntent)=>void action(async()=>{
    if(entrySource.kind!=='real'){setNotice(clt(language,'intentOnly'));return;}
    if(intent.mode==='live'){
      if(!coopLiveReadyEnabled)throw new Error("Live matchmaking is not enabled yet.");
      await coopClient.joinLive({requestId:coopRequestId(),dungeonId:intent.dungeonId,tier:intent.tier,characterId:intent.characterId,loadoutId:intent.loadoutId,loadoutRevision:intent.loadoutRevision});
      setShowLive(true);return;
    }
    const started=await realCoopQModeSource.start(intent,coopRequestId())
      .catch(reason=>rejectStaleEchoStart(reason,intent.preferredEchoCharacterIds??[],selected!.tierMinLevels[intent.tier]));
    setRun(started.run);
  });
  const continueDungeon=(resolvedTier:CoopTier)=>{
    if(!entry&&entrySource.kind==='real'){
      setNotice(ct(language,'browse.loading'));
      void load(true);
      return;
    }
    setTier(resolvedTier);
    // Always allow the current companion to be reviewed before freezing a dungeon loadout.
    setShowLoadouts(true);
  };
  const selectDungeonCompanion=async(id:string|null)=>{
    if(entrySource.kind!=='real'||!onCommand)throw new Error('Companion selection is unavailable.');
    if(busy)throw new Error('A dungeon action is already in progress.');
    setBusy(true);setNotice('');
    try{
      await onCommand(id?{type:'companion_equip',args:{id}}:{type:'companion_unequip'});
      // Do not promote a previously verified loadout after the companion has changed.
      setEntry(undefined);
      const refreshed=await load(true);
      // Do not reuse a verified pre-change snapshot when the refresh fails.
      setNotice(st(refreshed?'Dungeon companion updated. Verify the refreshed loadout before starting.':'Could not refresh the dungeon loadout. Refresh before starting.'));
    }catch(reason){setNotice(gameErrorText(language,reason,DUNGEONS_UNAVAILABLE));throw reason;}
    finally{setBusy(false);}
  };
  /** Select in the same saved-character slot used by the HP menu. No item is spent here. */
  const selectDungeonHealingPotion=async(id:string)=>{
    if(entrySource.kind!=='real'||!onCommand)throw new Error('Healing potion selection is unavailable.');
    if(busy)throw new Error('A dungeon action is already in progress.');
    setBusy(true);setNotice('');
    try{
      await onCommand({type:'select_healing_potion',args:{id}});
      await onRewardsChanged?.();
      // Refresh the dungeon snapshot after changing the selected potion.
      if(showLoadouts){setEntry(undefined);await load(true);}
      setNotice(st(id==='none'?'Healing potion cleared.':'Dungeon healing potion selected.'));
    }catch(reason){setNotice(gameErrorText(language,reason,DUNGEONS_UNAVAILABLE));throw reason;}
    finally{setBusy(false);}
  };
  const refreshLiveRecruitment=async()=>{const posts=await coopClient.liveRecruitment();setEntry(current=>current?{...current,liveRecruitment:posts}:current);};
  // Re-entry is not a local UI restore. GET /runs/:id is also responsible for
  // settling a server-authorized node whose combat timer elapsed while the app
  // was closed. A browse snapshot may still show the previous room.
  const resumeActiveRun=()=>{
    const runId=entry?.activeRunProjection?.runId??entry?.activeRun?.runId;
    if(!runId)return;
    if(entrySource.kind!=='real'){if(entry?.activeRun)setRun(entry.activeRun);return;}
    void action(async()=>{
      // Reuse the original idempotency key if the app closed during a POST.
      // Never replay a mutation for a different run or a new room choice.
      if(await coopClient.hasPendingForRun(runId)){
        try{await coopClient.retryPending();}
        catch(reason){setNotice(gameErrorText(language,reason,DUNGEONS_UNAVAILABLE));}
      }
      const value=await coopClient.run(runId);
      if('team' in value){acceptRun(value);setSyncError('');return;}
      // Older endpoints may already return the validated presentation form.
      if('roleSlots' in value){setRun(value);setSyncError('');return;}
      throw new Error('Invalid active dungeon run response.');
    });
  };
  function joinRecruitmentSearch(dungeonId:string){const dungeon=dungeons.find(item=>item.id===dungeonId);if(!dungeon?.available){setNotice(st("That dungeon is no longer available for this character."));return;}setMode('live');chooseDungeon(dungeon);}
  function chooseDungeon(dungeon:CoopDungeonView,quickTier?:CoopTier){setSelectedEvent(undefined);setEventRun(undefined);setSelected(dungeon);const firstTier=quickTier&&dungeon.difficulties.includes(quickTier)?quickTier:dungeon.difficulties[0];setTier(firstTier);setNotice('');if(!quickTier)void rememberedCoopTier(characterId,dungeon.id).then(remembered=>{if(remembered&&dungeon.difficulties.includes(remembered))setTier(current=>current===firstTier?remembered:current);});}
  function chooseEvent(expedition:CoopEventExpeditionPreview){setSelected(undefined);setShowLoadouts(false);setRun(undefined);setSelectedEvent(expedition);setNotice('')}
  const retry=pending?<GameButton title={st("Retry pending co-op action")} disabled={busy} onPress={()=>action(async()=>{const value=await coopClient.retryPending();if(value&&typeof value==='object'&&'eventExpeditionId' in value)acceptEventRun(value as CoopEventRunServerProjection);else if(value&&typeof value==='object'&&'team' in value)acceptRun(value as CoopQModeServerProjection);await load();})}/>:null;
  const quickLiveMatch=()=>void action(async()=>{const loadout=verifiedLoadout();if(!loadout)throw new Error("No verified Live-ready loadout is available. Refresh your co-op loadout first.");await coopClient.quickLive({requestId:coopRequestId(),characterId:loadout.characterId,loadoutId:loadout.id,loadoutRevision:loadout.revision});setShowLive(true);});
  // A resumed Solo/NPC run must retain the server-authoritative dungeon and
  // difficulty. Every replay obtains a fresh verified loadout and run identity.
  const repeatQModeRun=async(finished:CoopRunView)=>{
    if(entrySource.kind!=='real'||finished.mode!=='qmode'||!finished.expeditionId||!finished.tier||!['completed','failed'].includes(finished.phase))throw new Error('This dungeon run cannot be restarted.');
    const latest=await coopClient.entry();
    const dungeon=latest.dungeons.find(item=>item.id===finished.expeditionId);
    if(!dungeon?.available||!dungeon.difficulties?.includes(finished.tier))throw new Error('This dungeon or difficulty is no longer available.');
    const loadout=latest.loadouts.find(item=>item.id==='current'&&item.status==='verified'&&item.ready&&item.characterId===characterId);
    if(!loadout)throw new Error('Your dungeon loadout changed. Refresh your equipment before running again.');
    // The completed server projection contains actual character IDs for
    // borrowed Echoes, even after resuming the run on another device.
    // Re-authorize those same allies through the normal start endpoint;
    // never copy their frozen combat stats or submit NPC/controller IDs.
    const preferredEchoCharacterIds=finished.roleSlots.filter(slot=>slot.echo&&!slot.npc).map(slot=>{
      if(!slot.memberId)throw new Error('social_echo_unavailable');
      return slot.memberId;
    });
    const started=await realCoopQModeSource.start({
      mode:'qmode',dungeonId:finished.expeditionId,tier:finished.tier,
      characterId:loadout.characterId,loadoutId:loadout.id,loadoutRevision:loadout.revision,
      ...(preferredEchoCharacterIds.length?{preferredEchoCharacterIds}:{}),
    },coopRequestId());
    if(started.run.runId===finished.runId)throw new Error('Could not create a fresh dungeon run.');
    setRewards([]);setChatMessages([]);setSyncError('');setRun(started.run);
    // Charge budget refresh is nonblocking: never hide the newly created run.
    void load();
  };
  // Live matchmaking and unanimous same-party rematches remain independent.
  const queueAgainAction=run?.mode==='qmode'&&run.expeditionId&&run.tier?{
    label:st("Run again"),
    onPress:()=>void action(()=>repeatQModeRun(run)),
  }:run?.mode==='live'&&coopLiveReadyEnabled&&verifiedLoadout()?{
    label:st("Find new Live party"),
    onPress:()=>void action(async()=>{
      const loadout=verifiedLoadout();
      if(!loadout)throw new Error("A verified Live-ready loadout is required.");
      await coopClient.quickLive({requestId:coopRequestId(),characterId:loadout.characterId,loadoutId:loadout.id,loadoutRevision:loadout.revision});
      setRewards([]);setChatMessages([]);setRun(undefined);setShowLive(true);await load();
    }),
  }:undefined;
  const liveTools=coopLiveReadyEnabled&&entrySource.kind==='real'?<CoopLiveRecruitmentBoard showQuickMatch={false} posts={recruitmentWithIcons} dungeons={dungeons} nowMs={entry?.serverNow??Date.now()} busy={busy} notice={notice}
    onQuickMatch={quickLiveMatch}
    onJoin={joinRecruitmentSearch}
    onPublish={(dungeonId,note)=>action(async()=>{await coopClient.publishLiveRecruitment({requestId:coopRequestId(),dungeonId,note});await refreshLiveRecruitment();setNotice(st("Live LFG posted for 30 minutes."));})}
    onCloseMine={()=>void action(async()=>{await coopClient.closeLiveRecruitment();await refreshLiveRecruitment();setNotice(st("Live LFG removed."));})}
    onRefresh={()=>action(refreshLiveRecruitment)}/>:undefined;
  const refreshDungeonMarksShop=async()=>{
    if(marksShopLoading)return;
    setMarksShopLoading(true);setMarksShopError('');
    try{setMarksShopSnapshot(await coopClient.dungeonMarksShop());}
    catch(error){setMarksShopError(gameErrorText(language,error,'Could not load Dungeon Shop preview.'));}
    finally{setMarksShopLoading(false);}
  };
  if(dungeonMarksShopPreview&&marksShopOpen){
    return <View style={{flex:1,paddingTop:8}}>
      <View style={{paddingHorizontal:16,gap:8,paddingBottom:8}}>
        <GameButton title={st('Back to Dungeons')} tone="secondary" compact onPress={()=>setMarksShopOpen(false)}/>
        {!!marksShopError&&<Text accessibilityRole="alert" style={{color:C.warning}}>{marksShopError}</Text>}
      </View>
      <DungeonMarksShopView snapshot={marksShopSnapshot} busy={marksShopLoading}
        onRefresh={refreshDungeonMarksShop} onRewardsChanged={onRewardsChanged}
        onPurchase={marksShopSnapshot?.shopEnabled?async offerId=>{
          const receipt=await coopClient.purchaseDungeonMarksShop(offerId,coopRequestId());
          // A failed character sync must not turn a committed spend into a purchase error.
          void Promise.resolve().then(()=>onRewardsChanged?.()).catch(()=>{});
          return receipt.status;
        }:undefined}/>
    </View>;
  }
  if(showLive)return <CoopLiveLobby dungeons={dungeons} setupState={state} tonicPreference={tonicPreference} onTonicPreferenceChange={tonicPreference?updateTonicPreference:undefined} onSelectHealingPotion={entrySource.kind==='real'&&onCommand?selectDungeonHealingPotion:undefined} selfPortrait={state.character?profileIconSource(state.character.profileIconId,state.character.classId):undefined} onBack={()=>setShowLive(false)} onRunReady={runId=>{setShowLive(false);void action(async()=>{const projection=await coopClient.run(runId);if(!('team' in projection))throw new Error("Invalid Live run response.");acceptRun(projection);});}}/>;
  if(eventRun){
    const view=runWithIcons!,marks=eventRun.settlement.rewardMarks??0;
    return <View style={{flex:1}}>{retry}<CoopRunOverview language={language} run={view} vipPlus={vipPlus} playbackSpeed={dungeonPlaybackSpeed} onPlaybackSpeedChange={updateDungeonPlaybackSpeed} seasonal eventName={eventRun.eventName} seasonalProgress={eventRun.endurance} practiceOnly={eventRun.practiceOnly===true} notice={notice} syncError={syncError} busy={busy} reduceMotion={state.settings.reduceMotion} onBack={()=>{setEventRun(undefined);void load();}} onRefresh={()=>action(async()=>{await refreshEventRun(eventRun.runId);setSyncError('')})} onChoose={nodeId=>void action(async()=>{if(!eventRun.decisionId||eventRun.decisionRevision===undefined)throw new Error("Refresh this run before choosing.");acceptEventRun(await coopClient.chooseEvent(eventRun.runId,{requestId:coopRequestId(),decisionId:eventRun.decisionId,decisionRevision:eventRun.decisionRevision,optionId:nodeId}));})} terminalAction={eventRun.phase==='completed'?{label:st('Collect {marks} event currency',{marks}),claimed:eventRun.settlement.status==='claimed',completeText:eventRun.practiceOnly?st('Practice clear — no currency payout.'):st('{marks} event currency collected.',{marks}),onPress:()=>void action(async()=>{if(eventRun.practiceOnly)return;acceptEventRun(await coopClient.claimEvent(eventRun.runId));setNotice(st('{marks} event currency and reputation collected.',{marks}));await onRewardsChanged?.();})}:undefined}/></View>;
  }
  if(run)return <View style={{flex:1}}>{retry}<CoopRunOverview key={run.runId} language={language} run={runWithIcons!} vipPlus={vipPlus} playbackSpeed={dungeonPlaybackSpeed} onPlaybackSpeedChange={updateDungeonPlaybackSpeed} myVotedNodeId={myLiveVote?.runId===run.runId&&myLiveVote.decisionId===run.decisionId?myLiveVote.optionId:undefined} selfVoter={state.character?{name:state.character.name,profileIconId:state.character.profileIconId,className:state.character.classId}:undefined} notice={notice} syncError={syncError} busy={busy} rewards={rewards} combatMarks={combatMarkReceipt?.runId===run.runId?combatMarkReceipt.marks:undefined} recipeUnlocks={recipeUnlocks} rewardBudget={entry?.rewardBudget} liveFellowshipRemaining={entry?.liveFellowshipRemaining} chatMessages={chatMessages} onChatSend={run.mode==='live'?async text=>{const response=await coopClient.chat(run.runId,text);setChatMessages(response.messages);}:undefined} reduceMotion={state.settings.reduceMotion} onBack={()=>{setRun(undefined);setChatMessages([]);setRewards([]);void load();}} onRefresh={()=>action(async()=>{await refreshRun(run.runId);if(liveChatVisible){const chat=await coopClient.partyChat(run.runId);if(activeRunId.current===run.runId)setChatMessages(chat.messages);}if(['completed','failed'].includes(run.phase)){const items=await coopClient.rewards(run.runId);if(activeRunId.current===run.runId)setRewards(items);void coopClient.combatMarks(run.runId).then(marks=>{if(activeRunId.current===run.runId)setCombatMarkReceipt({runId:run.runId,marks});}).catch(()=>{});}setSyncError('')})} onChoose={(nodeId,boonId)=>void action(async()=>{if(!run.decisionId||run.decisionRevision===undefined)throw new Error("Refresh this run before choosing.");const body={requestId:coopRequestId(),decisionId:run.decisionId,decisionRevision:run.decisionRevision,optionId:nodeId,...(boonId?{boonId}:{})};const voting=run.mode==='live'&&run.options.length>1;const result=voting?await coopClient.vote(run.runId,body):await coopClient.choose(run.runId,body);if(voting)setMyLiveVote({runId:run.runId,decisionId:run.decisionId,optionId:nodeId});acceptRun(result);})} dungeonTonic={entrySource.kind==='real'?dungeonTonicView(run,state):undefined} onPrepareTonic={entrySource.kind==='real'?potionId=>void action(async()=>{
     acceptRun(await coopClient.prepareTonic(run.runId,potionId));
     refreshConsumableInventory();
    }):undefined} healingPotion={entrySource.kind==='real'?dungeonHealingPotionView(run,state):undefined} onUseHealingPotion={entrySource.kind==='real'?()=>void action(async()=>{
     acceptRun(await coopClient.useHealingPotion(run.runId));
     refreshConsumableInventory();
    }):undefined} onQueueAgain={queueAgainAction} onPartyRematch={run.mode==='live'&&coopLiveReadyEnabled?()=>{setRematchState(undefined);setRematchError('');rematchEntered.current=undefined;setRematchOpen(true);}:undefined} onClaim={id=>action(async()=>{await coopClient.claim(id);pendingRecipeClaim.current={runId:run.runId,baselineState:state,knownIds:[...(state.account.unlockedKnowledgeIds??[])]};await onRewardsChanged?.();await refreshRun(run.runId);const latestRewards=await coopClient.rewards(run.runId);if(activeRunId.current===run.runId)setRewards(latestRewards);await load();})}/><CoopLiveRematchPanel visible={rematchOpen} run={runWithIcons!} status={rematchState} busy={rematchBusy} error={rematchError}
    onReady={()=>respondRematch(true)} onDecline={()=>respondRematch(false)} onClose={()=>setRematchOpen(false)}
    onEnter={()=>{if(rematchState?.runId)void enterRematch(rematchState.runId).catch(error=>setRematchError(gameErrorText(language,error)));}}
   /></View>;
  if(selectedEvent&&selectedEventView&&previousEventScope.current===selectedEventScope)return <CoopEventExpeditionDetails language={language} reduceMotion={state.settings.reduceMotion} event={selectedEventView} currentLevel={state.character?.level??0} notice={notice||error} busy={busy||loading} onRefresh={()=>void load(true)} socialEchoes={socialEchoes} socialEchoLoading={socialEchoLoading} socialEchoError={socialEchoError} onRefreshSocialEchoes={()=>void refreshSocialEchoes(selectedEvent.tierMinLevels?.[0]??selectedEvent.minLevel)} hostClassId={state.character?.classId??''} hostRole={(entry?.loadouts.find(item=>item.id==='current'&&item.status==='verified'&&item.ready)?.role??'damage') as 'tank'|'damage'|'support'} hostCombatPower={dungeonCombatPower} onBack={()=>{setSelectedEvent(undefined);setNotice('')}} onLaunch={(selectedTier,preferredEchoCharacterIds)=>void action(async()=>{
    if(entrySource.kind!=='real'){setNotice(clt(language,'intentOnly'));return;}
    if(selectedEvent.id===FROSTFALL_EXPEDITION_ID&&!selectedEvent.prelaunchPractice&&(!eventLimitBudgetSameDay(entry?.serverNow,utcEventDay(Date.now()))||selectedEventView.status!=='available'||selectedEventView.rewardedClearsRemaining===undefined)){await load(true);return;}
    const loadout=entry?.loadouts.find(item=>item.id==='current'&&item.status==='verified'&&item.ready)??entry?.loadouts.find(item=>item.status==='verified'&&item.ready);
    if(!loadout)throw new Error("No verified expedition-ready loadout is available. Refresh your co-op loadout first.");
    const started=await coopClient.startEvent({requestId:coopRequestId(),eventExpeditionId:selectedEvent.id,tier:selectedTier,characterId:loadout.characterId,loadoutId:loadout.id,loadoutRevision:loadout.revision,...(preferredEchoCharacterIds?.length?{preferredEchoCharacterIds}:{}),...(selectedEvent.prelaunchPractice?{prelaunchPractice:true as const}:{})})
      .catch(reason=>rejectStaleEchoStart(reason,preferredEchoCharacterIds??[],selectedEvent.tierMinLevels?.[0]??selectedEvent.minLevel));
    setSelectedEvent(undefined);acceptEventRun(started);
  })}/>;
  if(selected&&showLoadouts&&tier&&state.character)return <View style={{flex:1}}>{retry}<CoopLoadoutSelection state={state} language={language} dungeonId={selected.id} dungeonName={selected.name} tier={tier} mode={mode} loadouts={entry?.loadouts??[]} notice={notice} refreshing={loading||busy} onBack={()=>{setShowLoadouts(false);setNotice('')}} onRefresh={()=>load(true)} onIntent={startWithLoadout} possibleCounterIds={selected.companionCounterIds} onEquipCompanion={entrySource.kind==='real'&&onCommand?selectDungeonCompanion:undefined} tonicPreference={tonicPreference} onTonicPreferenceChange={tonicPreference?updateTonicPreference:undefined} onSelectHealingPotion={entrySource.kind==='real'&&onCommand?selectDungeonHealingPotion:undefined} socialEchoes={socialEchoes} socialEchoLoading={socialEchoLoading} socialEchoError={socialEchoError} onRefreshSocialEchoes={()=>selected&&tier&&void refreshSocialEchoes(selected.tierMinLevels[tier])}/></View>;
  if(selected)return <CoopDungeonDetails language={language} guideScope={characterId??''} dungeon={selected} currentLevel={state.character?.level??0} currentPower={dungeonCombatPower} mode={mode} tier={tier} readyToStart={entrySource.kind==='real'&&selectableLoadouts.length===1} onRefreshRequirements={()=>void load(true)} busy={busy||pending||loading} liveFellowshipRemaining={entry?.liveFellowshipRemaining} rewardBudget={entry?.rewardBudget} notice={notice||error} onBack={()=>{setSelected(undefined);setNotice('')}} onTier={next=>{setTier(next);setNotice('');if(selected)void rememberCoopTier(characterId,selected.id,next);}} onContinue={continueDungeon}/>;
  if(showShop)return <View style={{flex:1,padding:16,gap:12}}><ExpeditionShopPanel onBack={()=>setShowShop(false)} onRewardsChanged={onRewardsChanged} onCommand={onCommand}/></View>;
   const weeklyQuestPanel=entrySource.kind==='real'&&characterId&&(state.character?.level??0)>=10?<DungeonWeeklyQuestPanel language={language} quest={weeklyQuest} loading={weeklyQuestLoading} error={weeklyQuestError} busy={weeklyQuestClaiming||busy||pending} onRefresh={()=>void refreshDungeonWeeklyQuest()} onClaim={()=>void claimDungeonWeeklyQuest()}/>:undefined;
  return <View style={{flex:1}}>
    {retry}
    {dungeonMarksShopPreview&&entrySource.kind==='real'?<View style={{paddingHorizontal:16,paddingTop:6,paddingBottom:4}}>
      <GameButton compact tone="secondary" title={st('Dungeon Marks Shop (Preview)')} onPress={()=>{setMarksShopOpen(true);void refreshDungeonMarksShop();}}/>
    </View>:null}
    <CoopDungeonList guideScope={characterId??''} currentLevel={state.character?.level??0} currentPower={dungeonCombatPower} onShop={()=>setShowShop(true)} onOpenChat={onOpenChat} language={language} mode={mode} liveAvailable={entrySource.kind!=='real'||coopLiveReadyEnabled} onMode={next=>{setMode(next);setNotice('')}} dungeons={dungeons} eventExpeditions={activeEventExpeditions} loading={loading} error={error} notice={notice} activeRun={entry?.activeRun} liveTools={liveTools} weeklyQuestPanel={weeklyQuestPanel} onQuickMatch={coopLiveReadyEnabled&&entrySource.kind==='real'?quickLiveMatch:undefined} quickMatchBusy={busy||loading||pending} onBack={onClose} onRetry={()=>load()} onSelect={chooseDungeon} onSelectEvent={chooseEvent} onResume={()=>{if(entry?.activeEventRunProjection){setRun(undefined);setEventRun(entry.activeEventRunProjection);return;}resumeActiveRun()}}/>
  </View>;
}
