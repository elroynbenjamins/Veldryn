import {timeUnits} from '../i18n/duration-format';
import {unitLabel} from '../i18n/unit-labels';
import {gameErrorText} from '../i18n/game-error-text';
import {useMemo,useRef,useState,type ReactNode,type RefObject} from 'react';
import {Keyboard,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import type {ActivityQueueGoal,GameState,QueuedActivity} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import {activityQueueCapacity,currentActivityNeedsQueueHandoff,currentActivityHandoffGoalIssue,normalizeActivityQueueGoal,queuedActivityPlanningReadiness,queuedActivityReadiness} from '../core/activity-queue';
import {gatheringBalanceProjection,formatBalanceDuration} from '../core/balance-projection';
import {combatSustainProjection,offlineCapSeconds} from '../core/game';
import {useCombatProjectionBuffKey} from './useCombatProjectionBuffKey';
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
type Props={state:GameState;entry:QueuedActivity;onClose:()=>void;onCommand?:(command:GameCommand)=>Promise<void>;onSubmit?:(entry:QueuedActivity,handoff?:HandoffPlan)=>Promise<void>;onComplete?:()=>void;onBusyChange?:(busy:boolean)=>void;sharedCraftCount?:number;startAction?:ReactNode;disabled?:boolean;sharedActionLock?:RefObject<boolean>};
/** Batch presets for quantity crafts (materials, food, potions). Equipment and tools are never queued here. */
export const CRAFT_QUEUE_PRESETS:readonly number[]=[25,50,100];
/** Inline editor: the enclosing activity row owns expansion and scrolling. */
export function QueueActivitySheet({state,entry,onClose,onCommand,onSubmit,onComplete,onBusyChange,sharedCraftCount,startAction,disabled=false,sharedActionLock}:Props){
 const {gt,gl,language}=useGameplayText(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const craft=entry.kind==='alchemy'||entry.kind==='processing',combat=entry.kind==='combat',faith=entry.kind==='faith';
 const [amount,setAmount]=useState(craft?String(entry.craftBatchCount??50):faith?'100':'4');
 const [custom,setCustom]=useState(craft&&!CRAFT_QUEUE_PRESETS.includes(entry.craftBatchCount??50));
 const [allFaith,setAllFaith]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),busyRef=useRef(false);
 // Start and Queue are competing writes in shared craft details. A ref is
 // synchronous even when React has not yet rendered the disabled buttons.
 const actionLock=sharedActionLock??busyRef;
 const shared=craft&&sharedCraftCount!==undefined;
 const current=state.activity,needsHandoff=currentActivityNeedsQueueHandoff(state);
 const canSet=!!current&&['combat','mining','woodcutting','fishing','herbalism'].includes(current.kind);
 // The previous Home default was four hours. Keep it as the automatic first handoff, never override an existing goal.
 const currentGoal:ActivityQueueGoal|undefined=needsHandoff&&canSet?{kind:'duration_seconds',value:4*3600}:undefined;
 const count=shared?sharedCraftCount!:Number(amount),goal=craft||faith?undefined:normalizeActivityQueueGoal({kind:'duration_seconds',value:Math.round(count*3600)});
 const job:QueuedActivity={...entry,...(craft?{craftBatchCount:count}:faith?{faithPracticeCount:allFaith?'all':count}:{goal}),...(combat?{huntGoalId:'open'}:{})};
 const currentIssue=currentGoal&&current?currentActivityHandoffGoalIssue(state,current.targetId,currentGoal):undefined;
 const ready=queuedActivityPlanningReadiness(state,job),runtime=queuedActivityReadiness(state,job),full=(state.character?.activityQueue?.length??0)>=activityQueueCapacity(state);
 const recipe=entry.kind==='alchemy'?alchemyRecipeDef(entry.targetId):entry.kind==='processing'?processingRecipeDef(entry.targetId):undefined;
 const craftPace=useMemo(()=>recipe?professionActionPace(state,recipe,'batch'):undefined,[state,recipe]);
 const node=entry.kind==='gathering'?[...GATHERING,...HERB_NODES].find(row=>row.id===entry.targetId):undefined;
 const gathering=useMemo(()=>node&&entry.kind==='gathering'?gatheringBalanceProjection(state,node,0):undefined,[state,node,entry.kind]);
 const buffKey=useCombatProjectionBuffKey(state,combat);
 const hunt=useMemo(()=>combat?combatSustainProjection(state,entry.targetId,1,{tacticId:entry.combatTacticId,freshHunt:true}):undefined,[state,combat,entry.targetId,entry.combatTacticId,buffKey]);
 const tier=faith?FAITH_TIERS.find(row=>row.id===entry.targetId):undefined;
 const max=faith?1000:craft?Math.min(10000,craftPace?Math.floor(offlineCapSeconds(state)/craftPace.cycleSeconds):0):30;
 const valid=faith&&allFaith?!!tier:(shared||amount.trim()!=='')&&Number.isFinite(count)&&count>=(craft||faith?1:.01)&&count<=max&&(craft||faith?Number.isSafeInteger(count)&&count>=1&&(craft?!!recipe:!!tier):!!goal);
 const waiting=needsHandoff&&!canSet;
 const canSave=!!(onSubmit||onCommand)&&valid&&!busy&&!disabled&&!full&&ready.ready&&!currentIssue&&(!needsHandoff||waiting||!!currentGoal);
 const f=(n:number)=>formatGameNumber(Math.max(0,Math.floor(n)),state.settings.numberMode,language);
 const h=count;
 const preview=valid&&!shared?(tier&&!allFaith?[timeUnits(language,`~${formatBalanceDuration(count*tier.seconds/mealSpeedFactor(state.character,'noncombat'))}`),`${f(count*tier.water)} ${gl('Holy Water')}`]:recipe&&craftPace?[`${f(count*recipe.output.quantity)} ${localizedItemName(language,recipe.output.itemId)}`,`~${formatBalanceDuration(count*craftPace.cycleSeconds)}`,`${f(count*recipe.gold)} ${gt('Gold')}`,`~${f(count*craftPace.xpPerAction)} ${unitLabel(language,'XP')}`]:gathering&&node?[`~${f(h*gathering.runtimeItemsPerHour)} ${localizedItemName(language,node.itemId)}`,`~${f(h*gathering.xpPerHour)} ${unitLabel(language,'XP')}`]:hunt?[`~${f(h*hunt.killsPerHour)} ${gt('Enemies defeated')}`,`~${f(h*hunt.xpPerHour)} ${unitLabel(language,'XP')}`,`~${f(h*hunt.goldPerHour)} ${gt('Gold')}`]:[]):[];
 const save=async()=>{
  if(!canSave||actionLock.current)return;actionLock.current=true;setBusy(true);onBusyChange?.(true);setError('');
  try{
   const handoffPlan:HandoffPlan|undefined=needsHandoff&&current?{targetId:current.targetId,...(waiting?{keepCurrentRunning:true}:{goal:currentGoal})}:undefined;
   if(onSubmit)await onSubmit(job,handoffPlan);
   else if(onCommand)await onCommand({type:'queue_add',args:{kind:entry.kind,id:entry.targetId,...(entry.combatTacticId?{tacticId:entry.combatTacticId}:{}),...(combat?{goalId:'open'}:{}),...(craft?{count}:faith?{count:job.faithPracticeCount}:{goal}),...(handoffPlan?.keepCurrentRunning?{keepCurrentRunning:true}:handoffPlan?.goal?{handoffTargetId:handoffPlan.targetId,handoffGoal:handoffPlan.goal}:{})}});
   (onComplete??onClose)();
  }catch(e){setError(gameErrorText(language,e,'Could not update the queue.'));}finally{actionLock.current=false;setBusy(false);onBusyChange?.(false);}
 };
 const chip=(key:string,label:string,selected:boolean,press:()=>void,disabled=false)=><Pressable key={key} accessibilityRole="radio" accessibilityState={{checked:selected,disabled:busy||disabled}} disabled={busy||disabled} onPress={press} style={[s.chip,selected&&s.selected,disabled&&s.disabled]}><Text numberOfLines={1} style={[s.chipText,selected&&s.selectedText]}>{label}</Text></Pressable>;
 const missingGold=recipe?Math.max(0,recipe.gold*count-(state.character?.gold??0)):0;
 const missingInputs=shared&&valid&&recipe?recipe.inputs.flatMap(input=>{const owned=[...state.inventory.stacks,...state.bank.stacks].filter(stack=>stack.itemId===input.itemId).reduce((total,stack)=>total+stack.quantity,0),missing=input.quantity*count-owned;return missing>0?[gt('Need {amount} more {item}',{amount:f(missing),item:localizedItemName(language,input.itemId)})]:[]}):[];
 if(shared)return <View style={s.shared} testID={'queue-inline-'+entry.targetId}>
  {valid&&(missingGold>0||missingInputs.length>0)?<Text style={s.warning}>{[...(missingGold>0?[gt('Need {amount} more Gold',{amount:f(missingGold)})]:[]),...missingInputs].join(' · ')}</Text>:null}
  {!valid?<Text style={s.warning}>{gt('Batches to craft')}: 1–{max}</Text>:null}
  {waiting?<Text style={s.warning}>{gt('The queue waits until the current activity stops.')}</Text>:null}
  {valid&&ready.ready&&!full&&!currentIssue?<Text style={s.meta}>{gt('Materials and Gold are checked at start. Missing inputs pause the queue.')}</Text>:null}
  {valid&&!runtime.ready&&ready.ready&&missingGold===0&&missingInputs.length===0?<Text style={s.warning}>{gl(runtime.blocker)}</Text>:null}
  {full||currentIssue||!ready.ready||error?<Text accessibilityRole="alert" style={s.warning}>{gl(error||currentIssue||(full?'Queue full':ready.blocker))}</Text>:null}
  {currentGoal&&valid&&ready.ready&&!full&&!currentIssue?<Text style={s.meta}>{gt('Queue · current task 4h')}</Text>:null}
  <View style={s.actions}><View style={s.action}>{startAction}</View><View style={s.action}><GameButton tone="secondary" title={gt('Queue')+' '+f(count)} onPress={save} loading={busy} disabled={!canSave}/></View></View>
 </View>;
 return <View style={s.body} testID={'queue-inline-'+entry.targetId}>
  <Text style={s.label}>{craft?gt('Batches to craft'):faith?gl('Practices to reserve'):gt('Duration')}</Text>
  <View style={s.chips}>{(craft?CRAFT_QUEUE_PRESETS:faith?[100,500]:[2,4,8]).map(n=>chip(String(n),craft||faith?String(n):timeUnits(language,n+'h'),!custom&&!allFaith&&count===n,()=>{Keyboard.dismiss();setCustom(false);setAllFaith(false);setAmount(String(n))},n>max))}{faith?chip('all',gl('Use all resources'),allFaith,()=>{setCustom(false);setAllFaith(true)}):null}<TextInput accessibilityLabel={craft?gt('Batches to craft'):faith?gl('Practices to reserve'):gt('Custom duration (hours)')} keyboardType={craft||faith?'number-pad':'decimal-pad'} placeholder={craft||faith?gt('Custom'):gt('Custom')+' h'} placeholderTextColor={C.muted} value={custom?amount:''} onFocus={()=>{if(!custom){setCustom(true);setAllFaith(false);setAmount('')}}} onChangeText={value=>{setCustom(true);setAllFaith(false);setAmount(craft||faith?value:value.replace(',','.'))}} editable={!busy} style={[s.chip,s.input,custom&&s.selected,custom&&s.selectedText]}/></View>
  {preview.length?<View style={s.previewBox}><Text style={[s.preview,s.flex]}>{preview.filter(part=>!part.endsWith(' '+unitLabel(language,'XP'))).join(' · ')}</Text>{preview.some(part=>part.endsWith(' '+unitLabel(language,'XP')))?<Text style={s.preview}>{preview.find(part=>part.endsWith(' '+unitLabel(language,'XP')))}</Text>:null}</View>:null}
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
 shared:{gap:6},action:{flexGrow:1,flexBasis:120,minWidth:0},actions:{flexDirection:'row',flexWrap:'wrap',alignItems:'stretch',gap:6},
 body:{gap:8,padding:10,borderTopWidth:1,borderTopColor:C.line,backgroundColor:C.panel2},flex:{flex:1,minWidth:0},label:{fontSize:13,fontWeight:'800',color:C.text},meta:{fontSize:11,lineHeight:15,color:C.muted,flexShrink:1},preview:{fontSize:12,lineHeight:17,color:C.good,fontWeight:'700'},warning:{fontSize:11,lineHeight:15,color:C.warning},previewBox:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:8,paddingVertical:6,borderRadius:8,backgroundColor:C.goodSurface},chips:{flexDirection:'row',gap:4},chip:{height:44,flexGrow:1,flexShrink:1,flexBasis:0,minWidth:0,paddingHorizontal:4,paddingVertical:0,alignItems:'center',justifyContent:'center',borderRadius:20,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel},selected:{borderColor:C.primaryButtonBorder,backgroundColor:C.primaryButton},selectedText:{color:C.primaryButtonText},disabled:{opacity:.4},chipText:{fontSize:12,fontWeight:'700',color:C.text},amountRow:{flexDirection:'row',alignItems:'center',gap:6,flexWrap:'wrap'},input:{textAlign:'center',color:C.text,fontSize:12,fontWeight:'700'},section:{gap:4,paddingTop:6,borderTopWidth:1,borderTopColor:C.line}
});}
