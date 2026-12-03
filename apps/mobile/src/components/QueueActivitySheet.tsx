import {useMemo,useState} from 'react';
import {Keyboard,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import type {ActivityQueueGoal,GameState,QueuedActivity} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import {activityQueueCapacity,currentActivityNeedsQueueHandoff,currentActivityHandoffGoalIssue,normalizeActivityQueueGoal,queuedActivityPlanningReadiness,queuedActivityReadiness} from '../core/activity-queue';
import {gatheringBalanceProjection,formatBalanceDuration} from '../core/balance-projection';
import {combatSustainProjection,offlineCapSeconds} from '../core/game';
import {professionActionPace} from '../core/profession-action-pace';
import {GATHERING} from '../content/skills';
import {HERB_NODES} from '../content/herbalism';
import {FAITH_TIERS} from '../content/faith';
import {mealSpeedFactor} from '../core/meal-buffs';
import {alchemyRecipeDef} from '../content/alchemy';
import {processingRecipeDef} from '../core/processing';
import {localizedItemName} from '../i18n/starter-item-names';
import {formatGameNumber} from '../core/number-format';
import {useGameplayText} from '../i18n/gameplay';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {GameButton} from './GameButton';

type HandoffPlan={targetId:string;goal?:ActivityQueueGoal;keepCurrentRunning?:true};
type Props={state:GameState;entry:QueuedActivity;onClose:()=>void;onCommand?:(command:GameCommand)=>Promise<void>;onSubmit?:(entry:QueuedActivity,handoff?:HandoffPlan)=>Promise<void>;onComplete?:()=>void;onBusyChange?:(busy:boolean)=>void};
/** Inline editor: the enclosing activity row owns expansion and scrolling. */
export function QueueActivitySheet({state,entry,onClose,onCommand,onSubmit,onComplete,onBusyChange}:Props){
 const {gt,gl,language}=useGameplayText(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const craft=entry.kind==='alchemy'||entry.kind==='processing',combat=entry.kind==='combat',faith=entry.kind==='faith';
 const [amount,setAmount]=useState(craft?String(entry.craftBatchCount??50):faith?'100':'4');
 const [custom,setCustom]=useState(craft&&![10,50,100].includes(entry.craftBatchCount??50));
 const [allFaith,setAllFaith]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const current=state.activity,needsHandoff=currentActivityNeedsQueueHandoff(state);
 const canSet=!!current&&['combat','mining','woodcutting','fishing','herbalism'].includes(current.kind);
 // The previous Home default was four hours. Keep it as the automatic first handoff, never override an existing goal.
 const currentGoal:ActivityQueueGoal|undefined=needsHandoff&&canSet?{kind:'duration_seconds',value:4*3600}:undefined;
 const count=Number(amount),goal=craft||faith?undefined:normalizeActivityQueueGoal({kind:'duration_seconds',value:Math.round(count*3600)});
 const job:QueuedActivity={...entry,...(craft?{craftBatchCount:count}:faith?{faithPracticeCount:allFaith?'all':count}:{goal}),...(combat?{huntGoalId:'open'}:{})};
 const currentIssue=currentGoal&&current?currentActivityHandoffGoalIssue(state,current.targetId,currentGoal):undefined;
 const ready=queuedActivityPlanningReadiness(state,job),runtime=queuedActivityReadiness(state,job),full=(state.character?.activityQueue?.length??0)>=activityQueueCapacity(state);
 const recipe=entry.kind==='alchemy'?alchemyRecipeDef(entry.targetId):entry.kind==='processing'?processingRecipeDef(entry.targetId):undefined;
 const craftPace=useMemo(()=>recipe?professionActionPace(state,recipe,'batch'):undefined,[state,recipe]);
 const node=[...GATHERING,...HERB_NODES].find(row=>row.id===entry.targetId);
 const gathering=useMemo(()=>node&&entry.kind==='gathering'?gatheringBalanceProjection(state,node,0):undefined,[state,node,entry.kind]);
 const hunt=useMemo(()=>combat?combatSustainProjection(state,entry.targetId,1,{tacticId:entry.combatTacticId}):undefined,[state,combat,entry.targetId,entry.combatTacticId]);
 const tier=faith?FAITH_TIERS.find(row=>row.id===entry.targetId):undefined;
 const max=faith?1000:craft?Math.min(10000,craftPace?Math.floor(offlineCapSeconds(state)/craftPace.cycleSeconds):0):30;
 const valid=faith&&allFaith?!!tier:amount.trim()!==''&&Number.isFinite(count)&&count>=(craft||faith?1:.01)&&count<=max&&(craft||faith?Number.isSafeInteger(count)&&count>=1&&(craft?!!recipe:!!tier):!!goal);
 const waiting=needsHandoff&&!canSet;
 const canSave=!!(onSubmit||onCommand)&&valid&&!busy&&!full&&ready.ready&&!currentIssue&&(!needsHandoff||waiting||!!currentGoal);
 const f=(n:number)=>formatGameNumber(Math.max(0,Math.floor(n)),state.settings.numberMode,language);
 const h=count;
 const preview=valid?(tier&&!allFaith?[`~${formatBalanceDuration(count*tier.seconds/mealSpeedFactor(state.character,'noncombat'))}`,`${f(count*tier.water)} ${gl('Holy Water')}`]:recipe&&craftPace?[`${f(count*recipe.output.quantity)} ${localizedItemName(language,recipe.output.itemId)}`,`~${formatBalanceDuration(count*craftPace.cycleSeconds)}`,`${f(count*recipe.gold)} ${gt('Gold')}`,`~${f(count*craftPace.xpPerAction)} XP`]:gathering&&node?[`~${f(h*gathering.runtimeItemsPerHour)} ${localizedItemName(language,node.itemId)}`,`~${f(h*gathering.xpPerHour)} XP`]:hunt?[`~${f(h*hunt.killsPerHour)} ${gt('Enemies defeated')}`,`~${f(h*hunt.xpPerHour)} XP`,`~${f(h*hunt.goldPerHour)} ${gt('Gold')}`]:[]):[];
 const save=async()=>{
  if(!canSave)return;setBusy(true);onBusyChange?.(true);setError('');
  try{
   const handoffPlan:HandoffPlan|undefined=needsHandoff&&current?{targetId:current.targetId,...(waiting?{keepCurrentRunning:true}:{goal:currentGoal})}:undefined;
   if(onSubmit)await onSubmit(job,handoffPlan);
   else if(onCommand)await onCommand({type:'queue_add',args:{kind:entry.kind,id:entry.targetId,...(entry.combatTacticId?{tacticId:entry.combatTacticId}:{}),...(combat?{goalId:'open'}:{}),...(craft?{count}:faith?{count:job.faithPracticeCount}:{goal}),...(handoffPlan?.keepCurrentRunning?{keepCurrentRunning:true}:handoffPlan?.goal?{handoffTargetId:handoffPlan.targetId,handoffGoal:handoffPlan.goal}:{})}});
   (onComplete??onClose)();
  }catch(e){setError(e instanceof Error?e.message:gt('Could not update the queue.'));}finally{setBusy(false);onBusyChange?.(false);}
 };
 const chip=(key:string,label:string,selected:boolean,press:()=>void,disabled=false)=><Pressable key={key} accessibilityRole="radio" accessibilityState={{checked:selected,disabled:busy||disabled}} disabled={busy||disabled} onPress={press} style={[s.chip,selected&&s.selected,disabled&&s.disabled]}><Text style={s.chipText}>{label}</Text></Pressable>;
 return <View style={s.body} testID={'queue-inline-'+entry.targetId}>
  <Text style={s.label}>{craft?gt('Batches to craft'):faith?gl('Practices to reserve'):gt('Duration')}</Text>
  <View style={s.chips}>{(craft?[10,50,100]:faith?[100,500]:[2,4,8]).map(n=>chip(String(n),craft||faith?String(n):n+'h',!custom&&!allFaith&&count===n,()=>{Keyboard.dismiss();setCustom(false);setAllFaith(false);setAmount(String(n))},n>max))}{faith?chip('all',gl('Use all resources'),allFaith,()=>{setCustom(false);setAllFaith(true)}):null}<TextInput accessibilityLabel={craft?gt('Batches to craft'):faith?gl('Practices to reserve'):gt('Custom duration (hours)')} keyboardType={craft||faith?'number-pad':'decimal-pad'} placeholder={craft||faith?'#':gt('Custom')+' h'} placeholderTextColor={C.muted} value={custom?amount:''} onFocus={()=>{if(!custom){setCustom(true);setAllFaith(false);setAmount('')}}} onChangeText={value=>{setCustom(true);setAllFaith(false);setAmount(craft||faith?value:value.replace(',','.'))}} editable={!busy} style={[s.input,custom&&s.selected]}/></View>
  {preview.length?<Text style={s.preview}>{preview.join(' · ')}</Text>:null}
  {valid&&recipe?<Text style={s.meta}>{recipe.inputs.map(input=>f(input.quantity*count)+' '+localizedItemName(language,input.itemId)).join(' · ')}</Text>:null}
  {waiting?<Text style={s.warning}>{gt('The queue waits until the current activity stops.')}</Text>:null}
  {faith&&allFaith&&!runtime.ready&&ready.ready?<Text style={s.warning}>{gl(runtime.blocker)}</Text>:null}
  {craft&&!runtime.ready&&ready.ready?<Text style={s.warning}>{gt('Materials and Gold are checked at start. Missing inputs pause the queue.')}</Text>:null}
  {!valid?<Text style={s.warning}>{craft||faith?gl(craft?'Batches':'Practices'):gt('Duration')}: {craft||faith?'1':'0.01'}–{max}{craft||faith?'':'h'}</Text>:null}
  {full||currentIssue||!ready.ready||error?<Text accessibilityRole="alert" style={s.warning}>{gl(error||currentIssue||(full?'Queue full':ready.blocker))}</Text>:null}
  <GameButton compact title={currentGoal?gt('Queue · current task 4h'):gt('Queue')} onPress={save} loading={busy} disabled={!canSave}/>
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 body:{gap:5,padding:8,borderTopWidth:1,borderTopColor:C.line,backgroundColor:C.panel2},flex:{flex:1,minWidth:0},label:{fontSize:12,fontWeight:'700',color:C.text},meta:{fontSize:11,lineHeight:15,color:C.muted,flexShrink:1},preview:{fontSize:12,lineHeight:17,color:C.good,fontWeight:'700'},warning:{fontSize:11,lineHeight:15,color:C.warning},chips:{flexDirection:'row',flexWrap:'wrap',gap:4},chip:{minHeight:44,flex:1,minWidth:48,paddingHorizontal:4,paddingVertical:5,alignItems:'center',justifyContent:'center',borderRadius:7,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},selected:{borderColor:C.selectionLine,backgroundColor:C.selection},disabled:{opacity:.4},chipText:{fontSize:12,fontWeight:'700',color:C.text},amountRow:{flexDirection:'row',alignItems:'center',gap:6,flexWrap:'wrap'},input:{flex:1.35,minHeight:44,minWidth:66,borderWidth:1,borderColor:C.lineStrong,borderRadius:7,paddingHorizontal:4,textAlign:'center',color:C.text,backgroundColor:C.bg,fontSize:13},section:{gap:4,paddingTop:6,borderTopWidth:1,borderTopColor:C.line}
});}
