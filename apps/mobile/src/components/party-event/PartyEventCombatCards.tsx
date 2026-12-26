
import {Image,StyleSheet,Text,View} from 'react-native';
import type {ImageSourcePropType} from 'react-native';
import {classEmblemIconArtwork} from '../../theme/class-emblem-assets';
import {CLASS_ICON_ACCENT} from '../../content/class-icon-colors';
import {combatCompanionDef} from '../../content/combat-companions';
import {companionArtSource} from '../../theme/companion-art';
import type {ClassId} from '../../core/types';
import type {PartyEventRole} from '../../core/party-events-live';
import {PARTY_EVENT_ROLE_COPY} from '../../content/party-event-content';
import {partySigilArt} from '../../theme/party-event-art';
import {useGameTheme} from '../../theme/ThemeContext';
import {readableAccent,radii,typography,type ThemeColors} from '../../theme/theme';
import {useMemo} from 'react';

type Shared={gl:(value:string|undefined)=>string;n:(value:number)=>string};
type Health={hp:number;maxHp:number;hpRatio:number;downed?:boolean};
type Feedback={text:string;color:string};
const classKnown=(value:string|undefined):ClassId|undefined=>value&&Object.prototype.hasOwnProperty.call(CLASS_ICON_ACCENT,value)?value as ClassId:undefined;
export function PartyEventClassIdentity({classId,companionId,size=42}:{classId?:string;companionId?:string|null;size?:number}){
 const C=useGameTheme(),id=classKnown(classId),art=companionId?companionArtSource(companionId):undefined;
 const tint=id?readableAccent(C,CLASS_ICON_ACCENT[id]):C.lineStrong;
 const source=id?classEmblemIconArtwork[id]:undefined;
 return <View style={{width:size,height:size,flexShrink:0,borderRadius:radii.sm,borderWidth:1,borderColor:tint,backgroundColor:C.panel,alignItems:'center',justifyContent:'center'}}>
  {source?<Image source={source} resizeMode="contain" accessible={false} style={{width:size-4,height:size-4}}/>:null}
  {art?<View style={{position:'absolute',right:-5,bottom:-3,width:25,height:25,borderRadius:6,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel2}}>
   <Image source={art} resizeMode="contain" accessible={false} style={{width:23,height:23}}/>
  </View>:null}
 </View>;
}
export const partyEventCompanionName=(id:string)=>combatCompanionDef(id)?.name??id;
export function PartyEventReplayActor({name,classId,role,companionId,health,feedback,focused,width,gl,n}:Shared&{
 name:string;classId?:string;role?:PartyEventRole;companionId?:string|null;health?:Health;feedback?:Feedback;focused:boolean;width:number;
}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),id=classKnown(classId),color=id?readableAccent(C,CLASS_ICON_ACCENT[id]):C.text;
 return <View accessible accessibilityLabel={[name,role?gl(PARTY_EVENT_ROLE_COPY[role]):undefined,health?n(health.hp)+' / '+n(health.maxHp):undefined,companionId?partyEventCompanionName(companionId):undefined,feedback?.text].filter(Boolean).join(', ')}
  style={[s.actor,{width,borderColor:focused?color:C.lineStrong},health?.downed&&s.down]}>
  <View style={s.actorHead}><PartyEventClassIdentity classId={classId} size={38}/>
   <View style={s.actorText}><Text numberOfLines={1} style={[s.actorName,{color}]}>{name}</Text>{role?<Text style={s.caption}>{gl(PARTY_EVENT_ROLE_COPY[role])}</Text>:null}</View>
  </View>
  <View style={s.actorLine}><Text style={s.caption}>{health?(health.downed?gl('Down'):n(health.hp)+' / '+n(health.maxHp)):'—'}</Text>
   {feedback?<Text numberOfLines={1} style={[s.feedback,{color:feedback.color}]}>{feedback.text}</Text>:null}</View>
  <View style={s.track}><View style={[s.fill,{width:`${health?Math.round(health.hpRatio*100):0}%`,backgroundColor:C.good}]}/></View>
  {companionId?<View style={s.companionRow}>
   <Text numberOfLines={1} style={[s.caption,s.actorText]}>{partyEventCompanionName(companionId)}</Text>
   {companionArtSource(companionId)?<Image accessible={false} source={companionArtSource(companionId)!} style={s.companion} resizeMode="contain"/>:null}
  </View>:null}
 </View>;
}
export function PartyEventReplayBoss({name,art,tint,health,feedback,gl,n}:Shared&{name:string;art?:ImageSourcePropType;tint:string;health:Health;feedback?:Feedback}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 return <View accessible accessibilityLabel={[name,n(health.hp)+' / '+n(health.maxHp),feedback?.text].filter(Boolean).join(', ')} style={s.boss}>
  <Text style={[s.bossName,{color:readableAccent(C,tint)}]}>{name}</Text>
  <Text style={s.hp}>{n(health.hp)} / {n(health.maxHp)} · {Math.round(health.hpRatio*100)}%</Text>
  <View style={s.track}><View style={[s.fill,{width:`${Math.round(health.hpRatio*100)}%`,backgroundColor:C.bad}]}/></View>
  <View style={s.artBox}><Image accessible={false} source={art??partySigilArt} resizeMode="contain" style={art?s.bossArt:s.fallback}/></View>
  {feedback?<View style={s.bossFeedback}><Text style={[s.feedback,{color:feedback.color}]}>{feedback.text}</Text></View>:null}
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 actor:{minHeight:96,borderWidth:1,borderRadius:radii.md,padding:7,gap:4,backgroundColor:C.panel2},down:{opacity:.58},
 actorHead:{flexDirection:'row',alignItems:'center',gap:7},actorText:{flex:1,minWidth:0},actorName:{...typography.bodyStrong,fontWeight:'800'},
 caption:{...typography.caption,color:C.muted,fontSize:11,lineHeight:15},actorLine:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4},
 feedback:{...typography.caption,fontWeight:'800',flexShrink:1},track:{height:6,borderRadius:3,overflow:'hidden',backgroundColor:C.lineStrong},fill:{height:6,borderRadius:3},
 companionRow:{flexDirection:'row',alignItems:'center',gap:5},companion:{width:24,height:24,borderRadius:5,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel},
 boss:{width:'100%',maxWidth:360,gap:4,alignSelf:'center'},bossName:{...typography.title,textAlign:'center'},hp:{...typography.bodyStrong,color:C.text,textAlign:'center'},
 artBox:{height:190,alignItems:'center',justifyContent:'center',overflow:'hidden'},bossArt:{width:'100%',height:'100%'},fallback:{width:74,height:74},
 bossFeedback:{alignSelf:'center',borderWidth:1,borderColor:C.lineStrong,borderRadius:radii.sm,paddingHorizontal:10,paddingVertical:4,backgroundColor:C.panel2},
});}
