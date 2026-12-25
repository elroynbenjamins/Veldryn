import {useMemo,useRef,useState,type RefObject} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {GameState,QueuedActivity} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import {activityQueueCapacity,activityQueueGoalLabel,currentQueueProgressLabel,currentActivityHandoffGoalIssue,normalizeActivityQueue,queuedActivityPlanningReadiness,queuedActivityReadiness} from '../core/activity-queue';
import {canSetHoursHandoff,canStartHoursQueueNow,hoursQueueHandoff,hoursQueueGoal,needsHoursHandoff,newHoursQueueJob,type QueueCurrentHandoff} from '../core/activity-queue-ui';
import {activityTargetLabel} from '../core/activity-target-label';
import {gatheringBalanceProjection} from '../core/balance-projection';
import {combatSustainProjection} from '../core/game';
import {useCombatProjectionBuffKey} from './useCombatProjectionBuffKey';
import {GATHERING} from '../content/skills';
import {HERB_NODES} from '../content/herbalism';
import {localizedItemName} from '../i18n/starter-item-names';
import {formatGameNumber} from '../core/number-format';
import {unitLabel} from '../i18n/unit-labels';
import {gameErrorText} from '../i18n/game-error-text';
import {queueUiText} from '../i18n/activity-queue-ui';
import {timeUnits} from '../i18n/duration-format';
import {useGameplayText} from '../i18n/gameplay';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {GameButton} from './GameButton';
import {QueueHoursInput} from './QueueHoursInput';

