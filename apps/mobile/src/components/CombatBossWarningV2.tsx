import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {localizedNumeral} from '../i18n/gap-patterns';
import {contentText} from '../i18n/content-text';
import {StyleSheet,Text,View} from 'react-native';
import {ElementPixelEffectV2} from './ElementPixelEffectV2';
import {bossTellArtV2} from '../content/elemental-effects-v2';
import type {projectCombatBossWarningV2} from '../content/combat-boss-warning-v2';
/** Compact permanent warning strip. A recorded cast is not a recorded hit. */
export function CombatBossWarningV2({warning}:{warning:ReturnType<typeof projectCombatBossWarningV2>}){
 const language=useGameLanguage();
 const art=warning?.abilityId?bossTellArtV2(warning.abilityId):undefined;
 const timing=warning?.remainingMs!==undefined?contentText(language,'{seconds} s remaining',{seconds:localizedNumeral(language,(Math.ceil(warning.remainingMs/100)/10).toFixed(1))}):warning?.durationMs!==undefined?contentText(language,'{seconds} s cast',{seconds:localizedNumeral(language,(warning.durationMs/1000).toFixed(1))}):undefined;
 const meta=[warning?.interruptible===true?contentText(language,'Interruptible'):warning?.interruptible===false?contentText(language,'Uninterruptible'):undefined,timing,warning?.targetLabel].filter(Boolean).join(' · ');
 const pct=warning?.durationMs&&warning.remainingMs!==undefined?100*(1-warning.remainingMs/warning.durationMs):0;
 return <View style={[s.root,warning&&s.active]} accessible accessibilityLabel={warning?[contentText(language,warning.label),meta].filter(Boolean).join(', '):contentText(language,'No recorded boss cast')}>
  <View style={s.icon}>{art?<ElementPixelEffectV2 element={art.element}/>:<Text style={[s.glyph,{color:warning?'#F5C47F':'#8190A1'}]}>{warning?'!':'—'}</Text>}</View>
  <View style={s.copy}><Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[s.title,warning&&s.warning]}>{contentText(language,warning?.label??'No recorded boss cast')}</Text><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.detail}>{meta||'—'}</Text>
   <View style={s.track}><View style={[s.fill,{width:pct+'%' as `${number}%`}]}/></View>
  </View>
 </View>;
}
const s=StyleSheet.create({root:{height:58,borderWidth:1,borderRadius:6,borderColor:'#394857',backgroundColor:'#192431',flexDirection:'row',alignItems:'center',paddingHorizontal:6,gap:8},active:{borderColor:'#D9A15F',backgroundColor:'#342B29'},icon:{width:38,height:38,alignItems:'center',justifyContent:'center'},glyph:{fontSize:24,fontWeight:'800'},copy:{flex:1,minWidth:0,gap:2},title:{color:'#A8B6C7',fontSize:12,lineHeight:16,fontWeight:'800'},warning:{color:'#F5C47F'},detail:{color:'#D2DDE8',fontSize:10,lineHeight:13},track:{height:4,backgroundColor:'#394857',borderRadius:2,overflow:'hidden'},fill:{height:4,backgroundColor:'#E8AE69'}});
