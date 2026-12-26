import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {contentText} from '../i18n/content-text';
import {ThemedNavigationIcon} from './ThemedNavigationIcon';
import {useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {soloHuntEffectiveStats,previewActivityReward} from '../core/game';
import {displayStat} from '../core/stat-display';
import {bucketedMs} from '../core/use-delayed-busy';
import {formatGameNumber} from '../core/number-format';
import {normalizeQuickNavDestinations,QUICK_NAV_DESTINATIONS,QuickNavDestination} from '../core/quick-navigation';
import type {GameState,RewardBundle} from '../core/types';
import {equipmentTheme,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {environmentForActivity,environmentForZone} from '../core/world-weather';
import {currentRegionId} from '../core/combat-region';
import {EnvironmentArtwork} from './EnvironmentArtwork';
import {EnvironmentDetailsModal} from './EnvironmentDetailsModal';
import {ActiveActivityBar} from './ActiveActivityBar';
import {GameButton} from './GameButton';
import {GoldIcon} from './GoldIcon';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import type {NavigationBadge} from '../core/navigation-notifications';
import {onlineConfigured} from '../online/supabase';
import {navigationText} from '../i18n/navigation';
import {textA} from '../i18n/screen-copy-a';
import {progressionEnvironmentText} from '../i18n/progression';
import {liveHealthState} from '../core/live-health';
import type {GameCommand} from '../core/game-commands';
import type {ActiveActivity} from '../core/types';
import {QuickFoodSheet,type FoodTutorialControls} from './QuickFoodSheet';
import {TutorialBeacon,TutorialHighlightProvider} from './TutorialBeacon';
import {creationText} from '../i18n/creation';
import {useGameplayText} from '../i18n/gameplay';



type Props={
  state:GameState;
  nowMs:number;
  reward?:RewardBundle;
  labelForDestination:(destination:QuickNavDestination)=>string;
  onNavigate:(destination:QuickNavDestination)=>void;
  onBack?:()=>void;
  onChangeDestinations:(destinations:QuickNavDestination[])=>Promise<boolean>;
  onOpenActivity:()=>void;
  onRecoverCombat?:()=>void;
  onFoodCommand?:(command:GameCommand)=>Promise<void>;
  foodTutorial?:FoodTutorialControls;
  foodOpenRequest?:number;
  onFoodOpenRequestHandled?:()=>void;
  attention?:Partial<Record<QuickNavDestination,NavigationBadge>>;
  online?:boolean;
  showActivityBar?:boolean;
  compactActivityBar?:boolean;
};

export function GameTopBar({state,nowMs,reward,labelForDestination,onNavigate,onBack,onChangeDestinations,onOpenActivity,onRecoverCombat,onFoodCommand,foodTutorial,foodOpenRequest=0,onFoodOpenRequestHandled,attention={},online=onlineConfigured,showActivityBar=true,compactActivityBar=false}:Props){
  const language=useGameLanguage();
  const {gt}=useGameplayText();
  const [foodOpen,setFoodOpen]=useState(false),[recoveryHunt,setRecoveryHunt]=useState<ActiveActivity|null>(null);
  useEffect(()=>{if(foodTutorial&&!foodOpen)setFoodOpen(true);},[!!foodTutorial]);
  // Expensive offline-combat sim runs on bucketed time to keep per-second ticks cheap.
  const combatPreviewMs=bucketedMs(nowMs,5_000);
  const combatReward=useMemo(()=>reward??(state.activity?.kind==='combat'?previewActivityReward(state,combatPreviewMs):undefined),[reward,state,combatPreviewMs]);
  // In combat a supplied reward already carries the projected HP and food.
  // The wall clock is only required for passive recovery outside combat.
  const healthClock=state.activity?.kind==='combat'&&combatReward?0:nowMs;
  const healthState=useMemo(()=>liveHealthState(state,healthClock,combatReward),[state,healthClock,combatReward]);
  function openFood(){setRecoveryHunt(state.activity?.kind==='combat'?state.activity:null);setFoodOpen(true);}
  useEffect(()=>{if(foodOpenRequest>0&&onFoodCommand){openFood();onFoodOpenRequestHandled?.();}},[foodOpenRequest]); // eslint-disable-line react-hooks/exhaustive-deps
  const tr=(text:string,params?:Record<string,string|number>)=>navigationText(state.settings.language,text,params);
  const C=useGameTheme(),equipmentColors=equipmentTheme(C),styles=useMemo(()=>makeStyles(C),[C]);
  const active=useMemo(()=>normalizeQuickNavDestinations(state.settings.quickNavDestinations),[state.settings.quickNavDestinations]);
  const [open,setOpen]=useState(false);
  const [environmentOpen,setEnvironmentOpen]=useState(false);
  const [customizing,setCustomizing]=useState(false);
  const [saving,setSaving]=useState(false);
  const [saveFailed,setSaveFailed]=useState(false);
  const [draft,setDraft]=useState<QuickNavDestination[]>(active);
  useEffect(()=>{if(!open)setDraft(active)},[open,active]);
  const maxHp=useMemo(()=>Math.max(1,soloHuntEffectiveStats(state).hp),[state]);
  const currentHp=Math.max(0,Math.min(maxHp,healthState.character?.currentHp??0)),hpRatio=currentHp/maxHp,hpPercent=`${currentHp<=0?0:currentHp>=maxHp?100:Math.max(1,Math.min(99,Math.floor(hpRatio*100)))}%`,hpFillWidth=`${hpRatio*100}%` as `${number}%`,hpColor=hpRatio<=.25?C.bad:hpRatio<=.5?C.warning:C.good;
  const activity=state.activity;
  const environment=activity?environmentForActivity(activity):environmentForZone(currentRegionId(state),nowMs);
  const selected=new Set(draft);
  const canSave=draft.length===5&&!saving;
  const orderedChoices=useMemo(()=>[...draft,...QUICK_NAV_DESTINATIONS.filter(item=>!draft.includes(item))],[draft]);
  const attentionDestinations=([...QUICK_NAV_DESTINATIONS] as QuickNavDestination[]).filter(destination=>destination!=='Empty'&&!active.includes(destination)&&attention[destination]?.dot).sort((a,b)=>(attention[b]?.count??0)-(attention[a]?.count??0)||a.localeCompare(b));
  const attentionRows=attentionDestinations.slice(0,3),hiddenAttentionCount=Math.max(0,attentionDestinations.length-attentionRows.length);
  const activeAttention=active.reduce((sum,destination)=>sum+(attention[destination]?.count??(attention[destination]?.dot?1:0)),0);
  const otherAttention=attentionDestinations.reduce((sum,destination)=>sum+(attention[destination]?.count??1),0);
  const attentionTotal=activeAttention+otherAttention;
  function close(){if(saving)return;setOpen(false);setCustomizing(false);setSaveFailed(false)}
  function toggle(destination:QuickNavDestination){
    if(saving)return;setSaveFailed(false);
    setDraft(current=>current.includes(destination)?current.filter(item=>item!==destination):current.length<5?[...current,destination]:current);
  }
  async function save(){if(!canSave)return;setSaving(true);setSaveFailed(false);try{if(await onChangeDestinations([...draft]))setCustomizing(false);else setSaveFailed(true)}catch{setSaveFailed(true)}finally{setSaving(false)}}
  return <>
    <View style={styles.shell}>
      <Pressable disabled={!!foodTutorial} accessibilityRole="button" accessibilityState={{expanded:environmentOpen}} accessibilityLabel={`${progressionEnvironmentText(state.settings.language,environment.seasonName)}, ${progressionEnvironmentText(state.settings.language,environment.weatherName)}`} accessibilityHint={tr("Shows season, weather, and activity effects")} onPress={()=>setEnvironmentOpen(true)} hitSlop={{top:2,bottom:2}} style={({pressed})=>[styles.environmentButton,{borderColor:environment.weatherColor},pressed&&styles.pressed]}>
        <EnvironmentArtwork type="season" id={environment.seasonId} size={22}/><View style={styles.environmentDivider}/><EnvironmentArtwork type="weather" id={environment.weatherId} size={22}/><View style={[styles.seasonStrip,{backgroundColor:environment.seasonColor}]}/>{activity&&<View style={styles.lockedDot}/>} 
      </Pressable>
      <Pressable accessibilityRole="button" disabled={!onFoodCommand} onPress={openFood} hitSlop={{top:2,bottom:2}} style={({pressed})=>[styles.hpBlock,{borderColor:foodTutorial&&!foodOpen?C.accent:C.line},pressed&&styles.pressed]} accessibilityHint={gt('Food & potions')} accessibilityLabel={tr('{current} of {max} health',{current:displayStat(Math.floor(currentHp)),max:displayStat(Math.floor(maxHp))})+' · '+hpPercent+', '+textA(state.settings.language,'auto-eat {percent}%',{percent:state.settings.autoEatThresholdPct})}>
        <TutorialHighlightProvider active={foodTutorial&&!foodOpen?"starter-hp":null}><TutorialBeacon id="starter-hp" reduceMotion={foodTutorial?.reduceMotion??state.settings.reduceMotion} contentStyle={{gap:2}}><View style={styles.hpHeading}><View style={styles.hpIdentity}><Text style={[styles.hpLabel,{color:hpColor}]}>{tr("HP")}</Text><Text numberOfLines={1} style={[styles.hpValue,{color:hpColor}]}>{hpPercent}</Text></View><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.85} style={styles.hpAuto}>{contentText(language,"AUTO")} {state.settings.autoEatThresholdPct}%</Text></View>
        <View style={styles.hpTrack}><View style={[styles.hpFill,{width:hpFillWidth,backgroundColor:hpColor}]}/></View></TutorialBeacon></TutorialHighlightProvider>
      </Pressable>
      <View accessible accessibilityRole="text" accessibilityLabel={(online?tr('Online')+' · ':'')+tr('{amount} gold',{amount:formatGameNumber(state.character?.gold??0,state.settings.numberMode,state.settings.language)})} style={styles.goldBlock}><View style={styles.goldValueRow}>{online?<View accessible={false} style={styles.onlineDot}/>:null}<GoldIcon size={14}/><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.78} style={styles.goldValue}>{formatGameNumber(state.character?.gold??0,state.settings.numberMode,state.settings.language)}</Text></View></View>
      <Pressable disabled={!!foodTutorial} accessibilityRole="button" accessibilityLabel={attentionTotal?tr('Open quick navigation, {count} need attention',{count:attentionTotal}):tr('Open quick navigation')} accessibilityHint={tr("Opens five customizable navigation shortcuts")} onPress={()=>setOpen(true)} hitSlop={{top:2,bottom:2}} style={({pressed})=>[styles.menuButton,pressed&&styles.pressed]}>
        <View style={styles.menuLine}/><View style={styles.menuLine}/><View style={styles.menuLine}/>{attentionTotal>0?<View style={styles.menuBadge}><Text style={styles.menuBadgeText}>{attentionTotal>9?'9+':attentionTotal}</Text></View>:null}
      </Pressable>
    </View>
    {showActivityBar&&!foodTutorial&&<ActiveActivityBar state={state} nowMs={nowMs} reward={combatReward} onOpen={onOpenActivity} onRecoverCombat={onFoodCommand?openFood:onRecoverCombat} compact={compactActivityBar}/>}
    {foodOpen&&onFoodCommand?<QuickFoodSheet key={state.character?.id} state={healthState} hunt={recoveryHunt} stopped={!!combatReward?.stoppedReason} onCommand={onFoodCommand} tutorial={foodTutorial} onClose={()=>setFoodOpen(false)} onInventory={()=>{setFoodOpen(false);if(onRecoverCombat)onRecoverCombat();else onNavigate('Inventory');}}/>:null}
    <EnvironmentDetailsModal visible={environmentOpen} environment={environment} nowMs={nowMs} locked={!!activity} activityKind={activity?.kind} reduceMotion={state.settings.reduceMotion} onClose={()=>setEnvironmentOpen(false)}/>
    <GameModalSurface visible={open} reduceMotion={state.settings.reduceMotion} onClose={close} backdropLabel={tr("Close quick navigation")} surfaceStyle={styles.sheet}>
          <GameModalHeader eyebrow={tr("PLAYER SHORTCUTS")} title={customizing?tr("Choose five destinations"):tr("Quick navigation")} onClose={close} closeDisabled={saving}/>
          {customizing?<>
            <Text style={styles.helper}>{tr('{count}/5 selected',{count:draft.length})}</Text>
            <ScrollView style={styles.choiceScroll} contentContainerStyle={styles.choiceList} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
              {orderedChoices.map(destination=>{const isSelected=selected.has(destination),blocked=saving||(!isSelected&&draft.length>=5);return <Pressable key={destination} accessibilityRole="checkbox" accessibilityState={{checked:isSelected,disabled:blocked}} onPress={()=>toggle(destination)} disabled={blocked} style={({pressed})=>[styles.choice,isSelected&&styles.choiceSelected,blocked&&styles.choiceBlocked,pressed&&styles.pressed]}>
                <ThemedNavigationIcon destination={destination} size={25} muted={!isSelected}/><Text style={styles.choiceText}>{labelForDestination(destination)}</Text><View style={[styles.check,isSelected&&styles.checkSelected]}><Text style={styles.checkText}>{isSelected?'✓':''}</Text></View>
              </Pressable>})}
            </ScrollView>
            {saveFailed?<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{color:C.bad,fontSize:12,marginTop:6}}>{tr('Shortcuts could not be saved. Please try again.')}</Text>:null}
            <View style={styles.actions}><View style={styles.action}><GameButton title={tr("Cancel")} tone="secondary" disabled={saving} onPress={()=>{setDraft(active);setSaveFailed(false);setCustomizing(false)}}/></View><View style={styles.action}><GameButton title={tr("Save five")} loading={saving} disabled={!canSave} onPress={()=>save()}/></View></View>
          </>:<>
            {onBack?<GameButton compact tone="secondary" title={gt('Back')} onPress={()=>{close();onBack()}}/>:null}
            <View style={styles.shortcutList}>{active.map((destination,index)=>{const badge=attention[destination];return <Pressable key={destination} accessibilityRole="button" accessibilityLabel={badge?.dot?tr('{name}, needs attention',{name:labelForDestination(destination)}):labelForDestination(destination)} onPress={()=>{close();onNavigate(destination)}} style={({pressed})=>[styles.shortcut,pressed&&styles.pressed]}><View style={styles.shortcutNumber}><Text style={styles.shortcutNumberText}>{index+1}</Text></View><ThemedNavigationIcon destination={destination} size={28}/><Text style={styles.shortcutText}>{labelForDestination(destination)}</Text>{badge?.dot?<View style={styles.shortcutBadge}><Text style={styles.shortcutBadgeText}>{badge.display??'•'}</Text></View>:null}<Text style={styles.chevron}>›</Text></Pressable>})}</View>
            {attentionRows.length?<View style={styles.attentionSection}><Text style={styles.attentionLabel}>{tr("NEEDS ATTENTION")}</Text>{attentionRows.map(destination=>{const badge=attention[destination]!;return <Pressable key={'attention:'+destination} accessibilityRole="button" accessibilityLabel={tr('{name}, needs attention',{name:labelForDestination(destination)})} onPress={()=>{close();onNavigate(destination)}} style={({pressed})=>[styles.attentionRow,pressed&&styles.pressed]}><ThemedNavigationIcon destination={destination} size={24} muted/><Text style={styles.attentionText}>{labelForDestination(destination)}</Text><View style={styles.shortcutBadge}><Text style={styles.shortcutBadgeText}>{badge.display??'•'}</Text></View><Text style={styles.chevron}>›</Text></Pressable>})}{hiddenAttentionCount?<Text style={styles.attentionMore}>{tr('More destinations needing attention: {count}',{count:hiddenAttentionCount})}</Text>:null}</View>:null}
            <View style={styles.customizeButton}><GameButton title={tr('Customize shortcuts')} tone="secondary" onPress={()=>{setDraft(active);setSaveFailed(false);setCustomizing(true)}}/></View>
          </>}
    </GameModalSurface>
  </>;
}

