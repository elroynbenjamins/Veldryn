/** Hidden Skills 2.0 read-only Mastery card. */
import React from 'react';
import {Text,View,StyleSheet} from 'react-native';
import type {ClassId} from '../core/types';
import {projectCombinedClassMasteryUiV2,type CombinedClassMasteryEvidenceV2} from '../core/combined-class-mastery-preview-v2';
import {SKILLS_V2_CLASS_NAMES} from '../content/skills-v2-preview';
import {Panel} from './Panel';
import {useGameTheme} from '../theme/ThemeContext';
import {typography,radii} from '../theme/theme';
export function CombinedClassMasteryV2({classId,characterId,evidence}:{classId:ClassId;characterId?:string;evidence?:CombinedClassMasteryEvidenceV2}){
 const C=useGameTheme(),value=projectCombinedClassMasteryUiV2(evidence,characterId,classId);
 const name=SKILLS_V2_CLASS_NAMES[classId]+' Mastery';
 return <Panel style={s.card}>
  <Text style={[typography.caption,{color:C.accent,fontWeight:'800'}]}>CLASS MASTERY</Text>
  <View style={s.heading}>
   <View style={s.copy}><Text style={[typography.bodyStrong,{color:C.text}]}>{name}</Text><Text style={[typography.caption,{color:C.muted}]}>One class skill · All earned class XP</Text></View>
   <Text style={[typography.title,{color:C.accent}]}>{value?'Lv '+value.level:'—'}</Text>
  </View>
  {value?<><View accessibilityRole="progressbar" accessibilityLabel={name+' progress'} accessibilityValue={{min:0,max:100,now:Math.floor(value.ratio*100)}} style={[s.track,{backgroundColor:C.panel2,borderColor:C.line}]}>
   <View style={[s.fill,{backgroundColor:C.accent,width:`${value.ratio*100}%` as `${number}%`}]}/>
  </View><Text style={[typography.caption,{color:C.muted}]}>{value.maxed?'Mastered':Math.floor(value.current).toLocaleString()+' / '+value.need.toLocaleString()+' XP to next level'}</Text></>:
  <Text style={[typography.caption,{color:C.muted}]}>Mastery progress unavailable until verified migration data is supplied.</Text>}
 </Panel>;
}
const s=StyleSheet.create({card:{gap:6},heading:{flexDirection:'row',alignItems:'center',gap:8},copy:{flex:1,minWidth:0,gap:2},track:{height:9,borderWidth:1,borderRadius:radii.sm,overflow:'hidden'},fill:{height:'100%'}});
