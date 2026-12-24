import {contentText} from '../i18n/content-text';
import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {AppState,Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import type {ThemeColors} from '../theme/theme';
import {useSocialText} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {loadOnlineGuildMuster,type OnlineGuildMusterState} from '../online/guild-muster';
import {loadOnlineGuildQuests,type OnlineGuildQuest} from '../online/guild-quests';
import {loadOnlineGuildProjectsV18,type OnlineGuildProjectSummary} from '../online/guild-projects-v18';
import {loadGuildPveBoard} from '../online/guild-pve-read';
import {guildPvePresentation,guildPveView,guildWeeklyBossSections,type GuildPveEncounter} from '../core/guild-pve-encounters';
import {formatTimeLeft} from '../core/shared-world-v19';

export type GuildWeekSnapshot={
 loading:boolean;
 muster:OnlineGuildMusterState|null;
 quests:OnlineGuildQuest[]|null;
 project:OnlineGuildProjectSummary|null;
 boss:GuildPveEncounter|null;
};

/** The week at a glance, read from the same cached loaders the detail tabs use.
 * Each source fails on its own: a missing source hides its tile, never invents numbers. */
export function useGuildWeek(characterId?:string):GuildWeekSnapshot{
 const [week,setWeek]=useState<GuildWeekSnapshot>({loading:true,muster:null,quests:null,project:null,boss:null});
 useEffect(()=>{
  let alive=true,generation=0;
  setWeek({loading:true,muster:null,quests:null,project:null,boss:null});
  const load=async()=>{
   const request=++generation;
   // Decode each source inside its own promise so malformed fulfilled responses
   // cannot reject the whole dashboard or leave it stuck loading.
   const [muster,quests,project,boss]=await Promise.allSettled([
    Promise.resolve().then(async()=>{const value=(await loadOnlineGuildMuster())?.state;return value&&Number.isFinite(value.qualifiedMembersToday)&&Number.isFinite(value.rallyTarget)&&Number.isFinite(value.rallyMarks)?value:null;}),
    Promise.resolve().then(async()=>{const value=await loadOnlineGuildQuests();return Array.isArray(value)?value.filter(row=>row&&Number.isFinite(row.target)&&Number.isFinite(row.progress)):null;}),
    Promise.resolve().then(async()=>{
     const value=await loadOnlineGuildProjectsV18();
     const active=Array.isArray(value?.projects)?value.projects.filter(row=>row&&row.status==='active'&&typeof row.name==='string'&&Number.isFinite(row.targetPoints)&&Number.isFinite(row.completionPoints)):[];
     return active.find(row=>row.launchWeekly)??active[0]??null;
    }),
    Promise.resolve().then(async()=>{
     const value=await loadGuildPveBoard(false,characterId);
     if(!Array.isArray(value))return null;
     const valid=value.filter(row=>row&&row.kind==='weekly'&&Array.isArray(row.claimed)&&Number.isFinite(row.damage)&&Number.isFinite(row.maxHp)&&row.maxHp>0);
     const active=guildWeeklyBossSections(valid).active[0];
     if(!active)return null;
     // Validate the same projections the tiles will render.
     guildPveView(active);guildPvePresentation(active);
     return active;
    }),
   ]);
   if(!alive||request!==generation)return;
   setWeek({
    loading:false,
    muster:muster.status==='fulfilled'?muster.value:null,
    quests:quests.status==='fulfilled'?quests.value:null,
    project:project.status==='fulfilled'?project.value:null,
    boss:boss.status==='fulfilled'?boss.value:null,
   });
  };
  void load();
  const listener=AppState.addEventListener('change',next=>{if(next==='active')void load()});
  return()=>{alive=false;listener.remove()};
 },[characterId]);
 return week;
}

export function guildWeekResetLabel(muster:OnlineGuildMusterState|null,now=Date.now()):string|null{
 const end=muster?Date.parse(muster.weekEndsAt):NaN;
 return Number.isFinite(end)?formatTimeLeft(end-now):null;
}

/** One actionable line in "Your to-do": title, one detail line and at most one button. */
export function GuildTodoRow({title,detail,action,onPress,onAction,tone='default',done=false,accessibilityLabel}:{title:string;detail?:string;action?:string;onPress?:()=>void;onAction?:()=>void;tone?:'default'|'combat'|'quest';done?:boolean;accessibilityLabel?:string}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),{fontScale}=useWindowDimensions();
 const mark=done?C.good:tone==='combat'?gameplayAccentV2(C,'combat'):tone==='quest'?gameplayAccentV2(C,'quests'):gameplayAccentV2(C,'social');
 const body=<>
  <View accessible={false} style={[s.todoMark,{borderColor:mark,backgroundColor:done?mark:'transparent'}]}>{done?<Text style={[s.todoTick,{color:C.bg}]}>✓</Text>:null}</View>
  <View style={s.flex}><Text style={[s.todoTitle,{color:done?C.muted:C.text}]}>{title}</Text>{detail?<Text style={s.todoDetail}>{detail}</Text>:null}</View>
 </>;
 const button=action&&onAction?<Pressable accessibilityRole="button" accessibilityLabel={action+' · '+title} onPress={onAction} style={({pressed})=>[s.todoButton,{borderColor:mark},pressed&&s.pressed]}><Text style={[s.todoButtonText,{color:C.text}]}>{action}</Text></Pressable>:null;
 const stack=fontScale>=1.3;
 return <View style={[s.todo,stack&&s.todoStack]}>
  {onPress?<Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel??title} onPress={onPress} style={({pressed})=>[s.todoMain,pressed&&s.pressed]}>{body}</Pressable>:<View accessible accessibilityLabel={accessibilityLabel} style={s.todoMain}>{body}</View>}
  {button}
 </View>;
}

