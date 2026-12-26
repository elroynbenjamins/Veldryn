import {socialLabel} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {contentText} from '../i18n/content-text';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useGameplayText} from '../i18n/gameplay';
import {accountDuration} from '../i18n/account';
import {recentScreenText} from '../i18n/recent-screens';
import {useHapticsPreference} from '../storage/haptics';
import {useAudioPreferences,toggleAudioMute} from '../storage/audio';
import {SettingsDashboard} from '../components/SettingsDashboard';
import {AccountLayoutPreference} from '../components/AccountLayoutPreference';
import {settingsDashboardText} from '../i18n/settings-dashboard';
import {GameModalHeader,GameModalSurface} from '../components/GameModalSurface';
import {MusicSettingsPanel} from '../components/MusicSettingsPanel';
import {defaultVisibleWorldChatIndex} from '../core/world-chat-visibility';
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
import {useContentText} from '../i18n/content-text';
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
export type SettingsSection='gameplay'|'chat'|'display'|'appearance'|'accessibility'|'sound'|'language'|'account'|'store'|'data'|'guide'|'developer';
export const normalizeSettingsSection=(value?:SettingsSection):SettingsSection|undefined=>value==='appearance'||value==='accessibility'?'display':value==='store'?'account':value;
const PRIVACY_POLICY_URL='https://elroynbenjamins.github.io/veldryn/privacy/';
const guideReadPreferences=createGameGuideReadPreferenceStore(AsyncStorage);
const openExternal=(url:string)=>{void Linking.openURL(url)};
function SettingsGroup({children,title}:{children:ReactNode;title?:string}){const C=useGameTheme();return <View style={{gap:5}}>{title?<Text accessibilityRole="header" style={{fontSize:12,lineHeight:17,fontWeight:'800',color:C.selectionLine}}>{title}</Text>:null}<Panel style={{padding:10,gap:7}}>{children}</Panel></View>}
function SettingChip({label,selected,onPress}:{label:string;selected:boolean;onPress:()=>void}){const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);return <Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={onPress} style={({pressed})=>[s.chip,pressed&&s.pressed]}><View style={[s.chipBody,selected&&s.chipSelected]}><Text style={[s.chipText,selected&&s.chipTextSelected]}>{selected?'✓ ':''}{label}</Text></View></Pressable>}
function ThemeChoice({id,selected,onPress}:{id:UiThemeId;selected:boolean;onPress:()=>void}){
const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),p=UI_THEMES[id],language=useGameLanguage(),name=contentText(language,p.name);return <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityState={{selected}} onPress={onPress} style={({pressed})=>[s.themeChoice,language!=='en'&&s.themeChoiceWide,{backgroundColor:p.panel,borderColor:selected?p.selectionLine:p.line},pressed&&s.pressed]}><View style={s.themeChoiceHead}><View style={s.flex}><Text style={[s.themeChoiceName,{color:p.text}]}>{name}</Text></View>{selected?<Text style={[s.themeCheck,{color:p.selectionLine}]}>✓</Text>:null}</View><View style={s.swatches}>{[p.bg,p.panelRaised,p.accent,p.selectionLine,p.good,p.bad].map((color,index)=><View key={index} style={[s.swatch,{backgroundColor:color,borderColor:p.line}]}/>)}</View></Pressable>}

