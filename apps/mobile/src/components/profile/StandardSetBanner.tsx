import {memo,useMemo,useState,type ReactNode} from 'react';
import {Animated,Image,StyleSheet,Text,View,type ImageSourcePropType} from 'react-native';
import {useCosmeticMotionPolicy,useLoopProgress} from '../anim/motion';
import {STANDARD_SET_BANNER_LOOP_MS,STANDARD_SET_BANNER_RIM,STANDARD_SET_BANNER_RIM_PHASE,STANDARD_SET_BANNER_SHEEN,standardSetBannerLayout,type BannerRect,type StandardSetBannerTheme} from '../../core/standard-set-banner';

const GLOSS=require('../../../assets/ascendant/shared/luxe_gloss.webp') as ImageSourcePropType;
const RULE=require('../../../assets/ascendant/shared/luxe_rule.webp') as ImageSourcePropType;
const SHEEN=require('../../../assets/ascendant/shared/luxe_sheen.webp') as ImageSourcePropType;
const SOFT=require('../../../assets/ascendant/shared/soft_glow.webp') as ImageSourcePropType;

type Props={theme:StandardSetBannerTheme;active:boolean;reduceMotion:boolean;portrait:ReactNode;identity:ReactNode;combatPower?:number;guild?:ReactNode};
/** The identity of a standard animated set: one tall banner over the calm centre of its
 * scene. Text never moves; motion is a light sweep and a breathing rim on the plate. */
export const StandardSetBanner=memo(function StandardSetBanner({theme:t,active,reduceMotion,portrait,identity,combatPower,guild}:Props){
 const [size,setSize]=useState<{w:number;h:number}>();
 const {running}=useCosmeticMotionPolicy(active,reduceMotion);
 const clock=useLoopProgress(STANDARD_SET_BANNER_LOOP_MS,running);
 const b=useMemo(()=>size?standardSetBannerLayout(size.w,size.h):undefined,[size]);
 const motion=useMemo(()=>running&&b?{
  rim:clock.interpolate({inputRange:STANDARD_SET_BANNER_RIM_PHASE,outputRange:STANDARD_SET_BANNER_RIM}),
  sheenOpacity:clock.interpolate({inputRange:[...STANDARD_SET_BANNER_SHEEN.phase],outputRange:[...STANDARD_SET_BANNER_SHEEN.opacity]}),
  sheenX:clock.interpolate({inputRange:[...STANDARD_SET_BANNER_SHEEN.phase],outputRange:STANDARD_SET_BANNER_SHEEN.travel.map(u=>-70*b.k+u*(b.plate.w+90*b.k))}),
 }:undefined,[running,clock,b]);
 const box=(r:BannerRect)=>({position:'absolute' as const,left:r.x,top:r.y,width:r.w,height:r.h});
 const k=b?.k??1,line=Math.max(1,k);
 return <View pointerEvents="box-none" style={StyleSheet.absoluteFill} onLayout={e=>{const {width:w,height:h}=e.nativeEvent.layout;setSize(v=>v&&v.w===w&&v.h===h?v:{w,h});}}>
  {b?<>
   <Image accessible={false} source={SOFT} resizeMode="stretch" fadeDuration={0} style={[box({x:b.plate.x-34*k,y:b.plate.y-20*k,w:b.plate.w+68*k,h:b.plate.h+40*k}),s.shadow]}/>
   <View pointerEvents="none" accessible={false} style={[box(b.plate),s.clip,{backgroundColor:t.fill,borderColor:t.accent,borderWidth:line,borderRadius:t.radius*k}]}>
    <Image accessible={false} source={GLOSS} resizeMode="stretch" fadeDuration={0} style={[s.gloss,{tintColor:t.accent}]}/>
    {motion?<Animated.Image accessible={false} source={SHEEN} resizeMode="stretch" fadeDuration={0} style={{position:'absolute',left:0,top:-6*k,width:56*k,height:b.plate.h+12*k,tintColor:t.rim,opacity:motion.sheenOpacity,transform:[{translateX:motion.sheenX},{skewX:'-16deg'}]}}/>:null}
   </View>
   {motion?<Animated.View pointerEvents="none" accessible={false} style={[box(b.plate),{borderColor:t.rim,borderWidth:line,borderRadius:t.radius*k,opacity:motion.rim}]}/>
    :<View pointerEvents="none" accessible={false} style={[box(b.plate),{borderColor:t.rim,borderWidth:line,borderRadius:t.radius*k,opacity:.5}]}/>}
   <Image accessible={false} source={SOFT} resizeMode="stretch" fadeDuration={0} style={[box({x:b.portrait.x-7*k,y:b.portrait.y-7*k,w:b.portrait.w+14*k,h:b.portrait.h+14*k}),{tintColor:t.accent,opacity:.34}]}/>
   <View style={[box(b.portrait),s.clip,{borderColor:t.accent,borderWidth:1.5*k,borderRadius:t.portraitRadius*k,backgroundColor:t.fill}]}>{portrait}</View>
   <View style={[box(b.identity),s.identity]}>{identity}</View>
   {combatPower!==undefined||guild!=null?<Image accessible={false} source={RULE} resizeMode="stretch" fadeDuration={0} style={[box(b.rule),{tintColor:t.accent,opacity:.6}]}/>:null}
   {combatPower!==undefined?<View style={[box(guild!=null?b.power:{...b.power,h:b.power.h+b.guild.h}),s.center]}>
    <Text numberOfLines={1} maxFontSizeMultiplier={1} style={[s.power,{fontSize:12.5*k,lineHeight:16*k}]}><Text style={{color:t.accent,fontSize:8.5*k,letterSpacing:.6*k}}>CP </Text>{combatPower.toLocaleString()}</Text>
   </View>:null}
   {guild!=null?<View style={[box(combatPower!==undefined?b.guild:{...b.power,h:b.power.h+b.guild.h}),s.center]}>{guild}</View>:null}
  </>:null}
 </View>;
});
const s=StyleSheet.create({
 clip:{overflow:'hidden'},
 shadow:{tintColor:'#04050b',opacity:.6},
 gloss:{position:'absolute',left:0,top:0,width:'100%',height:'58%',opacity:.14},
 identity:{overflow:'hidden',justifyContent:'center',alignItems:'center'},
 center:{alignItems:'center',justifyContent:'center',overflow:'hidden'},
 power:{color:'#ffffff',fontWeight:'800',includeFontPadding:false},
});
