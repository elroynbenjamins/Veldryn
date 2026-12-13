import {useMemo,type ReactNode} from 'react';
import {Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import {CLASSES} from '../content/classes';
import {characterProgressWithinLevel} from '../core/progression';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {profileT,profileText} from '../i18n/profile';
import {useGameTheme} from '../theme/ThemeContext';
import {CharacterPortrait} from './CharacterVisual';
import {ZoneSceneArtwork} from './ZoneSceneArtwork';

export function CharacterIdentityHero({state,onProfile,compact=false,combatPower,summary}:{state:GameState;onProfile?:()=>void;compact?:boolean;combatPower?:ReactNode;summary?:ReactNode}){
 const C=useGameTheme(),language=useGameLanguage(),{width,fontScale}=useWindowDimensions(),s=useMemo(()=>StyleSheet.create({
  hero:{borderWidth:1,borderColor:C.line,borderRadius:14,overflow:'hidden',backgroundColor:C.panel},
  shade:{...StyleSheet.absoluteFill,backgroundColor:C.dark?'rgba(0,0,0,.55)':'rgba(255,255,255,.86)'},
  body:{padding:16,flexDirection:'row',alignItems:'center',gap:12},
  copy:{flex:1,minWidth:0,gap:7},identityRow:{flexDirection:'row',alignItems:'center',gap:6},
  identityStack:{flexDirection:'column',alignItems:'stretch'},identityText:{flex:1,minWidth:0},
  headingRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:4},
  title:{fontSize:27,lineHeight:34,fontWeight:'800',color:C.text},name:{fontSize:19,lineHeight:25,fontWeight:'700',color:C.text},
  meta:{fontSize:12,lineHeight:18,color:C.muted},edit:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:12,borderWidth:1,borderColor:C.lineStrong,borderRadius:8,backgroundColor:C.panel},editText:{fontSize:13,fontWeight:'600',color:C.text},
  portrait:{width:112,height:112},compactPortrait:{width:76,height:76},
  // The compact toolkit is deliberately flat: one surface, one divider, no scenic backdrop.
  compactBody:{paddingHorizontal:12,paddingTop:0,paddingBottom:10,gap:0},
  compactTitle:{fontSize:18,lineHeight:24,fontWeight:'800',color:C.text,flexShrink:1},
  compactHeading:{flex:1,minWidth:0},compactEdit:{minHeight:44,minWidth:44,flexShrink:1,flexDirection:'row',alignItems:'center',justifyContent:'flex-end',gap:5},
  compactEditMark:{fontSize:17,color:C.muted},compactEditText:{fontSize:12,lineHeight:17,fontWeight:'600',color:C.text,flexShrink:1},
  pressed:{opacity:.68},
  compactIdentity:{flexDirection:'row',alignItems:'center',gap:10},
  compactName:{fontSize:19,lineHeight:25,fontWeight:'800',color:C.text},
  compactMeta:{fontSize:12,lineHeight:18,color:C.muted,flexShrink:1},
  portraitFrame:{width:76,height:76,borderRadius:12,backgroundColor:C.infoSurface,borderWidth:StyleSheet.hairlineWidth,borderColor:C.line,alignItems:'center',justifyContent:'center',flexShrink:0},
  toolkitPortrait:{width:70,height:70},
  compactPower:{alignSelf:'stretch',marginTop:10,paddingHorizontal:9,borderWidth:1,borderColor:C.lineStrong,borderRadius:9,backgroundColor:C.panel2},stackedPower:{maxWidth:'100%'},xpMeta:{flexDirection:'row',justifyContent:'space-between',gap:4,flexWrap:'wrap',marginTop:4},xpTrack:{height:5,borderRadius:3,overflow:'hidden',backgroundColor:C.bg,marginTop:3},xpFill:{height:5,backgroundColor:C.good},
  summary:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,marginHorizontal:12,paddingVertical:4},
 }),[C]);
 if(!state.character)return null;
 const c=state.character,classDef=CLASSES.find(row=>row.id===c.classId),className=classDef?.name??c.classId;
 const progress=characterProgressWithinLevel(c.xp,c.level),pct=c.level>=100?100:Math.max(0,Math.min(100,Math.floor(progress.current/Math.max(1,progress.need)*100)));
 const effectiveTextScale=Math.max(fontScale,state.settings.textScale??1);
 if(compact)return <View style={s.hero}>
  <View style={s.compactBody}>
   <View style={s.headingRow}>
    <View style={s.compactHeading}><Text accessibilityRole="header" style={s.compactTitle}>{profileText(language,'Character')}</Text></View>
    {onProfile?<Pressable accessibilityRole="button" accessibilityLabel={profileText(language,'Edit profile')} onPress={onProfile} style={({pressed})=>[s.compactEdit,pressed&&s.pressed]}><Text accessible={false} style={s.compactEditMark}>✎</Text><Text style={s.compactEditText}>{profileText(language,'Edit profile')}</Text></Pressable>:null}
   </View>
   <View style={s.identityRow}>
    <View style={[s.compactIdentity,s.identityText]}>
     <View style={s.portraitFrame}><CharacterPortrait state={state} compact style={s.toolkitPortrait}/></View>
     <View style={s.identityText}><Text style={s.compactName}>{c.name}</Text><Text style={s.compactMeta}>{className}{classDef?' · '+profileText(language,classDef.role):''}</Text><View style={s.xpMeta}><Text style={s.compactMeta}>{profileT(language,'Level {level}',{level:c.level})}</Text><Text style={s.compactMeta}>{pct}%</Text></View><View accessible accessibilityRole="progressbar" accessibilityLabel={profileText(language,'XP')} accessibilityValue={{min:0,max:100,now:pct}} style={s.xpTrack}><View style={[s.xpFill,{width:`${pct}%`}]}/></View></View>
    </View>
   </View>
   {combatPower?<View style={s.compactPower}>{combatPower}</View>:null}
  </View>
  {summary?<View style={s.summary}>{summary}</View>:null}
 </View>;
 return <View style={s.hero}><ZoneSceneArtwork regionId={state.currentRegionId??'GREENFIELDS'}/><View pointerEvents="none" style={s.shade}/><View style={s.body}><View style={s.copy}>
  <View style={s.headingRow}><Text accessibilityRole="header" style={s.title}>{profileText(language,'Character')}</Text></View>
  <View style={[s.identityRow,!!combatPower&&(width<380||effectiveTextScale>=1.2)&&s.identityStack]}><View style={s.identityText}><Text numberOfLines={combatPower||effectiveTextScale>=1.2?undefined:1} style={s.name}>{c.name}</Text><Text style={s.meta}>{className} · {profileT(language,'Level {level}',{level:c.level})}</Text></View>{combatPower}</View>
  {onProfile?<Pressable accessibilityRole="button" onPress={onProfile} style={s.edit}><Text style={s.editText}>{profileText(language,'Edit profile')}</Text></Pressable>:null}
 </View><CharacterPortrait state={state} style={width<360||effectiveTextScale>=1.3?s.compactPortrait:s.portrait}/></View></View>;
}
