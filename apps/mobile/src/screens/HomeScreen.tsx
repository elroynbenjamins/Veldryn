import {contentText} from '../i18n/content-text';
import type {GameCommand} from '../core/game-commands';
import {SectionHeadingV2} from '../components/GameUiV2';
import {recentScreenText} from '../i18n/recent-screens';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {gameAlert} from '../core/game-alerts';
import {creationText} from '../i18n/creation';
import {useState,useMemo,useEffect,useCallback} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {GameState,RewardBundle,SkillId,type QueuedActivity,type ActivityQueueGoal} from '../core/types';
import {activityTargetLabel} from '../core/activity-target-label';
import {itemDef} from '../content/items';
import {Panel} from '../components/Panel';
import {GameButton} from '../components/GameButton';
import {TutorialBeacon} from '../components/TutorialBeacon';
import {HomeActivityFocus} from '../components/HomeActivityFocus';
import {HomeQueueSummary} from '../components/HomeQueueSummary';
import {GameModalHeader,GameModalSurface} from '../components/GameModalSurface';
import {activityCycleSeconds,activityRate,activityRateClockKey,campaignProgressSummary,dashboardRecommendation,DashboardDestination} from '../core/dashboard';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {offlineCapBreakdown,combatProjectionBuffKey} from '../core/game';
import {captureCombatPresentation} from '../core/combat-presentation-recovery';
import {ActionQueuePanel} from '../components/ActionQueuePanel';
import type {WorkingTowardDestination} from '../core/working-toward';
import {HomeSessionOverview} from '../components/HomeSessionOverview';
import {activeActivityLevelPace,activeGatheringRuntimeProjection} from '../core/balance-projection';
import {soloHuntEffectiveStats} from '../core/game';
import {HomeAdventureHeader} from '../components/HomeAdventureHeader';
import {HomeQueueComposer} from '../components/HomeQueueComposer';
import {HomeCommandDeck} from '../components/HomeCommandDeck';
import {GuildDashboardCard} from '../components/GuildDashboardCard';
import {textB} from '../i18n/screen-copy-b';

