import AsyncStorage from '@react-native-async-storage/async-storage';
import {useGameplayText} from '../i18n/gameplay';
import {accountDuration} from '../i18n/account';
import {recentScreenText} from '../i18n/recent-screens';
import {useHapticsPreference} from '../storage/haptics';
import {MusicSettingsPanel} from '../components/MusicSettingsPanel';
import {defaultVisibleWorldChatIndex} from '../core/world-chat-visibility';
import {CHAT_TRANSLATION_RELEASED} from '../core/release-flags';
import {chatTranslationPrivacy} from '../i18n/chat-translation-privacy';
import {appBuildText} from '../i18n/app-build';
import {APP_BUILD_INFO} from '../app-build';
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {useCombatEffectQualityV2,setCombatEffectQualityV2} from '../storage/combat-effect-preferences-v2';
import {Linking,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions,type ScrollViewInstance} from 'react-native';
import {GameButton} from '../components/GameButton';
import {ConfirmModal} from '../components/ConfirmModal';
import {SettingToggle} from '../components/SettingToggle';
import {dungeonReminderEnabled,registerDungeonReminderTimeZone,setDungeonReminderEnabled} from '../online/dungeon-weekly-reminder';
import {Panel} from '../components/Panel';
import {SectionHeadingV2} from '../components/GameUiV2';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {DeveloperTools} from '../components/DeveloperTools';
import {OnlineAccountPanel} from '../components/OnlineAccountPanel';
import {OnlineAccountDeletionPanel} from '../components/OnlineAccountDeletionPanel';
import {RemembranceChroniclePanel} from '../components/RemembranceFestival';
import type {ChronicleView} from '../content/remembrance-view';
import {remembranceText} from '../i18n/remembrance';
import {SaveTransferPanel} from '../components/SaveTransferPanel';
import {GameState} from '../core/types';
import type {SettingsPatch} from '../core/game-commands';
import {spacing,typography,UI_THEMES,equipmentTheme,type ThemeColors,type UiThemeId} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {LANGUAGE_NAMES,SUPPORTED_LANGUAGES,t} from '../i18n';
import {GameGuidePanel} from '../components/GameGuidePanel';
import {ChatEmotePicker} from '../components/ChatEmotePicker';
import {GuideTopicModal} from '../components/GuideTopicModal';
import {acknowledgeGameGuide,guideDefinition,unlockedGameGuide} from '../core/onboarding';
import {createGameGuideReadPreferenceStore} from '../core/game-guide-read-preferences';
import {offlineCapBreakdown} from '../core/game';
import {activityQueueCrossRegionAllowed} from '../core/activity-queue';
import type {GameGuideId,GameGuideDestination,GameGuideAction} from '../core/onboarding';

type Props={
  remembranceArchive?:Extract<ChronicleView,{status:'ready'}>;
  initialSection?:SettingsSection;
  quickResourceTravel?:boolean;
  onQuickResourceTravelChange?:(value:boolean)=>boolean|void|Promise<boolean|void>;
  focusChatEmotes?:boolean;
  onChatEmotesFocusHandled?:()=>void;
  onSectionChange?:(section:SettingsSection|undefined)=>void;
  onNavigateGuide?:(destination:GameGuideDestination,action?:GameGuideAction)=>void;
  onStartMainScreenTour?:()=>void;
  onResumeTutorial?:()=>void;
  onOpenUpdates?:()=>void;
  online?:boolean;
  state:GameState;
  onLanguage:(language:GameState['settings']['language'])=>void;
  onReset:()=>void;
  onChange:(next:GameState)=>void;
  onSettingsPatch?:(patch:SettingsPatch)=>Promise<boolean>;
  /** Preview a palette immediately; persist it independently of gameplay state updates. */
  onUiThemeChange?:(themeId:UiThemeId)=>void;
  uiThemeId?:UiThemeId;
  /** Legacy caller compatibility; activity Stop is available on the activity bar instead. */
  onStopActivity?:()=>Promise<void>;
  onExport:()=>Promise<void>;
  onImport:(raw:string)=>Promise<void>;
  onOpenCoopUiGallery?:()=>void;
};
// Legacy section IDs remain accepted for existing navigation context; Store is now a separate Account destination.
export type SettingsSection='gameplay'|'chat'|'display'|'appearance'|'accessibility'|'sound'|'account'|'store'|'data'|'guide'|'developer';
const normalizeSettingsSection=(value?:SettingsSection):SettingsSection=>value==='appearance'||value==='accessibility'?'display':value==='store'?'account':value??'account';
const PRIVACY_POLICY_URL='https://elroynbenjamins.github.io/veldryn/privacy/';
const guideReadPreferences=createGameGuideReadPreferenceStore(AsyncStorage);
const openExternal=(url:string)=>{void Linking.openURL(url)};
function SettingsGroup({children}:{children:ReactNode}){return <Panel flat>{children}</Panel>}
function SettingChip({label,selected,onPress}:{label:string;selected:boolean;onPress:()=>void}){const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);return <Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={onPress} style={({pressed})=>[s.chip,selected&&s.chipSelected,pressed&&s.pressed]}><Text style={[s.chipText,selected&&s.chipTextSelected]}>{selected?'✓ ':''}{label}</Text></Pressable>}
function ThemeChoice({id,selected,onPress}:{id:UiThemeId;selected:boolean;onPress:()=>void}){
const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),p=UI_THEMES[id];return <Pressable accessibilityRole="button" accessibilityLabel={p.name} accessibilityState={{selected}} onPress={onPress} style={({pressed})=>[s.themeChoice,{backgroundColor:p.panel,borderColor:selected?p.selectionLine:p.line},pressed&&s.pressed]}><View style={s.themeChoiceHead}><View style={s.flex}><Text style={[s.themeChoiceName,{color:p.text}]}>{p.name}</Text></View>{selected?<Text style={[s.themeCheck,{color:p.selectionLine}]}>✓</Text>:null}</View><View style={s.swatches}>{[p.bg,p.panelRaised,p.accent,p.selectionLine,p.good,p.bad].map((color,index)=><View key={index} style={[s.swatch,{backgroundColor:color,borderColor:p.line}]}/>)}</View></Pressable>}