/** A small weekly goal: kind, headline, a progress bar and one quiet meta line. */
export function GuildGoalTile({heading,title,meta,percent,accent,onPress}:{heading:string;title:string;meta:string;percent:number;accent:string;onPress:()=>void}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const pct=Math.max(0,Math.min(100,Math.round(percent)));
 return <Pressable accessibilityRole="button" accessibilityLabel={`${heading}, ${title}, ${meta}`} onPress={onPress} style={({pressed})=>[s.goal,{backgroundColor:C.panel},pressed&&s.pressed]}>
  <Text style={[s.goalKind,{color:accent}]}>{heading}</Text>
  <Text numberOfLines={2} style={s.goalTitle}>{title}</Text>
  <View accessible={false} style={[s.goalTrack,{backgroundColor:C.panel2}]}><View style={[s.goalFill,{width:`${pct}%`,backgroundColor:accent}]}/></View>
  <Text numberOfLines={1} style={s.goalMeta}>{meta} ›</Text>
 </Pressable>;
}

/** Four weekly goals from live data. Missing sources simply leave their tile out; with none left, say so instead of showing a bare heading. */
export function GuildWeekGoals({week,onProjects,onQuests,onMuster,onPve}:{week:GuildWeekSnapshot;onProjects:()=>void;onQuests:()=>void;onMuster:()=>void;onPve:()=>void}){
 const C=useGameTheme(),st=useSocialText(),language=useGameLanguage(),s=useMemo(()=>makeStyles(C),[C]);
 const quest=gameplayAccentV2(C,'quests'),social=gameplayAccentV2(C,'social'),combat=gameplayAccentV2(C,'combat');
 const tiles:ReactNode[]=[];
 const {project,quests,muster,boss}=week;
 if(project){const pct=project.targetPoints>0?project.completionPoints/project.targetPoints*100:0;tiles.push(<GuildGoalTile key="project" heading={st('Guild Project')} title={contentText(language,project.name)} meta={`${Math.min(100,Math.round(pct))}%`} percent={pct} accent={quest} onPress={onProjects}/>)}
 if(quests&&quests.length){const done=quests.filter(row=>row.target>0&&row.progress>=row.target).length,sum=quests.reduce((total,row)=>total+Math.min(1,row.target>0?row.progress/row.target:0),0);tiles.push(<GuildGoalTile key="quests" heading={st('Guild Quests')} title={st('{done} of {total} complete',{done,total:quests.length})} meta={st('Your contribution')} percent={sum/quests.length*100} accent={quest} onPress={onQuests}/>)}
 if(muster&&muster.rallyTarget>0)tiles.push(<GuildGoalTile key="rally" heading={st('Weekly Rally')} title={st('{marks} of {target} Rally Marks',{marks:muster.rallyMarks,target:muster.rallyTarget})} meta={st('{count} members today',{count:muster.qualifiedMembersToday.toLocaleString(language)})} percent={muster.rallyMarks/muster.rallyTarget*100} accent={social} onPress={onMuster}/>);
 if(boss){const view=guildPveView(boss);tiles.push(<GuildGoalTile key="boss" heading={st('Guild Boss')} title={contentText(language,guildPvePresentation(boss).bossName)} meta={st('{percent}% HP left',{percent:Math.max(0,Math.round(100-view.percent))})} percent={100-view.percent} accent={combat} onPress={onPve}/>)}
 if(!tiles.length)return week.loading?<Text style={s.quiet}>{st('Loading this week…')}</Text>:<Text style={s.quiet}>{st('Unavailable')}</Text>;
 return <View style={s.goalGrid}>{tiles}</View>;
}

