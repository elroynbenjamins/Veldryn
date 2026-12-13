import React,{useMemo,useState,useCallback,useEffect} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,Modal,TextInput,useWindowDimensions} from 'react-native';
import type {GameState,ActivityLoadoutCategory} from '../core/types';
import {normalizeCharacterLoadouts,characterLoadoutSlotCount,saveCharacterLoadout,renameCharacterLoadout,deleteCharacterLoadout,setActivityLoadoutBinding,clearActivityLoadoutBinding} from '../core/character-loadouts';
import {COMBAT_COMPANIONS} from '../content/combat-companions';
import {FAITH_BLESSINGS,FAITH_BLESSING_GROUPS} from '../content/faith';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography,type ThemeColors} from '../theme/theme';
import {GameButton} from '../components/GameButton';
import {Panel} from '../components/Panel';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {profileText} from '../i18n/profile';

type MenuTarget={index:number;x:number;y:number}|null;

const MODE_LABELS:Record<ActivityLoadoutCategory,string>={combat:'Combat',mining:'Mining',woodcutting:'Woodcutting',fishing:'Fishing',herbalism:'Herbalism'};
const MODE_ORDER:ActivityLoadoutCategory[]=['combat','mining','woodcutting','fishing','herbalism'];

export function LoadoutManagerScreen({state,onClose,onEditStats,onEditSkills,onChange}:{
 state:GameState;
 onClose:()=>void;
 onEditStats:()=>void;
 onEditSkills:()=>void;
 onChange:(next:GameState)=>Promise<void>|void;
}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const language=useGameLanguage();
 const {width}=useWindowDimensions();
 const character=state.character!;
 const capacity=characterLoadoutSlotCount(state);
 const presets=normalizeCharacterLoadouts(character.savedLoadouts,character.classId,capacity);
 const [selectedIndex,setSelectedIndex]=useState(0);
 const [menu,setMenu]=useState<MenuTarget>(null);
 const [dialog,setDialog]=useState<'rename'|'reset'|null>(null);
 const [renameValue,setRenameValue]=useState('');
 const selected=presets[selectedIndex]??null;
 const activeCompanion=COMBAT_COMPANIONS.find(row=>row.id===character.equippedCombatCompanionId);
 const bindings=character.activityLoadoutBindings??[];

 const slots=Array.from({length:Math.max(capacity,presets.length)},(_,i)=>presets[i]??null);

 const openMenu=useCallback((index:number,event:any)=>{
  const pageX=event?.nativeEvent?.pageX??0;
  const pageY=event?.nativeEvent?.pageY??0;
  setMenu(prev=>prev?.index===index?null:{index,x:pageX,y:pageY});
 },[]);

 const closeMenu=useCallback(()=>setMenu(null),[]);

 const handleSave=useCallback(async(index:number)=>{
  const name=presets[index]?.name??`Loadout ${index+1}`;
  await onChange(saveCharacterLoadout(state,index,name));
 },[state,presets,onChange]);

 const handleRenameStart=useCallback(()=>{
  if(menu===null)return;
  setRenameValue(presets[menu.index]?.name??`Loadout ${menu.index+1}`);
  setDialog('rename');
  closeMenu();
 },[menu,presets,closeMenu]);

 const handleRenameConfirm=useCallback(async()=>{
  if(selected&&renameValue.trim()){
   await onChange(renameCharacterLoadout(state,selected.id,renameValue.trim()));
  }
  setDialog(null);
 },[selected,renameValue,state,onChange]);

 const handleResetStart=useCallback(()=>{
  setDialog('reset');
  closeMenu();
 },[closeMenu]);

 const handleResetConfirm=useCallback(async()=>{
  if(selected){
   await onChange(deleteCharacterLoadout(state,selected.id));
  }
  setDialog(null);
 },[selected,state,onChange]);

 const handleActivate=useCallback(()=>{
  closeMenu();
 },[closeMenu]);

 const toggleMode=useCallback(async(category:ActivityLoadoutCategory)=>{
  if(!selected)return;
  const bound=bindings.find(b=>b.category===category);
  if(bound&&bound.slotIndex===selectedIndex){
   await onChange(clearActivityLoadoutBinding(state,category));
  }else{
   await onChange(setActivityLoadoutBinding(state,category,selectedIndex));
  }
 },[selected,bindings,selectedIndex,state,onChange]);

 useEffect(()=>{setMenu(null)},[selectedIndex]);

 const loadoutCompanion=selected?.companionId
  ?COMBAT_COMPANIONS.find(c=>c.id===selected.companionId)
  :activeCompanion;
 const faithSelections=selected?.faithSelections;

 return <View style={s.screen}>
  <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false}>
   {/* Header */}
   <View style={s.header}>
    <Pressable accessibilityRole="button" accessibilityLabel={profileText(language,'Back')} onPress={onClose} style={s.back}><Text style={s.backText}>‹ Back</Text></Pressable>
    <Text style={s.eyebrow}>BUILD MANAGER</Text>
   </View>
   <Text style={s.title}>Loadouts</Text>
   <Text style={s.sub}>One build can serve several modes. Its Stats, Skills and equipment are used together.</Text>

   {/* Loadout tabs */}
   <View style={s.tabRow}>
    {slots.map((preset,index)=>{
     const active=index===selectedIndex;
     const name=preset?.name??`Loadout ${index+1}`;
     const isBound=bindings.some(b=>b.slotIndex===index);
     return <Pressable key={index} accessibilityRole="tab" accessibilityState={{selected:active}} onPress={()=>setSelectedIndex(index)} style={[s.tab,active&&s.tabActive]}>
      <Text numberOfLines={1} style={[s.tabName,active&&s.tabNameActive]}>{name}</Text>
      <Text style={s.tabMeta}>{index===0?'● Active':isBound?'● Assigned':'Slot '+(index+1)}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Options for ${name}`}
       onPress={(e)=>{e.stopPropagation?.();openMenu(index,e)}}
       style={s.dots}><Text style={s.dotsText}>⋮</Text></Pressable>
     </Pressable>;
    })}
   </View>

   {/* Floating popup menu */}
   <Modal transparent visible={menu!==null} animationType="none" onRequestClose={closeMenu}>
    <Pressable style={s.menuBackdrop} onPress={closeMenu}>
     {menu!==null&&<View style={[s.menu,{position:'absolute',right:Math.max(16,width-(menu.x||width-16)-165),top:Math.max(40,menu.y-10)}]}>
      <Pressable onPress={handleActivate} style={s.menuItem}><Text style={s.menuText}>Select as active</Text></Pressable>
      <Pressable onPress={handleRenameStart} style={s.menuItem}><Text style={s.menuText}>Rename</Text></Pressable>
      <Pressable onPress={handleResetStart} style={s.menuItem}><Text style={[s.menuText,s.danger]}>Reset Stats & Skills</Text></Pressable>
     </View>}
    </Pressable>
   </Modal>

   {/* Selected loadout content */}
   {selected?<>
    {/* Summary cards */}
    <Panel style={s.panel}>
     <View style={s.row}><Text style={s.sectionTitle}>{selected.name}</Text>{selectedIndex===0?<Text style={s.badge}>ACTIVE</Text>:null}</View>
     <View style={s.summaryGrid}>
      <View style={s.summaryCard}><Text style={s.cardLabel}>Stat tree</Text><Text style={s.cardValue}>{Object.keys(selected.equipment).length>0?'Configured':'Tap Edit Stats'}</Text></View>
      <View style={s.summaryCard}><Text style={s.cardLabel}>Skills</Text><Text style={s.cardValue}>{Object.keys(selected.equipment).length>0?'Configured':'Tap Edit Skills'}</Text></View>
      <View style={s.summaryCard}><Text style={s.cardLabel}>Equipment</Text><Text style={s.cardValue}>{Object.keys(selected.equipment).filter(k=>selected.equipment[k as keyof typeof selected.equipment]).length} slots filled</Text></View>
      <View style={s.summaryCard}><Text style={s.cardLabel}>Faith & pet</Text><Text style={s.cardValue}>{loadoutCompanion?.name??'None'}</Text></View>
     </View>
     <View style={s.editRow}>
      <View style={{flex:1}}><GameButton title="Edit Stats" tone="secondary" compact onPress={onEditStats}/></View>
      <View style={{flex:1}}><GameButton title="Edit Skills" tone="secondary" compact onPress={onEditSkills}/></View>
     </View>
    </Panel>

    {/* Used for — mode assignments */}
    <Panel style={s.panel}>
     <View style={s.row}><Text style={s.sectionTitle}>Used for</Text><Text style={s.muted}>Multiple allowed</Text></View>
     {MODE_ORDER.map(cat=>{
      const bound=bindings.find(b=>b.category===cat);
      const active=bound?.slotIndex===selectedIndex;
      const boundName=bound?presets[bound.slotIndex]?.name??`Loadout ${bound.slotIndex+1}`:undefined;
      return <View key={cat} style={s.assignRow}>
       <Text style={s.assignLabel}>{MODE_LABELS[cat]}</Text>
       <Pressable onPress={()=>toggleMode(cat)} style={[s.assignBtn,active&&s.assignBtnActive]}>
        <Text style={[s.assignBtnText,active&&s.assignBtnTextActive]}>{active?'✓ '+selected.name:boundName??'Assign'}</Text>
       </Pressable>
      </View>;
     })}
    </Panel>

    {/* Faith & pet */}
    <Panel style={s.panel}>
     <View style={s.row}><Text style={s.sectionTitle}>Faith & pet</Text><Text style={s.muted}>Per loadout</Text></View>
     {FAITH_BLESSING_GROUPS.map(group=>{
      const selectedId=faithSelections?.[group.id as keyof typeof faithSelections];
      const blessing=selectedId?FAITH_BLESSINGS.find(b=>b.id===selectedId):undefined;
      return <View key={group.id} style={s.assignRow}>
       <Text style={s.assignLabel}>{group.label} blessing</Text>
       <Pressable style={s.assignBtn}><Text style={s.assignBtnText}>{blessing?.name??'None'} ▾</Text></Pressable>
      </View>;
     })}
     <View style={s.assignRow}>
      <Text style={s.assignLabel}>Active pet</Text>
      <Pressable style={s.assignBtn}><Text style={s.assignBtnText}>{loadoutCompanion?.name??'None'} ▾</Text></Pressable>
     </View>
    </Panel>

   </>:<Panel style={s.panel}>
    <Text style={s.sub}>Empty loadout slot. Save your current build here.</Text>
    <GameButton title="Save current build" onPress={()=>handleSave(selectedIndex)}/>
   </Panel>}

   <Text style={s.note}>At content start, the assigned loadout is applied as one build. A missing item or locked choice must be shown before starting.</Text>
  </ScrollView>

  {/* Rename dialog */}
  <Modal transparent visible={dialog==='rename'} animationType="fade" onRequestClose={()=>setDialog(null)}>
   <View style={s.overlay}><View style={s.dialog}>
    <Text style={s.dialogTitle}>Rename loadout</Text>
    <Text style={s.dialogSub}>Choose a name for this slot.</Text>
    <TextInput style={s.input} value={renameValue} onChangeText={setRenameValue} maxLength={24} autoFocus selectTextOnFocus/>
    <View style={s.dialogRow}>
     <View style={{flex:1}}><GameButton title="Cancel" tone="secondary" onPress={()=>setDialog(null)}/></View>
     <View style={{flex:1}}><GameButton title="Save name" onPress={handleRenameConfirm}/></View>
    </View>
   </View></View>
  </Modal>

  {/* Reset dialog */}
  <Modal transparent visible={dialog==='reset'} animationType="fade" onRequestClose={()=>setDialog(null)}>
   <View style={s.overlay}><View style={s.dialog}>
    <Text style={s.dialogTitle}>Reset {selected?.name??'loadout'}?</Text>
    <Text style={s.dialogSub}>This clears its Stat tree and skill choices. Equipment and content assignments stay assigned.</Text>
    <View style={s.dialogRow}>
     <View style={{flex:1}}><GameButton title="Cancel" tone="secondary" onPress={()=>setDialog(null)}/></View>
     <View style={{flex:1}}><GameButton title="Reset" onPress={handleResetConfirm}/></View>
    </View>
   </View></View>
  </Modal>
 </View>;
}

function makeStyles(C:ThemeColors){
 const gold=gameplayAccentV2(C,'quests');
 return StyleSheet.create({
  screen:{flex:1,backgroundColor:C.bg},
  root:{padding:spacing.md,paddingBottom:60,gap:spacing.sm,maxWidth:720,width:'100%',alignSelf:'center'},
  header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:4},
  back:{minHeight:44,justifyContent:'center',paddingRight:12},
  backText:{...typography.bodyStrong,color:gold},
  eyebrow:{fontSize:10,letterSpacing:1.6,textTransform:'uppercase',color:gold,fontWeight:'800'},
  title:{fontSize:25,fontWeight:'500',color:C.text,lineHeight:28},
  sub:{fontSize:12,color:C.muted,lineHeight:18},
  tabRow:{flexDirection:'row',gap:6,marginTop:spacing.sm},
  tab:{position:'relative',flex:1,minWidth:0,minHeight:52,padding:8,paddingRight:28,borderWidth:1,borderColor:C.lineStrong,borderRadius:10,backgroundColor:C.panel},
  tabActive:{borderColor:gold,backgroundColor:C.selection},
  tabName:{...typography.caption,fontWeight:'700',color:C.text},
  tabNameActive:{color:gold},
  tabMeta:{fontSize:10,color:C.muted,marginTop:3},
  dots:{position:'absolute',right:3,top:3,width:28,height:38,justifyContent:'center',alignItems:'center'},
  dotsText:{color:gold,fontSize:21,lineHeight:21},
  menuBackdrop:{flex:1},
  menu:{borderWidth:1,borderColor:gold,borderRadius:11,backgroundColor:C.panel2,padding:5,width:165,alignSelf:'flex-end',shadowColor:'#000',shadowOffset:{width:0,height:12},shadowOpacity:.25,shadowRadius:25,elevation:8},
  menuItem:{padding:10,borderRadius:7},
  menuText:{fontSize:12,color:C.text},
  danger:{color:C.bad},
  panel:{gap:spacing.sm},
  row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  sectionTitle:{...typography.title,color:C.text},
  badge:{fontSize:11,color:C.good,fontWeight:'700'},
  muted:{fontSize:11,color:C.muted},
  summaryGrid:{flexDirection:'row',flexWrap:'wrap',gap:7},
  summaryCard:{flexBasis:'47%',flexGrow:1,borderWidth:1,borderColor:C.lineStrong,borderRadius:9,backgroundColor:C.panel,padding:9},
  cardLabel:{...typography.caption,color:gold,fontWeight:'700',marginBottom:3},
  cardValue:{fontSize:11,color:C.text,lineHeight:17},
  editRow:{flexDirection:'row',gap:8,marginTop:4},
  assignRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingVertical:9,borderTopWidth:1,borderTopColor:C.line},
  assignLabel:{fontSize:12,color:C.text},
  assignValue:{fontSize:11,color:C.muted},
  assignBtn:{minWidth:92,borderWidth:1,borderColor:'#617c79',backgroundColor:'#264540',borderRadius:8,paddingVertical:7,paddingHorizontal:10,alignItems:'center'},
  assignBtnActive:{borderColor:gold,backgroundColor:'#3c3b32'},
  assignBtnText:{fontSize:11,color:'#c3e6dc'},
  assignBtnTextActive:{color:gold,fontWeight:'700'},
  note:{fontSize:11,color:C.muted,lineHeight:16,marginTop:spacing.sm},
  overlay:{flex:1,backgroundColor:'rgba(7,17,27,.79)',justifyContent:'center',alignItems:'center',padding:26},
  dialog:{width:'100%',maxWidth:360,backgroundColor:C.panel2,borderWidth:1,borderColor:gold,borderRadius:13,padding:17,gap:spacing.sm},
  dialogTitle:{...typography.title,color:C.text},
  dialogSub:{fontSize:12,color:C.muted,lineHeight:18},
  dialogRow:{flexDirection:'row',gap:8,marginTop:8},
  input:{width:'100%',padding:11,borderWidth:1,borderColor:C.lineStrong,borderRadius:8,backgroundColor:C.bg,color:C.text,...typography.body},
 });
}
