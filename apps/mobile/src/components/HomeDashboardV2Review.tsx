/** Private 2.0 Home dashboard, same synthetic state as its shell and activity overview. */
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameState,RewardBundle} from '../core/types';
import {activityTargetLabel} from '../core/activity-target-label';
import {dashboardRecommendation,type DashboardDestination} from '../core/dashboard';
import {questClaimAttention} from '../core/quest-claim-attention';
import {activityQueueCapacity,normalizeActivityQueue} from '../core/activity-queue';
import {HomeAdventureHeader} from './HomeAdventureHeader';
import {SectionV2,StatStripV2} from './GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,touchTargetMin} from '../theme/theme';
export function ActivitySummaryV2Review({state,reward}:{state:GameState;reward:RewardBundle}){
 const C=useGameTheme(),queue=normalizeActivityQueue(state.character?.activityQueue,activityQueueCapacity(state));
 return <View style={s.stack}>
  <Text accessibilityRole="header" style={[typography.title,{color:C.text}]}>{state.activity?activityTargetLabel(state.activity):'No active activity'}</Text>
  <Text style={[typography.caption,{color:state.activity?C.good:C.muted}]}>{state.activity?'Running · local review snapshot':'Choose an activity to start earning'}</Text>
  {state.activity?<StatStripV2 domain="gathering" items={[{label:'Pending XP',value:reward.xp.toLocaleString()},{label:'Pending resources',value:reward.items.reduce((sum,row)=>sum+row.quantity,0).toLocaleString()},{label:'Pending Gold',value:reward.gold.toLocaleString()}]}/>:null}
  <Text style={[typography.caption,{color:C.muted}]}>{queue.length?'Queued activities: '+queue.length:'Queue empty'} · activity changes and claims are not connected in this review.</Text>
 </View>;
}
export function HomeDashboardV2Review({state,reward,now,onOpenActivity,onOpenQuests,onOpenGuide,onNavigate,onOpenDungeon,onOpenGathering}:{state:GameState;reward:RewardBundle;now:number;onOpenActivity:()=>void;onOpenQuests:()=>void;onOpenGuide:()=>void;onNavigate:(destination:DashboardDestination)=>void;onOpenDungeon:()=>void;onOpenGathering:()=>void}){
 const C=useGameTheme(),attention=questClaimAttention(state,now),next=dashboardRecommendation(state);
 const link=(title:string,subtitle:string,onPress:()=>void)=><Pressable accessibilityRole="button" onPress={onPress} style={({pressed})=>[s.link,{borderColor:C.line},pressed&&{opacity:.72}]}><View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{title}</Text><Text style={[typography.caption,{color:C.muted}]}>{subtitle}</Text></View><Text accessible={false} style={{color:C.accent}}>›</Text></Pressable>;
 return <ScrollView contentContainerStyle={s.root}>
  <HomeAdventureHeader state={state} compactHome/>
  <SectionV2 title="Current activity" domain="gathering"><ActivitySummaryV2Review state={state} reward={reward}/>{link(state.activity?'Open activity overview':'Browse activities',state.activity?'Inspect pending rewards and queue':'Choose a gathering activity',state.activity?onOpenActivity:onOpenGathering)}</SectionV2>
  <SectionV2 title="Your next step" domain="quests" summary={attention.total?attention.total+' rewards ready':undefined}>{link(next.title,next.detail,()=>onNavigate(next.destination))}{link('Quests & objectives',attention.total+' rewards ready',onOpenQuests)}</SectionV2>
  <SectionV2 title="Adventure shortcuts" domain="dungeons">{link('Dungeons','Solo, live and seasonal adventures',onOpenDungeon)}{link('Game guide','Contextual help and system reference',onOpenGuide)}</SectionV2>
  <Text style={[typography.caption,{color:C.muted}]}>Private local fixture · no server or account mutations.</Text>
 </ScrollView>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.sm},stack:{gap:spacing.xs},flex:{flex:1,minWidth:0,gap:spacing.xs},link:{minHeight:touchTargetMin,paddingVertical:spacing.sm,flexDirection:'row',alignItems:'center',gap:spacing.sm,borderBottomWidth:1}});