export function SettingsScreen({remembranceArchive,state,onLanguage,onReset,onChange,onSettingsPatch,onExport,onImport,onOpenCoopUiGallery,onOpenUpdates,initialSection,focusChatEmotes=false,onChatEmotesFocusHandled,onSectionChange,onNavigateGuide,onStartMainScreenTour,onResumeTutorial,onUiThemeChange,uiThemeId,online=false,quickResourceTravel=false,onQuickResourceTravelChange}:Props){
 const language=state.settings.language;
 const {gt}=useGameplayText();
 const [travelPreferenceBusy,setTravelPreferenceBusy]=useState(false);
 const travelPreferenceBusyRef=useRef(false);
 const [hapticsOn,setHapticsOn]=useHapticsPreference();
 const reminderScope=online?(state.account.longTermAccountScopeId||state.character?.id||String(state.createdAtMs)):'';
 const [reminderPreference,setReminderPreference]=useState<{scope:string;status:'loading'|'ready'|'saving'|'error';enabled:boolean}>({scope:'',status:'loading',enabled:false});
 const [reminderRetry,setReminderRetry]=useState(0);
 const reminderRequest=useRef<{scope:string;busy:boolean}|null>(null);
 useEffect(()=>{
   if(!reminderScope)return;
   const request={scope:reminderScope,busy:true};
   reminderRequest.current=request;
   setReminderPreference({scope:reminderScope,status:'loading',enabled:false});
   // Time zone registration is best effort; a failure must not block reading the preference.
   void registerDungeonReminderTimeZone().catch(()=>{});
   void dungeonReminderEnabled().then(enabled=>{
     if(reminderRequest.current===request)setReminderPreference({scope:reminderScope,status:'ready',enabled});
   }).catch(()=>{
     if(reminderRequest.current===request)setReminderPreference({scope:reminderScope,status:'error',enabled:false});
   }).finally(()=>{request.busy=false;});
   return()=>{if(reminderRequest.current===request)reminderRequest.current=null;};
 },[reminderScope,reminderRetry]);
 const reminderReady=!!reminderScope&&reminderPreference.scope===reminderScope&&reminderPreference.status==='ready';
 const reminderError=!!reminderScope&&reminderPreference.scope===reminderScope&&reminderPreference.status==='error';
 const changeDungeonReminder=async(enabled:boolean)=>{
   const request=reminderRequest.current;
   if(!reminderReady||!request||request.scope!==reminderScope||request.busy)return;
   request.busy=true;
   setReminderPreference(previous=>({...previous,status:'saving'}));
   try{
     await setDungeonReminderEnabled(enabled);
     if(reminderRequest.current!==request)return;
     const confirmed=await dungeonReminderEnabled();
     if(reminderRequest.current!==request)return;
     if(confirmed!==enabled)throw new Error('Reminder preference readback mismatch');
     setReminderPreference({scope:reminderScope,status:'ready',enabled:confirmed});
   }catch{
     if(reminderRequest.current===request)setReminderPreference({scope:reminderScope,status:'error',enabled:false});
   }finally{request.busy=false;}
 };

 const a=(text:string,params?:Record<string,string|number>)=>recentScreenText(language,text,params);
 const combatEffectQuality=useCombatEffectQualityV2();
 const showCombatEffectSettings=__DEV__&&process.env.EXPO_PUBLIC_COMBAT_FORMATION_V2_REVIEW==='1';

  const theme=useGameTheme(),s=useMemo(()=>makeStyles(theme),[theme]);
  const [selectedSection,setSelectedSection]=useState<SettingsSection>(normalizeSettingsSection(initialSection));
  const setSection=(next:SettingsSection)=>{const normalized=normalizeSettingsSection(next);setSelectedSection(normalized);onSectionChange?.(normalized);};
  // Respect deep links to Settings while normalizing retired section IDs.
  useEffect(()=>{setSelectedSection(normalizeSettingsSection(initialSection));},[initialSection]);
  const [guideId,setGuideId]=useState<GameGuideId>();
  const guideScope=state.account.longTermAccountScopeId||state.character?.id||String(state.createdAtMs);
  const [localGuideRead,setLocalGuideRead]=useState<{scope:string;ids:GameGuideId[]}>({scope:'',ids:[]});
  useEffect(()=>{
    if(!online)return;
    let active=true;
    void guideReadPreferences.load(guideScope).then(ids=>{
      if(active)setLocalGuideRead(previous=>({scope:guideScope,ids:[...new Set([...(previous.scope===guideScope?previous.ids:[]),...ids])]}));
    });
    return()=>{active=false};
  },[guideScope,online]);
  const openGuide=(id:GameGuideId)=>{
    setGuideId(id);
    // A locked topic may be previewed for information, but must never mark progression unlocked.
    if(!guideDefinition(id).unlock(state))return;
    if(online){
      setLocalGuideRead(previous=>({scope:guideScope,ids:[...new Set([...(previous.scope===guideScope?previous.ids:[]),id])]}));
      void guideReadPreferences.markRead(guideScope,id);
    }else onChange(acknowledgeGameGuide(state,id,true));
  };
  const availableGuideIds=unlockedGameGuide(state).map(entry=>entry.id);
  const guideIndex=guideId?availableGuideIds.indexOf(guideId):-1;
  const [showAfkDetails,setShowAfkDetails]=useState(false),[showEmotes,setShowEmotes]=useState(focusChatEmotes),[showDeleteControls,setShowDeleteControls]=useState(false);
  const [confirmDefaults,setConfirmDefaults]=useState(false),[confirmDelete,setConfirmDelete]=useState(false);
  const {width,fontScale}=useWindowDimensions(),phone=width<768;
  const germanSettingsWide=(language==='de'&&width<=340)||Math.max(fontScale,state.settings.textScale)>=1.2;
  const section=selectedSection;
  const navigationStyles=useMemo(()=>makeNavigationStyles(theme),[theme]);
  const sections:SettingsSection[]=['account','gameplay','chat','display','sound','data'];
  const sectionLabel=(value:SettingsSection)=>value==='guide'?a('Help & Guide'):value==='data'?a('Data & Privacy'):value==='display'?a('Display'):value==='sound'?a('Sound'):a(value.charAt(0).toUpperCase()+value.slice(1));
  const sectionDescription=(value:SettingsSection)=>value==='gameplay'?a('Combat and activity queue.'):value==='chat'?a('Chat dock, channels and emotes.'):value==='display'?a('Themes, numbers, motion and language.'):value==='sound'?a('Choose a theme or mute individual areas.'):value==='account'?a('Account and sign-in.'):value==='data'?a('Backups and privacy.'):value==='guide'?a('Interactive game guides and tutorials.'):a('Development tools.');
  const scrollRef=useRef<ScrollViewInstance>(null),scrollPositions=useRef<Record<string,number>>({}),restoredPage=useRef<string|undefined>(undefined),emotesOffset=useRef<number|undefined>(undefined);
  const pageKey=(phone?'phone:':'wide:')+(section??'index');
  const scrollToEmotes=()=>{if(!focusChatEmotes||emotesOffset.current===undefined)return;
    const y=Math.max(0,emotesOffset.current-16);
    scrollRef.current?.scrollTo({y,animated:false});
    scrollPositions.current[pageKey]=y;
    restoredPage.current=pageKey;
    onChatEmotesFocusHandled?.();
  };
  const restoreScroll=()=>{if(focusChatEmotes){scrollToEmotes();return;}if(restoredPage.current===pageKey)return;scrollRef.current?.scrollTo({y:scrollPositions.current[pageKey]??0,animated:false});restoredPage.current=pageKey;};
  useEffect(()=>{if(focusChatEmotes){setSelectedSection('chat');setShowEmotes(true)}},[focusChatEmotes]);
  const afk=offlineCapBreakdown(state),premiumRegionQueue=activityQueueCrossRegionAllowed(state);
  const savingSettingsRef=useRef(false);
  const [savingSettings,setSavingSettings]=useState(false),[settingsSaveFailed,setSettingsSaveFailed]=useState(false);
  const update=async(partial:SettingsPatch):Promise<boolean>=>{
    if(savingSettingsRef.current)return false;
    savingSettingsRef.current=true;setSavingSettings(true);setSettingsSaveFailed(false);
    try{
      const saved=onSettingsPatch?await onSettingsPatch(partial):(await onChange({...state,settings:{...state.settings,...partial}}),true);
      if(!saved)setSettingsSaveFailed(true);
      return saved;
    }catch{setSettingsSaveFailed(true);return false;}
    finally{savingSettingsRef.current=false;setSavingSettings(false);}
  };
  const saveResourceTravel=async(value:boolean):Promise<boolean>=>{
    if(!onQuickResourceTravelChange||travelPreferenceBusyRef.current)return false;
    travelPreferenceBusyRef.current=true;setTravelPreferenceBusy(true);setSettingsSaveFailed(false);
    try{
      const saved=await onQuickResourceTravelChange(value);
      if(saved===false){setSettingsSaveFailed(true);return false;}
      return true;
    }catch{setSettingsSaveFailed(true);return false;}
    finally{travelPreferenceBusyRef.current=false;setTravelPreferenceBusy(false);}
  };
  const restoreDefaults=async()=>{if(await update({autoEatThresholdPct:40,stopCombatWhenOutOfFood:true,autoTravelQueuedActivities:false})&&onQuickResourceTravelChange)await saveResourceTravel(false);};
  return <View style={navigationStyles.screen}>
    <ScrollView showsHorizontalScrollIndicator={false} key={pageKey} ref={scrollRef} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" onContentSizeChange={restoreScroll} onScroll={event=>{if(restoredPage.current===pageKey)scrollPositions.current[pageKey]=event.nativeEvent.contentOffset.y;}} scrollEventThrottle={16} contentContainerStyle={[s.root,{backgroundColor:theme.bg}]} showsVerticalScrollIndicator={false}>
    <View style={navigationStyles.settingsHeader}>
    <View style={navigationStyles.settingsHeadingRow}><Text accessibilityRole="header" style={navigationStyles.settingsTitle}>{t(language,'settings.title')}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={a('Help & Guide')} accessibilityState={{selected:section==='guide'}} onPress={()=>setSection('guide')} style={({pressed})=>[navigationStyles.shortcut,section==='guide'&&navigationStyles.shortcutSelected,pressed&&s.pressed]}>
        <Text style={navigationStyles.shortcutText}>{a('Help & Guide')}</Text>
      </Pressable>
    </View>
    <View style={navigationStyles.categoryGrid}>
      {sections.map(value=><Pressable key={value} accessibilityRole="button" accessibilityLabel={sectionLabel(value)} accessibilityHint={sectionDescription(value)} accessibilityState={{selected:section===value}} onPress={()=>setSection(value)} style={({pressed})=>[navigationStyles.categoryTile,germanSettingsWide&&navigationStyles.categoryTileWide,section===value&&navigationStyles.categorySelected,pressed&&s.pressed]}>
        <Text numberOfLines={language==='de'||germanSettingsWide?undefined:1} style={[navigationStyles.categoryTileText,section===value&&navigationStyles.categorySelectedText]}>{sectionLabel(value)}</Text>
      </Pressable>)}
    </View>
    </View>
    {savingSettings?<Text accessibilityLiveRegion="polite" style={{color:theme.muted}}>{a('Saving settings…')}</Text>:null}
    {settingsSaveFailed?<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{color:theme.bad}}>{a('Settings save was not confirmed. Please try again.')}</Text>:null}
    {section==='display'&&<SettingsGroup><SectionHeadingV2 domain="social">{a("Interface theme")}</SectionHeadingV2><View style={s.themeList}>{(['obsidian','onyx','ember','ivory'] as const).map(id=><ThemeChoice key={id} id={id} selected={(uiThemeId??state.settings.uiTheme??'obsidian')===id} onPress={()=>onUiThemeChange?onUiThemeChange(id):update({uiTheme:id})}/>)}</View></SettingsGroup>}
    {section==='guide'&&<GameGuidePanel state={state} seenGuideIds={online&&localGuideRead.scope===guideScope?localGuideRead.ids:undefined} onStartTour={onStartMainScreenTour} onResumeTutorial={onResumeTutorial} onOpen={openGuide}/>}
    {section==='account'&&<><SettingsGroup>
      <Text style={[s.sub,{color:theme.muted}]}>{a('Character: {name} · {save}',{name:state.character?.name??a('Not created yet'),save:a(online?'Online save':'Local save')})}</Text>

    </SettingsGroup>
    <OnlineAccountPanel state={state}/>{online&&remembranceArchive?<SettingsGroup><SectionHeadingV2 domain="social">{remembranceText(language,'chronicle')} · {remembranceArchive.year}</SectionHeadingV2><RemembranceChroniclePanel view={remembranceArchive} reduceMotion={state.settings.reduceMotion}/></SettingsGroup>:null}</>}
    {section==='gameplay'&&<><SettingsGroup>
      <View style={s.afkBox}><View style={s.afkHead}><Text style={[s.settingLabel,{color:theme.text,marginTop:0}]}>{a("AFK reserve")}</Text><Text style={[s.afkValue,{color:theme.good}]}>{accountDuration(language,afk.hours*3600)}</Text></View><Pressable accessibilityRole="button" accessibilityState={{expanded:showAfkDetails}} onPress={()=>setShowAfkDetails(value=>!value)} style={({pressed})=>[s.disclosure,pressed&&s.pressed]}><Text style={s.disclosureLabel}>{a("AFK details")}</Text></Pressable>{showAfkDetails?<View style={s.detailStack}><Text style={[s.muted,{color:theme.muted}]}>{a('{base}h base · up to {free}h through progression · {max}h maximum',{base:afk.baseHours,free:afk.freeMaxHours,max:afk.maxHours})}</Text><Text style={[s.muted,{color:theme.muted}]}>{a("Earned milestones include class, quest, boss, guild and character-slot progression through slot #5.")}</Text><Text style={[s.afkPaid,{color:theme.info}]}>{a("Final +6h: VIP +2h · VIP+ +2h extra · Supporter +2h")}</Text></View>:null}</View>
      <Text style={[s.settingLabel,{color:theme.text}]}>{a("Auto-eat threshold")}</Text><View style={s.choices}>{([20,40,60,80] as const).map(threshold=><SettingChip key={threshold} label={a('{percent}% HP',{percent:threshold})} selected={state.settings.autoEatThresholdPct===threshold} onPress={()=>update({autoEatThresholdPct:threshold})}/>)}</View>
      <SettingToggle language={language} label={a("Stop combat when out of food")} value={state.settings.stopCombatWhenOutOfFood} onValueChange={value=>update({stopCombatWhenOutOfFood:value})}/>
      {onQuickResourceTravelChange?<View><Text style={[s.settingLabel,{color:theme.text}]}>{gt('Resource travel behavior')}</Text><View style={s.choices}><SettingChip label={gt('Guided travel')} selected={!quickResourceTravel} onPress={()=>{if(!travelPreferenceBusy)void saveResourceTravel(false);}}/><SettingChip label={gt('Quick travel')} selected={quickResourceTravel} onPress={()=>{if(!travelPreferenceBusy)void saveResourceTravel(true);}}/></View><Text style={[s.muted,{color:theme.muted}]}>{quickResourceTravel?gt('Selecting a travel-ready gathering resource travels and starts it immediately.'):gt('Review the exact destination before travelling. This is the default.')}</Text></View>:null}
      <SettingToggle language={language} label={a("Auto-travel between queued activities")} description={premiumRegionQueue?a("Switch to already-unlocked regions after a safe queue handoff."):a("Requires VIP, VIP+ or Supporter.")}
        value={premiumRegionQueue&&state.settings.autoTravelQueuedActivities===true} disabled={!premiumRegionQueue} onValueChange={value=>update({autoTravelQueuedActivities:value})}/>
      <SettingToggle language={language} label={a("Saturday dungeon reminder")} description={a("Remind me at 10:00 AM local time on Saturday when dungeon charges and enhanced rewards remain.")} value={!!reminderScope&&reminderPreference.scope===reminderScope&&reminderPreference.enabled} disabled={!reminderReady} onValueChange={value=>{void changeDungeonReminder(value);}}/>
      {reminderScope&&!reminderReady?<View style={s.detailStack}>
        <Text accessibilityLiveRegion="polite" style={[s.muted,{color:reminderError?theme.bad:theme.muted}]}>{reminderError?a('Reminder setting could not be confirmed.'):reminderPreference.scope===reminderScope&&reminderPreference.status==='saving'?a('Saving…'):a('Loading…')}</Text>
        {reminderError?<GameButton compact title={a('Retry')} tone="secondary" onPress={()=>setReminderRetry(previous=>previous+1)}/>:null}
      </View>:null}
      <GameButton compact title={a("Restore gameplay defaults")} tone="secondary" onPress={()=>setConfirmDefaults(true)}/>
    </SettingsGroup>
    </>}
    {section==='chat'&&<><SettingsGroup>
      <SettingToggle language={language} label={a("Show chat")} description={a("Show the chat dock while playing.")} value={state.settings.autoJoinWorldChat!==false} onValueChange={autoJoinWorldChat=>update({autoJoinWorldChat})}/>
      {state.settings.autoJoinWorldChat!==false?<View style={s.chatSettings}>
        <Text style={[s.settingLabel,{color:theme.text}]}>{a("Collapsed chat preview")}</Text>
        <View style={s.choices}>{([1,2,3] as const).map(lines=><SettingChip key={lines} label={lines===1?a("1 line · compact"):a('{count} lines',{count:lines})} selected={(state.settings.chatDockLines??1)===lines} onPress={()=>update({chatDockLines:lines})}/>)}</View>
        <Text style={[s.settingLabel,{color:theme.text}]}>{a("Default World channel")}</Text>
        <View style={s.choices}>{([{id:1,label:'English'},{id:2,label:'Spanish'},{id:3,label:'French'},{id:4,label:'World'}] as const).map(channel=><SettingChip key={channel.id} label={channel.label} selected={defaultVisibleWorldChatIndex(state.settings.defaultWorldChat)+1===channel.id} onPress={()=>update({defaultWorldChat:channel.id})}/>)}</View>
      </View>:null}
    </SettingsGroup>
    {CHAT_TRANSLATION_RELEASED?<SettingsGroup><SectionHeadingV2 domain="social">{chatTranslationPrivacy(language).title}</SectionHeadingV2><Text style={[s.muted,{color:theme.muted}]}>{chatTranslationPrivacy(language).description}</Text></SettingsGroup>:null}
    <View onLayout={event=>{emotesOffset.current=event.nativeEvent.layout.y;scrollToEmotes();}}><SettingsGroup><Pressable accessibilityRole="button" accessibilityState={{expanded:showEmotes}} onPress={()=>setShowEmotes(value=>!value)} style={({pressed})=>[s.disclosure,pressed&&s.pressed]}>
        <View style={s.flex}><SectionHeadingV2 domain="social">{a("Chat emotes")}</SectionHeadingV2><Text style={[s.muted,{color:theme.muted}]}>{a("Choose the five emotes available from the chat composer.")}</Text></View>
        
      </Pressable>
      {showEmotes?<View style={s.detailStack}><ChatEmotePicker settingsMode initiallyOpen={focusChatEmotes} unlockedIds={state.account.unlockedEmoteIds} trayIds={state.settings.chatEmoteTrayIds} bodyPresentation={state.character?.bodyPresentation} onPick={()=>{}} onTrayChange={async chatEmoteTrayIds=>{if(!await update({chatEmoteTrayIds}))throw new Error('Emote tray could not be saved. Please try again.');}}/></View>:null}
    </SettingsGroup></View></>}
    {section==='sound'&&<MusicSettingsPanel language={language}/>}
    {section==='display'&&<>
    <SettingsGroup>
      <Text style={[s.settingLabel,{color:theme.text,marginTop:0}]}>{a("Number display")}</Text><View style={s.choices}>{(['abbreviated','exact'] as const).map(mode=><SettingChip key={mode} label={mode==='abbreviated'?a("Abbreviated · 1.2K"):a("Exact · 1,200")} selected={state.settings.numberMode===mode} onPress={()=>update({numberMode:mode})}/>)}</View>

      <SectionHeadingV2 domain="social">{t(state.settings.language,'settings.accessibility')}</SectionHeadingV2>
      <Text style={[s.muted,{color:theme.muted}]}>{a("Text size follows your device settings.")}</Text>
      {showCombatEffectSettings?<View>
        <Text style={[s.settingLabel,{color:theme.text}]}>{a('Combat effects (2.0 preview)')}</Text>
        <View style={s.choices}>{(['off','minimal','standard','enhanced'] as const).map(quality=><SettingChip key={quality} label={a(quality==='off'?'Off':quality==='minimal'?'Minimal':quality==='standard'?'Standard':'Enhanced')} selected={combatEffectQuality===quality} onPress={()=>void setCombatEffectQualityV2(quality)}/>)}</View>
        <Text style={[s.muted,{color:theme.muted}]}>{a('Saved on this device. Health and status information stay visible. Reduced motion takes priority.')}</Text>
      </View>:null}
      <SettingToggle language={language} label={a("Reduced motion")} description={a("Disable repeating combat and progress effects.")} value={state.settings.reduceMotion} onValueChange={value=>update({reduceMotion:value})}/>
      <SettingToggle language={language} label={a("Haptic feedback")} description={a("Vibrate on big combat moments, such as boss specials and finishing blows.")} value={hapticsOn} onValueChange={setHapticsOn}/>
    </SettingsGroup>
    <SettingsGroup>
      <SectionHeadingV2 domain="social">{a('Sound')}</SectionHeadingV2>
      <Text style={[s.muted,{color:theme.muted}]}>{a('Choose a theme or mute individual areas.')}</Text>
      <GameButton compact title={a('Music & Audio')} tone="secondary" onPress={()=>setSection('sound')}/>
    </SettingsGroup>
    <SettingsGroup>
      <SectionHeadingV2 domain="social">{t(state.settings.language,'settings.language')}</SectionHeadingV2>
      
      <View style={s.languageGrid}>{SUPPORTED_LANGUAGES.map(id=><SettingChip key={id} label={LANGUAGE_NAMES[id]} selected={state.settings.language===id} onPress={()=>{if(onSettingsPatch)void update({language:id});else onLanguage(id);}}/>)}</View>
      {(state.settings.language==='ru'||state.settings.language==='tr'||state.settings.language==='id')&&<Text style={[s.muted,{color:theme.muted,marginTop:8}]}>{t(state.settings.language,'settings.languageStatus')}</Text>}
    </SettingsGroup></>}
    {section==='data'&&<>
      {online?<SettingsGroup>
        <SectionHeadingV2 domain="social">{a("Save backup")}</SectionHeadingV2>
        <Text style={[s.muted,{color:theme.muted}]}>{a("Your progress is saved after every successful action.")}</Text>
        <GameButton title={a("Export a copy of my online save")} tone="secondary" onPress={()=>onExport()}/>
      </SettingsGroup>:<SaveTransferPanel language={language} onExport={onExport} onImport={onImport} reduceMotion={state.settings.reduceMotion}/>}
      <SettingsGroup>
        <SectionHeadingV2 domain="social">{t(state.settings.language,'settings.privacy')}</SectionHeadingV2>
        <Text style={[s.sub,{color:theme.muted}]}>{online?a("Your account and gameplay progress are stored on VELDRYN servers. Your older local save stays on this device."):a("Offline progress remains on this device. Local progress cannot be uploaded as online rewards.")}</Text>
        {CHAT_TRANSLATION_RELEASED?<Text style={[s.sub,{color:theme.muted}]}>{chatTranslationPrivacy(language).description}</Text>:null}
        <GameButton title={a("Privacy Policy")} tone="secondary" onPress={()=>openExternal(PRIVACY_POLICY_URL)}/>
      </SettingsGroup>
      {online&&<OnlineAccountDeletionPanel language={language}/>}
      {!online?<SettingsGroup>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:showDeleteControls}} onPress={()=>setShowDeleteControls(value=>!value)} style={({pressed})=>[s.disclosure,pressed&&s.pressed]}>
          <Text style={[s.disclosureLabel,{color:theme.bad}]}>{a("Delete local save")}</Text>
          
        </Pressable>
        {showDeleteControls?<View style={s.detailStack}>
          <Text style={[s.sub,{color:theme.muted}]}>{a("Deleting your local save removes progress stored on this device.")}</Text>
          <GameButton title={a("Delete local save")} tone="danger" onPress={()=>setConfirmDelete(true)}/>
        </View>:null}
      </SettingsGroup>:null}
    </>}
    {section==='developer'&&__DEV__&&!online&&<DeveloperTools state={state} onChange={onChange} onOpenCoopUiGallery={onOpenCoopUiGallery}/>}
    {__DEV__&&!online&&<GameButton compact title={a('Developer tools')} tone="secondary" onPress={()=>setSection('developer')}/>}
    {section==='account'?<View style={s.footerLinks}>{onOpenUpdates?<GameButton compact title={a("What's New & Updates")} tone="secondary" onPress={onOpenUpdates}/>:null}<GameButton compact title={a("Privacy Policy")} tone="secondary" onPress={()=>openExternal(PRIVACY_POLICY_URL)}/></View>:null}
    {section==='account'?<View>
      <Text selectable style={s.sub}>{appBuildText(language,'version',{version:APP_BUILD_INFO.version})}{APP_BUILD_INFO.buildNumber?` · ${appBuildText(language,'build',{build:APP_BUILD_INFO.buildNumber})}`:''}</Text>
      <Text selectable style={s.sub}>{appBuildText(language,'channel',{channel:APP_BUILD_INFO.releaseChannel})}</Text>
      {APP_BUILD_INFO.sourceCommit?<Text selectable style={s.sub}>{appBuildText(language,'source',{source:APP_BUILD_INFO.sourceCommit})}</Text>:null}
    </View>:null}
  </ScrollView><GuideTopicModal onOpen={onNavigateGuide?(destination,action)=>{setGuideId(undefined);onNavigateGuide(destination,action)}:undefined} language={language} definition={guideId?guideDefinition(guideId):undefined} visible={!!guideId} canNavigate={guideId?guideDefinition(guideId).unlock(state):true} position={guideIndex>=0?{index:guideIndex+1,total:availableGuideIds.length}:undefined} onPrevious={guideIndex>0?()=>openGuide(availableGuideIds[guideIndex-1]):undefined} onNext={guideIndex>=0&&guideIndex<availableGuideIds.length-1?()=>openGuide(availableGuideIds[guideIndex+1]):undefined} onClose={()=>setGuideId(undefined)}/><ConfirmModal visible={confirmDefaults} title={a('Restore gameplay defaults?')} message={a('Combat safety and activity queue preferences will return to their defaults.')} confirmLabel={a('Restore defaults')} reduceMotion={state.settings.reduceMotion} onConfirm={()=>{setConfirmDefaults(false);restoreDefaults();}} onCancel={()=>setConfirmDefaults(false)}/><ConfirmModal visible={confirmDelete} title={a('Delete local save?')} message={a('This permanently removes local progress from this device. Online characters are not affected.')} confirmLabel={a('Delete local save')} danger reduceMotion={state.settings.reduceMotion} onConfirm={()=>{setConfirmDelete(false);onReset();}} onCancel={()=>setConfirmDelete(false)}/></View>;
}

