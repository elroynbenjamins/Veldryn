import {StyleSheet,Text,View} from 'react-native';
import {COMPANION_AFFINITIES} from '../core/companion-affinities';
import type {ExpeditionSlot} from '../core/expedition-slots';
import {companionLabel} from '../i18n/companions';
import {EXPEDITION_REQUIREMENTS_COPY} from '../i18n/expedition-requirements-copy';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useGameTheme} from '../theme/ThemeContext';
/** The roles and affinities an expedition asks for, one small chip each, marked when they are covered. */
export function ExpeditionSlotChips({slots,filled}:{slots:readonly ExpeditionSlot[];filled:(slot:ExpeditionSlot)=>boolean}){
 const C=useGameTheme(),language=useGameLanguage(),copy=EXPEDITION_REQUIREMENTS_COPY[language];
 if(!slots.length)return null;
 return <View style={s.row}>{slots.map((slot,index)=>{
  const met=filled(slot),name=companionLabel(language,slot.type==='role_count'?slot.role:slot.affinity),glyph=slot.type==='affinity_count'?COMPANION_AFFINITIES[slot.affinity].glyph+' ':'';
  return <View key={index} accessible accessibilityLabel={name+', '+(met?copy.covered:copy.missing)} style={[s.chip,{borderColor:met?C.good:C.warning,backgroundColor:C.panel2}]}><Text style={[s.text,{color:met?C.good:C.warning}]}>{met?'✓':'○'} {slot.count>1?slot.count+'× ':''}{glyph}{name}</Text></View>;
 })}</View>;
}
const s=StyleSheet.create({row:{flexDirection:'row',flexWrap:'wrap',gap:4},chip:{borderWidth:1,borderRadius:6,paddingHorizontal:6,paddingVertical:2,maxWidth:'100%'},text:{fontSize:11,lineHeight:15,fontWeight:'700'}});
