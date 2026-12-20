import {memo,type ReactNode} from 'react';
import {Animated,StyleSheet,View,type ImageSourcePropType} from 'react-native';
import {CelestialBorderLight} from './CelestialBorderLight';
import {FX_POINTS,LOOP_PHASE,SIGNATURE_PHASE,SIGNATURE_CURVE_PHASE,SIGNATURE_CURVE_ENERGY,shiftClosed,AWAKENING_CURVES} from '../../core/ultra-luxe-motion';
const GLOW=require('../../../assets/ascendant/shared/soft_glow.webp') as ImageSourcePropType;
const HAZE=require('../../../assets/ascendant/shared/drifting_haze.webp') as ImageSourcePropType;
const light=(_theme:'celestial')=>'#ffdf9b';
type Clock=Animated.Value;
type Common={clock:Clock;scale:number;theme:'celestial';particle:ImageSourcePropType};
const pos=(k:number,x:number,y:number,w:number,h:number)=>({position:'absolute' as const,left:x*k,top:y*k,width:w*k,height:h*k});
export function signatureEnergy(clock:Clock){return clock.interpolate({inputRange:[...SIGNATURE_CURVE_PHASE],outputRange:[...SIGNATURE_CURVE_ENERGY]});}
/** Distinct scene accents share the one native scene timeline. */
export function awakeningEnergy(clock:Clock,theme:Common['theme']){
 const curve=AWAKENING_CURVES[theme];
 return clock.interpolate({inputRange:curve.phase,outputRange:curve.energy});
}
function pulse(clock:Clock,index:number){
 return clock.interpolate({inputRange:[...LOOP_PHASE],outputRange:shiftClosed([.25,.65,.35,.9,.3,.65,.25,.45,.25],index)});
}
function Decorative({children}:{children:ReactNode}){
 return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>{children}</View>;
}
/** Theme-specific awakening layers. No full-screen flash; identities render above these. */
function SignatureAwakening({clock,scale:k,theme,particle}:Common){
 const energy=awakeningEnergy(clock,theme);
 const haloScale=clock.interpolate({inputRange:[...SIGNATURE_PHASE],outputRange:[.72,.72,1,1.38,1.15,.72]});
 return <Decorative>
  <Animated.View style={[StyleSheet.absoluteFill,{backgroundColor:'#03071d',opacity:Animated.multiply(energy,.12)}]}/>
  <Animated.Image source={GLOW} resizeMode="stretch" style={[pos(k,116,18,108,64),{tintColor:'#ffe1a0',opacity:Animated.multiply(energy,.95),transform:[{scale:haloScale}]}]}/>
  {[[119,42],[220,42],[151,22],[188,22]].map(([x,y],i)=><Animated.Image key={i} source={particle} resizeMode="contain" style={[pos(k,x,y,9,9),{opacity:energy,transform:[{scale:haloScale}]}]}/>)}
 </Decorative>;
}

/** Environment is mounted behind the identity plates. */
function UltraLuxeEnvironmentLayer({clock,scale:k,theme,particle}:Common){
 const energy=awakeningEnergy(clock,theme);
 const swell=clock.interpolate({inputRange:[...SIGNATURE_PHASE],outputRange:[.85,.85,1.2,1.5,1.12,.85]});
 const drift=clock.interpolate({inputRange:[0,.5,1],outputRange:[-5*k,5*k,-5*k]});
 const glow=clock.interpolate({inputRange:[...SIGNATURE_PHASE],outputRange:[.12,.12,.33,.65,.25,.12]});
 return <Decorative>
  <SignatureAwakening clock={clock} scale={k} theme={theme} particle={particle}/>
  <CelestialAlignmentLines clock={clock} scale={k}/>
  <Animated.Image source={HAZE} resizeMode="stretch" style={[pos(k,112,9,118,75),{tintColor:'#a9b8ff',opacity:glow,transform:[{scale:swell},{translateX:drift}]}]}/>
  <Animated.Image source={HAZE} resizeMode="stretch" style={[pos(k,237,46,77,112),{tintColor:light(theme),opacity:Animated.multiply(energy,.65),transform:[{scale:swell}]}]}/>
  {FX_POINTS.celestial.map(([x,y],i)=>{
   const size=i%3===0?9:6;
   const dy=clock.interpolate({inputRange:[...LOOP_PHASE],outputRange:shiftClosed([0,-3,-5,-2,1,3,4,2,0],i).map(v=>v*k)});
   const dx=clock.interpolate({inputRange:[0,.25,.5,.75,1],outputRange:[0,(i%2?4:-4)*k,(i%2?8:-8)*k,2*k,0]});
   return <Animated.Image key={i} source={particle} resizeMode="contain" style={[pos(k,x,y,size,size),{opacity:pulse(clock,i),transform:[{translateX:dx},{translateY:dy}]}]}/>;
  })}
  <Animated.Image source={GLOW} resizeMode="stretch" style={[pos(k,142,24,56,42),{tintColor:light(theme),opacity:Animated.multiply(energy,.95),transform:[{scale:swell}]}]}/>
 </Decorative>;
}
/** Fine constellation links illuminate during alignment, always behind identity. */
function CelestialAlignmentLines({clock,scale:k}:{clock:Clock;scale:number}){
 const energy=awakeningEnergy(clock,'celestial');
 const points=[[42,44],[79,27],[104,51],[128,32],[233,35],[278,30],[302,55]];
 return <>{[[0,1],[1,2],[2,3],[4,5],[5,6]].map(([a,b],i)=>{
  const [x,y]=points[a],[u,v]=points[b],length=Math.hypot(u-x,v-y),angle=Math.atan2(v-y,u-x)*180/Math.PI;
  return <Animated.View key={i} style={[pos(k,(x+u-length)/2,(y+v)/2,length,1.5),{backgroundColor:'#f8dca0',opacity:Animated.multiply(energy,.95),transform:[{rotate:angle+'deg'}]}]}/>;
 })}</>;
}

/** Closed perimeter paths and crest illumination, not over the readable identity area. */
function UltraLuxeRailLayer({clock,scale:k,theme,particle}:Common){
 return <CelestialBorderLight clock={clock} width={340*k} height={205*k} star={particle} showcase/>;
}
/** Full set visual reward. Extra crown motes only; never covers identity or guild. */
function UltraLuxeAscendantFlourishLayer({clock,scale:k,theme,particle}:Common){
 const energy=signatureEnergy(clock);
 const spread=clock.interpolate({inputRange:[...SIGNATURE_PHASE],outputRange:[0,0,3*k,11*k,6*k,0]});
 return <Decorative>
  {[[136,13],[203,13],[30,181],[309,181]].map(([x,y],i)=><Animated.Image key={i} source={particle} resizeMode="contain" style={[pos(k,x,y,9,9),{opacity:energy,transform:[{translateX:Animated.multiply(spread,i%2?1:-1)},{translateY:Animated.multiply(spread,i<2?.35:-.35)}]}]}/>)}
  <Animated.Image source={GLOW} resizeMode="stretch" style={[pos(k,133,0,74,32),{tintColor:light(theme),opacity:Animated.multiply(energy,.9)}]}/>
 </Decorative>;
}

// Stable clock, geometry and texture inputs avoid rebuilding native interpolation graphs.
export const UltraLuxeEnvironment=memo(UltraLuxeEnvironmentLayer);
export const UltraLuxeRail=memo(UltraLuxeRailLayer);
export const UltraLuxeAscendantFlourish=memo(UltraLuxeAscendantFlourishLayer);
