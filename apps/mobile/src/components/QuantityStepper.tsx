import {useMemo} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {playSound} from '../storage/audio';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textC} from '../i18n/screen-copy-c';

export function QuantityStepper({value,min=1,max,onChange,disabled=false}:{value:number;min?:number;max:number;onChange:(next:number)=>void;disabled?:boolean}){
  const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),language=useGameLanguage();
  const clamp=(n:number)=>Math.max(min,Math.min(max,n));
  const step=(delta:number)=>{playSound('ui_tap');onChange(clamp(value+delta));};
  const atMin=value<=min,atMax=value>=max;
  return <View style={s.row}>
    <Pressable accessibilityRole="button" accessibilityLabel={textC(language,'Decrease quantity')} disabled={disabled||atMin} onPress={()=>step(-1)} style={[s.btn,s.btnLeft,(disabled||atMin)&&s.btnDisabled]}>
      <Text style={[s.btnText,(disabled||atMin)&&s.btnTextDisabled]}>−</Text>
    </Pressable>
    <View style={s.display}><Text style={[s.value,disabled&&s.valueDisabled]}>{value}</Text></View>
    <Pressable accessibilityRole="button" accessibilityLabel={textC(language,'Increase quantity')} disabled={disabled||atMax} onPress={()=>step(1)} style={[s.btn,s.btnRight,(disabled||atMax)&&s.btnDisabled]}>
      <Text style={[s.btnText,(disabled||atMax)&&s.btnTextDisabled]}>+</Text>
    </Pressable>
    {max>2?<Pressable accessibilityRole="button" accessibilityLabel={textC(language,'Set maximum quantity')} disabled={disabled||atMax} onPress={()=>{playSound('ui_tap');onChange(max)}} style={[s.maxBtn,(disabled||atMax)&&s.btnDisabled]}>
      <Text style={[s.maxText,(disabled||atMax)&&s.btnTextDisabled]}>{textC(language,'Max')}</Text>
    </Pressable>:null}
  </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
  row:{flexDirection:'row',alignItems:'center',gap:6},
  btn:{width:36,height:36,alignItems:'center',justifyContent:'center',backgroundColor:C.panel2,borderWidth:1,borderColor:C.lineStrong},
  btnLeft:{borderTopLeftRadius:8,borderBottomLeftRadius:8,borderRightWidth:0},
  btnRight:{borderTopRightRadius:8,borderBottomRightRadius:8,borderLeftWidth:0},
  btnDisabled:{opacity:.35},
  btnText:{...typography.bodyStrong,color:C.text,fontSize:18},
  btnTextDisabled:{color:C.disabled},
  display:{height:36,minWidth:40,alignItems:'center',justifyContent:'center',backgroundColor:C.bg,borderWidth:1,borderColor:C.lineStrong},
  value:{...typography.bodyStrong,color:C.accent},
  valueDisabled:{color:C.disabled},
  maxBtn:{height:36,paddingHorizontal:spacing.sm,alignItems:'center',justifyContent:'center',backgroundColor:C.panel2,borderWidth:1,borderColor:C.lineStrong,borderRadius:8},
  maxText:{...typography.caption,color:C.text,fontWeight:'700'},
});}
