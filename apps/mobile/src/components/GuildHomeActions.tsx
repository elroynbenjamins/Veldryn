import {useMemo,type ReactNode} from 'react';
import {Image,Pressable,StyleSheet,Text,View,useWindowDimensions,type ImageSourcePropType} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import type {ThemeColors} from '../theme/theme';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useSocialText} from '../i18n/social';
import {guildGuideLibraryText} from '../i18n/guild-guide-library';
import {guildNavigationText} from '../i18n/guild-navigation-ui';
import {appText} from '../i18n/app-shell';
import {contentText} from '../i18n/content-text';
import {LineworkIcon} from './LineworkIcon';
import {guildFacilityArtwork,guildProjectArtwork,guildSkillArtwork} from '../theme/guild-remaster-art';
import {guildPvePresentation,guildPveView} from '../core/guild-pve-encounters';
import {guildWeekResetLabel,useGuildWeek,type GuildWeekSnapshot} from './GuildWeekBoard';

type PlayActions={onProjects:()=>void;onQuests:()=>void;onMuster:()=>void;onPve:()=>void};
type ActivityCardProps={title:string;detail?:string;action?:string;image?:ImageSourcePropType;onPress:()=>void;priority?:boolean};

/** Every destination remains actionable if its metrics are unavailable. The
 * optional detail never fabricates counters when a Guild Week source fails. */
function ActivityCard({title,detail,action,image,onPress,priority=false}:ActivityCardProps){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),{fontScale}=useWindowDimensions();
 return <Pressable accessibilityRole="button" accessibilityLabel={[title,detail,action].filter(Boolean).join(' · ')} onPress={onPress}
  style={({pressed})=>[s.actionCard,priority&&s.actionPriority,pressed&&s.pressed]}>
  <View style={[s.actionMain,fontScale>=1.3&&s.actionMainLarge]}>{image?<Image accessible={false} source={image} resizeMode="contain" style={s.art}/>:null}
   <View style={s.flex}><Text style={s.actionTitle}>{title}</Text>{detail?<Text style={s.actionDetail}>{detail}</Text>:null}</View>
  </View>
  {action&&fontScale<1.3?<View style={s.actionPill}><Text style={s.actionLabel}>{action}</Text></View>:<Text accessible={false} style={s.chevron}>›</Text>}
 </Pressable>;
}

function WeeklyPlayCards({week,onProjects,onMuster,onPve}:PlayActions&{week:GuildWeekSnapshot}){
 const st=useSocialText(),language=useGameLanguage();
 const {boss,project,muster}=week,view=boss?guildPveView(boss):null;
 const bossDetail=boss&&view?[contentText(language,guildPvePresentation(boss).bossName),view.attemptCap>0?st('Attempts remaining: {count}',{count:view.attemptsRemaining}):undefined,st('{percent}% HP left',{percent:Math.max(0,Math.round(100-view.percent))})].filter(Boolean).join(' · '):undefined;
 const pct=project&&project.targetPoints>0?Math.max(0,Math.min(100,Math.round(project.completionPoints/project.targetPoints*100))):null;
 const projectDetail=project?[contentText(language,project.name),pct===null?undefined:`${pct}%`].filter(Boolean).join(' · '):undefined;
 const musterDetail=muster?st('{points} Muster points today',{points:muster.dailyPoints})+' · '+st('{marks} of {target} Rally Marks',{marks:muster.rallyMarks,target:muster.rallyTarget}):undefined;
 return <>
  <ActivityCard title={st('Guild Boss')} detail={bossDetail} image={guildFacilityArtwork('raid_memorial')} priority={view?.canContribute===true} action={view?.canContribute?st('Fight'):st('View')} onPress={onPve}/>
  <ActivityCard title={st('Guild Project')} detail={projectDetail} image={guildProjectArtwork(project?.templateId??'guild_weekly_makers_drive')??guildProjectArtwork('guild_weekly_makers_drive')} action={st('View')} onPress={onProjects}/>
  <ActivityCard title={st('Muster & Rally')} detail={musterDetail} image={guildSkillArtwork('professions_mastery')} action={st('View')} onPress={onMuster}/>
 </>;
}

/** Live activities landing; detailed views remain the original Projects,
 * Quests, Muster, Raid Gate and seasonal event panels. */
export function GuildActivityDirectory({characterId,onProjects,onQuests,onMuster,onPve,onEvents,seasonalLabel}:{characterId?:string;onEvents:()=>void;seasonalLabel?:string}&PlayActions){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),st=useSocialText(),language=useGameLanguage();
 const week=useGuildWeek(characterId),reset=guildWeekResetLabel(week.muster);
 const quests=week.quests,done=quests?.filter(row=>row.target>0&&row.progress>=row.target).length;
 return <View style={s.stack}>
  <View style={s.head}><Text accessibilityRole="header" style={s.title}>{guildNavigationText(language,'Guild Activities')}</Text>{reset?<Text style={s.reset}>{st('Resets in {time}',{time:reset})}</Text>:null}</View>
  <View style={s.section}>
   <Text accessibilityRole="header" style={s.heading}>{guildNavigationText(language,'Your priorities')}</Text>
   <WeeklyPlayCards week={week} onProjects={onProjects} onQuests={onQuests} onMuster={onMuster} onPve={onPve}/>
  </View>
  <View style={s.section}>
   <Text accessibilityRole="header" style={s.heading}>{guildNavigationText(language,'Weekly and seasonal')}</Text>
   <ActivityCard title={st('Guild Quests')} detail={quests&&done!==undefined?st('{done} of {total} complete',{done,total:quests.length}):undefined} image={guildSkillArtwork('fellowship_quests')} onPress={onQuests}/>
   <ActivityCard title={guildNavigationText(language,'Guild Events')} detail={seasonalLabel} image={guildFacilityArtwork('banner_gallery')} onPress={onEvents}/>
   {/* Raid Gate owns contribution scores, last-attempt summaries and expired
       reward claims. Do not promise a full archive the server does not expose. */}
   <ActivityCard title={guildNavigationText(language,'Raid results')} detail={guildNavigationText(language,'Contribution scores')} image={guildFacilityArtwork('raid_memorial')} onPress={onPve}/>
  </View>
 </View>;
}

