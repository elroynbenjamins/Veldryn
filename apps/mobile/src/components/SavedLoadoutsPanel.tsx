import {useGameplayText} from '../i18n/gameplay';
import {SectionHeadingV2} from './GameUiV2';
import React,{useMemo,useEffect,useState} from 'react';
import {Pressable,StyleSheet,Switch,Text,TextInput,View} from 'react-native';
import type {ActivityLoadoutCategory,GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import {applyCharacterLoadoutFull,characterLoadoutSlotCount,deleteCharacterLoadout,normalizeCharacterLoadouts,saveCharacterLoadoutFull} from '../core/character-loadouts';
import {itemDef} from '../content/items';
import {COMBAT_COMPANIONS} from '../content/combat-companions';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {equipmentColors,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

const ACTIVITY_CATEGORIES:ActivityLoadoutCategory[]=['combat','mining','woodcutting','fishing','herbalism'];
const CATEGORY_LABELS={combat:'Combat',mining:'Mining',woodcutting:'Woodcutting',fishing:'Fishing',herbalism:'Herbalism'} as const;

export function SavedLoadoutsPanel({state,onChange,onCommand}:{state:GameState;onChange:(next:GameState)=>void|Promise<void>;onCommand?:(command:GameCommand)=>void|Promise<void>}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {gt,gl,language}=useGameplayText();
  const character=state.character!,slotCount=characterLoadoutSlotCount(state),loadouts=normalizeCharacterLoadouts(character.savedLoadouts,character.classId,slotCount);
  const [slot,setSlot]=useState(0),[name,setName]=useState(loadouts[0]?.name??gt('Loadout {number}',{number:1})),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const selected=loadouts.find(entry=>entry.slotIndex===slot);
  useEffect(()=>setName(selected?.name??gt('Loadout {number}',{number:slot+1})),[slot,selected?.name]);
  const run=async(action:()=>GameState,command:GameCommand,success:string)=>{setBusy(true);setMessage('');try{if(onCommand)await onCommand(command);else await onChange(action());setMessage(success)}catch(error){setMessage(error instanceof Error?error.message:gt("Loadout action failed."))}finally{setBusy(false)}};
  const equipmentNames=selected?Object.values(selected.equipment).map(id=>itemDef(id).name):[];
  const companion=selected?.companionId?COMBAT_COMPANIONS.find(def=>def.id===selected.companionId):undefined;
  const bindings=character.activityLoadoutBindings??[];
  const autoSwitch=character.activityLoadoutAutoSwitch===true;
  return <Panel><SectionHeadingV2 domain="combat">{gt("SAVED LOADOUTS")}</SectionHeadingV2><Text style={s.note}>{gt("Presets remember gear, food, Combat Companion, Faith blessings and active Pet.")}</Text>
    <View accessibilityRole="tablist" style={s.tabs}>{Array.from({length:slotCount},(_,index)=>{const preset=loadouts.find(entry=>entry.slotIndex===index);return <LoadoutChip key={index} label={`${index+1} · ${preset?.name??gt("Empty")}`} selected={slot===index} onPress={()=>setSlot(index)} s={s}/>})}</View>
    <TextInput accessibilityLabel={gt("Loadout name")} style={s.input} value={name} maxLength={28} placeholder={gt('Loadout {number}',{number:slot+1})} placeholderTextColor={C.muted} onChangeText={setName}/>
    {selected?<><Text style={s.summary}>{gt("{count}/10 gear slots",{count:equipmentNames.length})} · {selected.foodId?itemDef(selected.foodId).name:gt("No auto-eat food")} · {companion?.name??gt("No Combat Companion")}</Text><Text numberOfLines={2} style={s.note}>{equipmentNames.length?equipmentNames.join(' · '):gt("This preset has no equipped gear.")}</Text><View style={s.actions}><View style={s.flex}><GameButton title={gt("Apply")} disabled={busy} onPress={()=>run(()=>applyCharacterLoadoutFull(state,selected.id),{type:'loadout_apply',args:{id:selected.id}},gt('{name} applied.',{name:selected.name}))}/></View><View style={s.flex}><GameButton title={gt("Overwrite")} disabled={busy} tone="secondary" onPress={()=>run(()=>saveCharacterLoadoutFull(state,slot,name),{type:'loadout_save',args:{index:slot,name}},gt('{name} saved.',{name:name||gt('Loadout {number}',{number:slot+1})}))}/></View><View style={s.flex}><GameButton title={gt("Delete")} disabled={busy} tone="danger" onPress={()=>run(()=>deleteCharacterLoadout(state,selected.id),{type:'loadout_delete',args:{id:selected.id}},gt("Loadout deleted."))}/></View></View></>:<GameButton title={gt("Save current setup")} disabled={busy} onPress={()=>run(()=>saveCharacterLoadoutFull(state,slot,name),{type:'loadout_save',args:{index:slot,name}},gt('{name} saved.',{name:name||gt('Loadout {number}',{number:slot+1})}))}/>}
    <View style={s.divider}/>
    <Text style={s.title}>{gt("ACTIVITY BINDINGS")}</Text>
    <Text style={s.note}>{gt("Assign a saved loadout to each activity. When auto-switch is on, your gear, faith blessings and pet change automatically.")}</Text>
    <View style={s.switchRow}>
     <Text style={[typography.bodyStrong,{color:C.text,flex:1}]}>{gt("Auto-switch")}</Text>
     <Switch value={autoSwitch} onValueChange={v=>run(()=>({...state,character:{...character,activityLoadoutAutoSwitch:v||undefined}}),{type:'loadout_auto_switch',args:{enabled:v}},v?gt("Auto-switch enabled."):gt("Auto-switch disabled."))} trackColor={{false:C.line,true:equipmentColors.selectedLine}} thumbColor={autoSwitch?equipmentColors.selected:'#ccc'}/>
    </View>
    {ACTIVITY_CATEGORIES.map(cat=>{
     const bound=bindings.find(b=>b.category===cat);
     const boundPreset=bound?loadouts.find(l=>l.id===bound.presetId):undefined;
     return <View key={cat} style={s.bindingRow}>
      <Text style={[typography.body,{color:C.text,minWidth:100}]}>{gt(CATEGORY_LABELS[cat])}</Text>
      <View style={s.bindingActions}>
       {loadouts.map(preset=>{
        const active=boundPreset?.id===preset.id;
        return <Pressable key={preset.id} accessibilityRole="button" accessibilityState={{selected:active}}
         onPress={()=>run(
          active?()=>({...state,character:{...character,activityLoadoutBindings:bindings.filter(b=>b.category!==cat).length?bindings.filter(b=>b.category!==cat):undefined}})
           :()=>({...state,character:{...character,activityLoadoutBindings:[...bindings.filter(b=>b.category!==cat),{category:cat,presetId:preset.id,slotIndex:preset.slotIndex}]}}),
          active?{type:'loadout_unbind',args:{category:cat}}:{type:'loadout_bind',args:{category:cat,slotIndex:preset.slotIndex}},
          active?gt("Unbound {category}.",{category:CATEGORY_LABELS[cat]}):gt("{preset} bound to {category}.",{preset:preset.name,category:CATEGORY_LABELS[cat]})
         )}
         style={({pressed})=>[s.bindingChip,active&&s.bindingChipActive,pressed&&s.pressed]}>
         <Text numberOfLines={1} style={[s.bindingChipText,active&&s.bindingChipTextActive]}>{preset.slotIndex+1}</Text>
        </Pressable>;
       })}
       {!loadouts.length&&<Text style={[typography.caption,{color:C.muted}]}>{gt("Save a loadout first")}</Text>}
      </View>
     </View>;
    })}
    {!!message&&<View accessibilityLiveRegion="polite" style={s.messageCard}><Text style={s.messageLabel}>{gt("LOADOUT UPDATE")}</Text><Text style={s.message}>{gl(message)}</Text></View>}
  </Panel>;
}
function LoadoutChip({label,selected,onPress,s}:{label:string;selected:boolean;onPress:()=>void;s:ReturnType<typeof makeStyles>}){return <Pressable accessibilityRole="tab" accessibilityState={{selected}} onPress={onPress} style={({pressed})=>[s.chip,selected&&s.chipSelected,pressed&&s.pressed]}><Text numberOfLines={1} style={[s.chipText,selected&&s.chipTextSelected]}>{label}</Text></Pressable>}
const makeStyles=(C:ThemeColors)=>StyleSheet.create({title:{...typography.bodyStrong,color:C.accent,letterSpacing:.7},note:{...typography.caption,color:C.muted},summary:{...typography.bodyStrong,color:C.text},tabs:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{flex:1,minWidth:88,minHeight:40,paddingHorizontal:10,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.bg},chipSelected:{borderColor:equipmentColors.selectedLine,backgroundColor:equipmentColors.selected},chipText:{fontSize:11,color:C.muted,fontWeight:'700'},chipTextSelected:{color:'#d9f3ff'},pressed:{opacity:.76},input:{minHeight:48,borderWidth:1,borderColor:C.line,borderRadius:10,paddingHorizontal:spacing.md,color:C.text,backgroundColor:C.panel2,fontSize:16},actions:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},flex:{flex:1,minWidth:96},messageCard:{gap:3,padding:spacing.sm,borderWidth:1,borderColor:C.info,borderRadius:8,backgroundColor:'#102536'},messageLabel:{...typography.caption,color:C.info,fontWeight:'900',letterSpacing:1},message:{...typography.body,color:C.text},divider:{height:1,backgroundColor:C.line,marginVertical:spacing.sm},switchRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:spacing.xs},bindingRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:4},bindingActions:{flexDirection:'row',flexWrap:'wrap',gap:4,flex:1},bindingChip:{width:36,height:36,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.bg},bindingChipActive:{borderColor:equipmentColors.selectedLine,backgroundColor:equipmentColors.selected},bindingChipText:{fontSize:13,color:C.muted,fontWeight:'700'},bindingChipTextActive:{color:'#d9f3ff'}});
