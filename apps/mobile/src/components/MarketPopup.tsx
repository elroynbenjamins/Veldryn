import type {ReactNode} from 'react';
import {ScrollView,Text,View} from 'react-native';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {GoldIcon} from './GoldIcon';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';

/** The one window of the Player Market: what it is about on top, the choice in the middle, the buttons always in reach.
 * A refusal is shown in here, because the screen behind it is covered. */
export function MarketPopup({title,eyebrow,titleColor,icon,error,busy,hidden=false,reduceMotion,onClose,children,footer}:{
 title:string;eyebrow?:string;titleColor?:string;icon:ReactNode;error?:string;busy:boolean;/** Out of sight but not forgotten: another window is in front. */hidden?:boolean;reduceMotion?:boolean;
 onClose:()=>void;children:ReactNode;footer?:ReactNode;
}){
 const C=useGameTheme(),close=()=>{if(!busy)onClose();};
 return <GameModalSurface visible={!hidden} presentation="dialog" reduceMotion={reduceMotion} onClose={close}>
  <GameModalHeader title={title} eyebrow={eyebrow} titleColor={titleColor} domain="social" leading={icon} closeDisabled={busy} onClose={close}/>
  <ScrollView style={{flexGrow:0,flexShrink:1}} contentContainerStyle={{gap:spacing.sm,paddingTop:spacing.sm}} keyboardShouldPersistTaps="handled"
   showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>{children}</ScrollView>
  {error?<Text accessibilityRole="alert" style={{...typography.caption,color:C.warning,paddingTop:spacing.sm}}>{error}</Text>:null}
  {footer?<View style={{gap:spacing.sm,paddingTop:spacing.md}}>{footer}</View>:null}
 </GameModalSurface>;
}

/** Lowest to highest price. One number when they are the same. */
export function GoldRange({low,high,format,size=14,color}:{low:number|null|undefined;high?:number|null;format:(value:number)=>string;size?:number;color?:string}){
 const C=useGameTheme();
 const text={...typography.bodyStrong,color:color??C.text,fontVariant:['tabular-nums' as const]};
 if(typeof low!=='number')return <Text style={text}>—</Text>;
 return <View style={{flexDirection:'row',alignItems:'center',gap:4}}>
  <GoldIcon size={size}/>
  <Text style={text}>{format(low)}{typeof high==='number'&&high>low?' – '+format(high):''}</Text>
 </View>;
}
