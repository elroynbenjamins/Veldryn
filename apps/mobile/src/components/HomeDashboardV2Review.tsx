/** Private 2.0 Home dashboard, same synthetic state as its shell and activity overview. */
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameState,RewardBundle} from '../core/types';
import {activityTargetLabel} from '../core/activity-target-label';
import {dashboardRecommendation,activityCycleSeconds,type DashboardDestination} from '../core/dashboard';
import {questClaimAttention} from '../core/quest-claim-attention';
import {activityQueueCapacity,normalizeActivityQueue} from '../core/activity-queue';
import {HomeAdventureHeader} from './HomeAdventureHeader';
import {GatheringScene} from './GatheringScene';
import {HuntingPreview} from './HuntingPreview';
import {ActivityArtwork} from './ActivityArtwork';
import {activityIconId} from '../core/activity-icon';
import {isGatheringSceneKind} from '../core/gathering-scene';
import {MONSTERS} from '../content/monsters';
import {WORLD_ZONES} from '../content/world-map';
import {offlineCapBreakdown} from '../core/game';
import {SectionV2,StatStripV2} from './GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,touchTargetMin} from '../theme/theme';
/** Render exactly one existing scene for the current activity. No reward authority. */
export function HomeActivitySceneV2({state,reward,paused=false}:{state:GameState;reward:RewardBundle;paused?:boolean}){
 const C=useGameTheme(),activity=state.activity;
 if(!activity)return null;
 const stopped=!!reward.stoppedReason,capped=reward.elapsedSeconds>=offlineCapBreakdown(state).hours*3600;
 const working=!stopped&&!capped&&!paused;
 const monster=activity.kind==='combat'?MONSTERS.find(m=>m.id===activity.targetId):undefined;
 if(isGatheringSceneKind(activity.kind))return <GatheringScene activity={activity} cycleSeconds={activityCycleSeconds(state)} reduceMotion={state.settings.reduceMotion} working={working}/>;
 if(monster)return <HuntingPreview state={state} monster={monster} regionId={WORLD_ZONES.find(zone=>zone.name===monster.zone)?.id??state.currentRegionId??'GREENFIELDS'} sceneOnly paused={!working} showVitals/>;
 return <View style={[s.staticArt,{backgroundColor:C.panel2}]}><ActivityArtwork id={activityIconId(activity)} size={72}/><Text style={[typography.caption,{color:C.muted}]}>{activityTargetLabel(activity)} · artwork</Text></View>;
}
export function ActivitySummaryV2Review({state,reward}:{state:GameState;reward:RewardBundle}){
 const C=useGameTheme(),queue=normalizeActivityQueue(state.character?.activityQueue,activityQueueCapacity(state));
 return <View style={s.stack}>
  <Text accessibilityRole="header" style={[typography.title,{color:C.text}]}>{state.activity?activityTargetLabel(state.activity):'No active activity'}</Text>
  <Text style={[typography.caption,{color:reward.stoppedReason?C.bad:state.activity&&reward.elapsedSeconds>=offlineCapBreakdown(state).hours*3600?C.warning:state.activity?C.good:C.muted}]}>{state.activity?reward.stoppedReason?'Stopped · '+reward.stoppedReason:reward.elapsedSeconds>=offlineCapBreakdown(state).hours*3600?'Offline storage full':'Running · local review snapshot':'Choose an activity to start earning'}</Text>
  {state.activity?<StatStripV2 domain="gathering" items={[{label:'Pending XP',value:reward.xp.toLocaleString()},{label:state.activity.kind==='combat'?'Pending kills':'Pending resources',value:(state.activity.kind==='combat'?reward.kills:reward.items.reduce((sum,row)=>sum+row.quantity,0)).toLocaleString()},{label:'Pending Gold',value:reward.gold.toLocaleString()}]}/>:null}
  <Text style={[typography.caption,{color:C.muted}]}>{queue.length?'Queued activities: '+queue.length:'Queue empty'} · activity changes and claims are not connected in this review.</Text>
 </View>;
}
export function HomeDashboardV2Review({state,reward,now,onOpenActivity,onOpenQuests,onOpenGuide,onNavigate,onOpenDungeon,onOpenGathering,scenePaused=false}:{scenePaused?:boolean;state:GameState;reward:RewardBundle;now:number;onOpenActivity:()=>void;onOpenQuests:()=>void;onOpenGuide:()=>void;onNavigate:(destination:DashboardDestination)=>void;onOpenDungeon:()=>void;onOpenGathering:()=>void}){
 const C=useGameTheme(),attention=questClaimAttention(state,now),next=dashboardRecommendation(state);
 const link=(title:string,subtitle:string,onPress:()=>void)=><Pressable accessibilityRole="button" onPress={onPress} style={({pressed})=>[s.link,{borderColor:C.line},pressed&&{opacity:.72}]}><View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{title}</Text><Text style={[typography.caption,{color:C.muted}]}>{subtitle}</Text></View><Text accessible={false} style={{color:C.accent}}>›</Text></Pressable>;
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.root}>
  <HomeAdventureHeader state={state} compactHome/>
  <SectionV2 title="Current activity" domain={state.activity?.kind==='combat'?'combat':'gathering'}><HomeActivitySceneV2 state={state} reward={reward} paused={scenePaused}/><ActivitySummaryV2Review state={state} reward={reward}/>{link(state.activity?'Open activity overview':'Browse activities',state.activity?'Inspect pending rewards and queue':'Choose a gathering activity',state.activity?onOpenActivity:onOpenGathering)}</SectionV2>
  <SectionV2 title="Your next step" domain="quests" summary={attention.total?attention.total+' rewards ready':undefined}>{link(next.title,next.detail,()=>onNavigate(next.destination))}{link('Quests & objectives',attention.total+' rewards ready',onOpenQuests)}</SectionV2>
  <SectionV2 title="Adventure shortcuts" domain="dungeons">{link('Dungeons','Solo, live and seasonal adventures',onOpenDungeon)}{link('Game guide','Contextual help and system reference',onOpenGuide)}</SectionV2>
  <Text style={[typography.caption,{color:C.muted}]}>Private local fixture · no server or account mutations.</Text>
 </ScrollView>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.sm},staticArt:{minHeight:108,alignItems:'center',justifyContent:'center',gap:spacing.xs,borderRadius:8},stack:{gap:spacing.xs},flex:{flex:1,minWidth:0,gap:spacing.xs},link:{minHeight:touchTargetMin,paddingVertical:spacing.sm,flexDirection:'row',alignItems:'center',gap:spacing.sm,borderBottomWidth:1}});
