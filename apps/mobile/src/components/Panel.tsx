import {type PropsWithChildren} from 'react';
import {StyleProp,StyleSheet,View,ViewStyle} from 'react-native';
import {radii,spacing} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

/** Quiet shared surface. Accent borders are reserved for meaningful emphasis. `flat` drops the box for a 2.0 divided section. */
export function Panel({children,accentColor,accentSurface,borderWidth=1,glowOpacity=0,flat=false,style}:PropsWithChildren<{accentColor?:string;accentSurface?:string;borderWidth?:number;glowOpacity?:number;flat?:boolean;style?:StyleProp<ViewStyle>}>){
  const C=useGameTheme();
  if(flat)return <View style={[s.flat,{borderTopColor:C.line},style]}>{children}</View>;
  return <View style={[s.panel,{backgroundColor:accentSurface??C.panel,borderColor:accentColor??C.line},accentColor&&{borderWidth,shadowColor:accentColor,shadowOpacity:glowOpacity,shadowRadius:8,shadowOffset:{width:0,height:0},elevation:glowOpacity>0?3:0},style]}>{children}</View>;
}
const s=StyleSheet.create({panel:{borderWidth:1,borderRadius:radii.md,padding:10,gap:6},flat:{borderTopWidth:1,paddingTop:spacing.sm,gap:6}});
