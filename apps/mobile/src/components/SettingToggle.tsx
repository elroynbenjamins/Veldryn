import {accountText} from '../i18n/account';
import type {Language} from '../i18n/languages';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useState,useMemo} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {radii,typography,equipmentTheme,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

/** One accessible switch target; the decorative track never captures a second tap. */
export function SettingToggle({language:languageOverride,label,description,value,onValueChange,disabled=false,compact=false}:{language?:Language;label:string;description?:string;value:boolean;onValueChange:(value:boolean)=>void;disabled?:boolean;compact?:boolean}){
 const contextLanguage=useGameLanguage(),language=languageOverride??contextLanguage;
 const a=(text:string,params?:Record<string,string|number>)=>accountText(language,text,params);

 const C=useGameTheme(),equipmentColors=equipmentTheme(C),s=useMemo(()=>makeStyles(C),[C]);
  const [focused,setFocused]=useState(false);
  return <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityHint={description} accessibilityState={{checked:value,disabled}}
    disabled={disabled} onPress={()=>onValueChange(!value)} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
    style={({pressed})=>[s.row,compact&&s.rowCompact,focused&&s.focused,pressed&&!disabled&&s.pressed,disabled&&s.disabled]}>
    <View style={[s.copy,compact&&s.copyCompact]}><Text style={s.label}>{label}</Text>{description&&<Text style={s.description}>{description}</Text>}</View>
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={s.control}>
      <View style={[s.track,compact&&s.trackCompact,value&&s.trackOn]}><View style={[s.thumb,compact&&s.thumbCompact,value&&s.thumbOn]}/></View>
      {!compact?<Text style={[s.state,value&&s.stateOn]}>{value?a("On"):a("Off")}</Text>:null}
    </View>
  </Pressable>;
}
function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({
  row:{minHeight:64,flexDirection:'row',alignItems:'center',gap:16,padding:12,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},
  rowCompact:{minHeight:48,gap:10,paddingHorizontal:9,paddingVertical:7,borderRadius:8},copyCompact:{gap:2},
  copy:{flex:1,minWidth:0,gap:4},label:{...typography.bodyStrong,color:C.text},description:{...typography.caption,color:C.muted},
  control:{alignItems:'center',gap:4},track:{width:48,height:28,padding:3,borderRadius:14,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2,justifyContent:'center'},
  trackCompact:{width:32,height:18,padding:2,borderRadius:9},thumbCompact:{width:12,height:12,borderRadius:6},
  trackOn:{borderColor:C.selectionLine,backgroundColor:C.selection},thumb:{width:20,height:20,borderRadius:10,backgroundColor:C.muted},thumbOn:{alignSelf:'flex-end',backgroundColor:C.selectionLine},
  state:{...typography.caption,color:C.muted},stateOn:{color:C.selectionLine},focused:{borderColor:C.selectionLine},pressed:{opacity:.76},disabled:{opacity:.45},
});}
