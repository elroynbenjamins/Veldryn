import {timeUnits} from '../i18n/duration-format';
import {contentText} from '../i18n/content-text';
import {gameErrorText} from '../i18n/game-error-text';
import {useSocialText} from '../i18n/social';
import {useGuildActivityUiText} from '../i18n/guild-activity-ui';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {guildQuestAuthoredCopy} from '../i18n/guild-quest-authored';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {AppState,Pressable,StyleSheet,Text,View} from 'react-native';
import {Panel} from './Panel';
import {QuestBoard} from './QuestBoard';
import {QuestPosting} from './QuestPosting';
import {ActivityArtwork} from './ActivityArtwork';
import {GameButton} from './GameButton';
import {LoadingState} from './LoadingState';
import {StatBar} from './StatBar';
import {loadOnlineGuildQuests,type OnlineGuildQuest} from '../online/guild-quests';
import {rarityMeta} from '../core/item-rarity';
import {GUILD_ACTIVITY_MILESTONE_DEFS} from '../core/guild-activity';
import {type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';

export function GuildQuestPanel(){
 const language=useGameLanguage();
 const st=useSocialText();
 const [quests,setQuests]=useState<OnlineGuildQuest[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[loaded,setLoaded]=useState(false);
 const refresh=useCallback(async(force=false)=>{
  setLoading(true);
  try{setQuests(await loadOnlineGuildQuests(force));setError('');}
  catch(e){setError(gameErrorText(language,e,'Could not load Guild Quests.'));}
  finally{setLoaded(true);setLoading(false);}
 },[]);
 useEffect(()=>{
  if(AppState.currentState!=='background')void refresh();
  const listener=AppState.addEventListener('change',next=>{if(next==='active')void refresh()});
  const timer=setInterval(()=>{if(AppState.currentState==='active')void refresh()},60_000);
  return()=>{listener.remove();clearInterval(timer);};
 },[refresh]);
 const C=useGameTheme();
 if(loading&&!loaded)return <LoadingState compact label={st('Loading this week’s objectives…')}/>;
 if(error&&!loaded)return <Panel><Text style={{color:C.bad}}>{error}</Text><GameButton title={st('TRY AGAIN')} tone="secondary" loading={loading} disabled={loading} onPress={()=>void refresh(true)}/></Panel>;
 return <View style={{gap:8}}><GuildQuestBoard quests={quests}/>{error?<Text accessibilityRole="alert" style={{color:C.bad}}>{error}</Text>:null}<GameButton compact title={loading?st('Refreshing…'):st('Refresh')} tone="secondary" loading={loading} disabled={loading} onPress={()=>void refresh(true)}/></View>;
}

/** Shared projection renderer for production and memory-only visual fixtures. */
export function GuildQuestBoard({quests}:{quests:OnlineGuildQuest[]}){
 const st=useSocialText(),{ui}=useGuildActivityUiText(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const completed=quests.filter(q=>q.completed).length,totalActivity=quests.filter(q=>q.completed).reduce((sum,q)=>sum+q.activityReward,0);
 const remaining=quests.length?Math.max(0,Math.ceil((Date.parse(quests[0].weekEndsAt)-Date.now())/86400000)):0;
 const ordered=[...quests].sort((a,b)=>Number(a.completed)-Number(b.completed)||Number(b.featured)-Number(a.featured)||a.boardSlot-b.boardSlot);
 const transition=quests.find(q=>q.newlyCompleted&&q.activityBeforePercent!=null&&q.activityAfterPercent!=null);
 return <QuestBoard style={s.board}>
  <View style={s.head}><View style={s.flex}><Text accessibilityRole="header" style={s.title}>{st('Guild Quests')}</Text><Text style={s.copy}>{ui('{completed}/{total} completed · +{activity} Activity earned',{completed,total:quests.length,activity:totalActivity})}</Text></View>{quests.length?<Text style={[s.deadline,{color:remaining<=1?C.warning:C.muted}]}>{remaining<=1?st('Ends soon'):ui('{days}d left',{days:remaining})}</Text>:null}</View>
  {transition?<ActivityTransition quest={transition}/>:null}
  {!quests.length?<Text style={s.copy}>{ui('No quests available. Check back later.')}</Text>:null}
  {ordered.map(q=><Quest key={`${q.boardSlot}:${q.questKey}`} quest={q}/>)}
 </QuestBoard>;
}
function ActivityTransition({quest:q}:{quest:OnlineGuildQuest}){
 const st=useSocialText(),{ui,milestone}=useGuildActivityUiText(),language=useGameLanguage(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]),before=q.activityBeforePercent??0,after=q.activityAfterPercent??before;
 const authored=guildQuestAuthoredCopy(language,q.questKey,q.title,q.description);
 const crossed=GUILD_ACTIVITY_MILESTONE_DEFS.filter(m=>before<m.threshold&&after>=m.threshold);
 return <View accessibilityRole="alert" style={s.transition}><Text style={s.title}>{st('Guild Activity increased')} · {before}% → {after}%</Text><Text style={s.copy}>{ui('{quest} completed · +{activity} Activity units.',{quest:authored.title,activity:q.activityReward})}{after>100?' '+ui('Reserve {reserve}/10%.',{reserve:after-100}):''}</Text>{crossed.map(m=><Text key={m.threshold} style={s.reward}>✓ {ui('{name} active · {description}',{name:milestone(m.name),description:milestone(m.description)})}</Text>)}</View>;
}
function Quest({quest:q}:{quest:OnlineGuildQuest}){
 const st=useSocialText(),{ui}=useGuildActivityUiText(),language=useGameLanguage(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]),[expanded,setExpanded]=useState(false),rarity=rarityMeta(q.rarity);
 const authored=guildQuestAuthoredCopy(language,q.questKey,q.title,q.description);
 const duration=q.estimatedMinutes>=60?`${q.estimatedMinutes/60}h`:`${q.estimatedMinutes}m`;
 const hasRecordedContribution=q.personalProgress.some(row=>row.progress>0);
 // 2.0: the featured quest is the one raised card; the rest are flat rows on the page.
 const spotlight=q.featured&&!q.completed,quest=gameplayAccentV2(C,'quests');
 const content=<>
  <View style={s.head}><View style={s.flex}><Text style={[s.category,spotlight&&{color:quest}]}>{q.featured?st('Featured')+' · ':''}{contentText(language,q.category)} · {contentText(language,rarity.label)} · ~{timeUnits(language,duration)}</Text><Text accessibilityRole="header" style={[s.questTitle,!spotlight&&s.rowTitle,q.completed&&{color:C.muted}]}>{authored.title}</Text></View>{q.completed?<Text style={[s.complete,{color:C.good}]}>✓ {st('Complete')}</Text>:<ActivityArtwork id={q.category==='Combat'?'combat':q.category==='Crafting'?'smithing':q.category==='Skilling'?'herbalism':'exploration'} size={spotlight?42:34}/>}</View>
  <StatBar rounded label={ui("Shared guild progress")} current={Math.min(q.progress,q.target)} max={q.target}/>
  <Text style={s.reward}>{ui(q.completed?'+{activity} Guild Activity secured':'+{activity} Guild Activity on completion',{activity:q.activityReward})}</Text>
  <Pressable accessibilityRole="button" aria-expanded={expanded} accessibilityState={{expanded}} accessibilityLabel={ui("Objective breakdown · {quest}",{quest:authored.title})} onPress={()=>setExpanded(value=>!value)} style={s.disclosure}>
   <Text style={s.disclosureText}>{ui(expanded?'Hide quest details':'View personal objectives')}{!expanded&&hasRecordedContribution?' · '+ui('RECORDED'):''}</Text><Text style={s.disclosureText}>{expanded?'▴':'▾'}</Text>
  </Pressable>
  {expanded?<View style={s.questDetails}>
   <Text style={s.copy}>{authored.description}</Text>
  <View style={s.personal}>
   <View style={s.head}><Text style={[s.personalLabel,s.flex]}>{st('Your contribution')}</Text>
    {!q.completed?<Text style={[s.complete,{color:hasRecordedContribution?C.good:C.muted}]}>{hasRecordedContribution?st('Recorded'):st('Not recorded yet')}</Text>:null}
   </View>
   {q.personalProgress.length?q.personalProgress.map(o=><Text key={o.key} style={s.copy}>{objectiveLabel(o.key)}: {Math.min(o.progress,o.target).toLocaleString()} / {o.target.toLocaleString()}</Text>):<Text style={s.copy}>{ui("No contribution recorded yet.")}</Text>}
   {!hasRecordedContribution&&!q.completed?<Text style={s.foot}>{ui('Only matching, verified quest objectives count. Complete the listed activity and refresh to check your progress.')}</Text>:null}
   <Text style={s.foot}>{ui(q.contributorCount===1?'{count} contributor · daily contribution capped':'{count} contributors · daily contribution capped',{count:q.contributorCount})}</Text>
  </View>

   {q.objectiveProgress.length?<View style={s.objectiveGroup}><Text style={s.personalLabel}>{ui('Objective breakdown')}</Text>{q.objectiveProgress.map(o=><Text key={o.key} style={s.copy}>{objectiveLabel(o.key)}: {Math.min(o.progress,o.target).toLocaleString()} / {o.target.toLocaleString()}</Text>)}</View>:null}
  </View>:null}
 </>;
 return spotlight?<QuestPosting style={[s.featured,{borderColor:quest}]}>{content}</QuestPosting>:<View style={s.row}>{content}</View>;
}
function objectiveLabel(key:string){return key.replace(/_/g,' ').replace(/\b\w/g,m=>m.toUpperCase());}
function styles(C:ThemeColors){return StyleSheet.create({board:{borderWidth:0,padding:0,paddingTop:0,backgroundColor:'transparent',gap:10},head:{flexDirection:'row',alignItems:'center',gap:10},flex:{flex:1,minWidth:0,gap:4},title:{fontSize:18,lineHeight:24,color:C.text,fontWeight:'700'},questTitle:{fontSize:17,lineHeight:23,color:C.text,fontWeight:'700'},copy:{fontSize:13,lineHeight:19,color:C.muted},foot:{fontSize:12,lineHeight:18,color:C.muted},category:{fontSize:12,lineHeight:16,color:C.muted,fontWeight:'600'},featured:{borderWidth:1,backgroundColor:C.panelRaised,gap:8},row:{gap:8,paddingVertical:12,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},rowTitle:{fontSize:15,lineHeight:20},complete:{fontSize:12,lineHeight:17,fontWeight:'800'},deadline:{fontSize:12,lineHeight:17,fontWeight:'700'},questDetails:{gap:8},objectiveGroup:{gap:5},personal:{gap:3,paddingTop:8,borderTopWidth:1,borderTopColor:C.line},personalLabel:{fontSize:13,lineHeight:18,color:C.text,fontWeight:'700'},reward:{fontSize:13,lineHeight:19,color:C.good,fontWeight:'600'},done:{borderColor:C.good},transition:{gap:8,padding:12,borderWidth:1,borderColor:C.info,borderRadius:10,backgroundColor:C.infoSurface},disclosure:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderTopWidth:1,borderTopColor:C.line,gap:10},disclosureText:{fontSize:12,lineHeight:17,color:C.info}});}
