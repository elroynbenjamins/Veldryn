/** The loadout switcher shown above Stats and Skills.
 *
 * Callers either hand it an explicit slot list (the server build slots, which
 * is what the stat tree and skills are actually stored per) or let it derive
 * the character's own saved loadout slots.
 */
import React,{useMemo} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import {normalizeCharacterLoadouts,characterLoadoutSlotCount} from '../core/character-loadouts';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography,type ThemeColors} from '../theme/theme';

export type LoadoutTabSlot={name:string;meta?:string;locked?:boolean};

export function LoadoutTabStrip({state,selectedIndex,onSelect,slots:slotsProp}:{
 state?:GameState;
 selectedIndex:number;
 onSelect:(index:number)=>void;
 slots?:readonly LoadoutTabSlot[];
}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const derived=useMemo<readonly LoadoutTabSlot[]>(()=>{
  if(slotsProp||!state?.character)return [];
  const character=state.character;
  const capacity=characterLoadoutSlotCount(state);
  const presets=normalizeCharacterLoadouts(character.savedLoadouts,character.classId,capacity);
  return Array.from({length:Math.max(capacity,presets.length)},(_,i)=>({
   name:presets[i]?.name??`Loadout ${i+1}`,
   meta:presets[i]?i===0?'● Active':'Saved':'Empty',
  }));
 },[slotsProp,state]);
 const slots=slotsProp??derived;
 if(slots.length<2)return null;

 return <View accessibilityRole="tablist" style={s.tabRow}>
  {slots.map((slot,index)=>{
   const active=index===selectedIndex;
   return <Pressable key={index} accessibilityRole="tab" accessibilityState={{selected:active,disabled:!!slot.locked}}
    disabled={!!slot.locked} onPress={()=>onSelect(index)}
    style={[s.tab,active&&s.tabActive,slot.locked&&s.tabLocked]}>
    <Text numberOfLines={1} style={[s.tabName,active&&s.tabNameActive,slot.locked&&s.tabNameLocked]}>{slot.name}</Text>
    {slot.meta?<Text numberOfLines={1} style={s.tabMeta}>{slot.meta}</Text>:null}
   </Pressable>;
  })}
 </View>;
}

function makeStyles(C:ThemeColors){
 const gold=gameplayAccentV2(C,'quests');
 return StyleSheet.create({
  tabRow:{flexDirection:'row',gap:6,marginBottom:spacing.sm},
  tab:{flex:1,minWidth:0,minHeight:44,padding:8,borderWidth:1,borderColor:C.lineStrong,borderRadius:10,backgroundColor:C.panel},
  tabActive:{borderColor:gold,backgroundColor:C.selection},
  tabLocked:{opacity:.5},
  tabName:{...typography.caption,fontWeight:'700',color:C.text},
  tabNameActive:{color:gold},
  tabNameLocked:{color:C.muted},
  tabMeta:{fontSize:10,color:C.muted,marginTop:2},
 });
}
