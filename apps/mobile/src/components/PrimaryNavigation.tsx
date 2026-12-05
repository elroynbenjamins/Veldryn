import {Animated,Easing,Platform,Pressable,StyleSheet,Text,useWindowDimensions,View} from 'react-native';
import {useEffect,useRef} from 'react';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {PrimaryNavigationIcon,type PrimaryNavigationDestination} from './PrimaryNavigationIcon';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {navigationText} from '../i18n/navigation';

export type NavigationBadge=number|'dot';

export function PrimaryNavigation<T extends PrimaryNavigationDestination>({destinations,active,labelFor,onNavigate,accentFor,badges,guidedDestination,reduceMotion=false}:{destinations:readonly T[];active?:T;labelFor:(destination:T)=>string;onNavigate:(destination:T)=>void;/** Per-tab accent for the selected marker, icon and label; the theme's selection colour when absent. */accentFor?:(destination:T)=>string;badges?:Partial<Record<T,NavigationBadge>>;guidedDestination?:T;reduceMotion?:boolean}){
 const language=useGameLanguage();
 const C=useGameTheme();
 const {width}=useWindowDimensions();
 const compactGermanNav=language==='de'&&width<=380;
 const {bottom}=useSafeAreaInsets();
 const bottomInset=Math.max(bottom,Platform.OS==='android'?8:4);
 // Pulse the guided tab so it reads as a next-step beacon, not a static border.
 const pulse=useRef(new Animated.Value(0)).current;
 useEffect(()=>{
  pulse.stopAnimation();
  if(!guidedDestination||reduceMotion){pulse.setValue(0);return;}
  const loop=Animated.loop(Animated.sequence([
   Animated.timing(pulse,{toValue:1,duration:720,easing:Easing.out(Easing.quad),useNativeDriver:false}),
   Animated.timing(pulse,{toValue:0,duration:720,easing:Easing.inOut(Easing.quad),useNativeDriver:false}),
  ]));
  loop.start();
  return()=>{loop.stop();pulse.setValue(0);};
 },[guidedDestination,reduceMotion,pulse]);
 const guidedOpacity=pulse.interpolate({inputRange:[0,1],outputRange:[0.35,1]});
 return <View accessibilityRole="tablist" style={[s.nav,{paddingBottom:bottomInset,backgroundColor:C.navBg,borderColor:C.line}]}>{destinations.map(item=>{const selected=active===item,accent=accentFor?.(item)??C.selectionLine,guided=guidedDestination===item,label=labelFor(item),badge=badges?.[item],badgeLabel=badge==='dot'?navigationText(language,'new activity'):typeof badge==='number'&&badge>0?navigationText(language,'{count} notifications',{count:badge}):'';return <Pressable key={item} accessibilityRole="tab" testID={'primary-'+item} accessibilityState={{selected}} accessibilityLabel={badgeLabel?`${label}, ${badgeLabel}`:label} onPress={()=>onNavigate(item)} style={({pressed})=>[s.item,compactGermanNav&&s.compactGermanItem,guided&&[s.guided,{borderColor:C.accent}],pressed&&s.pressed]}>
  {guided?<Animated.View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,s.guidedHalo,{borderColor:C.accent,opacity:guidedOpacity}]}/>:null}
  {selected&&<View pointerEvents="none" style={[s.mark,{backgroundColor:accent}]}/>}<View style={s.iconShell}><PrimaryNavigationIcon destination={item} active={selected} size={28} tint={accentFor?accent:undefined}/>{badge!==undefined&&badge!==0?<View style={[s.badge,{borderColor:C.navBg,backgroundColor:C.notification},badge==='dot'&&s.dotBadge]}><Text style={[s.badgeText,{color:C.notificationText}]}>{badge==='dot'?'':typeof badge==='number'?(badge>99?'99+':badge):''}</Text></View>:null}</View>
  <Text numberOfLines={2} textBreakStrategy="balanced" android_hyphenationFrequency="normal" style={[s.label,{color:selected?accent:C.muted,fontWeight:selected?'800':'600'}]}>{label}</Text>
 </Pressable>})}</View>;
}
const s=StyleSheet.create({
 nav:{flexDirection:'row',alignItems:'stretch',borderTopWidth:1,paddingHorizontal:0,paddingTop:0},
 item:{position:'relative',flex:1,minWidth:44,minHeight:50,alignItems:'center',justifyContent:'center',gap:1,paddingHorizontal:2,paddingVertical:3},compactGermanItem:{paddingHorizontal:1},guided:{borderWidth:1,borderRadius:8},guidedHalo:{borderWidth:2,borderRadius:8},pressed:{opacity:.76},mark:{position:'absolute',top:0,left:'22%',right:'22%',height:3,borderBottomLeftRadius:3,borderBottomRightRadius:3},iconShell:{position:'relative',width:34,height:28,alignItems:'center',justifyContent:'center',borderRadius:8},label:{width:'100%',fontSize:11,lineHeight:14,fontWeight:'600',textAlign:'center'},
 badge:{position:'absolute',right:-5,top:-3,minWidth:18,height:18,paddingHorizontal:3,borderRadius:9,borderWidth:2,borderColor:'transparent',alignItems:'center',justifyContent:'center'},dotBadge:{minWidth:10,width:10,height:10,borderRadius:5,paddingHorizontal:0,right:-2,top:0},badgeText:{fontSize:9,lineHeight:11,fontWeight:'900'}
});
