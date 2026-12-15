/** Tester-only stat tree modal around the shared StatTreeBoardV2.
 *
 * Local preview: picks stay in memory on this device, are never saved or sent
 * to the server and do not change the character. Never mount for regular players.
 */
import {useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,Text,View} from 'react-native';
import type {ClassId} from '../core/types';
import {statTreeSanitizeV2,statTreeV2} from '../core/stat-tree-concept-v2';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,touchTargetMin,typography} from '../theme/theme';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {SectionV2} from './GameUiV2';
import {StatTreeBoardV2} from './StatTreeBoardV2';

/** Lets a tester try the trees above the level the character has reached. */
export function TestLevelPicker({ownLevel,level,onChange}:{ownLevel:number;level:number;onChange:(level:number)=>void}){
 const C=useGameTheme();
 const levels=[ownLevel,...[10,30,50,100].filter(value=>value>ownLevel)];
 return <View style={{gap:spacing.sm}}>
  <Text style={[typography.caption,{color:C.muted}]}>Try the tree at a higher level. Nothing here is saved or changes your character.</Text>
  <View accessibilityRole="radiogroup" accessibilityLabel="Preview level" style={{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm}}>
   {levels.map(value=>{const selected=value===level;return <Pressable key={value} accessibilityRole="radio" accessibilityState={{selected}} accessibilityLabel={'Preview level '+value} onPress={()=>onChange(value)}
    style={({pressed})=>({minWidth:56,minHeight:touchTargetMin,alignItems:'center',justifyContent:'center',paddingHorizontal:spacing.md,borderWidth:1,borderRadius:8,borderColor:selected?C.selectionLine:C.line,backgroundColor:selected?C.selection:C.panel2,opacity:pressed?.72:1})}>
    <Text style={[typography.bodyStrong,{color:selected?C.text:C.muted}]}>{value===ownLevel?'Lv '+value+' · yours':'Lv '+value}</Text></Pressable>;})}
  </View>
 </View>;
}

const picks=new Map<ClassId,readonly string[]>();

export function StatTreeTestV2({visible,classId,ownLevel,reduceMotion,onClose}:{visible:boolean;classId:ClassId;ownLevel:number;reduceMotion?:boolean;onClose:()=>void}){
 const tree=useMemo(()=>statTreeV2(classId),[classId]);
 const [level,setLevel]=useState(ownLevel);
 const [taken,setTaken]=useState<readonly string[]>(()=>picks.get(classId)??[]);
 useEffect(()=>{setLevel(ownLevel);setTaken(picks.get(classId)??[]);},[classId,ownLevel]);
 useEffect(()=>{setTaken(current=>statTreeSanitizeV2(tree,current,level,true));},[tree,level]);
 useEffect(()=>{picks.set(classId,taken);},[classId,taken]);
 return <GameModalSurface visible={visible} presentation="fullscreen" reduceMotion={reduceMotion} onClose={onClose}>
  <GameModalHeader eyebrow="2.1 TEST · STAT TREE" title={tree.name} onClose={onClose}/>
  <ScrollView style={{flex:1}} contentContainerStyle={{padding:spacing.md,paddingBottom:spacing.xl,width:'100%',maxWidth:560,alignSelf:'center'}} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <StatTreeBoardV2 classId={classId} level={level} taken={taken} onChange={setTaken} showTalentDraftPreview
    footer={<SectionV2 title="Tester tools" domain="quests"><TestLevelPicker ownLevel={ownLevel} level={level} onChange={setLevel}/></SectionV2>}/>
  </ScrollView>
 </GameModalSurface>;
}
