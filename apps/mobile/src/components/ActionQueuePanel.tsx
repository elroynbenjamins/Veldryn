import {timeUnits} from '../i18n/duration-format';
import {useGameplayText} from '../i18n/gameplay';
import {useMemo,useState} from 'react';
import {Keyboard,Pressable,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import type {ActivityQueueGoal,GameState} from '../core/types';
import {activityQueueCapacity,activityQueueRegion,activityQueueHandoffStatus,activityQueueLabel,activityQueueGoalLabel,currentQueueProgressLabel,currentActivityHandoffGoalIssue,normalizeActivityQueue,normalizeActivityQueueGoal,queuedActivityReadiness} from '../core/activity-queue';
import {GameButton} from './GameButton';
import {EquipmentActionGlyph} from './EquipmentActionGlyph';
import {estimateActivityQueue} from '../core/activity-queue-estimates';
import {formatBalanceDuration} from '../core/balance-projection';
import {equipmentTheme,radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

export function ActionQueuePanel({state,onRemove,onMove,onClear,onStartNext,onAdd,onResolve,onSetCurrentHandoff}:{state:GameState;onAdd?:()=>void;onResolve?:(destination:'Inventory'|'World'|'Skills')=>void;onSetCurrentHandoff?:(targetId:string,goal:ActivityQueueGoal)=>Promise<boolean>;onRemove:(index:number)=>void;onMove:(index:number,direction:'up'|'down')=>void;onClear:()=>void;onStartNext:()=>void}){
 const {gt,gl,language}=useGameplayText();
 const [managing,setManaging]=useState(false),[confirmClear,setConfirmClear]=useState(false),[editHandoff,setEditHandoff]=useState(false),[handoffBusy,setHandoffBusy]=useState(false);
 const [selectedHandoff,setSelectedHandoff]=useState<{targetId:string;goal:ActivityQueueGoal}|null>(null),[customHours,setCustomHours]=useState<string|null>(null);
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),{width,fontScale}=useWindowDimensions(),stackRows=width<480||fontScale>=1.25;
 const capacity=activityQueueCapacity(state),queue=normalizeActivityQueue(state.character?.activityQueue,capacity),paused=state.character?.activityQueuePausedReason,handoff=activityQueueHandoffStatus(state);
 const canResume=!!state.character?.activityQueueCombatRecovery&&state.activity?.kind!=='combat'&&state.activity?.queueGoalCompletedAtMs!==undefined&&queue[0]?.kind==='combat';
 const progress=currentQueueProgressLabel(state),estimate=estimateActivityQueue(state);
 const active=state.activity;
 const handoffOptions:Array<{label:string;goal:ActivityQueueGoal}>=[4,6,8].map(hours=>({label:timeUnits(language,hours+'h'),goal:{kind:'duration_seconds',value:hours*3600}}));
 // Custom stop: any duration the queue goal rules accept (0.01–30 hours); invalid input simply leaves Save disabled.
 const setCustomHandoff=(text:string)=>{const value=text.replace(',','.'),hours=Number(value),goal=value.trim()!==''&&Number.isFinite(hours)&&hours>=.01?normalizeActivityQueueGoal({kind:'duration_seconds',value:Math.round(hours*3600)}):undefined;setCustomHours(value);setSelectedHandoff(active&&goal?{targetId:active.targetId,goal}:null);};
 const handoffIssue=selectedHandoff?currentActivityHandoffGoalIssue(state,selectedHandoff.targetId,selectedHandoff.goal):undefined;
 const saveHandoff=async()=>{if(!selectedHandoff||handoffIssue||handoffBusy||!onSetCurrentHandoff)return;setHandoffBusy(true);try{if(await onSetCurrentHandoff(selectedHandoff.targetId,selectedHandoff.goal)){setEditHandoff(false);setSelectedHandoff(null);setCustomHours(null);}}finally{setHandoffBusy(false);}};
 const blocker=!handoff.nextReady?handoff.nextBlocker:undefined;
 const problem=blocker??paused;
 const nextStep=problem&&/travel to|not available in/i.test(problem)?{destination:'World' as const,label:gt('Open World')}:problem&&/heal|injured|food|health|restock|storage|overflow|free slot/i.test(problem)?{destination:'Inventory' as const,label:gt('Open food & gear')}:problem&&(queue[0]?.kind==='alchemy'||/ingredients|alchemy|materials|gold/i.test(problem))?{destination:'Skills' as const,label:gt('Open Skills')}:undefined;
 const staleGoal=!!problem&&/already holding|already level|level 100|storage target above/i.test(problem);
 if(!queue.length){
  const activity=state.activity;
  if(!activity?.queueManaged)return onAdd?<View style={s.panel}><View style={s.header}><View style={s.flex}><Text style={s.kicker}>{gt('ACTION QUEUE')} · 0/{capacity}</Text><Text style={s.sub}>{gt('Plan your next activity here.')}</Text></View></View><GameButton title={gt('＋ Add activity')} tone="secondary" onPress={onAdd}/></View>:null;
  const complete=activity.queueGoalCompletedAtMs!==undefined;
  return <View style={s.panel}><View style={s.handoff}><Text style={s.handoffTitle}>{complete?(state.character?.activityQueueCombatRecovery?gt("GATHERING CONTINUES"):gt("ALL QUEUE GOALS COMPLETED")):gt("CURRENT ACTIVITY GOAL")}</Text><Text style={s.pauseText}>{complete?gt("Still {activity}",{activity:gl(activity.kind==='combat'?'Hunt':activity.kind)}):activity.queueGoal?gl(activityQueueGoalLabel(activity.queueGoal)):gl(activity.huntGoal?.label)||gt("Open-ended activity")}</Text>{progress?<Text style={s.sub}>{gl(progress)}</Text>:null}</View>{onAdd?<GameButton compact title={gt('＋ Add activity')} tone="secondary" onPress={onAdd}/>:null}</View>;
 }
 return <View style={s.panel}>
  <View style={[s.header,stackRows&&s.headerStack]}>
   <View style={s.flex}><Text style={s.kicker}>{gt("ACTION QUEUE")} · {queue.length}/{capacity}</Text><Text style={s.sub}>{managing?gt("Reorder or remove waiting activities."):gt("Waiting activities run in this order.")}</Text></View>
   <Pressable accessibilityRole="button" accessibilityLabel={managing?gt("Finish managing queue"):gt("Manage queued activities")}
    accessibilityState={{expanded:managing}} onPress={()=>{setManaging(value=>!value);setConfirmClear(false);}}
    style={({pressed})=>[s.manageButton,pressed&&s.arrowPressed]}>
    <Text style={s.manageText}>{managing?gt("Done"):gt("Manage")}</Text>
   </Pressable>
  </View>
  {onAdd?<GameButton compact title={queue.length>=capacity?gt('Queue full'):gt('＋ Add activity')} tone="secondary" disabled={queue.length>=capacity} onPress={onAdd}/>:null}
  {managing&&queue.length>0?<View style={s.clearActions}>
   {confirmClear?<><Text style={[s.pauseText,s.flex]}>{gt("Clear all waiting activities? Current activity will continue.")}</Text><View style={s.clearButtons}><GameButton compact title={gt("Cancel")} tone="secondary" onPress={()=>setConfirmClear(false)}/><GameButton compact title={gt("Confirm clear")} tone="secondary" onPress={()=>{setConfirmClear(false);setManaging(false);onClear();}}/></View></>:
    <View style={s.clearInline}><Text style={[s.sub,s.flex]}>{gt("Changes are saved in your queue.")}</Text><GameButton compact title={gt("Clear queue")} tone="secondary" onPress={()=>setConfirmClear(true)}/></View>}
  </View>:null}
  {paused&&<View style={s.pause}><Text style={s.pauseTitle}>{handoff.nextReady&&(!state.activity||canResume)?gt('READY TO RETRY'):state.activity?gt("QUEUED ACTIVITY WAITING"):gt("QUEUE PAUSED")}</Text><Text style={s.pauseText}>{handoff.nextReady&&(!state.activity||canResume)?gt('The blocker has cleared. You can start the next queued action.'):gl(paused)}</Text></View>}
  {onSetCurrentHandoff&&state.activity&&state.activity.queueGoalCompletedAtMs===undefined&&!handoff.armed&&['combat','mining','woodcutting','fishing','herbalism'].includes(state.activity.kind)?<View style={s.waiting}>
   <Text style={s.waitingTitle}>{gt('Current activity handoff required')}</Text>
   <Text style={s.pauseText}>{gt('The queue waits until the current activity stops.')}</Text>
   {!editHandoff?<GameButton compact title={gt('Choose a stop condition.')} tone="secondary" onPress={()=>{setSelectedHandoff(null);setCustomHours(null);setEditHandoff(true)}}/>:<><View style={s.handoffChips}>{handoffOptions.map(option=>{const selected=customHours===null&&selectedHandoff?.targetId===active?.targetId&&selectedHandoff?.goal.kind===option.goal.kind&&selectedHandoff?.goal.value===option.goal.value;return <Pressable key={option.label} accessibilityRole="radio" accessibilityState={{checked:selected,disabled:handoffBusy}} disabled={handoffBusy} onPress={()=>{Keyboard.dismiss();setCustomHours(null);if(active)setSelectedHandoff({targetId:active.targetId,goal:option.goal})}} style={[s.handoffChip,selected&&s.handoffSelected]}><Text style={s.name}>{option.label}</Text></Pressable>})}<TextInput accessibilityLabel={gt('Custom duration (hours)')} keyboardType="decimal-pad" placeholder="… h" placeholderTextColor={C.muted} value={customHours??''} onFocus={()=>{if(customHours===null)setCustomHandoff('')}} onChangeText={setCustomHandoff} editable={!handoffBusy} style={[s.handoffChip,s.handoffInput,customHours!==null&&s.handoffSelected]}/></View>{handoffIssue?<Text accessibilityRole="alert" style={s.blocker}>{gl(handoffIssue)}</Text>:null}<View style={s.clearButtons}><GameButton compact title={gt('Cancel')} tone="secondary" disabled={handoffBusy} onPress={()=>setEditHandoff(false)}/><GameButton compact title={gt('Save')} disabled={!selectedHandoff||!!handoffIssue||handoffBusy} loading={handoffBusy} onPress={()=>void saveHandoff()}/></View></>}
  </View>:null}
  {!paused&&state.activity&&<View style={handoff.armed?(handoff.nextReady?s.handoff:s.blocked):s.waiting}><Text style={handoff.armed?(handoff.nextReady?s.handoffTitle:s.blockedTitle):s.waitingTitle}>{handoff.armed?(handoff.nextReady?gt("HANDOFF ARMED"):gt("HANDOFF WILL PAUSE")):gt("QUEUE WAITING")}</Text><Text style={s.pauseText}>{handoff.armed?(handoff.nextReady?`${gl(handoff.sourceLabel)} → ${gl(handoff.nextLabel)}`:gt("{source} can stop this activity, but {next} cannot start yet.",{source:gl(handoff.sourceLabel),next:gl(handoff.nextLabel)})):gt("Current activity has no handoff goal. Queued activities are waiting.")}</Text>{progress?<Text style={s.sub}>{gl(progress)}</Text>:null}{handoff.armed&&!handoff.nextReady&&handoff.nextBlocker?<Text style={s.blocker}>{gl(handoff.nextBlocker)}</Text>:null}{handoff.armed&&handoff.safetyEnabled?<Text style={s.safety}>{gt("Combat recovery blocks hunting; storage safety stops all activities.")}</Text>:null}</View>}
  {queue.map((entry,index)=>{const readiness=queuedActivityReadiness(state,entry),label=gl(activityQueueLabel(entry)),region=activityQueueRegion(entry);return <View key={`${index}:${entry.kind}:${entry.targetId}`} style={[s.row,managing&&stackRows&&s.rowStack]}>
   <View style={s.rowInfo}><View style={s.index}><Text style={s.indexText}>{index+1}</Text></View>
    <View style={s.flex}><Text style={s.name}>{label}</Text>
     <Text style={readiness.ready?s.readyMeta:s.blockedMeta}>{entry.kind==='combat'?gt("Hunt"):entry.kind==='gathering'?gt("Gathering"):gl(entry.kind)}{index===0?' · '+gt('next'):''}{region?' · '+region.name:''} · {readiness.ready?gt("Ready"):gl(readiness.blocker)||gt("Blocked")}</Text>{estimate.entrySeconds[index]!==undefined?<Text style={s.meta}>{gt('Work remaining')}: {timeUnits(language,'~'+formatBalanceDuration(estimate.entrySeconds[index]))}</Text>:null}
    </View>
   </View>
   {managing?<View style={[s.controls,stackRows&&s.controlsStack]}>
    <Pressable accessibilityRole="button" accessibilityLabel={gt("Move {label} up",{label})} accessibilityState={{disabled:index===0}} disabled={index===0} onPress={()=>onMove(index,'up')} style={({pressed})=>[s.arrow,index===0&&s.arrowDisabled,pressed&&index>0&&s.arrowPressed]}><EquipmentActionGlyph name="up" color={C.accent}/></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={gt("Move {label} down",{label})} accessibilityState={{disabled:index===queue.length-1}} disabled={index===queue.length-1} onPress={()=>onMove(index,'down')} style={({pressed})=>[s.arrow,index===queue.length-1&&s.arrowDisabled,pressed&&index<queue.length-1&&s.arrowPressed]}><EquipmentActionGlyph name="down" color={C.accent}/></Pressable>
    <View style={[s.remove,stackRows&&s.removeStack]}><GameButton compact style={{minWidth:44,minHeight:44,paddingHorizontal:4}} title={gt("Remove")} icon={<EquipmentActionGlyph name="remove" color={C.bad}/>} tone="secondary" onPress={()=>onRemove(index)}/></View>
   </View>:null}
  </View>})}
  <View style={s.estimate}><View style={s.estimateRow}><Text style={[s.sub,s.flex]}>{gt('Estimated queue completion')}</Text><Text style={s.name}>{estimate.totalSeconds!==undefined?timeUnits(language,'~'+formatBalanceDuration(estimate.totalSeconds)):gt(estimate.manualHandoff?'No automatic handoff':'Estimate unavailable')}</Text></View>{estimate.totalSeconds!==undefined&&estimate.conditional?<Text style={s.sub}>{gt('Estimate assumes goals are reachable and supplies remain available.')}</Text>:null}</View>
  {!state.activity&&!handoff.nextReady&&handoff.nextBlocker?<View style={s.blocked}><Text style={s.blockedTitle}>{gt("NEXT ACTION BLOCKED")}</Text><Text style={s.blocker}>{gl(handoff.nextBlocker)}</Text></View>:null}
  {staleGoal?<Text style={s.blocker}>{gt('This goal was already reached. Remove it and add the activity again with a higher target or a time goal.')}</Text>:null}
  {onResolve&&nextStep&&!handoff.nextReady?<GameButton compact title={nextStep.label} tone="secondary" onPress={()=>onResolve(nextStep.destination)}/>:null}
  {(!state.activity||canResume)&&<GameButton title={canResume?gt("Resume queued combat"):handoff.nextReady?gt("Start next queued action"):gt("Next action unavailable")} disabled={!handoff.nextReady} onPress={onStartNext}/>}
 </View>;
}

function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({
 panel:{gap:6,padding:spacing.sm,borderWidth:1,borderColor:equipmentColors.selectedLine,borderRadius:radii.md,backgroundColor:C.panel},
 header:{flexDirection:'row',alignItems:'center',gap:spacing.sm},headerStack:{alignItems:'stretch',flexDirection:'column'},flex:{flex:1,minWidth:0},manageButton:{minHeight:44,minWidth:86,justifyContent:'center',alignItems:'center',paddingHorizontal:12,borderRadius:radii.sm,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},manageText:{...typography.caption,color:C.accent,fontWeight:'900'},clearActions:{padding:spacing.sm,borderWidth:1,borderColor:C.warning,borderRadius:radii.sm,backgroundColor:C.warningSurface,gap:8},clearInline:{flexDirection:'row',alignItems:'center',gap:8},clearButtons:{flexDirection:'row',justifyContent:'flex-end',flexWrap:'wrap',gap:8},controls:{flexDirection:'row',alignItems:'center',gap:4},controlsStack:{width:'100%'},arrow:{width:44,height:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.bg},arrowDisabled:{opacity:.28},arrowPressed:{opacity:.65},arrowText:{color:C.accent,fontSize:18,fontWeight:'900'},remove:{width:44},removeStack:{width:44},
 kicker:{...typography.caption,color:equipmentColors.goldSoft,fontWeight:'900',letterSpacing:.8},sub:{...typography.caption,color:C.muted},
 row:{minHeight:52,flexDirection:'row',alignItems:'center',gap:spacing.sm,padding:spacing.sm,borderRadius:radii.sm,backgroundColor:C.panel2},rowStack:{alignItems:'stretch',flexDirection:'column'},rowInfo:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:spacing.sm},
 index:{width:28,height:28,alignItems:'center',justifyContent:'center',borderRadius:14,borderWidth:1,borderColor:C.info},indexText:{...typography.caption,color:C.info,fontWeight:'900'},
 handoffChips:{flexDirection:'row',gap:6,paddingVertical:4},handoffInput:{textAlign:'center',color:C.text,fontSize:13,fontWeight:'700'},handoffChip:{minHeight:44,flex:1,minWidth:48,alignItems:'center',justifyContent:'center',paddingHorizontal:6,paddingVertical:6,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel},handoffSelected:{borderColor:C.selectionLine,backgroundColor:C.selection},
 estimate:{gap:3,paddingTop:6,borderTopWidth:1,borderTopColor:C.line},estimateRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6},
 name:{...typography.bodyStrong,color:C.text},meta:{...typography.caption,color:C.muted},readyMeta:{...typography.caption,color:C.good},blockedMeta:{...typography.caption,color:C.warning},
 pause:{gap:2,padding:spacing.sm,borderLeftWidth:3,borderLeftColor:C.warning,backgroundColor:C.warningSurface},pauseTitle:{...typography.caption,color:C.warning,fontWeight:'900',letterSpacing:.7},pauseText:{...typography.caption,color:C.text},handoff:{gap:2,padding:spacing.sm,borderLeftWidth:3,borderLeftColor:C.good,backgroundColor:C.goodSurface},handoffTitle:{...typography.caption,color:C.good,fontWeight:'900',letterSpacing:.7},waiting:{gap:2,padding:spacing.sm,borderLeftWidth:3,borderLeftColor:C.info,backgroundColor:C.panel2},waitingTitle:{...typography.caption,color:C.info,fontWeight:'900',letterSpacing:.7},blocked:{gap:2,padding:spacing.sm,borderLeftWidth:3,borderLeftColor:C.warning,backgroundColor:C.warningSurface},blockedTitle:{...typography.caption,color:C.warning,fontWeight:'900',letterSpacing:.7},blocker:{...typography.caption,color:C.warning,fontWeight:'800'},safety:{...typography.caption,color:C.muted}
});}
