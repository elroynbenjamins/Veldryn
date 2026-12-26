import {socialExpiry,socialLabel,useSocialText} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {germanSocialManagementText,germanSocialManagementFormat} from '../i18n/social-management-de';
import {useMemo} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {recruitmentContextLabels,recruitmentMainInterest,recruitmentPostTypePresentation,recruitmentVisibleTags,type RecruitmentCardView} from '../core/party-social';
import {CompactPlayerIdentity,type CompactIdentityStatusTone} from './CompactPlayerIdentity';
import {RoleBadge} from './SocialIdentity';
import {radii,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

export function RecruitmentListing({card,nowMs,onPress,compact=false}:{card:RecruitmentCardView;nowMs:number;onPress?:()=>void;compact?:boolean}){
 const st=useSocialText(),language=useGameLanguage();
 const display=(source:string)=>germanSocialManagementText(language,source);
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const time=socialExpiry(language,card.expiresAtMs,nowMs),presentation=recruitmentPostTypePresentation(card.postType),guild=presentation.subject==='GUILD';
 const identityName=guild?(card.guildName??card.ownerName):card.ownerName;
 const statusTone:CompactIdentityStatusTone=presentation.tone==='good'?'good':presentation.tone==='info'?'info':'accent';
 const context=recruitmentContextLabels(card);
 const metaContext=context;
 const interest=recruitmentMainInterest(card);
 const translatedFocus=socialLabel(language,interest.charAt(0).toUpperCase()+interest.slice(1));
 const translatedType=socialLabel(language,presentation.label);
 const tags=[...new Set([...recruitmentVisibleTags(card.activityTags),...recruitmentVisibleTags(card.playstyleTags),...recruitmentVisibleTags(card.availabilityTags),...card.guildInterestTags])].slice(0,2);
 if(compact&&!guild)return <Pressable accessibilityRole="button" accessibilityLabel={`${card.title}, ${translatedType}, ${identityName}, ${time.text}`} onPress={onPress} style={({pressed})=>[s.card,s.compactCard,pressed&&s.pressed]}>
  <View style={s.headline}><Text style={s.title}>{card.title}</Text><Text style={[s.time,time.urgency==='soon'&&s.soon]}>{time.text}</Text></View>
  <CompactPlayerIdentity accountId={card.ownerAccountId} badges={card.playerBadges} name={identityName} guildTag={card.guildTag} guildTagColorId={card.guildTagColorId} avatarSize={38}/>
  <Text style={s.compactMeta}>{[...metaContext.filter(item=>!/^Combat |^Total /.test(item)),socialLabel(language,interest)].filter(Boolean).map(item=>socialLabel(language,item)).join(' · ')}</Text>
  {card.minCombatLevel!==undefined?<Text style={s.compactMeta}>{st('Combat {level}+',{level:card.minCombatLevel})}</Text>:null}
  {card.minTotalLevel!==undefined?<Text style={s.compactMeta}>{st('Total {level}+',{level:card.minTotalLevel})}</Text>:null}
  {!!card.currentObjective?<Text style={s.objective}>{germanSocialManagementFormat(language,'Current · {objective}',{objective:card.currentObjective})}</Text>:null}
  <Text numberOfLines={2} style={s.body}>{card.body}</Text>
  <View style={s.headline}>{card.openSpots!==undefined?<Text style={[s.compactMeta,card.openSpots>0?s.openText:s.fullText]}>{card.postType==='party_recruiting'?4-card.openSpots+'/4 · ':''}{card.openSpots} {st('OPEN')}</Text>:null}<Text style={s.detailLink}>{st('OPEN DETAILS ›')}</Text></View>
 </Pressable>;
 return <Pressable accessibilityRole="button" accessibilityLabel={`${card.title}, ${translatedType}, ${display('posted by')} ${identityName}, ${time.text}`} onPress={onPress} style={({pressed})=>[s.card,pressed&&s.pressed]}>
  <CompactPlayerIdentity accountId={card.ownerAccountId} badges={card.playerBadges} name={identityName} guildTag={card.guildTag} guildTagColorId={card.guildTagColorId} guild={guild} avatarSize={54} status={socialLabel(language,presentation.shortLabel)} statusTone={statusTone} hint={st("OPEN DETAILS ›")}/>
  <View style={s.headline}><Text numberOfLines={2} style={s.title}>{card.title}</Text><Text style={[s.time,time.urgency==='soon'&&s.soon]}>{time.text}</Text></View>
  <View style={s.meta}>
   <View style={s.focusPill}><Text style={s.focus}>{translatedFocus.toLocaleUpperCase(language)}</Text></View>
   {card.openSpots!==undefined?<View style={[s.contextPill,card.openSpots>0?s.open:s.full]}><Text style={[s.contextText,card.openSpots>0?s.openText:s.fullText]}>{card.postType==='party_recruiting'?`${4-card.openSpots}/4 · `:''}{card.openSpots} {st("OPEN")}</Text></View>:null}
   {metaContext.slice(0,2).map(item=><View key={item} style={s.contextPill}><Text numberOfLines={1} style={s.contextText}>{item}</Text></View>)}
  </View>
  {!!card.currentObjective&&<Text numberOfLines={1} style={s.objective}>{germanSocialManagementFormat(language,'Current · {objective}',{objective:card.currentObjective})}</Text>}
  <Text numberOfLines={2} style={s.body}>{card.body}</Text>
  {(card.roles.length>0||tags.length>0)?<View style={s.tags}>{(guild?card.roles:[]).map(role=><RoleBadge key={role} role={role}/>)}{tags.map(tag=><View key={tag} style={s.tag}><Text numberOfLines={1} style={s.tagText}>{tag}</Text></View>)}</View>:null}
 </Pressable>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 card:{position:'relative',borderWidth:1,borderColor:C.line,backgroundColor:C.panel,borderRadius:radii.md,padding:14,gap:10},
 compactCard:{padding:10,gap:5},compactMeta:{color:C.muted,fontSize:11,lineHeight:16,flexShrink:1},detailLink:{marginLeft:'auto',fontSize:12,color:C.accent,fontWeight:'800'},pressed:{opacity:.74},
 headline:{flexDirection:'row',alignItems:'flex-start',gap:8},
 title:{...typography.bodyStrong,color:C.text,flex:1,minWidth:0},
 time:{fontSize:11,lineHeight:15,color:C.muted,fontWeight:'800',paddingTop:2},
 soon:{color:C.warning},
 meta:{flexDirection:'row',flexWrap:'wrap',gap:5,alignItems:'center'},
 focusPill:{paddingHorizontal:6,paddingVertical:3,borderWidth:1,borderColor:C.line,borderRadius:6,backgroundColor:C.panel2},
 focus:{fontSize:10,color:C.info,fontWeight:'900',letterSpacing:.45},
 contextPill:{maxWidth:140,paddingHorizontal:8,paddingVertical:4,borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.panel2},
 contextText:{fontSize:10,lineHeight:13,color:C.muted,fontWeight:'800'},
 open:{borderColor:C.good,backgroundColor:C.goodSurface},openText:{color:C.good},
 full:{borderColor:C.warning,backgroundColor:C.warningSurface},fullText:{color:C.warning},
 objective:{fontSize:9,lineHeight:12,color:C.info,fontWeight:'800'},
 body:{fontSize:14,lineHeight:20,color:C.text},
 tags:{flexDirection:'row',flexWrap:'wrap',gap:5,alignItems:'center'},
 tag:{maxWidth:112,paddingVertical:3,paddingHorizontal:6,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
 tagText:{fontSize:11,lineHeight:11,color:C.muted,textTransform:'capitalize'},
 chevron:{position:'absolute',right:7,bottom:7,opacity:.55},
});}
