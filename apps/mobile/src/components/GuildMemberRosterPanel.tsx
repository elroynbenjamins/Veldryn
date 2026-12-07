import {socialLabel,useSocialText} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useGuildFlowUiText} from '../i18n/guild-flow-ui';
import React from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatGuildRole,type GuildMemberRow} from '../core/guild-projects-v18';
import {CompactPlayerIdentity} from './CompactPlayerIdentity';
import {type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';

export function GuildMemberRosterPanel({members,onOpenMember,onManageRole}:{members:GuildMemberRow[];onOpenMember?:Function;onManageRole?:Function}){
 const st=useSocialText(),ui=useGuildFlowUiText(),language=useGameLanguage();
 const C=useGameTheme(),s=React.useMemo(()=>makeStyles(C),[C]);
 return <View style={s.panel}>{members.map(m=><View key={m.accountId} style={s.row}>
  <Pressable accessibilityRole="button" disabled={!onOpenMember} onPress={()=>onOpenMember?.(m.accountId)} style={({pressed})=>[s.identity,pressed&&s.pressed]}>
   <CompactPlayerIdentity accountId={m.accountId} name={m.displayName} status={socialLabel(language,formatGuildRole(m.role))} statusTone={m.onlineState==='online'?'good':m.onlineState==='recent'?'info':'muted'} hint={onOpenMember?st("VIEW PROFILE ›"):undefined}/>
   <View style={s.metaRow}>{m.onlineState?<View style={[s.dot,{backgroundColor:m.onlineState==='online'?C.good:m.onlineState==='recent'?gameplayAccentV2(C,'social'):C.muted}]}/>:null}<Text style={s.meta}>{ui('{count} weekly contribution',{count:m.contributionThisWeek.toLocaleString(language)})}{m.onlineState?' · '+ui(m.onlineState):''}</Text></View>
  </Pressable>
  {onManageRole?<Pressable accessibilityRole="button" style={({pressed})=>[s.manage,pressed&&s.pressed]} onPress={()=>onManageRole?.(m.accountId)}><Text style={s.manageText}>{st("Manage")}</Text></Pressable>:null}
 </View>)}</View>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 panel:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 row:{minHeight:60,flexDirection:'row',alignItems:'center',gap:8,paddingVertical:6,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 identity:{flex:1,minWidth:0},pressed:{opacity:.72},
 metaRow:{flexDirection:'row',alignItems:'center',gap:6,marginTop:3,marginLeft:50},dot:{width:6,height:6,borderRadius:3},
 meta:{fontSize:12,lineHeight:16,color:C.muted,flexShrink:1},
 manage:{minHeight:44,justifyContent:'center',borderRadius:22,paddingHorizontal:14,backgroundColor:C.panel2},
 manageText:{color:C.text,fontWeight:'800',fontSize:12,lineHeight:16},
});}
