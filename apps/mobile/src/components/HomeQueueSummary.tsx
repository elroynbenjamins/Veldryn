import {useMemo} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import {activityQueueCapacity,activityQueueHandoffStatus,activityQueueLabel,currentQueueProgressLabel,normalizeActivityQueue,queuedActivityReadiness} from '../core/activity-queue';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameplayText} from '../i18n/gameplay';
import {queueUiText} from '../i18n/activity-queue-ui';
import {timeUnits} from '../i18n/duration-format';
import {recentScreenText} from '../i18n/recent-screens';
import {radii,spacing,type ThemeColors} from '../theme/theme';

/**
 * One-line "up next" row that sits directly under the Home activity card.
 * The whole row opens the queue management sheet, where adding, reordering
 * and handoff goals live.
 */
export function HomeQueueSummary({state,onOpen}:{state:GameState;onOpen:()=>void}){
 const {gl}=useGameplayText(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const capacity=activityQueueCapacity(state),queue=normalizeActivityQueue(state.character?.activityQueue,capacity),next=queue[0];
 const handoff=activityQueueHandoffStatus(state);
 const progress=currentQueueProgressLabel(state);
 const readiness=next?queuedActivityReadiness(state,next):null;
 const waiting=!!next&&!!state.activity;
 const title=next?(next.goal?.kind==='duration_seconds'?gl(activityQueueLabel({...next,goal:undefined}))+' · '+timeUnits(state.settings.language,Number((next.goal.value/3600).toFixed(2))+'h'):gl(activityQueueLabel(next))):state.activity?.queueManaged?gl('Current queue goal'):gl('Your queue is empty');
 const meta=next
  ?readiness?.ready?(waiting?(handoff.armed?(progress?gl(progress):gl('Handoff armed · starts after the current goal')):gl('Waiting · set a stop goal to enable handoff')):gl('Ready to start')):gl(readiness?.blocker??handoff.nextBlocker??gl('Needs attention'))
  :state.activity?.queueManaged?gl('Open the queue to review your active goal.'):queueUiText(state.settings.language,'Plan your next hunt or gathering activity.');
 const count=recentScreenText(state.settings.language,'{count} / {capacity} queued',{count:queue.length,capacity});
 return <Pressable accessibilityRole="button" accessibilityLabel={gl('Manage activity queue')} accessibilityHint={title+' · '+count} onPress={onOpen} style={({pressed})=>[s.row,pressed&&s.pressed]}>
  <View style={s.flex}>
   <Text style={s.kicker}>{gl('UP NEXT · ACTIVITY QUEUE')}</Text>
   <Text numberOfLines={1} style={s.title}>{title}</Text>
   <Text numberOfLines={2} style={[s.meta,{color:next&&!readiness?.ready?C.warning:C.muted}]}>{meta}</Text>
  </View>
  <Text style={s.count}>{count}</Text>
  <Text style={s.chevron}>›</Text>
 </Pressable>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 row:{minHeight:52,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:spacing.sm,paddingVertical:7,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},
 flex:{flex:1,minWidth:0},
 kicker:{fontSize:9,lineHeight:13,fontWeight:'900',letterSpacing:.8,color:C.accent},
 title:{fontSize:13,lineHeight:18,fontWeight:'800',color:C.text},
 meta:{fontSize:10,lineHeight:15},
 count:{fontSize:10,lineHeight:14,fontWeight:'700',color:C.muted,flexShrink:0},
 chevron:{fontSize:22,fontWeight:'800',color:C.accent},pressed:{opacity:.75},
});}
