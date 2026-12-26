import {profileTitleText} from '../i18n/profile-title-text';
import {contentText} from '../i18n/content-text';
import {useMemo} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {GuildTaggedPlayerName} from './GuildTaggedPlayerName';
import {IdentityArtwork} from './SocialIdentity';
import {CLASSES} from '../content/classes';
import {CLASS_ICON_ACCENT} from '../content/class-icon-colors';
import {classIconArtwork} from '../theme/character-assets';
import {resolveIdentityClass,compactCharacterSummary,socialGuildRolePresentation,type SocialGuildRole} from '../core/social-identity';
import {equipmentTheme,radii,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {labelCaseV2} from '../ui/label-case';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';

export type CompactIdentityStatusTone='accent'|'good'|'warning'|'info'|'muted';

export function CompactPlayerIdentity({
 name,badges,accountId,guildTag,guildTagColorId,className,characterName,level,profileTitle,role,status,statusTone='accent',hint,avatarSize=42,guild=false,partyRole,classEmblem=false,
}:{
 name:string;badges?:import('../core/player-badges').PlayerBadgeIdentity;accountId?:string;guildTag?:string|null;guildTagColorId?:string|null;className?:string|null;characterName?:string|null;level?:number|null;
 profileTitle?:string|null;role?:SocialGuildRole;status?:string;statusTone?:CompactIdentityStatusTone;hint?:string;avatarSize?:number;guild?:boolean;partyRole?:string;classEmblem?:boolean;
}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),language=useGameLanguage();
 // 2.0 sentence case: callers still pass legacy all-caps catalog labels; mixed-case text is left as authored.
 const sentence=(text:string)=>text===text.toLocaleUpperCase(language)?labelCaseV2(text,language):text;
 const rolePresentation=role?socialGuildRolePresentation(role):undefined;
 const roleStyle=rolePresentation?.tone==='gold'?s.roleGold:rolePresentation?.tone==='info'?s.roleInfo:s.roleMuted;
 const statusColor=statusTone==='good'?C.good:statusTone==='warning'?C.warning:statusTone==='info'?gameplayAccentV2(C,'social'):statusTone==='muted'?C.muted:C.accent;
 const statusStyle=statusTone==='good'?s.statusGood:statusTone==='warning'?s.statusWarning:statusTone==='info'?s.statusInfo:statusTone==='muted'?s.statusMuted:s.statusAccent;
 const classId=resolveIdentityClass(className);
 return <View style={s.root}>
  <IdentityArtwork name={name} accountId={accountId} className={className} size={avatarSize} guild={guild} portrait={classEmblem&&classId?classIconArtwork[classId]:undefined}/>
  <View style={s.copy}>
   <View style={s.nameRow}><View style={s.nameWrap}><GuildTaggedPlayerName name={name} badges={guild?undefined:badges} accountId={guild?undefined:accountId} guildTag={guildTag} tagColorId={guildTagColorId} style={s.name}/></View>{rolePresentation?<View style={[s.rolePill,roleStyle]}><Text style={[s.roleText,rolePresentation.tone==='gold'&&s.roleTextGold,rolePresentation.tone==='info'&&s.roleTextInfo]}>{contentText(language,rolePresentation.label).toUpperCase()}</Text></View>:null}</View>
   {classEmblem&&className?<Text style={[s.character,{color:classId?CLASS_ICON_ACCENT[classId]:C.muted}]}>{characterName&&characterName!==name?characterName+' · ':''}{contentText(language,CLASSES.find(item=>item.id===classId)?.name??className)}{partyRole?' · '+partyRole:''}</Text>:(characterName||className||level)?<Text numberOfLines={1} style={s.character}>{compactCharacterSummary(characterName??name,className,level,(source,params)=>contentText(language,source,params))}</Text>:null}
   {profileTitle?<Text numberOfLines={1} style={s.title}>“{profileTitleText(language,profileTitle)}”</Text>:null}
   {(status||hint)?<View style={s.metaRow}>{status?<View style={s.statusRow}><View accessible={false} style={[s.statusDot,{backgroundColor:statusColor}]}/><Text numberOfLines={1} style={[s.status,statusStyle]}>{sentence(status)}</Text></View>:null}{hint?<Text numberOfLines={1} style={s.hint}>{sentence(hint)}</Text>:null}</View>:null}
  </View>
 </View>;
}

function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({
 root:{flexDirection:'row',alignItems:'center',gap:8,minWidth:0},
 copy:{flex:1,minWidth:0},
 nameRow:{flexDirection:'row',alignItems:'center',gap:5,minWidth:0},
 nameWrap:{flex:1,minWidth:0},name:{...typography.bodyStrong,color:C.text},
 character:{fontSize:11,lineHeight:13,color:C.muted,marginTop:1,textTransform:'capitalize'},
 title:{fontSize:11,lineHeight:12,color:equipmentColors.goldSoft,fontStyle:'italic',marginTop:1},
 metaRow:{flexDirection:'row',alignItems:'center',gap:6,marginTop:2,minWidth:0},
 statusRow:{flexDirection:'row',alignItems:'center',gap:5,flexShrink:1,minWidth:0},statusDot:{width:6,height:6,borderRadius:3},
 status:{...typography.caption,fontWeight:'700',flexShrink:1},
 statusAccent:{color:C.accent},statusGood:{color:C.good},statusWarning:{color:C.warning},statusInfo:{color:gameplayAccentV2(C,'social')},statusMuted:{color:C.muted},
 hint:{...typography.caption,color:gameplayAccentV2(C,'social'),fontWeight:'700'},
 rolePill:{maxWidth:96,paddingHorizontal:5,paddingVertical:2,borderWidth:1,borderRadius:99,backgroundColor:C.panel},
 roleGold:{borderColor:C.lineStrong,backgroundColor:C.warningSurface},
 roleInfo:{borderColor:gameplayAccentV2(C,'social'),backgroundColor:C.panelRaised},
 roleMuted:{borderColor:C.line,backgroundColor:C.panel2},
 roleText:{fontSize:11,color:C.muted,fontWeight:'900'},
 roleTextGold:{color:equipmentColors.goldSoft},roleTextInfo:{color:gameplayAccentV2(C,'social')},
});}
