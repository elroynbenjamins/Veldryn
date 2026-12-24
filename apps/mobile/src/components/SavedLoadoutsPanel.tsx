import {contentText} from '../i18n/content-text';
import {localizedItemName} from '../i18n/starter-item-names';
import {gameErrorText} from '../i18n/game-error-text';
import {useGameplayText} from '../i18n/gameplay';
import {SectionHeadingV2} from './GameUiV2';
import React,{useMemo,useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Switch,Text,TextInput,View} from 'react-native';
import type {ActivityLoadoutCategory,GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import {applyCharacterLoadoutFull,characterLoadoutSlotCount,deleteCharacterLoadout,normalizeCharacterLoadouts,saveCharacterLoadoutFull} from '../core/character-loadouts';
import {itemDef} from '../content/items';
import {EQUIPMENT_SLOT_ORDER} from '../core/equipment-screen';
import {captureCurrentSelections} from '../core/character-loadouts';
import type {CharacterLoadoutPreset} from '../core/types';
import {COMBAT_COMPANIONS} from '../content/combat-companions';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {equipmentColors,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {worldBossLoadoutOffered} from '../core/world-boss-live';
import {gameplayAccentV2,identityTintV2} from '../theme/gameplay-identity-v2';

const ACTIVITY_CATEGORIES:ActivityLoadoutCategory[]=['combat','dungeon','region_boss','guild_boss','world_boss','mining','woodcutting','fishing','herbalism'];
const CATEGORY_LABELS={combat:'Combat',dungeon:'Dungeon',region_boss:'Region boss',guild_boss:'Guild boss',world_boss:'World Bosses',
 mining:'Mining',woodcutting:'Woodcutting',fishing:'Fishing',herbalism:'Herbalism'} as const;

export function SavedLoadoutsPanel({state,onChange,onCommand,quickSwitch=false}:{state:GameState;onChange:(next:GameState)=>void|Promise<void>;onCommand?:(command:GameCommand)=>void|Promise<void>;quickSwitch?:boolean}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {gt,gl,language}=useGameplayText();
  const character=state.character!,slotCount=characterLoadoutSlotCount(state),loadouts=normalizeCharacterLoadouts(character.savedLoadouts,character.classId,slotCount);
  const [slot,setSlot]=useState(0),[name,setName]=useState(loadouts[0]?.name??gt('Loadout {number}',{number:1})),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const [manage,setManage]=useState(false);
  const [deletePending,setDeletePending]=useState<string|null>(null);
  const commandPending=useRef(false);
  const combatLocked=state.activity?.kind==='combat';
  const selections=captureCurrentSelections(state);
  // Legacy presets lacking pet/faith choices cannot prove a full configuration match.
  const matchesCurrent=(preset:CharacterLoadoutPreset)=>EQUIPMENT_SLOT_ORDER.every(key=>preset.equipment[key]===character.equipment[key]&&preset.equipmentInstanceIds?.[key]===character.equipmentInstanceIds?.[key])&&preset.foodId===character.equippedFoodId&&preset.companionId===character.equippedCombatCompanionId&&preset.petId!==undefined&&preset.petId===selections.petId&&preset.faithSelections!==undefined&&JSON.stringify(Object.entries(preset.faithSelections).sort())===JSON.stringify(Object.entries(selections.faithSelections??{}).sort());
  const selected=loadouts.find(entry=>entry.slotIndex===slot);
  useEffect(()=>{setName(selected?.name??gt('Loadout {number}',{number:slot+1}));setDeletePending(null);},[slot,selected?.name,character.id]);
  useEffect(()=>{if(slot>=slotCount)setSlot(0);},[slot,slotCount]);
  const run=async(action:()=>GameState,command:GameCommand,success:string)=>{if(commandPending.current)return;commandPending.current=true;setBusy(true);setMessage('');try{if(onCommand)await onCommand(command);else await onChange(action());setMessage(success)}catch(error){setMessage(gameErrorText(language,error,"Loadout action failed."))}finally{commandPending.current=false;setBusy(false)}};
  const equipmentNames=selected?Object.values(selected.equipment).map(id=>{try{return localizedItemName(language,itemDef(id).id)}catch{return id}}).filter(Boolean):[];
  const companion=selected?.companionId?COMBAT_COMPANIONS.find(def=>def.id===selected.companionId):undefined;
  const bindings=character.activityLoadoutBindings??[];
  const autoSwitch=character.activityLoadoutAutoSwitch===true;
  if(quickSwitch&&!manage)return <Panel><SectionHeadingV2 domain="combat">{gt("Saved loadouts")}</SectionHeadingV2>{loadouts.length?loadouts.map(preset=>{const matched=matchesCurrent(preset);return <Pressable key={preset.id} accessibilityRole="button" accessibilityLabel={gt("Apply")+' '+preset.name} accessibilityState={{disabled:busy||combatLocked||matched,selected:matched}} disabled={busy||combatLocked||matched} onPress={()=>run(()=>applyCharacterLoadoutFull(state,preset.id),{type:'loadout_apply',args:{id:preset.id}},gt('{name} applied.',{name:preset.name}))} style={({pressed})=>[s.quickRow,pressed&&s.pressed,matched&&s.quickMatched,(busy||combatLocked)&&!matched&&s.quickDisabled]}><View style={s.quickCopy}><Text style={s.summary}>{preset.name}</Text><Text style={s.note}>{gt('{count}/10 gear slots',{count:Object.values(preset.equipment).filter(Boolean).length})}</Text></View><Text style={[s.quickAction,matched&&s.quickActionMatched]}>{matched?'✓ '+gt('Equipped'):gt('Apply')+' ›'}</Text></Pressable>}):<Text style={s.note}>{gt('Save a loadout first')}</Text>}{state.activity?.kind==='combat'?<Text style={s.note}>{gl('Stop combat before changing loadouts.')}</Text>:null}<GameButton tone="secondary" compact title={gt('Manage')} disabled={busy} onPress={()=>setManage(true)}/>{!!message&&<View accessibilityLiveRegion="polite" style={s.messageCard}><Text style={s.message}>{gl(message)}</Text></View>}</Panel>;
  return <Panel>{quickSwitch?<GameButton compact tone="secondary" title={gt('Saved loadouts')} disabled={busy} onPress={()=>setManage(false)}/>:null}<SectionHeadingV2 domain="combat">{gt("Saved loadouts")}</SectionHeadingV2><Text style={s.note}>{gt("Presets remember gear, food, Combat Companion, Faith blessings and active Pet.")}</Text>
    <View accessibilityRole="tablist" style={s.tabs}>{Array.from({length:slotCount},(_,index)=>{const preset=loadouts.find(entry=>entry.slotIndex===index);return <LoadoutChip key={index} label={`${index+1} · ${preset?.name??gt("Empty")}`} selected={slot===index} onPress={()=>setSlot(index)} s={s}/>})}</View>
    <TextInput accessibilityLabel={gt("Loadout name")} style={s.input} value={name} maxLength={28} placeholder={gt('Loadout {number}',{number:slot+1})} placeholderTextColor={C.muted} onChangeText={setName}/>
    {selected?<><Text style={s.summary}>{gt("{count}/10 gear slots",{count:equipmentNames.length})} · {selected.foodId?(()=>{try{return localizedItemName(language,itemDef(selected.foodId!).id)}catch{return selected.foodId}})():gt("No auto-eat food")} · {contentText(language,companion?.name)||gt("No Combat Companion")}</Text><Text numberOfLines={2} style={s.note}>{equipmentNames.length?equipmentNames.join(' · '):gt("This preset has no equipped gear.")}</Text><View style={s.actions}><View style={s.flex}><GameButton title={gt("Apply")} disabled={busy||combatLocked} onPress={()=>run(()=>applyCharacterLoadoutFull(state,selected.id),{type:'loadout_apply',args:{id:selected.id}},gt('{name} applied.',{name:selected.name}))}/></View><View style={s.flex}><GameButton title={gt("Overwrite")} disabled={busy} tone="secondary" onPress={()=>run(()=>saveCharacterLoadoutFull(state,slot,name),{type:'loadout_save',args:{index:slot,name}},gt('{name} saved.',{name:name||gt('Loadout {number}',{number:slot+1})}))}/></View><View style={s.flex}><GameButton title={gt("Delete")} disabled={busy} tone="danger" onPress={()=>setDeletePending(selected.id)}/></View></View></>:<GameButton title={gt("Save current setup")} disabled={busy} onPress={()=>run(()=>saveCharacterLoadoutFull(state,slot,name),{type:'loadout_save',args:{index:slot,name}},gt('{name} saved.',{name:name||gt('Loadout {number}',{number:slot+1})}))}/>}
    {selected&&deletePending===selected.id?<View style={s.deletePrompt}><Text style={s.summary}>{gt('Delete')} · {selected.name}?</Text><View style={s.actions}><View style={s.flex}><GameButton compact tone="secondary" title={gt('Cancel')} disabled={busy} onPress={()=>setDeletePending(null)}/></View><View style={s.flex}><GameButton compact tone="danger" title={gt('Delete')} disabled={busy} onPress={()=>{setDeletePending(null);void run(()=>deleteCharacterLoadout(state,selected.id),{type:'loadout_delete',args:{id:selected.id}},gt('Loadout deleted.'))}}/></View></View></View>:null}
    <View style={s.divider}/>
    <Text style={s.title}>{gt("ACTIVITY BINDINGS")}</Text>
    <Text style={s.note}>{gt("Select a saved loadout above, then choose the activities that should use it. One loadout can serve several activities.")}</Text>
    <View style={s.switchRow}>
     <Text style={[typography.bodyStrong,{color:C.text,flex:1}]}>{gt("Auto-switch")}</Text>
     <Switch value={autoSwitch} onValueChange={v=>run(()=>({...state,character:{...character,activityLoadoutAutoSwitch:v||undefined}}),{type:'loadout_auto_switch',args:{enabled:v}},v?gt("Auto-switch enabled."):gt("Auto-switch disabled."))} trackColor={{false:C.line,true:equipmentColors.selectedLine}} thumbColor={autoSwitch?equipmentColors.selected:'#ccc'}/>
    </View>
    {selected?<View style={s.bindingActions}>{ACTIVITY_CATEGORIES.filter(cat=>cat!=='world_boss'||worldBossLoadoutOffered(state)).map(cat=>{
     const bound=bindings.find(b=>b.category===cat),active=bound?.presetId===selected.id;
     return <Pressable key={cat} accessibilityRole="checkbox" accessibilityLabel={gt(CATEGORY_LABELS[cat])} accessibilityState={{checked:active,disabled:busy}} disabled={busy}
      onPress={()=>run(
       active?()=>({...state,character:{...character,activityLoadoutBindings:bindings.filter(b=>b.category!==cat).length?bindings.filter(b=>b.category!==cat):undefined}})
        :()=>({...state,character:{...character,activityLoadoutBindings:[...bindings.filter(b=>b.category!==cat),{category:cat,presetId:selected.id,slotIndex:selected.slotIndex}]}}),
       active?{type:'loadout_unbind',args:{category:cat}}:{type:'loadout_bind',args:{category:cat,slotIndex:selected.slotIndex}},
       active?gt("Unbound {category}.",{category:CATEGORY_LABELS[cat]}):gt("{preset} bound to {category}.",{preset:selected.name,category:CATEGORY_LABELS[cat]})
      )} style={({pressed})=>[s.activityChip,active&&s.bindingChipActive,pressed&&s.pressed]}>
      <Text style={[s.bindingChipText,active&&s.bindingChipTextActive]}>{active?'✓ ':''}{gt(CATEGORY_LABELS[cat])}{!active&&bound?` · ${bound.slotIndex+1}`:''}</Text>
     </Pressable>;
    })}</View>:<Text style={s.note}>{gt("Save a loadout first")}</Text>}
    {!!message&&<View accessibilityLiveRegion="polite" style={s.messageCard}><Text style={s.messageLabel}>{gt("LOADOUT UPDATE")}</Text><Text style={s.message}>{gl(message)}</Text></View>}
  </Panel>;
}
function LoadoutChip({label,selected,onPress,s}:{label:string;selected:boolean;onPress:()=>void;s:ReturnType<typeof makeStyles>}){return <Pressable accessibilityRole="tab" accessibilityState={{selected}} onPress={onPress} style={({pressed})=>[s.chip,selected&&s.chipSelected,pressed&&s.pressed]}><Text numberOfLines={1} style={[s.chipText,selected&&s.chipTextSelected]}>{label}</Text></Pressable>}
const makeStyles=(C:ThemeColors)=>StyleSheet.create({quickRow:{minHeight:54,flexDirection:'row',alignItems:'center',gap:8,padding:10,borderWidth:1,borderColor:C.lineStrong,borderLeftWidth:3,borderLeftColor:gameplayAccentV2(C,'combat'),borderRadius:9,backgroundColor:identityTintV2(C.panel2,gameplayAccentV2(C,'combat'))},quickCopy:{flex:1,minWidth:0,gap:3},quickAction:{...typography.bodyStrong,color:gameplayAccentV2(C,'combat')},quickActionMatched:{color:C.good},quickDisabled:{opacity:.5},quickMatched:{borderColor:C.good,borderLeftColor:C.good,backgroundColor:C.goodSurface},deletePrompt:{gap:6,padding:8,borderWidth:1,borderColor:C.lineStrong,borderRadius:8,backgroundColor:C.panel2},title:{...typography.bodyStrong,color:C.accent,letterSpacing:.7},note:{...typography.caption,color:C.muted},summary:{...typography.bodyStrong,color:C.text},tabs:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{flex:1,minWidth:88,minHeight:40,paddingHorizontal:10,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.bg},chipSelected:{borderColor:gameplayAccentV2(C,'combat'),backgroundColor:identityTintV2(C.panel2,gameplayAccentV2(C,'combat'),.15)},chipText:{fontSize:11,color:C.muted,fontWeight:'700'},chipTextSelected:{color:gameplayAccentV2(C,'combat')},pressed:{opacity:.76},input:{minHeight:48,borderWidth:1,borderColor:C.line,borderRadius:10,paddingHorizontal:spacing.md,color:C.text,backgroundColor:C.panel2,fontSize:16},actions:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},flex:{flex:1,minWidth:96},messageCard:{gap:3,padding:spacing.sm,borderWidth:1,borderColor:C.info,borderRadius:8,backgroundColor:C.infoSurface},messageLabel:{...typography.caption,color:C.info,fontWeight:'900',letterSpacing:1},message:{...typography.body,color:C.text},divider:{height:1,backgroundColor:C.line,marginVertical:spacing.sm},switchRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:spacing.xs},bindingActions:{flexDirection:'row',flexWrap:'wrap',gap:6},activityChip:{minHeight:40,paddingHorizontal:12,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.bg},bindingChipActive:{borderColor:C.good,backgroundColor:C.goodSurface},bindingChipText:{fontSize:13,color:C.muted,fontWeight:'700'},bindingChipTextActive:{color:C.good}});