type HomeProps={
 activity:ReactNode;board?:ReactNode;summary?:ReactNode;voteReminder?:ReactNode;eventAction?:ReactNode;characterId?:string;
 onProjects:()=>void;onQuests:()=>void;onMuster?:()=>void;onShop:()=>void;onPve:()=>void;onBank?:()=>void;onProgression?:()=>void;onGuide?:()=>void;onGuideStart?:()=>void;onRankings?:()=>void;
 /** Legacy isolated review callers can still pass these; member and chat
  * navigation now lives on Members rather than an extra Hub shortcut. */
 onRoster?:()=>void;onChat?:()=>void;onManage?:()=>void;chatUnread?:number;canManage?:boolean;
};

/** Hub starts with actionable play and shared claims after the live officer
 * focus card. The identity strip is owned by GuildScreen, not duplicated here. */
export function GuildHomeActions({activity,board,summary,voteReminder,eventAction,characterId,onProjects,onQuests,onMuster,onShop,onPve,onBank,onProgression,onGuide,onGuideStart,onRankings}:HomeProps){
 const C=useGameTheme(),st=useSocialText(),language=useGameLanguage(),s=useMemo(()=>makeStyles(C),[C]);
 const accent=gameplayAccentV2(C,'social'),week=useGuildWeek(characterId),reset=guildWeekResetLabel(week.muster),openMuster=onMuster??onQuests;
 const guideLabel=guildGuideLibraryText(language,'Guild Guide');
 const more=[...(onProgression?[{title:guildNavigationText(language,'All progression'),action:onProgression,icon:'guild' as const}]:[]),...(onBank?[{title:st('Guild Bank'),action:onBank,icon:'inventory' as const}]:[]),{title:st('Token Shop'),action:onShop,icon:'store' as const},...(onGuide?[{title:guideLabel,action:onGuide,icon:'codex' as const}]:[]),...(onGuideStart?[{title:st('Guide'),action:onGuideStart,icon:'codex' as const}]:[]),...(onRankings?[{title:appText(language,'Leaderboards'),action:onRankings,icon:'collection' as const}]:[])];
 return <View style={s.stack}>
  <View style={s.section}>
   <View style={s.head}><Text accessibilityRole="header" style={s.heading}>{guildNavigationText(language,'Do now')}</Text>{reset?<Text style={s.reset}>{st('Resets in {time}',{time:reset})}</Text>:null}</View>
   {eventAction}
   {summary}{voteReminder}
   <WeeklyPlayCards week={week} onProjects={onProjects} onQuests={onQuests} onMuster={openMuster} onPve={onPve}/>
  </View>
  <View style={s.section}>
   <Text accessibilityRole="header" style={s.heading}>{guildNavigationText(language,'Quick links')}</Text>
   <View style={s.links}>{more.map(item=><Pressable key={item.title} accessibilityRole="button" accessibilityLabel={item.title} onPress={item.action} style={({pressed})=>[s.link,pressed&&s.pressed]}>
    <LineworkIcon name={item.icon} size={19} tint={accent}/><Text style={s.linkTitle}>{item.title}</Text><Text accessible={false} style={s.chevron}>›</Text>
   </Pressable>)}</View>
  </View>
  <View style={s.section}>{activity}</View>
  {board?<View style={s.section}>{board}</View>:null}
 </View>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 stack:{gap:18,minWidth:0},head:{flexDirection:'row',alignItems:'baseline',flexWrap:'wrap',gap:8},
 title:{flex:1,minWidth:0,fontSize:22,fontWeight:'800',color:C.text},reset:{fontSize:12,lineHeight:17,color:C.muted},
 section:{gap:8},heading:{fontSize:13,fontWeight:'800',color:gameplayAccentV2(C,'social'),flexShrink:1},
 actionCard:{minHeight:66,borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel,padding:8,flexDirection:'row',alignItems:'center',gap:8},
 actionPriority:{borderColor:C.selectionLine},actionMain:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:10},actionMainLarge:{alignItems:'flex-start'},
 art:{width:48,height:48,flexShrink:0},flex:{flex:1,minWidth:0,gap:3},actionTitle:{fontSize:15,fontWeight:'800',color:C.text},actionDetail:{fontSize:12,color:C.muted},
 actionPill:{minWidth:58,minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:6,borderRadius:8,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel2},actionLabel:{fontSize:12,fontWeight:'800',color:C.text,textAlign:'center'},
 links:{flexDirection:'row',flexWrap:'wrap',gap:6},link:{flexGrow:1,flexBasis:'46%',minWidth:132,minHeight:50,flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:9,paddingVertical:6,borderWidth:1,borderRadius:8,borderColor:C.line,backgroundColor:C.panel},
 linkTitle:{flex:1,minWidth:0,fontSize:13,fontWeight:'700',color:C.text},chevron:{fontSize:20,color:C.selectionLine},pressed:{opacity:.72},
});}
