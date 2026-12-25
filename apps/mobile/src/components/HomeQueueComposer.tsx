import {useEffect,useMemo,useRef,useState,type ComponentRef} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState,QueuedActivity} from '../core/types';
import {MONSTERS} from '../content/monsters';
import {WORLD_ZONES} from '../content/world-map';
import {activityQueueCapacity,normalizeActivityQueue,queuedActivityPlanningReadiness,queuedActivityReadiness} from '../core/activity-queue';
import {HOURS_QUEUE_SKILLS,hoursQueueGroups,type HoursQueueKind,type HoursQueueSkill,type QueueCurrentHandoff} from '../core/activity-queue-ui';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {GameButton} from './GameButton';
import {QueueActivitySheet} from './QueueActivitySheet';
import {QueueAutoTravelToggle} from './QueueAutoTravelToggle';
import {ResourceArtwork} from './ResourceArtwork';
import {MonsterPortraitFrame} from './MonsterPortraitFrame';
import {useGameTheme} from '../theme/ThemeContext';
import {queueUiText} from '../i18n/activity-queue-ui';
import {useGameplayText} from '../i18n/gameplay';
import type {ThemeColors} from '../theme/theme';

type Props={visible:boolean;state:GameState;onClose:()=>void;onAdd:(entry:QueuedActivity,handoff?:QueueCurrentHandoff)=>Promise<boolean>;onStartAfterAdd?:(entry:QueuedActivity)=>Promise<boolean>;onAutoTravelChange?:(value:boolean)=>Promise<boolean>;onOpenSkills:()=>void;initialEntry?:QueuedActivity};
type Category=HoursQueueKind;
export function HomeQueueComposer({visible,state,onClose,onAdd,onStartAfterAdd,onAutoTravelChange,onOpenSkills,initialEntry}:Props){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{gt,gl,language}=useGameplayText(),{width,height,fontScale}=useWindowDimensions(),wrap=width<360||Math.max(fontScale,state.settings.textScale??1)>=1.25;
 const scrollRef=useRef<ComponentRef<typeof ScrollView>>(null),scrollToEditor=useRef(false);
 const [category,setCategory]=useState<Category>('gathering'),[skill,setSkill]=useState<HoursQueueSkill>('all'),[selected,setSelected]=useState<string>(''),[busy,setBusy]=useState(false),[travelBusy,setTravelBusy]=useState(false);const actionLock=useRef(false);
 useEffect(()=>{if(visible){scrollToEditor.current=wrap&&!!initialEntry;setSelected(initialEntry?.targetId??'');setCategory(initialEntry?.kind==='combat'?'combat':'gathering');setSkill('all');}},[visible,initialEntry?.targetId,initialEntry?.kind,state.character?.id]);
 const groups=useMemo(()=>hoursQueueGroups(state,category,skill),[state,category,skill]);
 const chosen=groups.flatMap(g=>g.rows).find(r=>r.entry.targetId===selected),entry=chosen?(initialEntry?.targetId===chosen.entry.targetId&&initialEntry.kind==='combat'&&chosen.entry.kind==='combat'?{...chosen.entry,combatTacticId:initialEntry.combatTacticId}:chosen.entry):undefined;
 const capacity=activityQueueCapacity(state),free=capacity-normalizeActivityQueue(state.character?.activityQueue,capacity).length,locked=busy||travelBusy;
 const changeTravel=async(value:boolean)=>{if(locked||actionLock.current||!onAutoTravelChange)return false;actionLock.current=true;setTravelBusy(true);try{return await onAutoTravelChange(value);}finally{actionLock.current=false;setTravelBusy(false);}};
 const close=()=>{if(!locked&&!actionLock.current)onClose();};
 const submit=async(entry:QueuedActivity,handoff?:QueueCurrentHandoff)=>{if(!await onAdd(entry,handoff))throw new Error('Could not update the queue.');};
 const tab=(id:Category,label:string)=><Pressable key={id} accessibilityRole="tab" accessibilityState={{selected:category===id,disabled:locked}} disabled={locked} onPress={()=>{if(actionLock.current)return;setCategory(id);setSelected('');}} style={[s.chip,category===id&&s.selected,wrap&&s.wrapChip]}><Text style={s.chipText}>{label}</Text></Pressable>;
 const editor=entry&&chosen?<View style={s.editor}><Text style={s.name}>{gl(chosen.name)}</Text><QueueActivitySheet key={entry.targetId} state={state} entry={entry} onClose={()=>setSelected('')} onSubmit={submit} onComplete={onClose} onStartAfterAdd={onStartAfterAdd} onBusyChange={setBusy} sharedActionLock={actionLock} disabled={travelBusy}/></View>:null;
 return <GameModalSurface visible={visible} reduceMotion={state.settings.reduceMotion} onClose={close} dismissOnBackdrop={!locked} surfaceStyle={s.surface}>
  <GameModalHeader domain="quests" title={gt('Add to activity queue')} onClose={close} closeDisabled={locked}/>
  <Text style={s.muted}>{free>0?gt(free===1?'{count} free queue slot':'{count} free queue slots',{count:free}):gt('Queue is full')} · {gl('Region')} {gl(WORLD_ZONES.find(z=>z.id===state.currentRegionId)?.name??state.currentRegionId)}</Text>
  <ScrollView ref={scrollRef} onContentSizeChange={()=>{if(scrollToEditor.current){scrollToEditor.current=false;scrollRef.current?.scrollToEnd({animated:!state.settings.reduceMotion});}}} style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <View style={s.flexRow}>{tab('combat',gt('Combat'))}{tab('gathering',gt('Gathering'))}</View>
    <QueueAutoTravelToggle state={state} onChange={onAutoTravelChange?changeTravel:undefined} disabled={locked}/>
    {category==='gathering'?<View accessibilityRole="radiogroup" style={s.flexRow}>{HOURS_QUEUE_SKILLS.map(id=><Pressable key={id} accessibilityRole="radio" accessibilityState={{checked:skill===id,disabled:locked}} disabled={locked} style={[s.filter,skill===id&&s.selected]} onPress={()=>{if(actionLock.current)return;setSkill(id);setSelected('');}}><Text style={s.chipText}>{gl(id==='all'?'All':id)}</Text></Pressable>)}</View>:null}
    {groups.length===0?<Text style={s.muted}>{gt('Nothing unlocked here yet')}</Text>:groups.map(g=><View key={g.region.id} style={s.group}><Text accessibilityRole="header" style={s.section}>{gl(g.region.name)}{g.region.id===state.currentRegionId?' · '+queueUiText(language,'Current region'):''}</Text>{g.rows.map(row=>{const plan=queuedActivityPlanningReadiness(state,row.entry),live=queuedActivityReadiness(state,row.entry),open=selected===row.entry.targetId;return <Pressable key={row.entry.targetId} accessibilityRole="radio" accessibilityState={{checked:open,disabled:locked||!plan.ready}} disabled={locked||!plan.ready} onPress={()=>{if(actionLock.current)return;scrollToEditor.current=wrap;setSelected(row.entry.targetId);}} style={[s.option,open&&s.selected,!plan.ready&&s.unavailable]}>
      {row.itemId?<ResourceArtwork itemId={row.itemId} size={34}/>:<MonsterPortraitFrame monster={MONSTERS.find(m=>m.id===row.entry.targetId)!} size={34} framed={false} reduceMotion={state.settings.reduceMotion}/>}
      <View style={s.copy}><Text style={s.name}>{gl(row.name)}</Text><Text style={s.muted}>{row.skillId?gl(row.skillId)+' · ':''}{gt('Level {value}',{value:row.level})}</Text>{!plan.ready?<Text style={s.warning}>{gl(plan.blocker)}</Text>:open&&!live.ready?<Text style={s.warning}>{gl(live.blocker)}</Text>:open&&g.region.id!==state.currentRegionId?<Text style={s.muted}>{queueUiText(language,'Travel rechecked at handoff')}</Text>:null}</View>{open?<Text style={s.selectedText}>✓</Text>:null}
     </Pressable>})}</View>)}
   {!entry?<View style={s.notice}><Text style={s.muted}>{queueUiText(language,'Crafting and Faith currently need resource quantities. Existing queued jobs are kept; start new work in Skills.')}</Text><GameButton compact title={gt('Open Skills / Forge')} tone="secondary" onPress={()=>{if(actionLock.current)return;onClose();onOpenSkills();}} disabled={locked}/></View>:null}
  {wrap?editor:null}
  </ScrollView>
  {!wrap&&editor?<ScrollView style={[s.editorFooter,{maxHeight:height*.56}]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>{editor}</ScrollView>:null}
 </GameModalSurface>;
}
function styles(C:ThemeColors){return StyleSheet.create({surface:{maxWidth:640,gap:5},scroll:{flexShrink:1,minHeight:0},content:{gap:6,paddingBottom:6},flexRow:{flexDirection:'row',flexWrap:'wrap',gap:4},chip:{minHeight:48,flexGrow:1,flexBasis:'22%',paddingHorizontal:4,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel},wrapChip:{flexBasis:'46%'},filter:{minHeight:48,flexGrow:1,paddingHorizontal:7,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel2},chipText:{fontSize:12,color:C.text,fontWeight:'700'},selected:{borderColor:C.selectionLine,backgroundColor:C.selection},group:{gap:4},section:{fontSize:12,color:C.accent,fontWeight:'800',paddingTop:4},option:{minHeight:48,flexDirection:'row',alignItems:'center',gap:7,paddingHorizontal:7,paddingVertical:4,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},copy:{flex:1,minWidth:0},name:{fontSize:14,color:C.text,fontWeight:'800'},muted:{fontSize:12,lineHeight:16,color:C.muted},warning:{fontSize:11,lineHeight:15,color:C.warning},selectedText:{fontSize:15,color:C.good,fontWeight:'800'},unavailable:{opacity:.6},notice:{gap:6,padding:10,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel},editorFooter:{flexShrink:1,minHeight:0},editor:{gap:4,paddingTop:4,borderTopWidth:1,borderTopColor:C.line}});}