function makeNavigationStyles(C:ThemeColors){return StyleSheet.create({
  screen:{flex:1,minHeight:0,backgroundColor:C.bg},
  settingsHeader:{gap:spacing.sm,paddingBottom:spacing.xs},settingsHeadingRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6},settingsTitle:{...typography.hero,color:gameplayAccentV2(C,'social'),flexShrink:1},categoryGrid:{flexDirection:'row',flexWrap:'wrap',gap:5},
  categoryTile:{flexGrow:1,flexBasis:'30%' as const,minWidth:0,minHeight:44,paddingHorizontal:7,paddingVertical:7,alignItems:'center',justifyContent:'center',gap:4,borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel},
  categoryTileWide:{flexBasis:'47%'},
  categorySelected:{backgroundColor:C.selection,borderColor:C.selectionLine},
  categoryTileText:{...typography.caption,fontWeight:'700',color:C.muted,textAlign:'center'},
  categorySelectedText:{color:C.text},
  
  shortcut:{flexShrink:1,minWidth:44,minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,paddingHorizontal:6,borderWidth:1,borderRadius:10,borderColor:C.lineStrong,backgroundColor:C.panel},
  shortcutSelected:{backgroundColor:C.selection,borderColor:C.selectionLine},
  shortcutText:{...typography.caption,fontWeight:'800',color:C.text,flexShrink:1},
});}

