import type {ReactNode} from 'react';
import {ScrollView,StyleSheet,View} from 'react-native';
import {spacing} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {GameModalSurface} from './GameModalSurface';

/** A bounded, scrollable explanation. No timeout, forced animation or fixed bottom offset.
 * The shared modal surface owns the backdrop, the safe areas, the keyboard and
 * the raised panel colour, so this shell only arranges the body and its footer.
 * The surface keeps its own padding off so the footer rule can reach the edges. */
export function OnboardingModalShell({children,footer,onClose,reduceMotion=true,contentKey}:{children:ReactNode;footer:ReactNode;onClose:()=>void;reduceMotion?:boolean;contentKey?:string}){
 const C=useGameTheme();
 return <GameModalSurface visible onClose={onClose} presentation="dialog" reduceMotion={reduceMotion} surfaceStyle={[s.surface,{borderColor:C.selectionLine}]}>
  <ScrollView key={contentKey} style={s.scroll} contentContainerStyle={s.content} bounces={false} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>{children}</ScrollView>
  <View style={[s.footer,{borderColor:C.line}]}>{footer}</View>
 </GameModalSurface>;
}
const s=StyleSheet.create({surface:{maxWidth:460,padding:0,overflow:'hidden'},scroll:{flexShrink:1,minHeight:0},content:{padding:spacing.md,gap:spacing.sm},footer:{flexShrink:0,padding:spacing.sm,borderTopWidth:1}});
