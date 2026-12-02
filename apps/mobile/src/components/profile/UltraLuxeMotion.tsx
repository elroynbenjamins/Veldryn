import {memo,type ReactNode} from 'react';
import {Animated,StyleSheet,View,type ImageSourcePropType} from 'react-native';
import {CelestialBorderLight} from './CelestialBorderLight';
import {DraconicBorderLight} from './DraconicBorderLight';
import {FX_POINTS,LOOP_PHASE,ORBIT_X,ORBIT_Y,SIGNATURE_PHASE,SIGNATURE_CURVE_PHASE,SIGNATURE_CURVE_ENERGY,shiftClosed,PET_IDLE_PHASE,PET_IDLE_POSES,AWAKENING_CURVES,AWAKENING_PET_LIFT,type PetIdleKind} from '../../core/ultra-luxe-motion';
const GLOW=require('../../../assets/ascendant/shared/soft_glow.webp') as ImageSourcePropType;
const HAZE=require('../../../assets/ascendant/shared/drifting_haze.webp') as ImageSourcePropType;
const light=(theme:'celestial'|'draconic')=>theme==='celestial'?'#ffdf9b':'#ff6928';
type Clock=Animated.Value;
type Common={clock:Clock;scale:number;theme:'celestial'|'draconic';particle:ImageSourcePropType};
const pos=(k:number,x:number,y:number,w:number,h:number)=>({position:'absolute' as const,left:x*k,top:y*k,width:w*k,height:h*k});
export function signatureEnergy(clock:Clock){return clock.interpolate({inputRange:[...SIGNATURE_CURVE_PHASE],outputRange:[...SIGNATURE_CURVE_ENERGY]});}
/** Distinct scene accents share the one native scene timeline. */
export function awakeningEnergy(clock:Clock,theme:Common['theme']){
 const curve=AWAKENING_CURVES[theme];
 return clock.interpolate({inputRange:curve.phase,outputRange:curve.energy});
}
export function awakeningPetLift(clock:Clock,k:number,theme:Common['theme']){
 return Animated.multiply(awakeningEnergy(clock,theme),-AWAKENING_PET_LIFT[theme]*k);
}
/** Reuse the scene clock: no JS frame updates or independent pet timers. */
export function petIdleMotion(clock:Clock,k:number,kind:PetIdleKind){
 const frames=PET_IDLE_POSES[kind], inputRange=PET_IDLE_PHASE;
 const channel=(key:'lift'|'scaleX'|'scaleY'|'glow',factor=1)=>clock.interpolate({inputRange,outputRange:frames.map(p=>p[key]*factor)});
 return {lift:channel('lift',k),scaleX:channel('scaleX'),scaleY:channel('scaleY'),glow:channel('glow'),
 tilt:clock.interpolate({inputRange,outputRange:frames.map(p=>p.tilt+'deg')})};
}
function pulse(clock:ReturnType<typeof Animated.modulo>,index:number){
 return clock.interpolate({inputRange:[...LOOP_PHASE],outputRange:shiftClosed([.25,.65,.35,.9,.3,.65,.25,.45,.25],index)});
}
function Decorative({children}:{children:ReactNode}){
 return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>{children}</View>;
}
/** Theme-specific awakening layers. No full-screen flash; identities render above these. */
function SignatureAwakening({clock,scale:k,theme,particle}:Common){
 const celestial=theme==='celestial',energy=awakeningEnergy(clock,theme);
 const haloScale=clock.interpolate({inputRange:[...SIGNATURE_PHASE],outputRange:[.72,.72,1,1.38,1.15,.72]});
 const ascent=clock.interpolate({inputRange:[...SIGNATURE_PHASE],outputRange:[0,0,-5*k,-35*k,-12*k,0]});
 if(celestial)return <Decorative>
  <Animated.View style={[StyleSheet.absoluteFill,{backgroundColor:'#03071d',opacity:Animated.multiply(energy,.12)}]}/>
  <Animated.Image source={GLOW} resizeMode="stretch" style={[pos(k,116,18,108,64),{tintColor:'#ffe1a0',opacity:Animated.multiply(energy,.95),transform:[{scale:haloScale}]}]}/>
  {[[119,42],[220,42],[151,22],[188,22]].map(([x,y],i)=><Animated.Image key={i} source={particle} resizeMode="contain" style={[pos(k,x,y,9,9),{opacity:energy,transform:[{scale:haloScale}]}]}/>)}
 </Decorative>;
 return <Decorative>
  <Animated.Image source={HAZE} resizeMode="stretch" style={[pos(k,244,35,68,107),{tintColor:'#ff6b29',opacity:Animated.multiply(energy,.85),transform:[{translateY:ascent},{scale:haloScale}]}]}/>
  <Animated.Image source={GLOW} resizeMode="stretch" style={[pos(k,221,122,91,55),{tintColor:'#ffb347',opacity:Animated.multiply(energy,.8),transform:[{scale:haloScale}]}]}/>
  {[[243,79],[263,65],[287,86],[303,105]].map(([x,y],i)=><Animated.Image key={i} source={particle} resizeMode="contain" style={[pos(k,x,y,8,8),{opacity:energy,transform:[{translateY:ascent}]}]}/>)}
 </Decorative>;
}

