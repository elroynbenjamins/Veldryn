import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {progressionT,progressionText,type ProgressionKey} from '../i18n/progression';
import {useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameState,SkillId} from '../core/types';
import type {WorkingTowardDestination} from '../core/working-toward';
import {JOURNAL_ACHIEVEMENTS_V42,JOURNAL_TITLES_V42} from '../core/adventurers-journal-v42';
import {professionMasteryHallSummary,professionMasteryMasteredRecords,skillIdentity} from '../core/profession-mastery-presentation';
import {formatGameNumber} from '../core/number-format';
import {profileMasteryPrestige} from '../core/profile-prestige';
import {Panel} from '../components/Panel';
import {DisclosureV2,ScreenTitleV2,SectionHeadingV2,StatStripV2} from '../components/GameUiV2';
import {labelCaseV2} from '../ui/label-case';
import {GameButton} from '../components/GameButton';
import {MasteryDiscoveryPanel} from '../components/MasteryDiscoveryPanel';
import {equipmentTheme,radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

const tierLabel=(value:string)=>value.charAt(0).toUpperCase()+value.slice(1);
export function MasteryHallScreen({state,onOpenSkill,onNavigate,onProfile}:{state:GameState;onOpenSkill?:(skillId:SkillId)=>void;onNavigate?:(destination:WorkingTowardDestination)=>void;onProfile?:()=>void}){
  const contextLanguage=useGameLanguage(),language=state.settings.language??contextLanguage;
  const t=(key:ProgressionKey,params?:Record<string,string|number>)=>progressionT(language,key,params);
  const p=(text:string)=>progressionText(language,text);

 const C=useGameTheme(),E=equipmentTheme(C),s=useMemo(()=>makeStyles(C),[C]),summary=professionMasteryHallSummary(state),records=professionMasteryMasteredRecords(state);
 const [showDiscovery,setShowDiscovery]=useState(false),[showAllSkills,setShowAllSkills]=useState(false),[recordLimit,setRecordLimit]=useState(5),[showHelp,setShowHelp]=useState(false);
 const ladder=JOURNAL_ACHIEVEMENTS_V42.filter(row=>row.id.startsWith('mastery_hall_')),journal=state.account.journalState,masterwork=JOURNAL_TITLES_V42.find(row=>row.id==='masterwork_savant'),titleUnlocked=!!journal?.unlockedTitles?.masterwork_savant,prestige=profileMasteryPrestige();
 const next=ladder.find(row=>summary.mastered<row.target),skills=summary.skills;
 return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <ScreenTitleV2 title={t("Mastery Hall")} domain="crafting" trailing={<View style={[s.seal,summary.mastered>0&&s.sealEarned]}><Text style={[s.sealValue,summary.mastered>0&&{color:E.goldSoft}]}>{summary.mastered}</Text><Text style={s.sealLabel}>R50</Text></View>}/>
  <StatStripV2 domain="crafting" items={[{label:labelCaseV2(t("TRAINED"),language),value:String(summary.trained)},{label:'R10+',value:String(summary.rank10)},{label:'R30+',value:String(summary.rank30)},{label:labelCaseV2(t("MASTERY POINTS"),language),value:formatGameNumber(summary.totalPoints,state.settings.numberMode,state.settings.language)}]}/>

  <DisclosureV2 title={p("Find next mastery target")} summary={t("Open a profession to continue its strongest action or choose another R50 target.")} expanded={showDiscovery} onToggle={()=>setShowDiscovery(value=>!value)}><MasteryDiscoveryPanel state={state} onNavigate={onNavigate}/></DisclosureV2>

  <Panel accentColor={titleUnlocked?E.goldSoft:gameplayAccentV2(C,'crafting')}>
   <View style={s.panelHead}><View style={s.flex}><SectionHeadingV2 domain="crafting">{next?t("Next recognition: {title}",{title:next.title}):t("Mastery Hall Grandmaster")}</SectionHeadingV2></View><Text style={[s.status,titleUnlocked&&s.statusDone]}>{titleUnlocked?labelCaseV2(t("TITLE EARNED"),language):summary.mastered+' R50'}</Text></View>
   {next?<View style={s.nextProgress}><View style={s.progressHeader}><Text style={s.meta}>{summary.mastered}/{next.target} R50</Text><Text style={s.meta}>{Math.round(Math.max(0,Math.min(100,summary.mastered/Math.max(1,next.target)*100)))}%</Text></View><View accessibilityRole="progressbar" accessibilityLabel={t("MASTERY HALL LADDER")} accessibilityValue={{min:0,max:next.target,now:Math.min(summary.mastered,next.target)}} style={s.progressTrack}><View style={[s.progressFill,{width:`${Math.max(0,Math.min(100,summary.mastered/Math.max(1,next.target)*100))}%`}]}/></View></View>:null}
   <View style={s.ladder}>{ladder.map(row=>{const complete=summary.mastered>=row.target,unlocked=journal?.unlockedAchievements?.[row.id]!==undefined;return <View key={row.id} style={[s.tier,complete&&s.tierDone]}><Text style={[s.tierRank,complete&&s.tierRankDone]}>{p(tierLabel(row.tier))}</Text><Text style={s.tierTarget}>{row.target} R50</Text><Text style={complete?s.done:s.meta}>{labelCaseV2(unlocked?t("EARNED"):complete?t("READY"):t("LOCKED"),language)}</Text></View>})}</View>
   {masterwork?<View style={[s.titleReward,titleUnlocked&&s.titleRewardDone]}><View style={s.flex}><Text style={s.rewardLabel}>{labelCaseV2(t("GRANDMASTER TITLE"),language)}</Text><Text style={s.rewardName}>{masterwork.name}</Text><Text style={s.meta}>{masterwork.description}</Text></View><Text style={[s.prestigeBadge,titleUnlocked&&{color:E.goldSoft,borderColor:E.goldSoft}]}>{titleUnlocked?labelCaseV2(t("UNLOCKED"),language):'20 R50'}</Text></View>:null}
   {onProfile?<GameButton compact title={t("Open Profile & Titles")} tone="secondary" onPress={onProfile}/>:null}
  </Panel>

  <Panel>
   <View style={s.panelHead}><View style={s.flex}><SectionHeadingV2 domain="crafting">{labelCaseV2(t("PROFESSION BREAKDOWN"),language)}</SectionHeadingV2><Text style={s.copy}>{t("Open a profession to continue its strongest action or choose another R50 target.")}</Text></View><Text style={s.sectionMeta}>{t("{count} trained",{count:skills.length})}</Text></View>
   {skills.length?<View style={s.professions}>{(showAllSkills?skills:skills.slice(0,6)).map(row=><Pressable key={row.skillId} accessibilityRole="button" onPress={()=>onOpenSkill?.(row.skillId)} style={({pressed})=>[s.profession,row.mastered>0&&s.professionMastered,pressed&&s.pressed]}><View style={s.flex}><Text style={s.professionName}>{p(skillIdentity(row.skillId).label)}</Text><Text style={s.meta}>{t("Best R{rank} · trained actions: {count}",{rank:row.bestRank,count:row.trained})}</Text></View><View style={s.professionRight}><Text style={row.mastered?s.professionCountDone:s.professionCount}>{row.mastered}</Text><Text style={s.professionCountLabel}>R50</Text></View></Pressable>)}</View>:<Text style={s.empty}>{t("No profession mastery has been recorded yet. Train gathering or crafting actions to begin filling the Hall.")}</Text>}
   {skills.length>6?<GameButton compact title={showAllSkills?p("Show fewer"):p("Show all professions")} tone="secondary" onPress={()=>setShowAllSkills(value=>!value)}/>:null}
  </Panel>

  <Panel accentColor={records.length?E.goldSoft:undefined}>
   <View style={s.panelHead}><View style={s.flex}><SectionHeadingV2 domain="crafting">{labelCaseV2(t("MASTERED RECORDS"),language)}</SectionHeadingV2><Text style={s.copy}>{t("Permanent R50 records available for profile showcase.")}</Text></View><Text style={[s.status,records.length>0&&s.statusDone]}>{records.length}</Text></View>
   {records.length?records.slice(0,recordLimit).map(row=><View key={row.actionId} style={s.record}><View style={[s.recordMark,{borderColor:E.goldSoft}]}><Text style={[s.recordMarkText,{color:E.goldSoft}]}>R50</Text></View><View style={s.flex}><Text style={s.recordName}>{row.name}</Text><Text style={s.meta}>{p(skillIdentity(row.skillId).label)} · {prestige.badge}</Text></View></View>):<Text style={s.empty}>{t("Reach Rank 50 on any profession activity or recipe to create your first permanent Mastered Record.")}</Text>}
   {records.length>5?<GameButton compact title={recordLimit>=records.length?p("Show fewer"):t("Show more records")} tone="secondary" onPress={()=>setRecordLimit(limit=>limit>=records.length?5:Math.min(records.length,limit+20))}/>:null}
   {records.length&&onProfile?<GameButton compact title={t("Choose Profile Mastery Showcase")} onPress={onProfile}/>:null}
  </Panel>

  <DisclosureV2 title={t("Prestige, not power")} expanded={showHelp} onToggle={()=>setShowHelp(value=>!value)}><Text style={s.copy}>{t("Mastery Hall achievements, the Masterwork Savant title and Profile showcase slots recognize completed mastery. They do not add another damage, yield, speed or account-wide multiplier.")}</Text><Text style={s.copy}>{t("Every profession activity and recipe has its own R50 record. The Hall combines those records across the account for achievements, titles and profile recognition only.")}</Text></DisclosureV2>
 </ScrollView>;
}
function makeStyles(C:ThemeColors){const E=equipmentTheme(C);return StyleSheet.create({
 root:{padding:spacing.md,gap:spacing.md,paddingBottom:110},flex:{flex:1,minWidth:0},copy:{...typography.body,color:C.muted,lineHeight:20},seal:{width:64,height:64,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:32,backgroundColor:C.panel2},sealEarned:{borderColor:E.goldSoft,backgroundColor:C.warningSurface},sealValue:{fontSize:22,lineHeight:24,color:C.muted,fontWeight:'900'},sealLabel:{fontSize:11,color:C.muted,fontWeight:'900'},
 panelHead:{flexDirection:'row',alignItems:'center',gap:8},sectionMeta:{fontSize:11,color:gameplayAccentV2(C,'crafting'),fontWeight:'900'},status:{fontSize:11,color:gameplayAccentV2(C,'crafting'),fontWeight:'900'},statusDone:{color:C.good},ladder:{flexDirection:'row',flexWrap:'wrap',gap:5},tier:{flexGrow:1,flexBasis:'29%',minWidth:82,padding:8,borderWidth:1,borderColor:C.line,borderRadius:7,backgroundColor:C.panel2},tierDone:{borderColor:C.good,backgroundColor:C.goodSurface},tierRank:{fontSize:11,color:C.muted,fontWeight:'900'},tierRankDone:{color:C.good},tierTarget:{fontSize:11,color:C.text,fontWeight:'900'},meta:{fontSize:11,lineHeight:15,color:C.muted,fontWeight:'700'},done:{fontSize:11,color:C.good,fontWeight:'900'},titleReward:{flexDirection:'row',alignItems:'center',gap:8,padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},titleRewardDone:{borderColor:E.goldSoft,backgroundColor:C.warningSurface},rewardLabel:{fontSize:11,color:C.muted,fontWeight:'900'},rewardName:{...typography.bodyStrong,color:C.text},prestigeBadge:{fontSize:11,color:C.muted,fontWeight:'900',paddingHorizontal:6,paddingVertical:3,borderWidth:1,borderColor:C.line,borderRadius:99},
 professions:{gap:5},profession:{minHeight:52,flexDirection:'row',alignItems:'center',gap:8,padding:7,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},professionMastered:{borderColor:C.good,backgroundColor:C.goodSurface},professionName:{...typography.bodyStrong,color:C.text},professionRight:{minWidth:38,alignItems:'center'},professionCount:{fontSize:14,color:gameplayAccentV2(C,'crafting'),fontWeight:'900'},professionCountDone:{fontSize:14,color:C.good,fontWeight:'900'},professionCountLabel:{fontSize:11,color:C.muted,fontWeight:'900'},record:{minHeight:52,flexDirection:'row',alignItems:'center',gap:8,paddingVertical:6,borderTopWidth:1,borderTopColor:C.line},recordMark:{width:40,height:32,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:16,backgroundColor:C.warningSurface},recordMarkText:{fontSize:11,fontWeight:'900'},recordName:{...typography.bodyStrong,color:C.text},empty:{...typography.body,color:C.muted,paddingVertical:8},nextProgress:{gap:5,paddingVertical:5},progressHeader:{flexDirection:'row',justifyContent:'space-between'},progressTrack:{height:6,backgroundColor:C.panel2,borderRadius:6,overflow:'hidden'},progressFill:{height:'100%',backgroundColor:E.goldSoft},pressed:{opacity:.72}
});}
