import {useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import type {FirstSessionTutorialStep} from '../core/first-session-tutorial';
import {tutorialActionV2,type GuidanceTargetV2} from '../core/contextual-guidance-v2';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
import {DisclosureV2} from './GameUiV2';
import {GameButton} from './GameButton';
export function ContextualGuideV2({step,onOpenTarget,onLater}:{step:FirstSessionTutorialStep;onOpenTarget:(target:GuidanceTargetV2)=>void;onLater:()=>void}){
 const C=useGameTheme(),[expanded,setExpanded]=useState(false),action=tutorialActionV2(step);
 return <View style={[s.card,{borderColor:C.line,backgroundColor:C.panel}]}>
  <Text style={[typography.caption,{color:C.accent}]}>{step.eyebrow}</Text>
  <Text accessibilityRole="header" style={[typography.title,{color:C.text}]}>{step.title}</Text>
  <Text style={[typography.body,{color:C.text}]}>{step.body}</Text>
  <DisclosureV2 title="How to do this" expanded={expanded} onToggle={()=>setExpanded(v=>!v)}><Text style={[typography.body,{color:C.muted}]}>{action.hint}</Text></DisclosureV2>
  <View style={s.actions}>{!action.required?<GameButton compact tone="secondary" title="Later" onPress={onLater}/>:null}<GameButton compact style={s.primary} title={action.label} onPress={()=>onOpenTarget(action.target)}/></View>
 </View>;
}
const s=StyleSheet.create({card:{borderWidth:1,borderRadius:8,padding:spacing.sm,gap:spacing.xs},actions:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},primary:{flexGrow:1,flexShrink:1,minWidth:120}});
