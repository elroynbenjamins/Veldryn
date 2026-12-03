import {useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import type {ActivityQueueGoal,GameState,QueuedActivity} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import {activityQueueCapacity,activityQueueGoalCurrentValue,activityQueueGoalIssue,activityQueueHandoffStatus,activityQueueLabel,currentActivityNeedsQueueHandoff,currentActivityHandoffGoalIssue,normalizeActivityQueueGoal,queuedActivityPlanningReadiness,queuedActivityReadiness} from '../core/activity-queue';
import {useGameplayText} from '../i18n/gameplay';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {GameButton} from './GameButton';

type Props={state:GameState;entry:QueuedActivity;onClose:()=>void;onCommand:(command:GameCommand)=>Promise<void>};
export function QueueActivitySheet({state,entry,onClose,onCommand}:Props){
 const {gt,gl}=useGameplayText(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const craft=entry.kind==='alchemy'||entry.kind==='processing',combat=entry.kind==='combat';
 const [kind,setKind]=useState<ActivityQueueGoal['kind']>('duration_seconds'),[amount,setAmount]=useState(craft?String(entry.craftBatchCount??10):'60');
 const [handoff,setHandoff]=useState<'cycle'|'30'|'60'|'120'|'level'|'manual'|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const current=state.activity,needsHandoff=currentActivityNeedsQueueHandoff(state),existing=activityQueueHandoffStatus(state);
 const canSet=!!current&&['combat','mining','woodcutting','fishing','herbalism'].includes(current.kind);
 const level=current?.kind==='combat'?state.character?.level:current?state.skills.find(row=>row.skillId===current.kind)?.level:undefined;
 const nextLevel=level!==undefined&&level<100;
 const currentGoal:ActivityQueueGoal|undefined=needsHandoff&&canSet&&handoff&&handoff!=='manual'?(handoff==='cycle'?{kind:'next_cycle',value:1}:handoff==='level'?nextLevel?{kind:current?.kind==='combat'?'character_level':'skill_level',value:level!+1}:undefined:{kind:'duration_seconds',value:Number(handoff)*60}):undefined;
 const count=Number(amount),goal=craft?undefined:normalizeActivityQueueGoal({kind,value:kind==='duration_seconds'?count*60:count});
 const job:QueuedActivity={...entry,...(craft?{craftBatchCount:count}:{goal})};
 const currentIssue=currentGoal&&current?currentActivityHandoffGoalIssue(state,current.targetId,currentGoal):undefined;
 const ready=queuedActivityPlanningReadiness(state,job),runtime=queuedActivityReadiness(state,job);
 const issue=activityQueueGoalIssue(state,job),full=(state.character?.activityQueue?.length??0)>=activityQueueCapacity(state);
 const valid=amount.trim()!==''&&Number.isSafeInteger(count)&&count>0&&(craft?count<=10000:!!goal);
 const waiting=needsHandoff&&(!canSet||handoff==='manual');
 const canSave=valid&&!busy&&!full&&ready.ready&&!issue&&!currentIssue&&(!needsHandoff||waiting||!!currentGoal);
 const chooseKind=(next:ActivityQueueGoal['kind'])=>{
  setKind(next);setAmount(String(next==='duration_seconds'?60:next==='session_kills'?100:(next==='skill_level'||next==='character_level')?Math.min(100,(activityQueueGoalCurrentValue(state,{...entry,goal:{kind:next,value:1}})??1)+1):(activityQueueGoalCurrentValue(state,{...entry,goal:{kind:next,value:1}})??0)+100));
 };
 const save=async()=>{
  if(!canSave)return;
  setBusy(true);setError('');
  try{
   await onCommand({type:'queue_add',args:{kind:entry.kind,id:entry.targetId,...(entry.combatTacticId?{tacticId:entry.combatTacticId}:{}),...(entry.huntGoalId?{goalId:entry.huntGoalId}:{}),...(craft?{count}:{goal}),...(needsHandoff&&current?(waiting?{keepCurrentRunning:true}:{handoffTargetId:current.targetId,handoffGoal:currentGoal}):{})}});
   onClose();
  }catch(e){setError(e instanceof Error?e.message:gt('Could not update the queue.'));}finally{setBusy(false);}
 };
 const chip=(key:string,label:string,selected:boolean,press:()=>void)=><Pressable key={key} accessibilityRole="radio" accessibilityState={{checked:selected,disabled:busy}} disabled={busy} onPress={press} style={[s.chip,selected&&s.selected]}><Text style={s.chipText}>{selected?'✓ ':''}{label}</Text></Pressable>;
 return <GameModalSurface visible reduceMotion={state.settings.reduceMotion} onClose={()=>{if(!busy)onClose();}} dismissOnBackdrop={!busy}>
  <GameModalHeader title={gt('Queue activity')} onClose={onClose} closeDisabled={busy}/>
  <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <Text style={s.title}>{gl(activityQueueLabel({...entry,goal:undefined}))}</Text>
   <Text style={s.label}>{craft?gt('Batches to craft'):gt('New activity goal')}</Text>
   {!craft?<View style={s.chips}>{chip('duration',gt('Duration'),kind==='duration_seconds',()=>chooseKind('duration_seconds'))}{combat?<>{chip('kills',gt('Enemies defeated'),kind==='session_kills',()=>chooseKind('session_kills'))}{chip('character-level',gt('Character level'),kind==='character_level',()=>chooseKind('character_level'))}</>:<>{chip('items',gt('Resource quantity'),kind==='item_quantity',()=>chooseKind('item_quantity'))}{chip('level',gt('Skill level'),kind==='skill_level',()=>chooseKind('skill_level'))}</>}</View>:null}
   <View style={s.amountRow}><TextInput accessibilityLabel={craft?gt('Batches to craft'):gt('Queue goal amount')} keyboardType="number-pad" value={amount} onChangeText={setAmount} editable={!busy} style={s.input}/><Text style={s.meta}>{craft?gt('Batches'):kind==='duration_seconds'?gt('Minutes'):kind==='item_quantity'?gt('Total in storage'):kind==='session_kills'?gt('Enemies defeated'):kind==='character_level'?gt('Target character level'):gt('Target skill level')}</Text></View>
   {craft?<View style={s.chips}>{[10,50,100,200].map(n=>chip(String(n),String(n),count===n,()=>setAmount(String(n))))}</View>:null}
   {needsHandoff?<View style={s.section}><Text style={s.label}>{gt('When should the current activity end?')}</Text>
    {canSet?<View style={s.chips}>{chip('cycle',gt('After current action'),handoff==='cycle',()=>setHandoff('cycle'))}{chip('30','30m',handoff==='30',()=>setHandoff('30'))}{chip('60','1h',handoff==='60',()=>setHandoff('60'))}{chip('120','2h',handoff==='120',()=>setHandoff('120'))}{nextLevel?chip('level',gt(current?.kind==='combat'?'Next character level':'Next skill level'),handoff==='level',()=>setHandoff('level')):null}{chip('manual',gt('Manual stop'),handoff==='manual',()=>setHandoff('manual'))}</View>:null}
    <Text style={waiting?s.warning:s.meta}>{waiting?gt('The queue waits until the current activity stops.'):handoff==='cycle'?gt('The next completed action triggers the handoff.'):handoff==='level'?gt('The queue starts when the target level is reached.'):handoff?gt('The stop timer begins when you confirm.'):gt('Choose a stop condition.')}</Text>
   </View>:current?<Text style={s.meta}>{existing.sourceLabel?gl(existing.sourceLabel):gt('Existing queue order is preserved.')}</Text>:null}
   {craft&&!runtime.ready&&ready.ready?<Text style={s.warning}>{gt('Materials and Gold are checked at start. Missing inputs pause the queue.')}</Text>:null}
   {full||issue||currentIssue||!ready.ready||error?<Text accessibilityRole="alert" style={s.warning}>{gl(error||currentIssue||issue||(full?'Queue full':ready.blocker))}</Text>:null}
  </ScrollView>
  <GameButton title={gt('Add to queue')} onPress={save} loading={busy} disabled={!canSave}/>
 </GameModalSurface>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 body:{gap:10,paddingBottom:12},title:{fontSize:16,fontWeight:'800',color:C.text},label:{fontSize:13,fontWeight:'700',color:C.text},meta:{fontSize:12,lineHeight:17,color:C.muted,flexShrink:1},warning:{fontSize:12,lineHeight:17,color:C.warning},chips:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{minHeight:44,paddingHorizontal:12,paddingVertical:8,justifyContent:'center',borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},selected:{borderColor:C.selectionLine,backgroundColor:C.selection},chipText:{fontSize:12,fontWeight:'700',color:C.text},amountRow:{flexDirection:'row',alignItems:'center',gap:10},input:{minHeight:44,minWidth:95,borderWidth:1,borderColor:C.lineStrong,borderRadius:8,paddingHorizontal:12,color:C.text,backgroundColor:C.bg,fontSize:16},section:{gap:7,paddingTop:10,borderTopWidth:1,borderTopColor:C.line}
});}
