import {unitLabel} from '../i18n/unit-labels';
import {useMemo,type ReactNode} from 'react';
import {Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import {CLASSES} from '../content/classes';
import {characterProgressWithinLevel} from '../core/progression';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {profileT,profileText} from '../i18n/profile';
import {useGameTheme} from '../theme/ThemeContext';
import {equipmentTheme} from '../theme/theme';
import {gameplayAccentV2,identityTintV2} from '../theme/gameplay-identity-v2';
import {formatGameNumber} from '../core/number-format';
import {CharacterPortrait} from './CharacterVisual';
import {ZoneSceneArtwork} from './ZoneSceneArtwork';

export function CharacterIdentityHero({state,onProfile,compact=false,combatPower,summary}:{state:GameState;onProfile?:()=>void;compact?:boolean;combatPower?:ReactNode;summary?:ReactNode}){
 const C=useGameTheme(),E=equipmentTheme(C),goldAccent=C.dark?E.goldSoft:E.gold,combatAccent=gameplayAccentV2(C,'combat'),language=useGameLanguage(),{width,fontScale}=useWindowDimensions(),s=useMemo(()=>StyleSheet.create({
  hero:{borderWidth:1,borderColor:C.lineStrong,borderRadius:14,overflow:'hidden',backgroundColor:C.panel},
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
  compactHero:{borderTopColor:goldAccent,borderTopWidth:2},compactTitle:{fontSize:17,lineHeight:23,fontWeight:'800',color:goldAccent,flexShrink:1},
  compactHeading:{flex:1,minWidth:0},compactEdit:{minHeight:44,minWidth:44,flexShrink:1,flexDirection:'row',alignItems:'center',justifyContent:'flex-end',gap:5},
  compactEditMark:{fontSize:17,color:C.muted},compactEditText:{fontSize:12,lineHeight:17,fontWeight:'600',color:C.text,flexShrink:1},
  pressed:{opacity:.68},
  compactIdentity:{flexDirection:'row',alignItems:'center',gap:10},compactIdentityStack:{flexDirection:'column',alignItems:'stretch'},portraitCentered:{alignSelf:'center'},
  compactName:{fontSize:19,lineHeight:25,fontWeight:'800',color:C.text},
  compactMeta:{fontSize:12,lineHeight:18,color:C.muted,flexShrink:1},
  portraitFrame:{width:76,height:76,borderRadius:12,backgroundColor:identityTintV2(C.panel2,goldAccent),borderWidth:1,borderColor:identityTintV2(C.lineStrong,goldAccent,.4),alignItems:'center',justifyContent:'center',flexShrink:0},
  toolkitPortrait:{width:70,height:70},
  compactPower:{alignSelf:'stretch',marginTop:9,paddingHorizontal:9,borderWidth:1,borderColor:identityTintV2(C.lineStrong,combatAccent,.4),borderLeftWidth:3,borderLeftColor:combatAccent,borderRadius:9,backgroundColor:identityTintV2(C.panel,combatAccent,.12)},stackedPower:{maxWidth:'100%'},xpMeta:{flexDirection:'row',justifyContent:'space-between',gap:4,flexWrap:'wrap',marginTop:4},xpTrack:{height:7,borderRadius:4,overflow:'hidden',backgroundColor:C.bg,marginTop:3},xpFill:{height:7,backgroundColor:goldAccent},xpDetail:{fontSize:10,lineHeight:15,color:C.muted,fontVariant:['tabular-nums']},
  summary:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,marginHorizontal:12,paddingVertical:4},
 }),[C,goldAccent,E.lineStrong,combatAccent]);
 if(!state.character)return null;
 const c=state.character,classDef=CLASSES.find(row=>row.id===c.classId),className=classDef?.name??c.classId;
 const progress=characterProgressWithinLevel(c.xp,c.level),pct=c.level>=100?100:Math.max(0,Math.min(100,Math.floor(progress.current/Math.max(1,progress.need)*100)));
 const effectiveTextScale=Math.max(fontScale,state.settings.textScale??1);
 const stackPortrait=width<320||effectiveTextScale>=1.6;
 const fmt=(n:number)=>formatGameNumber(n,state.settings.numberMode,state.settings.language);
 if(compact)return <View style={[s.hero,s.compactHero]}>
  <View style={s.compactBody}>
   <View style={s.headingRow}>
    <View style={s.compactHeading}><Text accessibilityRole="header" style={s.compactTitle}>{profileText(language,'Character')}</Text></View>
    {onProfile?<Pressable accessibilityRole="button" accessibilityLabel={profileText(language,'Edit profile')} onPress={onProfile} style={({pressed})=>[s.compactEdit,pressed&&s.pressed]}><Text accessible={false} style={s.compactEditMark}>✎</Text><Text style={s.compactEditText}>{profileText(language,'Edit profile')}</Text></Pressable>:null}
   </View>
   <View style={s.identityRow}>
    <View style={[s.compactIdentity,s.identityText,stackPortrait&&s.compactIdentityStack]}>
     <View style={[s.portraitFrame,stackPortrait&&s.portraitCentered]}><CharacterPortrait state={state} compact style={s.toolkitPortrait}/></View>
     <View style={s.identityText}><Text style={s.compactName}>{c.name}</Text><Text style={s.compactMeta}>{className}{classDef?' · '+profileText(language,classDef.role):''}</Text><View style={s.xpMeta}><Text style={s.compactMeta}>{profileT(language,'Level {level}',{level:c.level})}</Text><Text style={[s.compactMeta,{color:goldAccent,fontWeight:'700'}]}>{pct}%</Text></View><View accessible accessibilityRole="progressbar" accessibilityLabel={profileText(language,'XP')} accessibilityValue={{min:0,max:100,now:pct}} style={s.xpTrack}><View style={[s.xpFill,{width:`${pct}%`}]}/></View>{c.level<100?<Text style={s.xpDetail}>{fmt(Math.min(progress.current,progress.need))} / {fmt(progress.need)} {unitLabel(language,'XP')}</Text>:null}</View>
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
