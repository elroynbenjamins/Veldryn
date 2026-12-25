import {countText} from '../i18n/context-text';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useMemo,useState} from 'react';
import {progressionT,progressionText,type ProgressionKey} from '../i18n/progression';
import {journalAchievementDisplayTitle} from '../i18n/recent-screens';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import {JOURNAL_ACHIEVEMENTS_V42,JOURNAL_TITLES_V42} from '../core/adventurers-journal-v42';
import {PERSONAL_RECORDS_V43} from '../core/personal-records-v43';
import {bestiaryProjection} from '../core/bestiary-v40';
import {monsterCodexRegions} from '../core/monster-codex';
import {journalMetrics} from '../core/long-term-progression-runtime';
import {UiIcon} from '../components/UiIcon';
import {DisclosureV2,ProgressLineV2} from '../components/GameUiV2';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {labelCaseV2} from '../ui/label-case';
import {spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {PersonalRecordsPanel} from '../components/PersonalRecordsPanel';
import {professionMasteryHallSummary} from '../core/profession-mastery-presentation';
import {MasteryHallPanel} from '../components/MasteryHallPanel';

export type JournalDestination='Collections'|'Profile'|'Bestiary';
export function AdventurersJournalScreen({state,onNavigate,embedded=false}:{state:GameState;onNavigate:(destination:JournalDestination)=>void;embedded?:boolean}){
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),{width,fontScale}=useWindowDimensions(),stackTiles=width<355||Math.max(fontScale,state.settings.textScale??1)>=1.3;
  const [showMastery,setShowMastery]=useState(false),[showRecords,setShowRecords]=useState(false),[showAchievementInfo,setShowAchievementInfo]=useState(true);
  const contextLanguage=useGameLanguage(),language=state.settings.language??contextLanguage;
  const t=(key:ProgressionKey,params?:Record<string,string|number>)=>progressionT(language,key,params);
  const p=(text:string)=>progressionText(language,text);


 const bestiary=useMemo(()=>bestiaryProjection(state),[state]);
 const releasedCodex=useMemo(()=>monsterCodexRegions(bestiary).filter(region=>region.available),[bestiary]);
 const codexDiscovered=releasedCodex.reduce((sum,region)=>sum+region.discovered,0);
 const codexTotal=releasedCodex.reduce((sum,region)=>sum+region.total,0);
 const mastery=professionMasteryHallSummary(state);
 const journal=state.account.journalState;
 const earnedAchievements=JOURNAL_ACHIEVEMENTS_V42.filter(entry=>journal?.unlockedAchievements?.[entry.id]!==undefined).length;
 const earnedTitles=JOURNAL_TITLES_V42.filter(entry=>journal?.unlockedTitles?.[entry.id]!==undefined).length;
 const earnedRecords=PERSONAL_RECORDS_V43.filter(entry=>journal?.records?.[entry.id]!==undefined).length;
 const currentLevels=state.skills.reduce((sum,skill)=>sum+skill.level,0);
 const reserveLevels=(state.otherCharacters??[]).reduce((sum,row)=>sum+row.skills.reduce((inner,skill)=>inner+skill.level,0),0);
 const categories=[...new Set(JOURNAL_ACHIEVEMENTS_V42.map(row=>row.category))];
 const metrics=useMemo(()=>journalMetrics(state),[state]);
 const nextAchievement=useMemo(()=>JOURNAL_ACHIEVEMENTS_V42.filter(row=>journal?.unlockedAchievements?.[row.id]===undefined).map(row=>({row,progress:Math.max(0,metrics[row.metricKey]??0)})).sort((a,b)=>b.progress/b.row.target-a.progress/a.row.target).sort((a,b)=>Number(a.progress>=a.row.target)-Number(b.progress>=b.row.target))[0],[journal,metrics]);
 const discoveryPercent=codexTotal?Math.round(codexDiscovered/codexTotal*100):100;
 return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <View style={s.journalHeader}>{!embedded?<Text accessibilityRole="header" style={s.heading}>{t("Adventurer's Journal")}</Text>:null}
  <View style={[s.accountTotal,stackTiles&&s.accountTotalStack]}><Text style={s.overline}>{t("Account Progress")}</Text><Text style={s.accountLevels}>{(currentLevels+reserveLevels).toLocaleString(language)}</Text></View>
  <View style={s.recordTiles}>{([{label:labelCaseV2(t("ACHIEVEMENTS"),language),value:earnedAchievements,total:JOURNAL_ACHIEVEMENTS_V42.length,domain:'magic'},{label:labelCaseV2(t("TITLES"),language),value:earnedTitles,total:JOURNAL_TITLES_V42.length,domain:'quests'},{label:labelCaseV2(t("RECORDS"),language),value:earnedRecords,total:PERSONAL_RECORDS_V43.length,domain:'social'}] as const).map(row=><View key={row.domain} style={[s.recordTile,{borderTopColor:gameplayAccentV2(C,row.domain)}]}><Text style={s.sub}>{row.label}</Text><Text style={[s.recordNumber,{color:gameplayAccentV2(C,row.domain)}]}>{row.value}/{row.total}</Text><ProgressLineV2 label={row.label} current={row.value} max={row.total} domain={row.domain} complete={row.total>0&&row.value===row.total}/></View>)}</View>
  <Text style={s.sub}>{t("Combined account skill levels across your character roster.")}</Text></View>
  <View style={s.section}>
    <View style={s.sectionTitle}><Text style={[s.title,{color:gameplayAccentV2(C,'combat')}]}>{p("Monster Codex")}</Text><Text style={s.sectionValue}>{codexDiscovered}/{codexTotal}</Text></View>
    <ProgressLineV2 label={p("Monster Codex")} current={codexDiscovered} max={codexTotal} domain="combat" complete={codexTotal>0&&codexDiscovered>=codexTotal}/>
    <Text style={s.sub}>{t("{found}/{total} creatures discovered · {percent}% current discovery completion.",{found:codexDiscovered,total:codexTotal,percent:discoveryPercent})}</Text>
    <View style={[s.destinations,stackTiles&&s.destinationsStack]}>
      <Pressable accessibilityRole="button" accessibilityLabel={p("Open Monster Codex")} onPress={()=>onNavigate('Bestiary')} style={({pressed})=>[s.destination,pressed&&s.pressed]}><UiIcon name="world" size={25}/><Text style={[s.destinationLabel,{color:gameplayAccentV2(C,'combat')}]}>{p("Open Monster Codex")}</Text><UiIcon name="next" size={16}/></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t("Open Collections")} onPress={()=>onNavigate('Collections')} style={({pressed})=>[s.destination,pressed&&s.pressed]}><UiIcon name="inventory" size={25}/><Text style={[s.destinationLabel,{color:gameplayAccentV2(C,'inventory')}]}>{t("Open Collections")}</Text><UiIcon name="next" size={16}/></Pressable>
    </View>
  </View>
  <DisclosureV2 title={t("Long-term Achievements")} summary={earnedAchievements+'/'+JOURNAL_ACHIEVEMENTS_V42.length+' · '+countText(language,categories.length,t("categories"))} expanded={showAchievementInfo} onToggle={()=>setShowAchievementInfo(value=>!value)}>
    {nextAchievement?<View style={s.nextAchievement}><Text style={s.nextTitle}>{t("Next milestone: {title}",{title:journalAchievementDisplayTitle(language,nextAchievement.row.title)})}</Text>
      <View style={s.sectionTitle}><Text style={s.sub}>{Math.floor(Math.min(nextAchievement.progress,nextAchievement.row.target)).toLocaleString(language)} / {nextAchievement.row.target.toLocaleString(language)}</Text><Text style={s.sub}>{Math.min(100,Math.floor(nextAchievement.progress/nextAchievement.row.target*100))}%</Text></View>
      <View accessibilityRole="progressbar" accessibilityLabel={journalAchievementDisplayTitle(language,nextAchievement.row.title)} accessibilityValue={{min:0,max:nextAchievement.row.target,now:Math.min(nextAchievement.progress,nextAchievement.row.target)}} style={s.track}><View style={[s.trackFill,{width:`${Math.min(100,Math.max(0,nextAchievement.progress/nextAchievement.row.target*100))}%`}]}/></View>
      <Text style={s.sub}>{t("Rewards are cosmetic titles rather than power.")}</Text>
    </View>:<Text style={s.nextTitle}>{t("All long-term achievements earned")}</Text>}
  </DisclosureV2>
  <DisclosureV2 title={t("Mastery Hall")} summary={mastery.mastered+' R50 · '+countText(language,mastery.trained,t("TRAINED").toLocaleLowerCase(language))} expanded={showMastery} onToggle={()=>setShowMastery(value=>!value)}><MasteryHallPanel state={state}/></DisclosureV2>
  <DisclosureV2 title={t("Personal Records")} summary={earnedRecords+'/'+PERSONAL_RECORDS_V43.length+' '+labelCaseV2(t("RECORDS"),language)} expanded={showRecords} onToggle={()=>setShowRecords(value=>!value)}><PersonalRecordsPanel state={state}/></DisclosureV2>
  <Pressable accessibilityRole="button" onPress={()=>onNavigate('Profile')} style={({pressed})=>[s.profileAction,pressed&&s.pressed]}>
    <UiIcon name="character" size={27}/><View style={s.flex}><Text style={s.title}>{t("Titles")}</Text><Text style={s.sub}>{earnedTitles}/{JOURNAL_TITLES_V42.length} {labelCaseV2(t("TITLES"),language)}</Text></View><Text style={s.actionText}>{t("Open Profile & Titles")} ›</Text>
  </Pressable>
 </ScrollView>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 recordTiles:{flexDirection:'row',flexWrap:'wrap',gap:6},recordTile:{flex:1,minWidth:92,borderWidth:1,borderTopWidth:2,borderColor:C.line,borderRadius:8,padding:7,gap:5,backgroundColor:C.panel2},recordNumber:{...typography.title,fontSize:17,fontVariant:['tabular-nums']},
 root:{padding:spacing.md,gap:spacing.md,paddingBottom:110},heading:{...typography.hero,color:C.text},title:{...typography.title,color:C.text},sub:{...typography.caption,color:C.muted,lineHeight:18},overline:{...typography.caption,color:C.accent,fontWeight:'900'},flex:{flex:1,minWidth:0},
 journalHeader:{padding:10,gap:6,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel},
 accountTotal:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6},accountTotalStack:{flexDirection:'column',alignItems:'flex-start'},accountLevels:{fontSize:20,fontWeight:'800',color:C.text},
 section:{padding:12,gap:10,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel},sectionTitle:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8},sectionValue:{...typography.bodyStrong,color:C.accent},track:{height:6,overflow:'hidden',borderRadius:6,backgroundColor:C.panel2},trackFill:{height:'100%',borderRadius:6,backgroundColor:C.good},
 destinations:{flexDirection:'row',gap:8},destinationsStack:{flexDirection:'column'},destination:{flex:1,minWidth:0,minHeight:44,paddingHorizontal:10,gap:7,flexDirection:'row',alignItems:'center',borderRadius:10,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},destinationLabel:{fontSize:12,color:C.text,fontWeight:'800',flex:1},
 nextAchievement:{gap:8,padding:12,borderRadius:10,backgroundColor:C.panel,borderWidth:1,borderColor:C.line},nextTitle:{...typography.bodyStrong,color:gameplayAccentV2(C,'magic')},
 profileAction:{minHeight:60,flexDirection:'row',alignItems:'center',gap:10,padding:12,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel},actionText:{fontSize:11,color:C.accent,fontWeight:'800',maxWidth:110},pressed:{opacity:.76}
});}