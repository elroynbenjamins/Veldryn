import React,{useMemo,useState,useCallback} from 'react';
import {Pressable,StyleSheet,Text,View,Modal,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import {normalizeCharacterLoadouts,characterLoadoutSlotCount} from '../core/character-loadouts';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography,type ThemeColors} from '../theme/theme';

export function LoadoutTabStrip({state,selectedIndex,onSelect}:{
 state:GameState;
 selectedIndex:number;
 onSelect:(index:number)=>void;
}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {width}=useWindowDimensions();
 const character=state.character!;
 const capacity=characterLoadoutSlotCount(state);
 const presets=normalizeCharacterLoadouts(character.savedLoadouts,character.classId,capacity);
 const slots=Array.from({length:Math.max(capacity,presets.length)},(_,i)=>presets[i]??null);
 const [menu,setMenu]=useState<{index:number;x:number;y:number}|null>(null);

 const openMenu=useCallback((index:number,event:any)=>{
  const pageX=event?.nativeEvent?.pageX??0;
  const pageY=event?.nativeEvent?.pageY??0;
  setMenu(prev=>prev?.index===index?null:{index,x:pageX,y:pageY});
 },[]);
 const closeMenu=useCallback(()=>setMenu(null),[]);

 if(capacity<=1)return null;

 return <>
  <View style={s.tabRow}>
   {slots.map((preset,index)=>{
    const active=index===selectedIndex;
    const name=preset?.name??`Loadout ${index+1}`;
    return <Pressable key={index} accessibilityRole="tab" accessibilityState={{selected:active}} onPress={()=>onSelect(index)} style={[s.tab,active&&s.tabActive]}>
     <Text numberOfLines={1} style={[s.tabName,active&&s.tabNameActive]}>{name}</Text>
     <Text style={s.tabMeta}>{index===0?'● Active':'Slot '+(index+1)}</Text>
    </Pressable>;
   })}
  </View>
 </>;
}

function makeStyles(C:ThemeColors){
 const gold=gameplayAccentV2(C,'quests');
 return StyleSheet.create({
  tabRow:{flexDirection:'row',gap:6,marginBottom:spacing.sm},
  tab:{flex:1,minWidth:0,minHeight:44,padding:8,borderWidth:1,borderColor:C.lineStrong,borderRadius:10,backgroundColor:C.panel},
  tabActive:{borderColor:gold,backgroundColor:C.selection},
  tabName:{...typography.caption,fontWeight:'700',color:C.text},
  tabNameActive:{color:gold},
  tabMeta:{fontSize:10,color:C.muted,marginTop:2},
 });
}
