import {useRef,useState,type ReactNode} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,View,useWindowDimensions,type StyleProp,type ViewStyle} from 'react-native';
import {radii,spacing,touchTargetMin,touchTargetPreferred,typography} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {compactGermanButtonLabel} from '../i18n/german-ui-layout';
import {playSound} from '../storage/audio';

type Tone='primary'|'secondary'|'danger';
type ButtonColors={backgroundColor:string;borderColor:string;textColor:string};
type Props={title:string;onPress:()=>unknown;disabled?:boolean;loading?:boolean;selected?:boolean;tone?:Tone;compact?:boolean;colors?:ButtonColors;style?:StyleProp<ViewStyle>;accessibilityLabel?:string;testID?:string;icon?:ReactNode;iconLabel?:string;onLongPress?:()=>void};
export function GameButton({title,onPress,disabled=false,loading=false,selected,tone='primary',compact=false,colors,style,accessibilityLabel,testID,icon,iconLabel,onLongPress}:Props){
  const C=useGameTheme();
  const language=useGameLanguage();
  const {width,fontScale}=useWindowDimensions();
  // Only compact German controls with long labels on narrow screens. Keep wrapping and accessibility scaling.
  const compactGermanLabel=compactGermanButtonLabel(language,width,fontScale,compact,title);
  const [focused,setFocused]=useState(false),[pending,setPending]=useState(false);
  const pendingRef=useRef(false);
  const inactive=disabled||loading||pending;
  const execute=()=>{
    if(inactive||pendingRef.current)return;
    pendingRef.current=true;
    playSound('ui_tap');
    try{
      const result=onPress();
      if(result&&typeof (result as PromiseLike<unknown>).then==='function'){
        setPending(true);
        void Promise.resolve(result).catch(error=>{
          // Callers can display contextual errors; never leave a rejected promise unhandled.
          console.warn('[GameButton] Action failed',error);
        }).finally(()=>{pendingRef.current=false;setPending(false)});
      }else{pendingRef.current=false;}
    }catch(error){pendingRef.current=false;throw error;}
  };
  const toneStyle=colors??(tone==='primary'?{borderColor:C.primaryButtonBorder,backgroundColor:C.primaryButton}:tone==='danger'?{borderColor:C.dangerButtonBorder,backgroundColor:C.dangerButton}:{borderColor:C.secondaryButtonBorder,backgroundColor:C.secondaryButton});
  const labelColor=colors?.textColor??(tone==='primary'?C.primaryButtonText:tone==='danger'?C.dangerButtonText:C.secondaryButtonText);
  const selectedStyle=selected?{borderColor:C.selectionLine,backgroundColor:tone==='secondary'?C.selection:toneStyle.backgroundColor}:undefined;
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel??title} accessibilityState={{disabled:inactive,busy:loading||pending,selected}}
    disabled={inactive} onPress={execute} onLongPress={onLongPress} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
    style={({pressed})=>[s.button,compact&&s.compact,toneStyle,selectedStyle,style,focused&&{borderColor:C.selectionLine},pressed&&!inactive&&s.pressed,inactive&&!loading&&!pending&&s.disabled]}>
    {(loading||pending)&&<View pointerEvents="none" style={s.spinner}><ActivityIndicator color={labelColor} size="small"/></View>}
    {icon?<View accessible={false} importantForAccessibility="no-hide-descendants" style={{opacity:loading||pending?0:1}}>{icon}</View>:null}
    {(!icon||iconLabel)?<Text textBreakStrategy="balanced" android_hyphenationFrequency="normal" style={[s.label,compactGermanLabel&&s.compactGermanLabel,{color:labelColor,opacity:loading||pending?0:1}]}>{icon?iconLabel:title}</Text>:null}
  </Pressable>;
}
const s=StyleSheet.create({
  button:{minHeight:touchTargetPreferred,minWidth:0,maxWidth:'100%',paddingHorizontal:spacing.md,paddingVertical:10,justifyContent:'center',alignItems:'center',flexDirection:'row',gap:8,borderWidth:1,borderRadius:radii.md},compact:{minHeight:touchTargetMin,paddingHorizontal:spacing.sm,paddingVertical:7,borderRadius:radii.md},
  spinner:{position:'absolute',top:0,bottom:0,left:0,right:0,alignItems:'center',justifyContent:'center'},pressed:{opacity:.76},disabled:{opacity:.45},label:{...typography.bodyStrong,textAlign:'center',flexShrink:1,includeFontPadding:false,textAlignVertical:'center'},compactGermanLabel:{fontSize:13,lineHeight:19},
});
