import {countText} from '../i18n/context-text';
import {useMemo,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import type {GameState,SkillId} from '../core/types';
import type {QuestDestination} from '../core/quest-journal';
import {journalSkillLessonProgress,journalSkillLessonSummary,type JournalSkillLessonProgress} from '../core/journal-skill-lessons';
import {projectExplorationSkillRows} from '../core/account-exploration-progress';
import {EQUIPMENT_CRAFT_SKILL_BY_CLASS} from '../content/equipment-recipes-v33';
import {questJournalText} from '../i18n/quest-journal-ui';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {SectionHeadingV2,FilterChipV2,ProgressLineV2} from './GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {ActivityArtwork} from './ActivityArtwork';
import {GameButton} from './GameButton';
import {ItemArtwork} from './ItemArtwork';
import {companionArtSource} from '../theme/companion-art';
import type {ActivityIconId} from '../theme/skill-assets';

type LessonArt={kind:'item';id:string}|{kind:'skill';id:ActivityIconId}|{kind:'companion'};
const item=(id:string):LessonArt=>({kind:'item',id});
const skill=(id:ActivityIconId):LessonArt=>({kind:'skill',id});
/** Illustrations only: do not introduce new item requirements or rewards. */
const lessonArt:Partial<Record<SkillId,{first:LessonArt;practice:LessonArt;links:readonly LessonArt[]}>>={
 mining:{first:item('COPPER_ORE'),practice:skill('mining'),links:[skill('mining'),skill('smithing'),item('COPPER_INGOT')]},
 woodcutting:{first:item('GREENWOOD_LOG'),practice:skill('woodcutting'),links:[skill('woodcutting'),skill('cooking'),skill('smithing')]},
 fishing:{first:item('MEADOW_PERCH'),practice:skill('fishing'),links:[skill('fishing'),skill('cooking'),item('COOKED_MEADOW_PERCH')]},
 herbalism:{first:skill('herbalism'),practice:skill('herbalism'),links:[skill('herbalism'),skill('alchemy')]},
 exploration:{first:{kind:'companion'},practice:skill('exploration'),links:[{kind:'companion'},skill('exploration')]},
 smithing:{first:item('COPPER_INGOT'),practice:skill('smithing'),links:[skill('mining'),skill('woodcutting'),skill('smithing')]},
 cooking:{first:item('MEADOW_PERCH'),practice:item('COOKED_MEADOW_PERCH'),links:[skill('fishing'),skill('woodcutting'),skill('cooking')]},
 tailoring:{first:item('EQ2_MOSS_CLOTH'),practice:skill('tailoring'),links:[item('EQ2_MOSS_CLOTH'),skill('tailoring')]},
 alchemy:{first:skill('herbalism'),practice:skill('alchemy'),links:[skill('herbalism'),skill('alchemy')]},
 faith:{first:item('HOLY_WATER'),practice:skill('faith'),links:[item('HOLY_WATER'),skill('faith')]},
 enchanting:{first:item('TEMPERING_DUST'),practice:skill('enchanting'),links:[item('TEMPERING_DUST'),skill('enchanting')]},
};
function LessonArtwork({art,companionId,size=30}:{art:LessonArt;companionId?:string;size?:number}){
 if(art.kind==='item')return <ItemArtwork itemId={art.id} size={size}/>;
 if(art.kind==='skill')return <ActivityArtwork id={art.id} size={size}/>;
 const source=companionId?companionArtSource(companionId):undefined;
 return source?<Image accessible={false} source={source} resizeMode="contain" style={{width:size,height:size}}/>:<ActivityArtwork id="exploration" size={size}/>;
}

const groupLabel={gather:'Gather & explore',create:'Make & prepare',specialize:'Deeper skills'};
const groupDomain={gather:'gathering',create:'crafting',specialize:'magic'} as const;

export function JournalSkillPathsPanel({state,onNavigate,dedicated=false}:{state:GameState;onNavigate:(destination:QuestDestination)=>void;dedicated?:boolean}){
 const C=useGameTheme(),styles=useMemo(()=>makeStyles(C),[C]);
 const [showAll,setShowAll]=useState(dedicated),[expanded,setExpanded]=useState<string|null>(null);
 const [group,setGroup]=useState<'all'|keyof typeof groupLabel>('all');
 const language=state.settings.language;
 const p=(value:string)=>questJournalText(language,value);
 const lessonState={...state,skills:projectExplorationSkillRows(state)};
 const allPaths=journalSkillLessonProgress(lessonState),equipmentCraftingSkill=state.character?EQUIPMENT_CRAFT_SKILL_BY_CLASS[state.character.classId]:undefined;
 const paths=allPaths.filter(row=>!equipmentCraftingSkill||!(['smithing','tailoring'] as const).includes(row.lesson.skillId as 'smithing'|'tailoring')||row.lesson.skillId===equipmentCraftingSkill);
 const allSummary=journalSkillLessonSummary(lessonState),summary={...allSummary,total:paths.length,practiced:paths.filter(row=>row.practiceComplete).length,started:paths.filter(row=>row.starterComplete).length,introduced:paths.filter(row=>row.introduced).length};
 const introductionRank=(row:JournalSkillLessonProgress)=>row.lesson.afterQuest==='QST_005'?5:row.lesson.afterQuest==='QST_004'?4:row.lesson.afterQuest==='QST_002'?3:row.lesson.characterLevel?3:row.lesson.afterQuest==='QST_001'?2:1;
 const recommended=paths.filter(row=>row.introduced&&!row.practiceComplete).sort((a,b)=>introductionRank(b)-introductionRank(a)||Number(a.starterComplete)-Number(b.starterComplete));
 const selected=showAll?paths:(recommended.length?recommended:paths.filter(row=>row.introduced)).slice(0,3);
 const rows=dedicated?paths.filter(row=>group==='all'||row.lesson.group===group).sort((a,b)=>Number(b.introduced&&!b.practiceComplete)-Number(a.introduced&&!a.practiceComplete)||Number(a.practiceComplete)-Number(b.practiceComplete)):selected.length?selected:paths.slice(0,3);
 const openSkill=(row:JournalSkillLessonProgress)=>{
  const name=row.lesson.skillId.charAt(0).toUpperCase()+row.lesson.skillId.slice(1);
  onNavigate({tab:'Skills',skillId:row.lesson.skillId,label:'Open '+name,hint:row.lesson.introduction,mode:row.lesson.skillId==='faith'?'faith':row.lesson.group==='gather'?'gathering':'crafting'});
 };
 return <View style={styles.card}>
  <SectionHeadingV2 domain="quests" summary={countText(language,summary.practiced+'/'+summary.total,p('Practiced').toLocaleLowerCase(language))}>{p('Learn the skills of Asterfall')}</SectionHeadingV2>
  <Text style={styles.description}>{p('Practice skills as you play. No extra claims.')}</Text>
  <ProgressLineV2 label={p('Practiced')} current={summary.practiced} max={summary.total} domain="quests" complete={summary.total>0&&summary.practiced===summary.total}/>
  {dedicated?<View style={styles.filters}>{(['all','gather','create','specialize'] as const).map(id=><FilterChipV2 key={id} label={p(id==='all'?'All':groupLabel[id])} domain={id==='all'?'quests':groupDomain[id]} selected={group===id} onPress={()=>{setGroup(id);setExpanded(null)}}/>)}</View>:null}
  <View style={styles.overview}>
   <Text style={styles.overviewText}>{countText(language,summary.started,p('started'))} · {countText(language,summary.introduced,p('introduced'))}</Text>
   {!dedicated?<Pressable accessibilityRole="button" accessibilityLabel={showAll?p('Show recommended paths'):p('Browse all skill paths')} accessibilityState={{expanded:showAll}} onPress={()=>setShowAll(value=>!value)} style={({pressed})=>[styles.toggle,pressed&&styles.pressed]}>
    <Text style={styles.toggleText}>{showAll?p('Show recommended'):p('Browse all skills')+' · '+paths.length} {showAll?'−':'+'}</Text>
   </Pressable>:null}
  </View>
  {rows.map(row=>{
   const lesson=row.lesson,open=expanded===lesson.skillId,accent=gameplayAccentV2(C,groupDomain[lesson.group]);
   const art=lessonArt[lesson.skillId]??{first:skill(lesson.skillId),practice:skill(lesson.skillId),links:[skill(lesson.skillId)]};
   const companionId=state.account.starterCombatCompanionId??undefined;
   const stateLabel=row.status==='complete'?p('Practiced'):row.status==='practice'?p('Keep training'):row.status==='begin'?p('Ready to try'):p('Coming later');
   return <View key={lesson.skillId} style={[styles.lesson,{borderLeftColor:accent,borderLeftWidth:3},row.status==='preview'&&styles.preview]}>
    <Pressable accessibilityRole="button" accessibilityLabel={p(lesson.title)+', '+stateLabel+', '+p('level')+' '+row.level} accessibilityState={{expanded:open}} onPress={()=>setExpanded(current=>current===lesson.skillId?null:lesson.skillId)} style={({pressed})=>[styles.lessonButton,pressed&&styles.pressed]}>
     <View style={styles.art}><ActivityArtwork id={lesson.skillId} size={32}/></View>
     <View style={styles.fill}>
      <Text style={[styles.group,{color:accent}]}>{p(groupLabel[lesson.group])}</Text>
      <Text style={styles.lessonTitle} numberOfLines={2}>{p(lesson.title)}</Text>
      <Text style={styles.lessonMeta}>{p('Level')} {row.level} · {stateLabel} · {Math.min(5,row.level)}/5</Text>
      <ProgressLineV2 label={p(lesson.title)} current={Math.max(0,row.level-1)} max={4} domain={groupDomain[lesson.group]} complete={row.practiceComplete}/>
     </View>
     <Text style={styles.chevron}>{open?'−':'+'}</Text>
    </Pressable>
    {open?<View style={styles.details}>
     {row.status==='preview'?<Text style={styles.lockHint}>{p(lesson.unlockHint??'Continue the story to introduce this skill.')}{' '}{p('')}</Text>:null}
     {([{art:art.first,done:row.starterComplete,title:'1 · First steps — level 2',copy:lesson.introduction},{art:art.practice,done:row.practiceComplete,title:'2 · Practice — level 5',copy:lesson.practice}]).map(step=><View key={step.title} style={styles.step}>
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.stepArt}><LessonArtwork art={step.art} companionId={companionId}/></View>
      <View style={styles.stepBody}><Text style={[styles.stepTitle,{color:step.done?C.good:C.text}]}>{step.done?'✓ ':''}{p(step.title)}</Text><Text style={styles.stepCopy}>{p(step.copy)}</Text></View>
     </View>)}
     <View style={styles.connectionBox}>
      <View style={styles.connectionHeading}><Text style={[styles.connection,styles.fill]}>{p('How it connects')}</Text>
      <View style={styles.connectionArt} accessible={false} importantForAccessibility="no-hide-descendants">{art.links.map((link,index)=><View key={index} style={styles.linkArt}><LessonArtwork art={link} companionId={companionId} size={24}/></View>)}</View></View>
      <Text style={styles.stepCopy}>{p(lesson.connection)}</Text>
     </View>
     {row.introduced?<GameButton compact title={p('Open')+' '+p(lesson.skillId.charAt(0).toUpperCase()+lesson.skillId.slice(1))} tone="secondary" onPress={()=>openSkill(row)}/>:null}
    </View>:null}
   </View>;
  })}
  <Text style={styles.footer}>{p('Completed lessons remain available.')}</Text>
 </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 filters:{flexDirection:'row',flexWrap:'wrap',gap:4},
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
 details:{padding:9,gap:7,borderTopWidth:1,borderTopColor:C.line},
 lockHint:{fontSize:12,lineHeight:17,color:C.muted},
 step:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:4},
 stepArt:{width:34,alignItems:'center',justifyContent:'center'},
 stepBody:{flex:1,minWidth:0,gap:2},
 connectionBox:{gap:4,paddingTop:6,borderTopWidth:1,borderTopColor:C.line},
 connectionHeading:{flexDirection:'row',alignItems:'center',gap:6},
 connectionArt:{flexDirection:'row',alignItems:'center',gap:6},
 linkArt:{width:30,height:30,alignItems:'center',justifyContent:'center'},
 stepTitle:{fontSize:12,fontWeight:'800',color:C.text},
 stepCopy:{fontSize:12,lineHeight:17,color:C.muted},
 connection:{fontSize:12,lineHeight:17,fontWeight:'700',color:gameplayAccentV2(C,'quests')},
 footer:{fontSize:11,lineHeight:16,color:C.muted},
 pressed:{opacity:.75}
});}