export function HomeScreen({starterGoal,state,preview,nowMs,onClaim,onStop,onQueueRemove,onQueueMove,onQueueClear,onQueueStart,onQueueAdd,onQueueStartAfterAdd,onQueueAutoTravelChange,onSetCurrentHandoff,onNavigate,onOpenCombat,onOpenSkill,onOpenContracts,onOpenGuide,onQuickCommand}:{starterGoal?:{title:string;eyebrow:string;onOpen:()=>void};onQuickCommand?:(command:GameCommand)=>Promise<void>;onOpenGuide?:()=>void;state:GameState;forgeReadyCount:number;preview:RewardBundle;nowMs:number;onClaim:()=>void;onStop:()=>void;onQueueRemove:(index:number)=>void|Promise<boolean>;onQueueMove:(index:number,direction:'up'|'down')=>void|Promise<boolean>;onQueueClear:()=>void|Promise<boolean>;onQueueStart:()=>void|Promise<boolean>;onQueueStartAfterAdd?:(entry:QueuedActivity)=>Promise<boolean>;onQueueAutoTravelChange?:(value:boolean)=>Promise<boolean>;onQueueAdd:(entry:QueuedActivity,handoff?:{targetId:string;goal?:ActivityQueueGoal;keepCurrentRunning?:true})=>Promise<boolean>;onSetCurrentHandoff:(targetId:string,goal:ActivityQueueGoal)=>Promise<boolean>;onNavigate:(tab:DashboardDestination|'Events'|'DailySupplies'|'Companions'|'Guild'|'Coop',zoneId?:string)=>void;onOpenCombat:()=>void;onOpenSkill:(skillId:SkillId)=>void;onOpenContracts:()=>void;onNavigateGoal:(destination:WorkingTowardDestination)=>void}){
 const language=state.settings.language;
 const a=(text:string,params?:Record<string,string|number>)=>recentScreenText(language,text,params);

  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [queueSheetOpen,setQueueSheetOpen]=useState(false),[queueComposerOpen,setQueueComposerOpen]=useState(false);
 const [guideDismissed,setGuideDismissed]=useState<string|null>(null);
 const c=state.character!;
 const activityName=state.activity?activityTargetLabel(state.activity):undefined;
 const buffKey=state.activity?.kind==='combat'?combatProjectionBuffKey(state,nowMs):activityRateClockKey(state,nowMs);
 const gatherPace=useMemo(()=>activeGatheringRuntimeProjection(state,nowMs),[state,buffKey]);
 const forecast=useMemo(()=>captureCombatPresentation(state.activity?.kind==='combat',()=>{
  const base=activityRate(state,nowMs);
  const rate=gatherPace?{
   actionsPerHour:gatherPace.actionsPerHour,
   xpPerHour:gatherPace.xpPerHour,
   goldPerHour:base.goldPerHour,
  }:base;
  return {rate,cycle:activityCycleSeconds(state,nowMs),levelPace:activeActivityLevelPace(state,rate.xpPerHour)};
 }),[state,gatherPace,buffKey]);
 const forecastFailure=forecast.ok===false?forecast.code:undefined;
 useEffect(()=>{if(forecastFailure)console.warn('[CombatPreview] Home forecast unavailable',forecastFailure);},[forecastFailure]);
 const resourceRate=gatherPace?{name:itemDef(gatherPace.definition.itemId).name,itemsPerHour:gatherPace.itemsPerHour}:undefined;
 const combatMaxHp=useMemo(()=>state.activity?.kind==='combat'?soloHuntEffectiveStats(state).hp:undefined,[state]);
 // Quest/campaign aggregates remain state-derived; only rate calculations follow boost boundaries.
 const guide=useMemo(()=>dashboardRecommendation(state),[state]);
 const GUIDE_DISMISS_KEY='veldryn.home-guide-dismissed.v1';
 useEffect(()=>{void AsyncStorage.getItem(GUIDE_DISMISS_KEY).then(v=>setGuideDismissed(v??'')).catch(()=>setGuideDismissed(''));},[]);
 const dismissGuide=useCallback(()=>{setGuideDismissed(guide.title);void AsyncStorage.setItem(GUIDE_DISMISS_KEY,guide.title).catch(()=>{});},[guide.title]);
 const guideHidden=guide.priority!=='urgent'&&guideDismissed===guide.title;
 const campaign=useMemo(()=>campaignProgressSummary(state),[state]);
 const levelPace=forecast.ok?forecast.value.levelPace:undefined;
 const afk=useMemo(()=>offlineCapBreakdown(state),[state]);
 const completed=state.quests.filter(q=>q.status==='complete').length;
 const guidePanel=guideHidden?null:(<View style={[s.guide,guide.priority==='urgent'&&s.urgent]}><View style={s.guideTop}><Text style={[s.guideKicker,guide.priority==='urgent'&&s.guideKickerUrgent]}>{guide.priority==='urgent'?a("ATTENTION"):a("NEXT STEP")}</Text>{guide.priority!=='urgent'?<Pressable accessibilityRole="button" accessibilityLabel={a('Dismiss')} onPress={dismissGuide} hitSlop={6} style={({pressed})=>[s.guideDismiss,pressed&&{opacity:.6}]}><Text style={s.guideDismissText}>✓ {a('Got it')}</Text></Pressable>:<Text style={[s.guideState,s.guideStateUrgent]}>{a("NOW")}</Text>}</View><Text style={s.title}>{a(guide.title)}</Text><Text style={s.small}>{a(guide.detail)}</Text><GameButton compact title={a(guide.button)} tone={guide.priority==='urgent'?'primary':'secondary'} onPress={()=>onNavigate(guide.destination,guide.zoneId)}/></View>);
 return <><ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <HomeAdventureHeader state={state} compactHome/>
  <TutorialBeacon id="home-primary" reduceMotion={state.settings.reduceMotion}>{state.activity&&activityName?forecast.ok?<HomeActivityFocus title={activityName} kind={state.activity.kind} activity={state.activity} cycleSeconds={forecast.value.cycle} capHours={afk.hours} preview={preview} rates={forecast.value.rate} resourceRate={resourceRate} maxHp={combatMaxHp} levelPace={levelPace} reduceMotion={state.settings.reduceMotion} numberMode={state.settings.numberMode} onClaim={onClaim} onStop={onStop} gatheringCycleSeconds={gatherPace?.cycleSeconds} gameState={state} onQuickCommand={onQuickCommand}/>:<Panel><SectionHeadingV2 domain="combat">{a('Combat preview unavailable')}</SectionHeadingV2><Text style={s.small}>{a('Combat rates could not be calculated. Your saved activity is unchanged.')}</Text><Text selectable style={s.small}>{forecast.code}</Text><GameButton title={a('Collect rewards')} onPress={onClaim}/><GameButton tone="secondary" title={a('Collect & stop')} onPress={()=>gameAlert.alert(a('Collect & stop'),a('Stop the current activity and collect its rewards?'),[{text:a('Keep running'),style:'cancel'},{text:a('Collect & stop'),onPress:onStop}])}/></Panel>:<Panel><SectionHeadingV2 domain="quests">{a("Your next adventure")}</SectionHeadingV2><Text style={s.small}>{a("Choose a hunt or gathering activity to start earning.")}</Text><GameButton title={a("Explore activities")} onPress={onOpenCombat}/></Panel>}</TutorialBeacon>
  {starterGoal?<Pressable testID="home-starter-goal" accessibilityRole="button" accessibilityLabel={creationText(language,starterGoal.eyebrow)+' · '+creationText(language,starterGoal.title)} onPress={starterGoal.onOpen} style={({pressed})=>[s.starterGoal,pressed&&{opacity:.8}]}><View style={s.starterGoalMark}><Text style={s.starterGoalMarkText}>✦</Text></View><View style={s.flex}><Text style={s.kicker}>{creationText(language,starterGoal.eyebrow)}</Text><Text numberOfLines={1} style={s.campaignTitle}>{creationText(language,starterGoal.title)}</Text></View><Text accessible={false} style={s.starterGoalArrow}>›</Text></Pressable>:null}
  <HomeQueueSummary state={state} nowMs={nowMs} onOpen={()=>setQueueSheetOpen(true)}/>
  {guide.priority==='urgent'?guidePanel:null}
  <HomeSessionOverview compact state={state} nowMs={nowMs} onQuests={()=>onNavigate('Quests')} onDaily={()=>onNavigate('DailySupplies')} onEvents={()=>onNavigate('Events')} onWeekly={onOpenContracts} onForge={()=>onOpenSkill('forge')} onScouting={()=>onOpenSkill('exploration')} onCompanions={()=>onNavigate('Companions')} onNew={onOpenGuide??(()=>onNavigate('Settings'))}/>
  {guide.priority!=='urgent'&&!starterGoal?guidePanel:null}
  {campaign.claimed<campaign.total||completed>0?<View style={s.campaignStrip}><View style={s.flex}><Text style={s.kicker}>{a('ASTERFALL CAMPAIGN · CHAPTER {chapter}/{total}',{chapter:campaign.chapter,total:campaign.total})}</Text><Text numberOfLines={1} style={s.campaignTitle}>{contentText(language,campaign.currentTitle)}</Text><View style={s.campaignTrack}><View style={[s.campaignFill,{width:`${Math.max(2,campaign.campaignPct)}%`}]}/></View><Text style={s.campaignMeta}>{a('{claimed}/{total} claimed',{claimed:campaign.claimed,total:campaign.total})}{campaign.ready?' · '+a('{count} rewards ready',{count:campaign.ready}):''} · {textB(language,'Fallen Knight')} {campaign.bossDefeated?a('defeated'):a('Lv. {level}/25',{level:c.level})}</Text></View><GameButton compact title={completed>0?a('Claim {count}',{count:completed}):a("Journal")} tone={completed>0?'primary':'secondary'} onPress={()=>onNavigate('Quests')}/></View>:null}
  {state.account.guildMember?<GuildDashboardCard onOpenGuild={()=>onNavigate('Guild')}/>:null}
  <HomeCommandDeck state={state} onGuild={()=>onNavigate('Guild')} onDungeons={()=>onNavigate('Coop')}/>
 </ScrollView>
  <GameModalSurface visible={queueSheetOpen} onClose={()=>setQueueSheetOpen(false)} reduceMotion={state.settings.reduceMotion} surfaceStyle={s.queueSurface}>
    <GameModalHeader domain="quests" eyebrow={a('ACTIVITY QUEUE')} title={a('Activity queue')} onClose={()=>setQueueSheetOpen(false)}/>
    <ScrollView style={s.queueScroll} contentContainerStyle={s.queueContent} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <ActionQueuePanel state={state} onRemove={onQueueRemove} onMove={onQueueMove} onClear={onQueueClear} onStartNext={onQueueStart}
        onAdd={()=>{setQueueSheetOpen(false);setQueueComposerOpen(true)}} onSetCurrentHandoff={onSetCurrentHandoff} onAutoTravelChange={onQueueAutoTravelChange} onStop={onStop}
        onResolve={(destination,skill)=>{setQueueSheetOpen(false);destination==='Skills'?onOpenSkill(skill??'alchemy'):onNavigate(destination)}}/>
    </ScrollView>
  </GameModalSurface>
  <HomeQueueComposer visible={queueComposerOpen} state={state} onClose={()=>{setQueueComposerOpen(false);setQueueSheetOpen(true);}} onAdd={onQueueAdd} onStartAfterAdd={onQueueStartAfterAdd} onAutoTravelChange={onQueueAutoTravelChange} onOpenSkills={()=>{setQueueComposerOpen(false);setQueueSheetOpen(false);onNavigate('Skills')}}/>
 </>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({starterGoal:{minHeight:52,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:10,paddingVertical:8,borderWidth:1,borderColor:C.selectionLine,borderRadius:radii.md,backgroundColor:C.selection},starterGoalMark:{width:32,height:32,borderRadius:16,alignItems:'center',justifyContent:'center',backgroundColor:C.panel},starterGoalMarkText:{fontSize:15,color:C.accent,fontWeight:'900'},starterGoalArrow:{fontSize:22,color:C.accent,fontWeight:'800'},queueSurface:{paddingHorizontal:spacing.md},queueScroll:{flexShrink:1,minHeight:0},queueContent:{paddingVertical:spacing.sm,paddingBottom:spacing.md},root:{padding:spacing.md,gap:9,paddingBottom:spacing.xl},flex:{flex:1,minWidth:0},small:{...typography.body,color:C.muted},title:{...typography.title,color:C.text},kicker:{...typography.caption,color:C.accent,letterSpacing:.8,fontWeight:'600'},guide:{gap:6,padding:10,borderWidth:1,borderLeftWidth:3,borderLeftColor:C.info,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panelRaised},guideTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},guideKicker:{...typography.caption,color:C.info,letterSpacing:.8,fontWeight:'900'},guideKickerUrgent:{color:C.warning},guideState:{fontSize:8,color:C.info,fontWeight:'900',letterSpacing:.6},guideStateUrgent:{color:C.warning},guideDismiss:{minHeight:36,paddingHorizontal:8,borderRadius:7,justifyContent:'center',alignItems:'center',backgroundColor:C.selection},guideDismissText:{fontSize:11,fontWeight:'800',color:C.accent},urgent:{borderLeftWidth:4,borderLeftColor:C.warning,paddingLeft:spacing.md},campaignStrip:{flexDirection:'row',alignItems:'center',gap:8,padding:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},campaignTitle:{...typography.bodyStrong,color:C.text},campaignTrack:{height:6,marginVertical:4,borderRadius:4,overflow:'hidden',backgroundColor:C.bg},campaignFill:{height:'100%',backgroundColor:C.accent},campaignMeta:{fontSize:10,lineHeight:14,color:C.muted}});}
