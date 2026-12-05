import {useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {SKILLS_V2_CLASS_NAMES,skillsV2PreviewFor} from '../content/skills-v2-preview';
import {classSelectionDetails} from '../core/class-selection';
import type {ClassId} from '../core/types';
import {AbilityIconV2,SkillIconV2} from '../components/SkillIconV2';
import {GameThemeProvider,useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';

/**
 * Opt-in art review for the procedural 2.0 skill icons. Reads catalogue data
 * only: no saves, rewards, combat or network, and nothing here grants a skill.
 * Use it to check that every mark in a class stays distinct at the sizes the
 * real screens use, in both the light and dark themes.
 */
const CLASS_IDS:readonly ClassId[]=['IRONWARDEN','BASTION','DREADGUARD','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER','DAWNKEEPER','STONECALLER'];
const SIZES=[28,38,56] as const;

export default function SkillIconReview(){
 return <GameThemeProvider><Review/></GameThemeProvider>;
}

function Review(){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const [classId,setClassId]=useState<ClassId>('IRONWARDEN');
 const [size,setSize]=useState<number>(38);
 const [locked,setLocked]=useState(false);
 const [showVariants,setShowVariants]=useState(false);
 const preview=skillsV2PreviewFor(classId);
 const creation=classSelectionDetails(classId).abilities;
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.root}>
  <Text style={s.title}>Skill icons · 2.0</Text>
  <Text style={s.note}>Drawn at runtime from the combat-effect vocabulary. Decorative only.</Text>
  <View style={s.row}>{CLASS_IDS.map(id=><Pressable key={id} accessibilityRole="button" accessibilityState={{selected:classId===id}} onPress={()=>setClassId(id)} style={[s.chip,classId===id&&s.chipOn]}><Text style={s.chipText}>{SKILLS_V2_CLASS_NAMES[id]}</Text></Pressable>)}</View>
  <View style={s.row}>
   {SIZES.map(n=><Pressable key={n} accessibilityRole="button" accessibilityState={{selected:size===n}} onPress={()=>setSize(n)} style={[s.chip,size===n&&s.chipOn]}><Text style={s.chipText}>{n}px</Text></Pressable>)}
   <Pressable accessibilityRole="button" accessibilityState={{selected:locked}} onPress={()=>setLocked(v=>!v)} style={[s.chip,locked&&s.chipOn]}><Text style={s.chipText}>Locked</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityState={{selected:showVariants}} onPress={()=>setShowVariants(v=>!v)} style={[s.chip,showVariants&&s.chipOn]}><Text style={s.chipText}>Variants</Text></Pressable>
  </View>

  <Text style={s.heading}>Active skills</Text>
  <View style={s.grid}>{preview.skills.map(skill=><View key={skill.name} style={s.cell}>
   <SkillIconV2 classId={classId} name={skill.name} size={size} locked={locked}/>
   <Text style={s.label}>{skill.name}</Text>
  </View>)}</View>

  {showVariants?preview.skills.map(skill=><View key={skill.name} style={s.variantBlock}>
   <Text style={s.label}>{skill.name} · variant accents</Text>
   <View style={s.grid}>{skill.variants.map(variant=><View key={variant} style={s.cell}>
    <SkillIconV2 classId={classId} name={skill.name} variant={variant} size={size} locked={locked}/>
    <Text style={s.label}>{variant}</Text>
   </View>)}</View>
  </View>):null}

  <Text style={s.heading}>Capstones</Text>
  <View style={s.grid}>{preview.specializations.map(spec=><View key={spec.capstone} style={s.cell}>
   <SkillIconV2 classId={classId} name={spec.capstone} capstone size={size} locked={locked}/>
   <Text style={s.label}>{spec.capstone}</Text>
  </View>)}</View>

  <Text style={s.heading}>Character creation · by ability id</Text>
  <View style={s.grid}>{creation.map(ability=><View key={ability.id} style={s.cell}>
   <AbilityIconV2 classId={classId} abilityId={ability.id} size={size} locked={locked}/>
   <Text style={s.label}>{ability.name}</Text>
   <Text style={s.note}>{ability.id}</Text>
  </View>)}</View>
 </ScrollView>;
}

function styles(C:ThemeColors){return StyleSheet.create({
 root:{padding:14,gap:10,backgroundColor:C.bg},
 title:{fontSize:19,fontWeight:'800',color:C.text},
 heading:{fontSize:15,fontWeight:'800',color:C.text,marginTop:8},
 note:{fontSize:11,lineHeight:16,color:C.muted,textAlign:'center'},
 row:{flexDirection:'row',flexWrap:'wrap',gap:6},
 chip:{minHeight:44,justifyContent:'center',paddingHorizontal:10,borderRadius:6,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 chipOn:{borderColor:C.selectionLine,backgroundColor:C.selection},
 chipText:{fontSize:12,fontWeight:'700',color:C.text},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:12},
 cell:{width:104,alignItems:'center',gap:5,paddingVertical:6},
 label:{fontSize:11,lineHeight:15,color:C.text,textAlign:'center'},
 variantBlock:{gap:6,borderTopWidth:1,borderColor:C.line,paddingTop:8},
});}
