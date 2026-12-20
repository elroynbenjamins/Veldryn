import {LuxeBackdrop,LuxeIdentityCard,LuxeShowcasePet,LUXE_CARD_THEMES} from './LuxeIdentityCard';
import {LuxeShowcaseAccents} from './LuxeShowcaseAccents';
import {luxeShowcaseCard,luxeShowcasePetBox,luxeShowcaseSide} from '../../core/luxe-showcase-identity-layout';
import {LOOP_NATIVE_DRIVER,useCosmeticMotionPolicy} from '../anim/motion';
import {DraconicBorderLight} from './DraconicBorderLight';
import {ULTRA_LUXE_CYCLE_MS} from '../../core/ultra-luxe-motion';
import {LuxeSignatureLighting} from './LuxeSignatureLighting';
import {UltraLuxeEnvironment,UltraLuxeRail,UltraLuxeAscendantFlourish} from './UltraLuxeMotion';
import {useEffect,useState,type ReactNode} from 'react';
import {Animated,Easing,Image,StyleSheet,View,useWindowDimensions,type ImageSourcePropType} from 'react-native';
import {DRACONIC_STAGE as S,draconicStageSupported} from '../../core/draconic-showcase-layout';

const LUXE_GLOW=require('../../../assets/ascendant/shared/soft_glow.webp') as ImageSourcePropType;
export type DraconicSceneAssets={
 background:ImageSourcePropType;border:ImageSourcePropType;ember:ImageSourcePropType;
};
type Props={assets:DraconicSceneAssets;alternatePetSource?:ImageSourcePropType;petAccessibilityLabel?:string;portrait:ReactNode;identity:ReactNode;combatPower?:number;badges?:ReactNode;guild?:ReactNode;fallback:ReactNode;fullSet?:boolean;active?:boolean;reduceMotion?:boolean;
 /** Review tooling only: an externally driven 0..1 scene clock. */
 reviewClock?:Animated.Value};

function useEmberClock(active:boolean,reduceMotion:boolean){
 const [clock]=useState(()=>new Animated.Value(0));
 const {running}=useCosmeticMotionPolicy(active,reduceMotion);
 useEffect(()=>{
  clock.stopAnimation();clock.setValue(0);
  if(!running)return;
  const loop=Animated.loop(Animated.timing(clock,{toValue:1,duration:ULTRA_LUXE_CYCLE_MS,easing:Easing.linear,useNativeDriver:LOOP_NATIVE_DRIVER,isInteraction:false}));
  loop.start();return()=>{loop.stop();clock.stopAnimation();};
 },[running,clock]);
 return {clock,running};
}
export function DraconicDominionPreview({assets,alternatePetSource,petAccessibilityLabel,portrait,identity,combatPower,badges,guild,fallback,fullSet=false,active=false,reduceMotion=false,reviewClock}:Props){
 const [width,setWidth]=useState(0),{fontScale}=useWindowDimensions();
 const supported=draconicStageSupported(width,fontScale),own=useEmberClock(active&&supported&&!reviewClock,reduceMotion);
 const clock=reviewClock??own.clock,running=reviewClock?active&&supported&&!reduceMotion:own.running;
 const k=width/S.width;
 // Identity sits on the left of the dominion; an ordinary pet takes the right.
 const side=luxeShowcaseSide('right',!!alternatePetSource),card=luxeShowcaseCard(side),pet=alternatePetSource&&side!=='center'?luxeShowcasePetBox(side):undefined;
 return <View style={s.outer} onLayout={e=>{const next=e.nativeEvent.layout.width;setWidth(old=>Math.abs(old-next)<.5?old:next);}}>
 {!supported?fallback:<View style={[s.card,{height:S.height*k}]}>
  <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
   <LuxeBackdrop source={assets.background} clock={clock} running={running}/>
   {running?<LuxeSignatureLighting clock={clock} ratio={k} theme="draconic" primary={LUXE_GLOW} secondary={LUXE_GLOW}/>:null}
   {running?<UltraLuxeEnvironment clock={clock} scale={k} theme="draconic" particle={assets.ember}/>:null}
   {running?<LuxeShowcaseAccents clock={clock} ratio={k} theme="draconic" layer="scene" plate={card.plate} pet={pet} glow={LUXE_GLOW} particle={assets.ember} radius={LUXE_CARD_THEMES.draconic.radius}/>:null}
  </View>
  {alternatePetSource&&side!=='center'?<LuxeShowcasePet source={alternatePetSource} label={petAccessibilityLabel} ratio={k} cardSide={side} clock={clock} running={running}/>:null}
  <LuxeIdentityCard theme="draconic" ratio={k} side={side} clock={clock} running={running} fullSet={fullSet} glow={LUXE_GLOW} particle={assets.ember}
   portrait={portrait} identity={identity} badges={badges} guild={guild} combatPower={combatPower}/>
  <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
   <Image source={assets.border} fadeDuration={0} resizeMode="stretch" style={s.fill}/>
   {running?<LuxeShowcaseAccents clock={clock} ratio={k} theme="draconic" layer="frame" plate={card.plate} glow={LUXE_GLOW} particle={assets.ember} frame={assets.border}/>:null}
   {running?<UltraLuxeRail clock={clock} scale={k} theme="draconic" particle={assets.ember}/>:null}
    {running&&fullSet?<UltraLuxeAscendantFlourish clock={clock} scale={k} theme="draconic" particle={assets.ember}/>:null}
  </View>
 </View>}
 </View>;
}
/** Independent lightweight effects for ordinary layouts. No signature or matching pet effects. */
export function DraconicStandardEffects({ember,kind,active,reduceMotion=false}:{ember:ImageSourcePropType;kind:'background'|'border';active:boolean;reduceMotion?:boolean}){
 const {clock,running}=useEmberClock(active,reduceMotion);
 const [size,setSize]=useState({width:0,height:0});
 const opacity=clock.interpolate({inputRange:[0,.2,.5,.8,1],outputRange:[.25,.8,.35,.65,.25]});
 const y=clock.interpolate({inputRange:[0,.5,1],outputRange:[0,-14,0]});
 const locations=[{right:'12%' as const,top:'25%' as const},{right:'27%' as const,bottom:'20%' as const},{right:'19%' as const,top:'36%' as const},{right:'9%' as const,bottom:'32%' as const}];
 if(kind==='border')return <View onLayout={event=>{const {width,height}=event.nativeEvent.layout;setSize(old=>Math.abs(old.width-width)<.5&&Math.abs(old.height-height)<.5?old:{width,height});}} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>{running?<DraconicBorderLight clock={clock} width={size.width} height={size.height} ember={ember}/>:null}</View>;
 if(!running)return null;
 return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>{locations.map((p,i)=><Animated.Image key={i} source={ember} resizeMode="contain" style={[s.ember,p,{opacity:i>=2?Animated.multiply(opacity,.76):opacity,transform:[{translateY:i>=2?Animated.multiply(y,-.7):y}]}]}/>)}</View>;
}
const s=StyleSheet.create({
 outer:{width:'100%',maxWidth:480,alignSelf:'center'},
 card:{width:'100%',position:'relative',overflow:'hidden',backgroundColor:'#170c13'},
 fill:{...StyleSheet.absoluteFill,width:'100%',height:'100%'},
 ember:{position:'absolute',width:12,height:12},
});