/** Raid and Muster to-dos derived from live data; nothing renders when nothing is due. */
export function GuildWeekTodos({week,onPve,onMuster}:{week:GuildWeekSnapshot;onPve:()=>void;onMuster:()=>void}){
 const st=useSocialText(),language=useGameLanguage();
 const rows:ReactNode[]=[];
 if(week.boss){const view=guildPveView(week.boss),name=guildPvePresentation(week.boss).bossName;
  if(view.canContribute)rows.push(<GuildTodoRow key="raid" tone="combat" title={st('Fight {name}',{name:contentText(language,name)})} detail={view.attemptCap>0?st('{count} attempts left today',{count:view.attemptsRemaining}):st('Guild progress: {percent}%',{percent:Math.round(view.percent)})} action={st('Fight')} onAction={onPve} onPress={onPve}/>);
 }
 const muster=week.muster;
 if(muster)rows.push(muster.rallyMarkEarned
  ?<GuildTodoRow key="muster" done title={st('Rally Mark earned today')} detail={st('{points} Muster points today',{points:muster.dailyPoints})} onPress={onMuster}/>
  :<GuildTodoRow key="muster" title={st('Earn a Rally Mark today')} detail={st('{points} of {threshold} Muster points · combat, gathering and crafting all count',{points:muster.dailyPoints,threshold:muster.rallyMarkThreshold})} onPress={onMuster}/>);
 return rows.length?<>{rows}</>:null;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 flex:{flex:1,minWidth:0},pressed:{opacity:.72},
 todo:{flexDirection:'row',alignItems:'center',gap:10,minHeight:58,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 todoStack:{flexDirection:'column',alignItems:'stretch',paddingBottom:8},
 todoMain:{flex:1,minWidth:0,minHeight:56,flexDirection:'row',alignItems:'center',gap:11},
 todoMark:{width:22,height:22,borderRadius:11,borderWidth:2,alignItems:'center',justifyContent:'center'},
 todoTick:{fontSize:13,lineHeight:16,fontWeight:'900'},
 todoTitle:{fontSize:14,lineHeight:19,fontWeight:'700'},
 todoDetail:{fontSize:12,lineHeight:17,color:C.muted,marginTop:1},
 todoButton:{minHeight:44,minWidth:64,paddingHorizontal:14,borderRadius:10,borderWidth:1,alignItems:'center',justifyContent:'center',backgroundColor:C.panel2},
 todoButtonText:{fontSize:13,lineHeight:18,fontWeight:'800'},
 goalGrid:{flexDirection:'row',flexWrap:'wrap',gap:8},
 goal:{flexGrow:1,flexBasis:'45%',minWidth:140,minHeight:104,gap:6,padding:12,borderRadius:14},
 goalKind:{fontSize:12,lineHeight:16,fontWeight:'700'},
 goalTitle:{flex:1,fontSize:14,lineHeight:19,fontWeight:'800',color:C.text},
 goalTrack:{height:6,borderRadius:3,overflow:'hidden'},goalFill:{height:'100%',borderRadius:3},
 goalMeta:{fontSize:12,lineHeight:16,color:C.muted},
 quiet:{fontSize:12,lineHeight:17,color:C.muted},
});}
