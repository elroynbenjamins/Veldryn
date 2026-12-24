import {useMemo} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {IdentityArtwork} from './SocialIdentity';
import {GuildTaggedPlayerName} from './GuildTaggedPlayerName';
import {ChatTranslateAction,ChatTranslationMessage,useManualChatTranslation} from './ChatTranslatableBody';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import type {PlayerNameStylePreference} from '../core/player-name-style';
import type {PlayerBadgeIdentity} from '../core/player-badges';
import {useSocialText} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textB} from '../i18n/screen-copy-b';

export function ChatMessageRow({accountId,name,body,createdAt,guildTag,tagColorId,nameStyle,badges,role,mentionName,onPress,reduceMotion=false,avatar=true,compact=false,messageId}:{accountId?:string;name:string;body:string;createdAt?:string;guildTag?:string|null;tagColorId?:string|null;nameStyle?:PlayerNameStylePreference|null;badges?:PlayerBadgeIdentity;role?:'leader'|'officer'|'member'|null;mentionName?:string;onPress?:()=>void;reduceMotion?:boolean;avatar?:boolean;compact?:boolean;messageId?:string}){
 const st=useSocialText(),language=useGameLanguage(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const roleLabel=role?st(role==='leader'?'Guild Leader':role==='officer'?'Officer':'Member'):'';
 const translation=useManualChatTranslation(messageId,body);
 return <View style={[s.row,compact&&s.compactRow]}>
  {avatar?<IdentityArtwork name={name} accountId={accountId} size={compact?32:36}/>:null}
  <View style={s.content}>
   <View style={[s.head,compact&&s.compactHead]}>
    <Pressable accessibilityRole="button" accessibilityLabel={textB(language,"Open {name}'s player profile",{name})} onPress={onPress} disabled={!onPress} hitSlop={8} style={[s.nameButton,compact&&s.compactNameButton]}>
     <GuildTaggedPlayerName numberOfLines={1} style={s.name} name={name} accountId={accountId} badges={badges} guildTag={guildTag} tagColorId={tagColorId} nameStyle={nameStyle??undefined} reduceMotion={reduceMotion}/>
     {onPress&&!compact?<Text style={s.profileMark}>›</Text>:null}
    </Pressable>
    {role?<View accessibilityRole="image" accessibilityLabel={roleLabel} style={[s.rolePill,role==='leader'?s.roleLeader:role==='officer'?s.roleOfficer:s.roleMember]}><Text accessible={false} style={[s.roleGlyph,role==='leader'?s.roleGlyphLeader:role==='officer'?s.roleGlyphOfficer:s.roleGlyphMember]}>{role==='leader'?'✦✦✦':role==='officer'?'✦✦':'✦'}</Text></View>:null}
    {createdAt?<Text style={s.time}>{new Date(createdAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</Text>:null}
    <ChatTranslateAction controller={translation}/>
   </View>
   <ChatTranslationMessage controller={translation} mentionName={mentionName} compact={compact} style={[s.message,compact&&s.compactMessage]}/>
  </View>
 </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 row:{flexDirection:'row',alignItems:'flex-start',gap:10,paddingHorizontal:10,paddingVertical:9,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
 compactRow:{gap:8,paddingHorizontal:3,paddingVertical:6,borderWidth:0,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line,borderRadius:0,backgroundColor:'transparent'},content:{flex:1,minWidth:0},compactHead:{minHeight:28},compactNameButton:{minHeight:28,alignSelf:'center',paddingRight:2},compactMessage:{fontSize:15,lineHeight:25},head:{minHeight:44,flexDirection:'row',alignItems:'center',gap:5},nameButton:{flex:1,minWidth:0,minHeight:44,alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:4,paddingRight:4},name:{...typography.bodyStrong,color:C.info},profileMark:{fontSize:16,lineHeight:18,color:C.info,fontWeight:'900'},time:{...typography.caption,color:C.muted,fontSize:10},message:{...typography.body,color:C.text,fontSize:16,lineHeight:28,paddingRight:2},rolePill:{minWidth:18,height:18,paddingHorizontal:3,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:99},roleLeader:{borderWidth:2,borderColor:C.warning,backgroundColor:C.warningSurface},roleOfficer:{borderColor:C.info,backgroundColor:C.infoSurface},roleMember:{borderColor:C.line,backgroundColor:C.panel2},roleGlyph:{fontSize:6,lineHeight:8,fontWeight:'900',letterSpacing:-1},roleGlyphLeader:{color:C.warning},roleGlyphOfficer:{color:C.info},roleGlyphMember:{color:C.muted},
 });}
