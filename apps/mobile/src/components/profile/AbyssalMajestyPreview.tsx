import {doubleProfilePaths} from '../../core/profile-effect-density';
import {memo,useMemo,useState,type ReactNode} from 'react';
import {Animated,Image,StyleSheet,View,useWindowDimensions,type ImageSourcePropType} from 'react-native';
import {useCosmeticMotionPolicy,useLoopProgress} from '../anim/motion';
import {AbyssalBorderLight} from './AbyssalBorderLight';
import {UltraLuxeIdentityMotionProvider} from './UltraLuxeIdentityMotion';
import {ABYSSAL_BOXES as B,ABYSSAL_STAGE as S,ABYSSAL_BUDGET as Q,ABYSSAL_CYCLE_MS,ABYSSAL_MOTE_PATHS,abyssalAwakeningCurve,abyssalStageSupported} from '../../core/abyssal-showcase-layout';

/** Review component only. All artwork is supplied by its caller; no release registration. */
export type AbyssalSceneAssets={
 background:ImageSourcePropType;border:ImageSourcePropType;
 tide:ImageSourcePropType;mote:ImageSourcePropType;aura:ImageSourcePropType;
};
type Props={assets:AbyssalSceneAssets;alternatePetSource?:ImageSourcePropType;petAccessibilityLabel?:string;portrait:ReactNode;identity:ReactNode;badges?:ReactNode;guild?:ReactNode;fallback:ReactNode;fullSet?:boolean;active?:boolean;reduceMotion?:boolean};
const CURVE=abyssalAwakeningCurve();
const pos=(k:number,x:number,y:number,w:number,h:number)=>({position:'absolute' as const,left:x*k,top:y*k,width:w*k,height:h*k});
const box=(k:number,b:{x:number;y:number;w:number;h:number})=>pos(k,b.x,b.y,b.w,b.h);

const Decorative=memo(function Decorative({children}:{children:ReactNode}){
 return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>{children}</View>;
});
const AbyssalTide=memo(function AbyssalTide({clock,k,assets}:{clock:Animated.Value;k:number;assets:AbyssalSceneAssets}){
 const motion=useMemo(()=>{
  const opacity=clock.interpolate({inputRange:CURVE.phase,outputRange:CURVE.energy.map(e=>.14+.55*e)});
  const rise=clock.interpolate({inputRange:CURVE.phase,outputRange:CURVE.energy.map(e=>-9*k*e)});
  const motes=doubleProfilePaths(ABYSSAL_MOTE_PATHS).map((p,i)=>{
   const inputRange=p.map((_,j)=>j/(p.length-1));
   return {x:clock.interpolate({inputRange,outputRange:p.map(([x])=>x*k)}),y:clock.interpolate({inputRange,outputRange:p.map(([,y])=>y*k)}),opacity:clock.interpolate({inputRange:CURVE.phase,outputRange:CURVE.energy.map(e=>.38+e*(.42-(i%3)*.04))})};
  });
  return {opacity,rise,motes};
 },[clock,k]);
 const r=Q.moteRadius;
 return <Decorative>
  <Animated.Image source={assets.tide} fadeDuration={0} resizeMode="stretch" style={[pos(k,226,28,84,140),{opacity:motion.opacity,transform:[{translateY:motion.rise}]}]}/>
  {motion.motes.map((m,i)=><Animated.Image key={i} source={assets.mote} fadeDuration={0} resizeMode="contain" style={[pos(k,-r,-r,2*r,2*r),{opacity:m.opacity,transform:[{translateX:m.x},{translateY:m.y}]}]}/>)}
 </Decorative>;
});
export const AbyssalMajestyPreview=memo(function AbyssalMajestyPreview({assets,alternatePetSource,petAccessibilityLabel,portrait,identity,badges,guild,fallback,fullSet=false,active=false,reduceMotion=false}:Props){
 const [width,setWidth]=useState(0),{fontScale}=useWindowDimensions();
 const supported=abyssalStageSupported(width,fontScale);
 const {running}=useCosmeticMotionPolicy(active&&supported,reduceMotion);
 const clock=useLoopProgress(ABYSSAL_CYCLE_MS,running);
 const k=width/S.width,verifiedFullSet=fullSet;
 return <View style={s.outer} onLayout={e=>{const next=e.nativeEvent.layout.width;setWidth(old=>Math.abs(old-next)<.5?old:next);}}>
  {!supported?fallback:<View style={[s.card,{height:S.height*k}]}>
   <Decorative>
    <Image source={assets.background} fadeDuration={0} resizeMode="cover" style={s.fill}/>
    {running?<AbyssalTide clock={clock} k={k} assets={assets}/>:null}
    {alternatePetSource?<Image source={alternatePetSource} fadeDuration={0} resizeMode="contain" style={box(k,B.alternate)}/>:null}
   </Decorative>
   {alternatePetSource&&petAccessibilityLabel?<View accessible accessibilityLabel={petAccessibilityLabel} pointerEvents="none" style={box(k,B.alternate)}/>:null}
   <View style={[box(k,B.plate),s.plate]}/>
   <View style={[box(k,B.portrait),s.portrait]}>{portrait}</View>
   <UltraLuxeIdentityMotionProvider clock={clock} fullSet={verifiedFullSet} active={running}>
    <View style={[box(k,B.identity),s.protected]}>{identity}</View>
   </UltraLuxeIdentityMotionProvider>
   {badges?<View style={[box(k,B.badges),s.badges]}>{badges}</View>:null}
   {guild?<View style={[box(k,B.guild),s.guild]}>{guild}</View>:null}
   <Decorative><Image source={assets.border} fadeDuration={0} resizeMode="stretch" style={s.fill}/>{running?<AbyssalBorderLight clock={clock} width={width} height={S.height*k} art={assets} showcase fullSet={verifiedFullSet}/>:null}</Decorative>
  </View>}
 </View>;
});
const s=StyleSheet.create({
 outer:{width:'100%',maxWidth:480,alignSelf:'center'},
 card:{width:'100%',position:'relative',overflow:'hidden',backgroundColor:'#05151c'},
 fill:{...StyleSheet.absoluteFill,width:'100%',height:'100%'},
 plate:{backgroundColor:'#071e29',borderColor:'#478e92',borderWidth:1,borderRadius:6},
 portrait:{backgroundColor:'#091b24',borderColor:'#72c9c3',borderWidth:1,borderRadius:5},
 protected:{overflow:'hidden'},
 badges:{justifyContent:'center',alignItems:'flex-start'},
 guild:{backgroundColor:'#10313b',borderColor:'#478e92',borderWidth:1,borderRadius:4,alignItems:'stretch',justifyContent:'center'},
});
