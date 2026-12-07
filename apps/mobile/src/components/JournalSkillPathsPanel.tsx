import {useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import type {QuestDestination} from '../core/quest-journal';
import {journalSkillLessonProgress,journalSkillLessonSummary,type JournalSkillLessonProgress} from '../core/journal-skill-lessons';
import {EQUIPMENT_CRAFT_SKILL_BY_CLASS} from '../content/equipment-recipes-v33';
import {questJournalText} from '../i18n/quest-journal-ui';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {SectionHeadingV2} from './GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {ActivityArtwork} from './ActivityArtwork';
import {GameButton} from './GameButton';

const groupLabel={gather:'Gather & explore',create:'Make & prepare',specialize:'Deeper skills'};

export function JournalSkillPathsPanel({state,onNavigate}:{state:GameState;onNavigate:(destination:QuestDestination)=>void}){
 const C=useGameTheme(),styles=useMemo(()=>makeStyles(C),[C]);
 const [showAll,setShowAll]=useState(false),[expanded,setExpanded]=useState<string|null>(null);
 const language=state.settings.language;
 const p=(value:string)=>questJournalText(language,value);
 const allPaths=journalSkillLessonProgress(state),equipmentCraftingSkill=state.character?EQUIPMENT_CRAFT_SKILL_BY_CLASS[state.character.classId]:undefined;
 const paths=allPaths.filter(row=>!equipmentCraftingSkill||!(['smithing','tailoring'] as const).includes(row.lesson.skillId as 'smithing'|'tailoring')||row.lesson.skillId===equipmentCraftingSkill);
 const allSummary=journalSkillLessonSummary(state),summary={...allSummary,total:paths.length,practiced:paths.filter(row=>row.practiceComplete).length,started:paths.filter(row=>row.starterComplete).length,introduced:paths.filter(row=>row.introduced).length};
 const introductionRank=(row:JournalSkillLessonProgress)=>row.lesson.afterQuest==='QST_005'?5:row.lesson.afterQuest==='QST_004'?4:row.lesson.afterQuest==='QST_002'?3:row.lesson.characterLevel?3:row.lesson.afterQuest==='QST_001'?2:1;
 const recommended=paths.filter(row=>row.introduced&&!row.practiceComplete).sort((a,b)=>introductionRank(b)-introductionRank(a)||Number(a.starterComplete)-Number(b.starterComplete));
 const selected=showAll?paths:(recommended.length?recommended:paths.filter(row=>row.introduced)).slice(0,3);
 const rows=selected.length?selected:paths.slice(0,3);
 const openSkill=(row:JournalSkillLessonProgress)=>{
  const name=row.lesson.skillId.charAt(0).toUpperCase()+row.lesson.skillId.slice(1);
  onNavigate({tab:'Skills',skillId:row.lesson.skillId,label:'Open '+name,hint:row.lesson.introduction});
 };
 return <View style={styles.card}>
  <SectionHeadingV2 domain="quests" summary={summary.practiced+'/'+summary.total+' '+p('Practiced').toLocaleLowerCase(language)}>{p('Learn the skills of Asterfall')}</SectionHeadingV2>
  <Text style={styles.description}>{p('Practice skills as you play. No extra claims.')}</Text>
  <View style={styles.overview}>
   <Text style={styles.overviewText}>{summary.started} {p('started')} · {summary.introduced} {p('introduced')}</Text>
   <Pressable accessibilityRole="button" accessibilityLabel={showAll?p('Show recommended paths'):p('Browse all skill paths')} accessibilityState={{expanded:showAll}} onPress={()=>setShowAll(value=>!value)} style={({pressed})=>[styles.toggle,pressed&&styles.pressed]}>
    <Text style={styles.toggleText}>{showAll?p('Show recommended'):p('Browse all skills')+' · '+paths.length} {showAll?'−':'+'}</Text>
   </Pressable>
  </View>
  {rows.map(row=>{
   const lesson=row.lesson,open=expanded===lesson.skillId;
   const stateLabel=row.status==='complete'?p('Practiced'):row.status==='practice'?p('Keep training'):row.status==='begin'?p('Ready to try'):p('Coming later');
   return <View key={lesson.skillId} style={[styles.lesson,row.status==='preview'&&styles.preview]}>
    <Pressable accessibilityRole="button" accessibilityLabel={p(lesson.title)+', '+stateLabel+', '+p('level')+' '+row.level} accessibilityState={{expanded:open}} onPress={()=>setExpanded(current=>current===lesson.skillId?null:lesson.skillId)} style={({pressed})=>[styles.lessonButton,pressed&&styles.pressed]}>
     <View style={styles.art}><ActivityArtwork id={lesson.skillId} size={32}/></View>
     <View style={styles.fill}>
      <Text style={styles.group}>{p(groupLabel[lesson.group])}</Text>
      <Text style={styles.lessonTitle} numberOfLines={2}>{p(lesson.title)}</Text>
      <Text style={styles.lessonMeta}>{p('Level')} {row.level} · {stateLabel}</Text>
      <View style={styles.progress}><View style={[styles.progressFill,{width:(Math.min(100,Math.max(0,(row.level-1)/4*100))+'%') as any,backgroundColor:row.practiceComplete?C.good:gameplayAccentV2(C,'quests')}]}/></View>
     </View>
     <Text style={styles.chevron}>{open?'−':'+'}</Text>
    </Pressable>
    {open?<View style={styles.details}>
     {row.status==='preview'?<Text style={styles.lockHint}>{p(lesson.unlockHint??'Continue the story to introduce this skill.')}{' '}{p('')}</Text>:null}
     <View style={styles.step}>
      <Text style={[styles.stepTitle,{color:row.starterComplete?C.good:C.text}]}>{row.starterComplete?'✓ ':''}{p('1 · First steps — level 2')}</Text>
      <Text style={styles.stepCopy}>{p(lesson.introduction)}</Text>
     </View>
     <View style={styles.step}>
      <Text style={[styles.stepTitle,{color:row.practiceComplete?C.good:C.text}]}>{row.practiceComplete?'✓ ':''}{p('2 · Practice — level 5')}</Text>
      <Text style={styles.stepCopy}>{p(lesson.practice)}</Text>
     </View>
     <Text style={styles.connection}>{p('How it connects')} · {p(lesson.connection)}</Text>
     {row.introduced?<GameButton compact title={p('Open')+' '+p(lesson.skillId.charAt(0).toUpperCase()+lesson.skillId.slice(1))} tone="secondary" onPress={()=>openSkill(row)}/>:null}
    </View>:null}
   </View>;
  })}
  <Text style={styles.footer}>{p('Completed lessons remain available.')}</Text>
 </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 card:{padding:12,gap:10,backgroundColor:C.panel,borderColor:C.line,borderWidth:1,borderRadius:12},
 fill:{flex:1,minWidth:0},
 description:{fontSize:12,lineHeight:17,color:C.muted},
 overview:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 overviewText:{fontSize:12,color:C.muted,flex:1},
 toggle:{minHeight:44,justifyContent:'center',paddingHorizontal:8},
 toggleText:{fontSize:12,fontWeight:'800',color:gameplayAccentV2(C,'quests')},
 lesson:{borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel2,overflow:'hidden'},
 preview:{opacity:.78},
 lessonButton:{minHeight:66,padding:9,flexDirection:'row',alignItems:'center',gap:9},
 art:{width:40,height:40,alignItems:'center',justifyContent:'center'},
 group:{fontSize:12,fontWeight:'700',color:gameplayAccentV2(C,'quests')},
 lessonTitle:{fontSize:14,fontWeight:'800',color:C.text,marginTop:2},
 lessonMeta:{fontSize:12,color:C.muted,marginTop:3},
 progress:{height:4,borderRadius:4,overflow:'hidden',backgroundColor:C.line,marginTop:6},
 progressFill:{height:'100%',borderRadius:4},
 chevron:{fontSize:22,fontWeight:'800',color:gameplayAccentV2(C,'quests'),minWidth:20,textAlign:'center'},
 details:{padding:10,paddingTop:2,gap:10,borderTopWidth:1,borderTopColor:C.line},
 lockHint:{fontSize:12,lineHeight:17,color:C.muted},
 step:{gap:4},
 stepTitle:{fontSize:12,fontWeight:'800',color:C.text},
 stepCopy:{fontSize:12,lineHeight:17,color:C.muted},
 connection:{fontSize:12,lineHeight:17,fontWeight:'700',color:gameplayAccentV2(C,'quests')},
 footer:{fontSize:11,lineHeight:16,color:C.muted},
 pressed:{opacity:.75}
});}