function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({
  shell:{paddingTop:3,minHeight:46,flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:6,paddingBottom:2,backgroundColor:C.navBg,borderBottomWidth:1,borderBottomColor:C.line},
  environmentButton:{width:50,height:40,position:'relative',overflow:'hidden',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:2,borderWidth:1,backgroundColor:equipmentColors.panelRaised,borderRadius:6},environmentDivider:{width:1,height:20,backgroundColor:equipmentColors.line},seasonStrip:{position:'absolute',left:0,right:0,bottom:0,height:2},lockedDot:{position:'absolute',right:3,top:3,width:6,height:6,borderRadius:3,backgroundColor:equipmentColors.gold},
  hpBlock:{flex:1,minWidth:88,minHeight:44,justifyContent:'center',gap:3,paddingHorizontal:7,borderWidth:1,borderRadius:6,backgroundColor:C.panel},hpHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4},hpIdentity:{flexDirection:'row',alignItems:'baseline',gap:4,flexShrink:0},hpLabel:{fontSize:9,fontWeight:'800',letterSpacing:.4},hpAuto:{fontSize:9,color:C.muted,fontWeight:'700',flexShrink:1,textAlign:'right',fontVariant:['tabular-nums']},hpTrack:{height:5,overflow:'hidden',backgroundColor:C.inputBg,borderRadius:99},hpFill:{height:'100%',borderRadius:99},hpValue:{color:C.text,fontSize:13,fontWeight:'900',fontVariant:['tabular-nums']},
  goldBlock:{width:80,alignItems:'flex-end',justifyContent:'center'},goldValueRow:{width:'100%',flexDirection:'row',alignItems:'center',justifyContent:'flex-end',gap:3},onlineDot:{width:6,height:6,borderRadius:99,backgroundColor:C.good,shadowColor:C.good,shadowOpacity:.7,shadowRadius:3},goldValue:{flexShrink:1,color:equipmentColors.goldSoft,fontSize:13,fontWeight:'900',textAlign:'right',fontVariant:['tabular-nums']},
  menuButton:{width:44,height:44,position:'relative',alignItems:'center',justifyContent:'center',gap:4,borderWidth:0,borderColor:C.secondaryButtonBorder,backgroundColor:C.panel,borderRadius:6},menuLine:{width:21,height:2,backgroundColor:C.text,borderRadius:1},menuBadge:{position:'absolute',right:-3,top:-2,minWidth:18,height:18,paddingHorizontal:4,alignItems:'center',justifyContent:'center',borderRadius:9,borderWidth:2,borderColor:C.bg,backgroundColor:C.notification},menuBadgeText:{fontSize:8,lineHeight:10,color:C.notificationText,fontWeight:'900'},pressed:{opacity:.66},
  sheet:{maxHeight:'82%'},helper:{color:C.muted,fontSize:12,marginBottom:8},
  shortcutList:{gap:7},shortcut:{minHeight:52,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:10,backgroundColor:equipmentColors.panel,borderWidth:1,borderColor:equipmentColors.line,borderRadius:8},shortcutNumber:{width:26,height:26,alignItems:'center',justifyContent:'center',backgroundColor:equipmentColors.selected,borderWidth:1,borderColor:equipmentColors.selectedLine,borderRadius:6},shortcutNumberText:{color:C.text,fontWeight:'900'},shortcutIcon:{width:28,height:28},shortcutText:{flex:1,color:C.text,fontSize:15,fontWeight:'800'},shortcutBadge:{minWidth:20,height:20,paddingHorizontal:5,alignItems:'center',justifyContent:'center',borderRadius:10,backgroundColor:C.notification},shortcutBadgeText:{fontSize:8,lineHeight:10,color:C.notificationText,fontWeight:'900'},chevron:{color:equipmentColors.goldSoft,fontSize:26},attentionSection:{gap:6,marginTop:12,paddingTop:10,borderTopWidth:1,borderTopColor:C.line},attentionLabel:{fontSize:9,color:C.warning,fontWeight:'900',letterSpacing:.8},attentionRow:{minHeight:46,flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:10,borderWidth:1,borderColor:C.warning,borderRadius:8,backgroundColor:C.warningSurface},attentionIcon:{width:24,height:24},attentionText:{flex:1,color:C.text,fontSize:14,fontWeight:'800'},attentionMore:{fontSize:9,lineHeight:13,color:C.muted,fontWeight:'700'},customizeButton:{marginTop:12},
  choiceScroll:{maxHeight:410},choiceList:{gap:6,paddingBottom:8},choice:{minHeight:48,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:11,backgroundColor:equipmentColors.panel,borderWidth:1,borderColor:C.line,borderRadius:7},choiceSelected:{backgroundColor:equipmentColors.selected,borderColor:equipmentColors.selectedLine},choiceBlocked:{opacity:.38},choiceIcon:{width:25,height:25},choiceIconDim:{opacity:.65},choiceText:{flex:1,color:C.text,fontSize:14,fontWeight:'800'},check:{width:24,height:24,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.muted,borderRadius:5},checkSelected:{backgroundColor:equipmentColors.selectedLine,borderColor:equipmentColors.selectedLine},checkText:{color:C.dark?C.bg:C.primaryButtonText,fontWeight:'900'},
  actions:{flexDirection:'row',gap:10,marginTop:10},action:{flex:1,minWidth:0},
});}
