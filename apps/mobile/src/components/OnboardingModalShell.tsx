import type {ReactNode} from 'react';
import {Modal,ScrollView,StyleSheet,View,useWindowDimensions} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {radii,spacing} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

/** A bounded, scrollable explanation. No timeout, forced animation or fixed bottom offset. */
export function OnboardingModalShell({children,footer,onClose,reduceMotion=true,contentKey}:{children:ReactNode;footer:ReactNode;onClose:()=>void;reduceMotion?:boolean;contentKey?:string}){
 const C=useGameTheme(),{height}=useWindowDimensions(),insets=useSafeAreaInsets();
 const verticalSpace=height<420?8:16;
 const maxHeight=Math.max(80,height-insets.top-insets.bottom-verticalSpace*2);
 return <Modal transparent visible animationType={reduceMotion?'none':'fade'} onRequestClose={onClose}>
  <View style={[s.backdrop,{paddingTop:insets.top+verticalSpace,paddingBottom:insets.bottom+verticalSpace}]}>
   <View accessibilityViewIsModal onAccessibilityEscape={onClose} style={[s.card,{maxHeight,backgroundColor:C.panel,borderColor:C.selectionLine}]}>
    <ScrollView key={contentKey} style={s.scroll} contentContainerStyle={s.content} bounces={false} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>{children}</ScrollView>
    <View style={[s.footer,{borderColor:C.line}]}>{footer}</View>
   </View>
  </View>
 </Modal>;
}
const s=StyleSheet.create({backdrop:{flex:1,justifyContent:'center',paddingHorizontal:16,backgroundColor:'rgba(0,0,0,.48)'},card:{width:'100%',maxWidth:460,alignSelf:'center',borderWidth:1,borderRadius:radii.md,overflow:'hidden'},scroll:{flexShrink:1,minHeight:0},content:{padding:spacing.md,gap:spacing.sm},footer:{flexShrink:0,padding:spacing.sm,borderTopWidth:1}});
