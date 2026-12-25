import {useEffect,useMemo,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,View} from 'react-native';
import type {GuildManagementRole} from '../core/social-management';
import {guildLevelProgress} from '../core/guild-contributions';
import {loadOwnGuildIdentity} from '../online/social';
import {runWhileForeground} from '../online/foreground-tasks';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useSocialText} from '../i18n/social';
import {guildIdentityText} from '../i18n/guild-identity-de';
import {guildRedesignText} from '../i18n/guild-redesign';
import {levelLabel} from '../i18n/unit-labels';
import {GuildCrest} from './SocialIdentity';
import {GuildTaggedPlayerName} from './GuildTaggedPlayerName';
import {useGameTheme} from '../theme/ThemeContext';
import {readableAccent,type ThemeColors} from '../theme/theme';
import {GUILD_NAME_COLORS,normalizeGuildNameColorId} from '../core/guild-customization';

interface Props{
 guildId:string;scope:string;role?:GuildManagementRole|null;onRoster?:()=>void;
}
/** Joined members only. This shared header retains the authoritative identity
 * and level between the four primary sections; no Chat shortcut. */
export function GuildIdentityHeader({guildId,scope,onRoster}:Props){
 const language=useGameLanguage(),st=useSocialText(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const ui=(value:Parameters<typeof guildRedesignText>[1])=>guildRedesignText(language,value);
 const [snapshot,setSnapshot]=useState<{scope:string;value:NonNullable<Awaited<ReturnType<typeof loadOwnGuildIdentity>>>}|null>(null);
 const [failure,setFailure]=useState<string|null>(null),[retry,setRetry]=useState(0);
 useEffect(()=>{
  let flight=false;
  setFailure(null);
  return runWhileForeground(current=>{
   if(flight)return;flight=true;
   void loadOwnGuildIdentity(guildId).then(value=>{
    if(!current())return;
    if(value){setSnapshot({scope,value});setFailure(null);}
    else{setSnapshot(null);setFailure(scope);}
   }).catch(()=>{if(current())setFailure(scope);}).finally(()=>{flight=false});
  },30000);
 },[guildId,scope,retry]);
 const value=snapshot?.scope===scope&&snapshot.value.guild.id===guildId?snapshot.value:null;
 if(!value)return <View style={s.card}>
  <View style={s.identity}><Text style={[s.flex,s.name]}>{guildIdentityText(language,failure===scope?'Guild details unavailable':'Loading your Guild…')}</Text>
   {failure===scope?<Pressable accessibilityRole="button" onPress={()=>setRetry(value=>value+1)} style={s.retry}><Text style={s.retryText}>{guildIdentityText(language,'Retry Guild details')}</Text></Pressable>:<ActivityIndicator color={C.accent}/>}
  </View>
 </View>;
 const {guild,members,xp}=value;
 const progress=guildLevelProgress(guild.level,failure===scope?null:xp);
 const formatted=progress?(progress.atCap?ui('Maximum Guild Level'):progress.current.toLocaleString(language)+' / '+progress.total.toLocaleString(language)+' XP'):ui('XP unavailable');
 const nameColor=GUILD_NAME_COLORS.find(row=>row.id===normalizeGuildNameColorId(guild.name_color_id))??GUILD_NAME_COLORS[0];
 const identity=<>
  <GuildCrest size={44} bannerId={guild.banner_id} frameId={guild.profile_frame_id}/>
  <View style={s.flex}>
   <GuildTaggedPlayerName plainTag name={guild.name} guildTag={guild.tag} tagColorId={guild.tag_color_id} numberOfLines={2} style={[s.name,{color:readableAccent(C,nameColor.color)}]}/>
   <Text style={s.meta}>{members===null?'—':members.toLocaleString(language)+' / '+guild.member_cap.toLocaleString(language)} {st('MEMBERS')} · {st('Guild Level {level}',{level:guild.level})}</Text>
   {!!guild.motto&&<Text numberOfLines={1} style={s.meta}>{guild.motto}</Text>}
  </View>
 </>;
 return <View style={s.card}>
  {onRoster?<Pressable accessibilityRole="button" accessibilityLabel={st('Members')} onPress={onRoster} style={({pressed})=>[s.identity,pressed&&s.pressed]}>{identity}</Pressable>:<View style={s.identity}>{identity}</View>}
  <View style={s.xpLine}><Text style={s.level}>{progress?.atCap?levelLabel(language,guild.level):guild.level<10?levelLabel(language,guild.level)+' → '+levelLabel(language,guild.level+1):levelLabel(language,guild.level)}</Text><Text style={s.meta}>{formatted}</Text></View>
  {progress?<View accessibilityRole="progressbar" accessibilityLabel={ui('Guild experience')} accessibilityValue={{min:0,max:progress.total,now:progress.current,text:formatted}} style={s.track}>
   <View style={[s.fill,{width:`${progress.ratio*100}%`}]}/>
  </View>:<View style={s.track}/>}
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 card:{marginHorizontal:12,marginTop:8,marginBottom:8,padding:10,borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel,gap:5},
 identity:{flexDirection:'row',alignItems:'center',gap:9,minHeight:44},flex:{flex:1,minWidth:0},
 name:{fontSize:18,lineHeight:24,fontWeight:'800',color:C.text},meta:{fontSize:11,lineHeight:16,color:C.muted,flexShrink:1},
 level:{fontSize:11,lineHeight:16,fontWeight:'800',color:C.accent},xpLine:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:5},
 track:{height:7,borderRadius:4,overflow:'hidden',backgroundColor:C.lineStrong},fill:{height:7,borderRadius:4,backgroundColor:C.accent},
 pressed:{opacity:.75},retry:{minHeight:44,justifyContent:'center',paddingHorizontal:6},retryText:{fontSize:11,lineHeight:16,color:C.accent,fontWeight:'700'},
});}