export function SettingsScreen({remembranceArchive,state,onLanguage,onReset,onChange,onSettingsPatch,onExport,onImport,onOpenCoopUiGallery,onOpenUpdates,initialSection,focusChatEmotes=false,onChatEmotesFocusHandled,onSectionChange,onNavigateGuide,onStartMainScreenTour,onResumeTutorial,onUiThemeChange,uiThemeId,online=false,quickResourceTravel=false,onQuickResourceTravelChange}:Props){
 const language=state.settings.language;
 const {gt}=useGameplayText();
 const [travelPreferenceBusy,setTravelPreferenceBusy]=useState(false);
 const travelPreferenceBusyRef=useRef(false);
 const [hapticsOn,setHapticsOn]=useHapticsPreference();
 const [audio]=useAudioPreferences();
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
 const ui=(key:Parameters<typeof settingsDashboardText>[1])=>settingsDashboardText(language,key);
 const combatEffectQuality=useCombatEffectQualityV2();
 const showCombatEffectSettings=__DEV__&&process.env.EXPO_PUBLIC_COMBAT_FORMATION_V2_REVIEW==='1';

  const theme=useGameTheme(),s=useMemo(()=>makeStyles(theme),[theme]);
  const [selectedSection,setSelectedSection]=useState<SettingsSection|undefined>(normalizeSettingsSection(initialSection));
  const setSection=(next?:SettingsSection)=>{const normalized=normalizeSettingsSection(next);if(normalized!=='chat'&&focusChatEmotes)onChatEmotesFocusHandled?.();setSelectedSection(normalized);onSectionChange?.(normalized);};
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
  const [confirmDefaults,setConfirmDefaults]=useState(false),[confirmDelete,setConfirmDelete]=useState(false),[showBuildDetails,setShowBuildDetails]=useState(false);
  const {width,fontScale}=useWindowDimensions(),phone=width<768;
  const section=selectedSection;
  const navigationStyles=useMemo(()=>makeNavigationStyles(theme),[theme]);
  const sectionLabel=(value:SettingsSection)=>value==='guide'?a('Help & Guide'):value==='data'?a('Data & Privacy'):value==='display'?ui('Display & accessibility'):value==='sound'?a('Music & Audio'):value==='language'?t(language,'settings.language'):value==='account'?ui('Account & security'):a(value.charAt(0).toUpperCase()+value.slice(1));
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
  useEffect(()=>{if(focusChatEmotes){if(selectedSection!=='chat')emotesOffset.current=undefined;setSelectedSection('chat');setShowEmotes(true)}},[focusChatEmotes]);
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
    {section?<Pressable testID="settings-back" accessibilityRole="button" accessibilityLabel={t(language,'common.back')+' · '+t(language,'settings.title')} onPress={()=>setSection(undefined)} style={({pressed})=>[navigationStyles.back,pressed&&s.pressed]}>
     <Text style={navigationStyles.backText}>‹ {t(language,'settings.title')}</Text>
    </Pressable>:null}
    <Text accessibilityRole="header" style={navigationStyles.settingsTitle}>{section?sectionLabel(section):t(language,'settings.title')}</Text>
    </View>
    {savingSettings?<Text accessibilityLiveRegion="polite" style={{color:theme.muted}}>{a('Saving settings…')}</Text>:null}
    {settingsSaveFailed?<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{color:theme.bad}}>{a('Settings save was not confirmed. Please try again.')}</Text>:null}
    {section===undefined?<SettingsDashboard language={language} themeName={contentText(language,UI_THEMES[uiThemeId??state.settings.uiTheme??'obsidian'].name)} online={online} textScale={state.settings.textScale}
     musicOn={audio.music>0} effectsOn={audio.effects>0} reduceMotion={state.settings.reduceMotion} hapticsOn={hapticsOn} savingSettings={savingSettings}
     onToggleMusic={()=>toggleAudioMute('music')} onToggleEffects={()=>toggleAudioMute('effects')} onToggleMotion={()=>void update({reduceMotion:!state.settings.reduceMotion})} onToggleHaptics={()=>setHapticsOn(!hapticsOn)}
     onCategory={setSection} onOpenUpdates={onOpenUpdates} onBuildDetails={()=>setShowBuildDetails(true)} developerAvailable={__DEV__&&!online}/>:null}
    {section==='guide'&&<GameGuidePanel state={state} seenGuideIds={online&&localGuideRead.scope===guideScope?localGuideRead.ids:undefined} onStartTour={onStartMainScreenTour} onResumeTutorial={onResumeTutorial} onOpen={openGuide}/>}
    {section==='account'&&<><SettingsGroup>
      <Text style={[s.sub,{color:theme.muted}]}>{a('Character: {name} · {save}',{name:state.character?.name??a('Not created yet'),save:a(online?'Online save':'Local save')})}</Text>

    </SettingsGroup>
    <OnlineAccountPanel state={state} compactSettings/>{online&&remembranceArchive?<SettingsGroup><SectionHeadingV2 domain="social">{remembranceText(language,'chronicle')} · {remembranceArchive.year}</SectionHeadingV2><RemembranceChroniclePanel view={remembranceArchive} reduceMotion={state.settings.reduceMotion}/></SettingsGroup>:null}</>}
    {section==='gameplay'&&<>
    <SettingsGroup title={ui('Combat safety')}>
      <Text style={[s.settingLabel,{color:theme.text}]}>{a("Auto-eat threshold")}</Text><View style={s.choices}>{([20,40,60,80] as const).map(threshold=><SettingChip key={threshold} label={a('{percent}% HP',{percent:threshold})} selected={state.settings.autoEatThresholdPct===threshold} onPress={()=>update({autoEatThresholdPct:threshold})}/>)}</View>
      <SettingToggle compact language={language} label={a("Stop combat when out of food")} disabled={savingSettings} value={state.settings.stopCombatWhenOutOfFood} onValueChange={value=>update({stopCombatWhenOutOfFood:value})}/>
    </SettingsGroup>
    <SettingsGroup title={ui('Activity & travel')}>
      {onQuickResourceTravelChange?<View><Text style={[s.settingLabel,{color:theme.text}]}>{gt('Resource travel behavior')}</Text><View style={s.choices}><SettingChip label={gt('Guided travel')} selected={!quickResourceTravel} onPress={()=>{if(!travelPreferenceBusy)void saveResourceTravel(false);}}/><SettingChip label={gt('Quick travel')} selected={quickResourceTravel} onPress={()=>{if(!travelPreferenceBusy)void saveResourceTravel(true);}}/></View><Text style={[s.muted,{color:theme.muted}]}>{quickResourceTravel?gt('Selecting a travel-ready gathering resource travels and starts it immediately.'):gt('Review the exact destination before travelling. This is the default.')}</Text></View>:null}
      <SettingToggle compact language={language} label={a("Auto-travel between queued activities")} description={premiumRegionQueue?a("Switch to already-unlocked regions after a safe queue handoff."):a("Requires VIP, VIP+ or Supporter.")}
        value={premiumRegionQueue&&state.settings.autoTravelQueuedActivities===true} disabled={!premiumRegionQueue||savingSettings} onValueChange={value=>update({autoTravelQueuedActivities:value})}/>
    </SettingsGroup>
    <SettingsGroup title={a('AFK reserve')}>
      <View style={s.afkBox}><View style={s.afkHead}><Text style={[s.settingLabel,{color:theme.text,marginTop:0}]}>{ui('Available offline time')}</Text><Text style={[s.afkValue,{color:theme.good}]}>{accountDuration(language,afk.hours*3600)}</Text></View><Pressable accessibilityRole="button" accessibilityState={{expanded:showAfkDetails}} onPress={()=>setShowAfkDetails(value=>!value)} style={({pressed})=>[s.disclosure,pressed&&s.pressed]}><Text style={s.disclosureLabel}>{a("AFK details")}</Text></Pressable>{showAfkDetails?<View style={s.detailStack}><Text style={[s.muted,{color:theme.muted}]}>{a('{base}h base · up to {free}h through progression · {max}h maximum',{base:afk.baseHours,free:afk.freeMaxHours,max:afk.maxHours})}</Text><Text style={[s.muted,{color:theme.muted}]}>{a("Earned milestones include class, quest, boss, guild and character-slot progression through slot #5.")}</Text><Text style={[s.afkPaid,{color:theme.info}]}>{a("Final +6h: VIP +2h · VIP+ +2h extra · Supporter +2h")}</Text></View>:null}</View>
    </SettingsGroup>
    <SettingsGroup title={ui('Reminders')}>
      <SettingToggle compact language={language} label={a("Saturday dungeon reminder")} description={a("Remind me at 10:00 AM local time on Saturday when dungeon charges and enhanced rewards remain.")} value={!!reminderScope&&reminderPreference.scope===reminderScope&&reminderPreference.enabled} disabled={!reminderReady} onValueChange={value=>{void changeDungeonReminder(value);}}/>
      {reminderScope&&!reminderReady?<View style={s.detailStack}>
        <Text accessibilityLiveRegion="polite" style={[s.muted,{color:reminderError?theme.bad:theme.muted}]}>{reminderError?a('Reminder setting could not be confirmed.'):reminderPreference.scope===reminderScope&&reminderPreference.status==='saving'?a('Saving…'):a('Loading…')}</Text>
        {reminderError?<GameButton compact title={a('Retry')} tone="secondary" onPress={()=>setReminderRetry(previous=>previous+1)}/>:null}
      </View>:null}
    </SettingsGroup>
      <GameButton compact title={a("Restore gameplay defaults")} tone="secondary" onPress={()=>setConfirmDefaults(true)} style={s.compactAction}/>
    </>}
    {section==='chat'&&<><SettingsGroup title={ui('Chat display')}>
      <SettingToggle compact language={language} label={a("Show chat")} disabled={savingSettings} description={a("Show the chat dock while playing.")} value={state.settings.autoJoinWorldChat!==false} onValueChange={autoJoinWorldChat=>update({autoJoinWorldChat})}/>
      {state.settings.autoJoinWorldChat!==false?<View style={s.chatSettings}>
        <Text style={[s.settingLabel,{color:theme.text}]}>{a("Collapsed chat preview")}</Text>
        <View style={s.choices}>{([1,2,3] as const).map(lines=><SettingChip key={lines} label={lines===1?a("1 line · compact"):a('{count} lines',{count:lines})} selected={(state.settings.chatDockLines??1)===lines} onPress={()=>update({chatDockLines:lines})}/>)}</View>
        <Text style={[s.settingLabel,{color:theme.text}]}>{a("Default World channel")}</Text>
        <View style={s.choices}>{([{id:1,label:'English'},{id:2,label:'Spanish'},{id:3,label:'French'},{id:4,label:'World'},{id:5,label:'Indonesian'}] as const).map(channel=><SettingChip key={channel.id} label={socialLabel(language,channel.label)} selected={defaultVisibleWorldChatIndex(state.settings.defaultWorldChat)+1===channel.id} onPress={()=>update({defaultWorldChat:channel.id})}/>)}</View>
      </View>:null}
    </SettingsGroup>
    <View onLayout={event=>{emotesOffset.current=event.nativeEvent.layout.y;scrollToEmotes();}}><SettingsGroup><Pressable accessibilityRole="button" accessibilityState={{expanded:showEmotes}} onPress={()=>setShowEmotes(value=>!value)} style={({pressed})=>[s.disclosure,pressed&&s.pressed]}>
        <View style={s.flex}><Text accessibilityRole="header" style={[s.settingLabel,{marginTop:0}]}>{a("Chat emotes")}</Text><Text style={[s.muted,{color:theme.muted}]}>{a("Choose the five emotes available from the chat composer.")}</Text></View>
        
      </Pressable>
      {showEmotes?<View style={s.detailStack}><ChatEmotePicker settingsMode initiallyOpen={focusChatEmotes} unlockedIds={state.account.unlockedEmoteIds} trayIds={state.settings.chatEmoteTrayIds} bodyPresentation={state.character?.bodyPresentation} onPick={()=>{}} onTrayChange={async chatEmoteTrayIds=>{if(!await update({chatEmoteTrayIds}))throw new Error('Emote tray could not be saved. Please try again.');}}/></View>:null}
    </SettingsGroup></View></>}
    {section==='sound'&&<MusicSettingsPanel language={language} textScale={state.settings.textScale}/>}
    {section==='display'&&<>
    <SettingsGroup title={a("Interface theme")}><View style={s.themeList}>{(['obsidian','onyx','ember','ivory'] as const).map(id=><ThemeChoice key={id} id={id} selected={(uiThemeId??state.settings.uiTheme??'obsidian')===id} onPress={()=>onUiThemeChange?onUiThemeChange(id):update({uiTheme:id})}/>)}</View></SettingsGroup>
    <SettingsGroup><AccountLayoutPreference/></SettingsGroup>
    <SettingsGroup title={a("Number display")}>
      <View style={s.choices}>{(['abbreviated','exact'] as const).map(mode=><SettingChip key={mode} label={mode==='abbreviated'?a("Abbreviated · 1.2K"):a("Exact · 1,200")} selected={state.settings.numberMode===mode} onPress={()=>update({numberMode:mode})}/>)}</View>
    </SettingsGroup>
    <SettingsGroup title={t(state.settings.language,'settings.accessibility')}>
      <SettingToggle compact language={language} label={a("Reduced motion")} disabled={savingSettings} description={a("Disable repeating combat and progress effects.")} value={state.settings.reduceMotion} onValueChange={value=>update({reduceMotion:value})}/>
      <SettingToggle compact language={language} label={a("Haptic feedback")} description={a("Vibrate on big combat moments, such as boss specials and finishing blows.")} value={hapticsOn} onValueChange={setHapticsOn}/>
      <Text style={[s.muted,{color:theme.muted}]}>{a("Text size follows your device settings.")}</Text>
    </SettingsGroup>
    {showCombatEffectSettings?<SettingsGroup title={ui('Visual effects')}>
      <View>
        <Text style={[s.settingLabel,{color:theme.text}]}>{a('Combat effects (2.0 preview)')}</Text>
        <View style={s.choices}>{(['off','minimal','standard','enhanced'] as const).map(quality=><SettingChip key={quality} label={a(quality==='off'?'Off':quality==='minimal'?'Minimal':quality==='standard'?'Standard':'Enhanced')} selected={combatEffectQuality===quality} onPress={()=>void setCombatEffectQualityV2(quality)}/>)}</View>
        <Text style={[s.muted,{color:theme.muted}]}>{a('Saved on this device. Health and status information stay visible. Reduced motion takes priority.')}</Text>
      </View>
    </SettingsGroup>:null}
    </>}
    {section==='language'&&<SettingsGroup>
     <View style={s.languageList}>{SUPPORTED_LANGUAGES.map(id=><Pressable key={id} testID={'settings-language-'+id} accessibilityRole="radio" accessibilityLabel={LANGUAGE_NAMES[id]} accessibilityState={{checked:state.settings.language===id,disabled:savingSettings}} disabled={savingSettings}
      onPress={()=>{if(onSettingsPatch)void update({language:id});else onLanguage(id);}} style={({pressed})=>[s.languageRow,state.settings.language===id&&s.languageSelected,pressed&&s.pressed]}>
       <Text style={s.languageCode}>{id.toUpperCase()}</Text><Text style={s.languageName}>{LANGUAGE_NAMES[id]}</Text>
       <Text accessible={false} style={[s.languageMark,state.settings.language===id&&{color:theme.selectionLine}]}>{state.settings.language===id?'✓':'○'}</Text>
     </Pressable>)}</View><Text style={s.muted}>{ui('Language changes apply to the interface, not the chat channel.')}</Text>
    </SettingsGroup>}
    {section==='data'&&<>
      {online?<SettingsGroup>
        <SectionHeadingV2 domain="social">{a("Save backup")}</SectionHeadingV2>
        <Text style={[s.muted,{color:theme.muted}]}>{a("Your progress is saved after every successful action.")}</Text>
        <GameButton compact style={s.compactAction} title={a("Export a copy of my online save")} tone="secondary" onPress={()=>onExport()}/>
      </SettingsGroup>:<SaveTransferPanel language={language} onExport={onExport} onImport={onImport} reduceMotion={state.settings.reduceMotion}/>}
      <SettingsGroup>
        <SectionHeadingV2 domain="social">{t(state.settings.language,'settings.privacy')}</SectionHeadingV2>
        <Text style={[s.sub,{color:theme.muted}]}>{online?a("Your account and gameplay progress are stored on VELDRYN servers. Your older local save stays on this device."):a("Offline progress remains on this device. Local progress cannot be uploaded as online rewards.")}</Text>
        <GameButton compact style={s.compactAction} title={a("Privacy Policy")} tone="secondary" onPress={()=>openExternal(PRIVACY_POLICY_URL)}/>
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
  </ScrollView><GameModalSurface visible={showBuildDetails} presentation="dialog" reduceMotion={state.settings.reduceMotion} onClose={()=>setShowBuildDetails(false)} surfaceStyle={s.buildDialog}>
    <GameModalHeader title={ui('Build details')} onClose={()=>setShowBuildDetails(false)} domain="social"/>
    <ScrollView style={s.buildScroll} contentContainerStyle={s.buildCopy} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
     <Text selectable style={s.sub}>{appBuildText(language,'version',{version:APP_BUILD_INFO.version})}{APP_BUILD_INFO.buildNumber?` · ${appBuildText(language,'build',{build:APP_BUILD_INFO.buildNumber})}`:''}</Text>
     <Text selectable style={s.sub}>{appBuildText(language,'channel',{channel:APP_BUILD_INFO.releaseChannel})}</Text>
     {APP_BUILD_INFO.sourceCommit?<Text selectable style={s.sub}>{appBuildText(language,'source',{source:APP_BUILD_INFO.sourceCommit})}</Text>:null}
    </ScrollView>
  </GameModalSurface><GuideTopicModal onOpen={onNavigateGuide?(destination,action)=>{setGuideId(undefined);onNavigateGuide(destination,action)}:undefined} language={language} definition={guideId?guideDefinition(guideId):undefined} visible={!!guideId} canNavigate={guideId?guideDefinition(guideId).unlock(state):true} position={guideIndex>=0?{index:guideIndex+1,total:availableGuideIds.length}:undefined} onPrevious={guideIndex>0?()=>openGuide(availableGuideIds[guideIndex-1]):undefined} onNext={guideIndex>=0&&guideIndex<availableGuideIds.length-1?()=>openGuide(availableGuideIds[guideIndex+1]):undefined} onClose={()=>setGuideId(undefined)}/><ConfirmModal visible={confirmDefaults} title={a('Restore gameplay defaults?')} message={a('Combat safety and activity queue preferences will return to their defaults.')} confirmLabel={a('Restore defaults')} reduceMotion={state.settings.reduceMotion} onConfirm={()=>{setConfirmDefaults(false);restoreDefaults();}} onCancel={()=>setConfirmDefaults(false)}/><ConfirmModal visible={confirmDelete} title={a('Delete local save?')} message={a('This permanently removes local progress from this device. Online characters are not affected.')} confirmLabel={a('Delete local save')} danger reduceMotion={state.settings.reduceMotion} onConfirm={()=>{setConfirmDelete(false);onReset();}} onCancel={()=>setConfirmDelete(false)}/></View>;
}