type Props={state:GameState;entry:QueuedActivity;onClose:()=>void;onCommand?:(command:GameCommand)=>Promise<void>;onSubmit?:(entry:QueuedActivity,handoff?:QueueCurrentHandoff)=>Promise<void>;onComplete?:()=>void;onBusyChange?:(busy:boolean)=>void;onStartAfterAdd?:(entry:QueuedActivity)=>Promise<boolean>;sharedActionLock?:RefObject<boolean>;disabled?:boolean};
/** The selected activity and its duration live in the enclosing list/sheet. No count or level goal is created here. */
export function QueueActivitySheet({state,entry,onClose,onCommand,onSubmit,onComplete,onBusyChange,onStartAfterAdd,sharedActionLock,disabled=false}:Props){
 const {gt,gl,language}=useGameplayText(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const [amount,setAmount]=useState('4'),[custom,setCustom]=useState(false),[handoffHours,setHandoffHours]=useState('4'),[handoffCustom,setHandoffCustom]=useState(false),[keep,setKeep]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),ownLock=useRef(false),lock=sharedActionLock??ownLock;
 const job=newHoursQueueJob(entry,amount),goal=hoursQueueGoal(amount),current=state.activity,needsHandoff=needsHoursHandoff(state),canSet=canSetHoursHandoff(state),handoffPlan=hoursQueueHandoff(state,keep?'keep':'stop',handoffHours);
 const currentIssue=handoffPlan?.goal&&current?currentActivityHandoffGoalIssue(state,current.targetId,handoffPlan.goal):undefined;
 const planning=queuedActivityPlanningReadiness(state,job),runtime=queuedActivityReadiness(state,job),full=normalizeActivityQueue(state.character?.activityQueue,activityQueueCapacity(state)).length>=activityQueueCapacity(state);
 const canSave=!!(onSubmit||onCommand)&&!!job&&!busy&&!disabled&&!full&&planning.ready&&!currentIssue&&(!needsHandoff||!!handoffPlan);
 const savedStop=current?.queueGoal?(current.queueGoal.kind==='duration_seconds'?timeUnits(language,Number((current.queueGoal.value/3600).toFixed(2))+'h'):gl(activityQueueGoalLabel(current.queueGoal))):gl(current?.huntGoal?.label);
 const startEligible=!!onStartAfterAdd&&!!job&&canSave&&canStartHoursQueueNow(state,job);
 const node=entry.kind==='gathering'?[...GATHERING,...HERB_NODES].find(row=>row.id===entry.targetId):undefined,combat=entry.kind==='combat';
 const buffKey=useCombatProjectionBuffKey(state,combat);
 const preview=useMemo(()=>{if(!goal)return [];const h=goal.value/3600,f=(n:number)=>formatGameNumber(Math.max(0,Math.floor(n)),state.settings.numberMode,language);try{
  if(node){const rate=gatheringBalanceProjection(state,node,0);return [`~${f(h*rate.runtimeItemsPerHour)} ${localizedItemName(language,node.itemId)}`,`~${f(h*rate.xpPerHour)} ${unitLabel(language,'XP')}`];}
  if(combat){const rate=combatSustainProjection(state,entry.targetId,1,{tacticId:entry.combatTacticId,freshHunt:true});if(!rate)return [];return [`~${f(h*rate.killsPerHour)} ${gt('Enemies defeated')}`,`~${f(h*rate.xpPerHour)} ${unitLabel(language,'XP')}`,`~${f(h*rate.goldPerHour)} ${gt('Gold')}`];}
 }catch{return [];}return [];},[goal?.value,state,node,combat,entry.targetId,entry.combatTacticId,buffKey,language,gt]);
 const save=async(start=false)=>{
  if(!canSave||!job||lock.current||(start&&!startEligible))return;lock.current=true;setBusy(true);onBusyChange?.(true);setError('');
  let added=false;
  try{
   if(onSubmit)await onSubmit(job,handoffPlan);
   else if(onCommand)await onCommand({type:'queue_add',args:{kind:job.kind,id:job.targetId,...(job.combatTacticId?{tacticId:job.combatTacticId}:{}),...(job.kind==='combat'?{goalId:'open'}:{}),goal:job.goal,...(handoffPlan?.keepCurrentRunning?{keepCurrentRunning:true}:handoffPlan?.goal?{handoffTargetId:handoffPlan.targetId,handoffGoal:handoffPlan.goal}:{})}});
   added=true;
   if(start&&onStartAfterAdd)await onStartAfterAdd(job);
  }catch(e){if(!added)setError(gameErrorText(language,e,'Could not update the queue.'));}
  finally{lock.current=false;setBusy(false);onBusyChange?.(false);if(added)(onComplete??onClose)();}
 };
 return <View style={s.body} testID={'queue-inline-'+entry.targetId}>
  <Text style={s.label}>{gt('Duration')}</Text><QueueHoursInput value={amount} custom={custom} disabled={busy||disabled} onChange={(v,c)=>{setAmount(v);setCustom(c);setError('');}}/>
  {!goal?<Text style={s.warning}>{gt('Duration')}: 0.01–30h</Text>:null}
  {preview.length>0?<Text style={s.preview}>{preview.join(' · ')}</Text>:null}
  {job&&!runtime.ready&&planning.ready?<Text style={s.warning}>{gl(runtime.blocker)}</Text>:null}
  {current&&needsHandoff?<View style={s.handoff}>
   <Text style={s.label}>{gt('Current activity handoff')} · {gl(activityTargetLabel(current))}</Text>
   {canSet?<><QueueHoursInput value={handoffHours} custom={handoffCustom} inactive={keep} disabled={busy||disabled} onChange={(v,c)=>{setHandoffHours(v);setHandoffCustom(c);setKeep(false);}}/>
    <Pressable accessibilityRole="radio" accessibilityState={{checked:keep,disabled:busy||disabled}} disabled={busy||disabled} onPress={()=>setKeep(v=>!v)} style={[s.keep,keep&&{borderColor:C.selectionLine,backgroundColor:C.selection}]}><Text style={s.label}>{gt('Keep running · queued activities will wait')}</Text></Pressable>
    {!keep&&!handoffPlan?.goal?<Text style={s.warning}>{gt('Duration')}: 0.01–30h</Text>:null}
    {!keep&&handoffPlan?.goal?<Text style={s.meta}>{gt('Your selected stop and the new queue entry are saved together. The timer starts when you confirm.')}</Text>:null}</>:<Text style={s.warning}>{gt('The queue waits until the current activity stops.')}</Text>}
   {keep?<Text style={s.meta}>{gt('The queue waits until the current activity stops.')}</Text>:null}
  </View>:current?<Text style={s.meta}>{gt('Current activity handoff')} · {gl(activityTargetLabel(current))}{savedStop?' · '+savedStop:''} · {queueUiText(language,savedStop?'Saved stop unchanged':'Current stop remains unchanged')}{currentQueueProgressLabel(state)?' · '+gl(currentQueueProgressLabel(state)):''}</Text>:null}
  {full||currentIssue||job&&!planning.ready||error?<Text accessibilityRole="alert" style={s.warning}>{gl(error||currentIssue||(full?'Queue full':planning.blocker))}</Text>:null}
  <View style={s.actions}>{startEligible?<GameButton compact title={queueUiText(language,'Start now')} disabled={!canSave} loading={busy} onPress={()=>void save(true)} style={s.action}/>:null}<GameButton compact title={gt('Add to queue')} onPress={()=>void save()} loading={busy} disabled={!canSave} style={s.action}/></View>
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({body:{gap:6,padding:8,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},label:{fontSize:13,fontWeight:'800',color:C.text},meta:{fontSize:11,lineHeight:16,color:C.muted},preview:{fontSize:12,lineHeight:17,color:C.good,fontWeight:'700'},warning:{fontSize:12,lineHeight:17,color:C.warning},handoff:{gap:6,paddingTop:6,borderTopWidth:1,borderTopColor:C.line},keep:{minHeight:48,padding:6,borderWidth:1,borderColor:C.lineStrong,borderRadius:8,justifyContent:'center',alignItems:'center'},actions:{flexDirection:'row',flexWrap:'wrap',gap:6},action:{flexGrow:1,flexBasis:120,minWidth:0,minHeight:48}});}
