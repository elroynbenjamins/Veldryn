import {useMemo} from 'react';
import {Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import {activityQueueCapacity,activityQueueHandoffStatus,activityQueueLabel,activityQueueRegion,currentQueueProgressLabel,normalizeActivityQueue,queuedActivityReadiness} from '../core/activity-queue';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameplayText} from '../i18n/gameplay';
import {queueUiText} from '../i18n/activity-queue-ui';
import {timeUnits} from '../i18n/duration-format';
import {recentScreenText} from '../i18n/recent-screens';
import {radii,spacing,type ThemeColors} from '../theme/theme';

/** Read-only Home timeline; the existing queue sheet owns all mutations and confirmation. */
export function HomeQueueSummary({state,nowMs,onOpen}:{state:GameState;nowMs:number;onOpen:()=>void}){
 const {gl,gt}=useGameplayText(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const {width,fontScale}=useWindowDimensions(),stack=width<360||Math.max(fontScale,state.settings.textScale??1)>=1.25;
 const language=state.settings.language,capacity=activityQueueCapacity(state),queue=normalizeActivityQueue(state.character?.activityQueue,capacity),active=state.activity;
 const handoff=activityQueueHandoffStatus(state,nowMs),progress=currentQueueProgressLabel(state,nowMs),paused=state.character?.activityQueuePausedReason;
 const canResume=!!state.character?.activityQueueCombatRecovery&&active?.kind!=='combat'&&active?.queueGoalCompletedAtMs!==undefined&&queue[0]?.kind==='combat';
 const canStartNext=(!active&&!state.character?.classTraining)||canResume;
 const rows=queue.map((entry,index)=>{
  const readiness=queuedActivityReadiness(state,entry,true,nowMs),region=activityQueueRegion(entry),duration=entry.goal?.kind==='duration_seconds'?timeUnits(language,Number((entry.goal.value/3600).toFixed(2))+'h'):undefined;
  const label=gl(activityQueueLabel(duration?{...entry,goal:undefined}:entry));
  const autoTravel=readiness.ready&&region&&region.id!==state.currentRegionId&&state.settings.autoTravelQueuedActivities===true;
  const status=autoTravel?queueUiText(language,'Auto-travel'):gt(readiness.ready?'Ready':'Blocked');
  return {key:`${index}:${entry.kind}:${entry.targetId}`,label,duration,status,problem:readiness.blocker?gl(readiness.blocker):undefined,legacy:!duration,ready:readiness.ready};
 });
 const goal=active&&(queue.length>0||active.queueManaged)?progress?gl(progress):handoff.sourceLabel?gl(handoff.sourceLabel):undefined:undefined;
 const status=queue.length?(active?.queueGoalCompletedAtMs!==undefined?undefined:active?handoff.armed?(handoff.nextReady?gl('Handoff armed · starts after the current goal'):queueUiText(language,'Handoff armed · next job blocked')):gt('The queue waits until the current activity stops.'):state.character?.classTraining?gl('Class drills'):handoff.nextReady?gl('Ready to start'):gl('Needs attention')):undefined;
 const pause=paused?(queue.length&&handoff.nextReady&&canStartNext?gt('The blocker has cleared. You can start the next queued action.'):rows.some(row=>row.problem===gl(paused))?undefined:gl(paused)):undefined;
 const empty=queue.length===0?(active?.queueManaged?gl('Open the queue to review your active goal.'):queueUiText(language,'Plan your next hunt or gathering activity.')):undefined;
 const count=recentScreenText(language,'{count} / {capacity} queued',{count:queue.length,capacity});
 const recheck=queue.length?queueUiText(language,'Readiness rechecked at handoff'):undefined;
 const hint=[count,goal,status,pause,empty,...rows.map((row,i)=>[i+1,row.label,row.duration,row.status,row.problem,row.legacy?queueUiText(language,'Saved job · unchanged'):undefined].filter(Boolean).join(' · ')),recheck].filter(Boolean).join('. ');
 return <Pressable testID="home-queue-summary" accessibilityRole="button" accessibilityLabel={gl('Manage activity queue')} accessibilityHint={hint} onPress={onOpen} style={({pressed})=>[s.card,pressed&&s.pressed]}>
  <View style={s.header}>
   <Text style={s.kicker}>{gt('Activity queue')}</Text>
   <View style={s.countGroup}><Text style={s.count}>{count}</Text><Text accessible={false} style={s.chevron}>›</Text></View>
  </View>
  {goal?<Text style={[s.title,active?.queueGoalCompletedAtMs!==undefined&&s.good]}>{goal}</Text>:null}
  {status?<Text style={s.meta}>{status}</Text>:null}
  {pause?<Text style={[s.meta,handoff.nextReady&&canStartNext?s.good:s.warning]}>{pause}</Text>:null}
  {empty?<Text style={s.meta}>{empty}</Text>:null}
  {rows.map((row,index)=><View key={row.key} style={s.job}>
   <View style={s.marker}><Text style={s.markerText}>{index+1}</Text></View>
   <View style={s.flex}>
    <View style={[s.jobHeading,stack&&s.stack]}><Text style={s.jobTitle}>{row.label}</Text>{row.duration?<Text style={s.duration}>{row.duration}</Text>:null}</View>
    <Text style={[s.meta,row.ready?s.good:s.warning]}>{row.status}{row.problem?' · '+row.problem:''}</Text>
    {row.legacy?<Text style={s.meta}>{queueUiText(language,'Saved job · unchanged')}</Text>:null}
   </View>
  </View>)}
  {recheck?<Text style={s.note}>{recheck}</Text>:null}
 </Pressable>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 card:{minHeight:52,gap:5,paddingHorizontal:spacing.sm,paddingVertical:8,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},
 header:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6},
 countGroup:{flexDirection:'row',alignItems:'center',gap:6,flexShrink:1},
 flex:{flex:1,minWidth:0,gap:2},
 kicker:{fontSize:11,fontWeight:'900',letterSpacing:.6,color:C.accent,textTransform:'uppercase',flexShrink:1},
 title:{fontSize:13,fontWeight:'800',color:C.text},meta:{fontSize:11,color:C.muted},
 count:{fontSize:11,fontWeight:'700',color:C.muted,flexShrink:1},
 chevron:{fontSize:19,fontWeight:'800',color:C.accent},pressed:{opacity:.75},
 job:{flexDirection:'row',alignItems:'flex-start',gap:8,paddingTop:6,borderTopWidth:1,borderTopColor:C.line},
 marker:{minWidth:24,minHeight:24,paddingHorizontal:4,alignItems:'center',justifyContent:'center',borderRadius:radii.sm,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 markerText:{fontSize:11,fontWeight:'900',color:C.accent},
 jobHeading:{flexDirection:'row',alignItems:'flex-start',justifyContent:'space-between',gap:6},stack:{flexDirection:'column',gap:2},
 jobTitle:{fontSize:13,fontWeight:'800',color:C.text,flexShrink:1},duration:{fontSize:11,fontWeight:'700',color:C.muted,flexShrink:1},
 good:{color:C.good},warning:{color:C.warning},note:{fontSize:10,color:C.muted,paddingTop:2},
});}