/** Environment is mounted behind the identity plates, in all pet modes. */
function UltraLuxeEnvironmentLayer({clock,scale:k,theme,particle}:Common){
 const celestial=theme==='celestial',energy=awakeningEnergy(clock,theme);
 // Two celestial or three draconic closed passes per signature, on the same parent clock.
 const emberClock=Animated.modulo(Animated.multiply(clock,celestial?2:3),1);
 const swell=clock.interpolate({inputRange:[...SIGNATURE_PHASE],outputRange:[.85,.85,1.2,1.5,1.12,.85]});
 const drift=clock.interpolate({inputRange:[0,.5,1],outputRange:[-5*k,5*k,-5*k]});
 const glow=clock.interpolate({inputRange:[...SIGNATURE_PHASE],outputRange:[.12,.12,.33,.65,.25,.12]});
 return <Decorative>
  <SignatureAwakening clock={clock} scale={k} theme={theme} particle={particle}/>
  {celestial?<CelestialAlignmentLines clock={clock} scale={k}/>:<DraconicHeatChannels clock={clock} scale={k}/>}
  <Animated.Image source={HAZE} resizeMode="stretch" style={[pos(k,112,9,118,75),{tintColor:celestial?'#a9b8ff':'#a95c48',opacity:glow,transform:[{scale:swell},{translateX:drift}]}]}/>
  <Animated.Image source={HAZE} resizeMode="stretch" style={[pos(k,237,46,77,112),{tintColor:light(theme),opacity:Animated.multiply(energy,.65),transform:[{scale:swell}]}]}/>
  {FX_POINTS[theme].map(([x,y],i)=>{
   const size=celestial?(i%3===0?12:8):(i%3===0?13:9);
   const dy=emberClock.interpolate({inputRange:[...LOOP_PHASE],outputRange:shiftClosed(celestial?[0,-6,-10,-4,2,6,8,4,0]:[0,-10,-20,-30,-38,-30,-18,-8,0],i).map(v=>v*k)});
   const dx=emberClock.interpolate({inputRange:[0,.25,.5,.75,1],outputRange:[0,(i%2?4:-4)*k,(i%2?8:-8)*k,2*k,0]});
   return <Animated.Image key={i} source={particle} resizeMode="contain" style={[pos(k,x,y,size,size),{opacity:Animated.add(celestial?.14:.22,Animated.multiply(pulse(emberClock,i),celestial?.86:.78)),transform:[{translateX:dx},{translateY:dy}]}]}/>;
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
/** Narrow molten streaks and a rising heat plume in the open right-side scenery.
 * Layered authored ember/glow art supplies the texture; these are light channels, not smoke simulation. */
function DraconicHeatChannels({clock,scale:k}:{clock:Clock;scale:number}){
 const energy=awakeningEnergy(clock,'draconic');
 const lift=clock.interpolate({inputRange:[...SIGNATURE_PHASE],outputRange:[0,0,-7*k,-23*k,-9*k,0]});
 return <>{[[227,174,29,-50],[261,177,31,-68],[292,169,27,-58]].map(([x,y,w,angle],i)=>
  <Animated.Image key={i} source={GLOW} resizeMode="stretch" style={[pos(k,x,y,w,9),{tintColor:'#ff782c',opacity:Animated.multiply(energy,.9),transform:[{translateY:lift},{rotate:angle+'deg'},{scaleX:clock.interpolate({inputRange:[...SIGNATURE_PHASE],outputRange:[.65,.65,.95,1.3,.8,.65]})}]}]}/>
 )}</>;
}

/** Closed perimeter paths and crest illumination, not over the readable identity area. */
function UltraLuxeRailLayer({clock,scale:k,theme,particle}:Common){
 if(theme==='celestial')return <CelestialBorderLight clock={clock} width={340*k} height={205*k} star={particle} showcase/>;
 return <DraconicBorderLight clock={clock} width={340*k} height={205*k} ember={particle} showcase/>;
}
/** Matching pet only, synchronized with the same native clock. */
function UltraLuxePetAuraLayer({clock,scale:k,theme,particle}:Common){
 const celestial=theme==='celestial',cx=celestial?279:266,cy=147,rx=celestial?27:33,ry=celestial?8:6;
 const energy=awakeningEnergy(clock,theme);
 const orbitClock=Animated.modulo(Animated.multiply(clock,celestial?3:4),1);
 return <Decorative>
  <Animated.Image source={GLOW} resizeMode="stretch" style={[pos(k,cx-34,112,68,36),{tintColor:light(theme),opacity:Animated.multiply(energy,.85)}]}/>
  {[0,4].map(offset=>{
   const x=orbitClock.interpolate({inputRange:[...LOOP_PHASE],outputRange:shiftClosed(ORBIT_X,offset).map(v=>v*rx*k*(celestial?1:-1))});
   const y=orbitClock.interpolate({inputRange:[...LOOP_PHASE],outputRange:shiftClosed(ORBIT_Y,offset).map(v=>v*ry*k)});
   const opacity=orbitClock.interpolate({inputRange:[...LOOP_PHASE],outputRange:shiftClosed([.75,.36,.2,.36,.75,1,1,1,.75],offset)});
   return <Animated.Image key={offset} source={particle} resizeMode="contain" style={[pos(k,cx-4,cy-4,8,8),{opacity,transform:[{translateX:x},{translateY:y}]}]}/>;
  })}
 </Decorative>;
}

/** Full five-piece visual reward. Extra crown motes only; never covers identity or guild. */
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
export const UltraLuxePetAura=memo(UltraLuxePetAuraLayer);
export const UltraLuxeAscendantFlourish=memo(UltraLuxeAscendantFlourishLayer);