function makeNavigationStyles(C:ThemeColors){return StyleSheet.create({
 screen:{flex:1,minHeight:0,backgroundColor:C.bg},
 settingsHeader:{gap:3,paddingBottom:3},settingsTitle:{...typography.hero,color:gameplayAccentV2(C,'social'),flexShrink:1},
 back:{minHeight:48,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:2},backText:{fontSize:13,lineHeight:19,fontWeight:'800',color:C.selectionLine},
});}

function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({root:{paddingHorizontal:14,paddingTop:10,paddingBottom:24,gap:10},h:{...typography.hero,color:C.text},title:{...typography.title,color:C.text,marginBottom:5},sub:{color:C.muted,lineHeight:20,marginBottom:8},muted:{color:C.muted,lineHeight:19,opacity:.8},tabs:{gap:6,paddingRight:16},sectionHint:{...typography.caption,color:C.info,lineHeight:18},chip:{flexGrow:1,minWidth:0,minHeight:48,paddingVertical:4,justifyContent:'center'},chipBody:{flexGrow:1,minHeight:40,paddingHorizontal:8,paddingVertical:5,justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.bg},chipSelected:{borderColor:equipmentColors.selectedLine,backgroundColor:equipmentColors.selected},chipText:{fontSize:12,lineHeight:17,color:C.muted,fontWeight:'700',textAlign:'center',flexShrink:1},chipTextSelected:{color:C.text},pressed:{opacity:.76},settingLabel:{...typography.bodyStrong,color:C.text,marginTop:8},choices:{flexDirection:'row',flexWrap:'wrap',gap:6},choice:{flexGrow:1,flexBasis:120,minWidth:120},largeChoice:{flexBasis:'100%' as const},languageGrid:{flexDirection:'row',flexWrap:'wrap',gap:8},languageList:{gap:2},languageRow:{minHeight:48,paddingVertical:7,paddingHorizontal:8,borderRadius:8,flexDirection:'row',alignItems:'center',gap:8},languageSelected:{backgroundColor:C.selection,borderWidth:1,borderColor:C.selectionLine},languageCode:{width:30,fontSize:11,color:C.muted,fontWeight:'800'},languageName:{flex:1,minWidth:0,color:C.text,fontSize:14,fontWeight:'700'},languageMark:{fontSize:18,color:C.muted},compactAction:{minHeight:48},buildDialog:{padding:12,gap:6},buildScroll:{flexGrow:0,flexShrink:1,maxHeight:240},buildCopy:{gap:3,paddingVertical:4},languageChoice:{minWidth:96,flexGrow:1},flex:{flex:1},communityRow:{flexDirection:'row',alignItems:'center',gap:10},communityLabel:{...typography.caption,fontWeight:'900'},communityText:{...typography.caption,lineHeight:17},chatSettings:{gap:10,paddingTop:8},disclosure:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,justifyContent:'space-between'},disclosureLabel:{...typography.caption,color:C.info,fontWeight:'700'},disclosureArrowOpen:{transform:[{rotate:'90deg'}]},detailStack:{gap:8,paddingTop:8,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},afkBox:{gap:4},afkHead:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6},afkValue:{...typography.title,fontWeight:'900'},afkPaid:{...typography.caption,fontWeight:'800',lineHeight:17},footerLinks:{paddingTop:4,paddingBottom:10},themeList:{flexDirection:'row',gap:6,flexWrap:'wrap'},themeChoice:{flexGrow:1,flexBasis:'47%',minWidth:0,minHeight:60,borderWidth:1,borderRadius:9,padding:7,gap:5},themeChoiceWide:{flexGrow:1,flexShrink:1,flexBasis:'47%'},themeChoiceHead:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6},themeChoiceName:{...typography.caption,fontWeight:'800'},themeChoiceSub:{...typography.caption},themeCheck:{fontSize:20,fontWeight:'900'},swatches:{flexDirection:'row',gap:6},swatch:{flex:1,height:12,borderWidth:1,borderRadius:5}});}
