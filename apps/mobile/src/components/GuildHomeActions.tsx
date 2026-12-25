import {useMemo,type ReactNode} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import type {ThemeColors} from '../theme/theme';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useSocialText} from '../i18n/social';
import {guildGuideLibraryText} from '../i18n/guild-guide-library';
import {appText} from '../i18n/app-shell';
import {ThemedIcon} from './ThemedNavigationIcon';
import {LineworkIcon} from './LineworkIcon';
import {GuildWeekGoals,GuildWeekTodos,guildWeekResetLabel,useGuildWeek} from './GuildWeekBoard';

/**
 * Guild Home as "This week": what you can do now first, then the guild's shared
 * goals, activity, the notice board and the rest of the guild as plain rows.
 */
export function GuildHomeActions({activity,board,summary,voteReminder,chatUnread=0,canManage=false,characterId,onProjects,onQuests,onMuster,onShop,onPve,onRoster,onChat,onManage,onGuide,onRankings}:{
 activity:ReactNode;board?:ReactNode;summary?:ReactNode;voteReminder?:ReactNode;chatUnread?:number;canManage?:boolean;characterId?:string;
 onProjects:()=>void;onQuests:()=>void;onMuster?:()=>void;onShop:()=>void;onPve:()=>void;onRoster:()=>void;onChat:()=>void;onManage:()=>void;onGuide?:()=>void;onRankings?:()=>void;
}){
 const C=useGameTheme(),st=useSocialText(),language=useGameLanguage(),s=useMemo(()=>makeStyles(C),[C]);
 const social=gameplayAccentV2(C,'social'),quest=gameplayAccentV2(C,'quests');
 const week=useGuildWeek(characterId),reset=guildWeekResetLabel(week.muster),openMuster=onMuster??onQuests;
 const guideLabel=guildGuideLibraryText(language,'Guild Guide');
 const more=[{title:'Token Shop',action:onShop},...(onGuide?[{title:guideLabel,action:onGuide}]:[]),...(canManage?[{title:'Manage',action:onManage}]:[])];
 return <View style={s.stack}>
  <View style={s.head}>
   <Text accessibilityRole="header" style={s.title}>{st('This week')}</Text>
   {reset?<Text style={s.reset}>{st('Resets in {time}',{time:reset})}</Text>:null}
  </View>
  <View style={s.section}>
   <Text accessibilityRole="header" style={[s.heading,{color:quest}]}>{st('Your to-do')}</Text>
   <View>{summary}{voteReminder}<GuildWeekTodos week={week} onPve={onPve} onMuster={openMuster}/></View>
  </View>
  <View style={s.section}>
   <Text accessibilityRole="header" style={[s.heading,{color:social}]}>{st('Guild goals')}</Text>
   <GuildWeekGoals week={week} onProjects={onProjects} onQuests={onQuests} onMuster={openMuster} onPve={onPve}/>
  </View>
  <View style={[s.section,s.divided]}>{activity}</View>
  {board?<View style={[s.section,s.divided]}>{board}</View>:null}
  <View style={s.links}>
   <Pressable accessibilityRole="button" accessibilityLabel={chatUnread>0?st('Guild Chat')+' · '+st('{count} unread',{count:chatUnread}):st('Guild Chat')} onPress={onChat} style={({pressed})=>[s.link,pressed&&s.pressed]}>
    <ThemedIcon name="chat" size={20} tint={social}/><Text style={s.linkTitle}>{st('Chat')}</Text>
    {chatUnread>0?<Text style={[s.linkMeta,{color:C.notification}]}>{st('{count} new',{count:chatUnread>99?'99+':chatUnread})}</Text>:null}<Text style={s.chevron}>›</Text>
   </Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={st('Members')} onPress={onRoster} style={({pressed})=>[s.link,pressed&&s.pressed]}>
    <ThemedIcon name="friends" size={20} tint={social}/><Text style={s.linkTitle}>{st('Members')}</Text><Text style={s.chevron}>›</Text>
   </Pressable>
   {onRankings?<Pressable accessibilityRole="button" accessibilityLabel={appText(language,'Leaderboards')} onPress={onRankings} style={({pressed})=>[s.link,pressed&&s.pressed]}>
    <LineworkIcon name="collection" size={20} tint={social}/><Text style={s.linkTitle}>{appText(language,'Leaderboards')}</Text><Text style={s.chevron}>›</Text>
   </Pressable>:null}
   {more.map(row=>({...row,icon:row.title==='Token Shop'?'store' as const:row.title==='Manage'?'settings' as const:'codex' as const,title:st(row.title)})).map(item=><Pressable key={item.title} accessibilityRole="button" accessibilityLabel={item.title} onPress={item.action} style={({pressed})=>[s.link,pressed&&s.pressed]}>
    <LineworkIcon name={item.icon} size={20} tint={social}/><Text style={s.linkTitle}>{item.title}</Text><Text style={s.chevron}>›</Text>
   </Pressable>)}
  </View>
 </View>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 stack:{gap:18},
 head:{flexDirection:'row',alignItems:'baseline',flexWrap:'wrap',gap:8,paddingTop:2},
 title:{flex:1,fontSize:22,lineHeight:28,fontWeight:'800',color:C.text},
 reset:{fontSize:12,lineHeight:17,color:C.muted},
 section:{gap:8},divided:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,paddingTop:12},
 heading:{fontSize:16,lineHeight:21,fontWeight:'800'},
 links:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 link:{minHeight:50,flexDirection:'row',alignItems:'center',gap:12,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 linkTitle:{flex:1,fontSize:14,lineHeight:19,fontWeight:'600',color:C.text},
 linkMeta:{fontSize:12,lineHeight:17,fontWeight:'800'},
 chevron:{fontSize:20,lineHeight:22,color:C.muted},
 pressed:{opacity:.72},
});}