function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({root:{padding:14,gap:10},h:{...typography.hero,color:C.text},title:{...typography.title,color:C.text,marginBottom:5},sub:{color:C.muted,lineHeight:20,marginBottom:8},muted:{color:C.muted,lineHeight:19,opacity:.8},tabs:{gap:6,paddingRight:16},sectionHint:{...typography.caption,color:C.info,lineHeight:18},chip:{minHeight:44,paddingHorizontal:13,justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.bg},chipSelected:{borderColor:equipmentColors.selectedLine,backgroundColor:equipmentColors.selected},chipText:{fontSize:12,color:C.muted,fontWeight:'700'},chipTextSelected:{color:C.text},pressed:{opacity:.76},settingLabel:{...typography.bodyStrong,color:C.text,marginTop:8},choices:{flexDirection:'row',flexWrap:'wrap',gap:8},choice:{flexGrow:1,flexBasis:120,minWidth:120},largeChoice:{flexBasis:'100%' as const},languageGrid:{flexDirection:'row',flexWrap:'wrap',gap:8},languageChoice:{minWidth:96,flexGrow:1},flex:{flex:1},communityRow:{flexDirection:'row',alignItems:'center',gap:10},communityLabel:{...typography.caption,fontWeight:'900'},communityText:{...typography.caption,lineHeight:17},chatSettings:{gap:10,paddingTop:8},disclosure:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8,justifyContent:'space-between'},disclosureLabel:{...typography.caption,color:C.info,fontWeight:'700'},disclosureArrowOpen:{transform:[{rotate:'90deg'}]},detailStack:{gap:8,paddingTop:8,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},afkBox:{gap:4},afkHead:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6},afkValue:{...typography.title,fontWeight:'900'},afkPaid:{...typography.caption,fontWeight:'800',lineHeight:17},footerLinks:{paddingTop:4,paddingBottom:10},themeList:{flexDirection:'row',gap:8},themeChoice:{flex:1,minWidth:0,minHeight:78,borderWidth:2,borderRadius:12,padding:8,gap:8},themeChoiceHead:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6},themeChoiceName:{...typography.caption,fontWeight:'800'},themeChoiceSub:{...typography.caption},themeCheck:{fontSize:20,fontWeight:'900'},swatches:{flexDirection:'row',gap:6},swatch:{flex:1,height:16,borderWidth:1,borderRadius:5}});}
