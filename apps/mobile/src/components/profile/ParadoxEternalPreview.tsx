import {LuxeSignatureLighting} from './LuxeSignatureLighting';
import {doubleProfilePaths} from '../../core/profile-effect-density';
import {LuxeBackdrop,LuxeIdentityCard,LuxeShowcasePet,LUXE_CARD_THEMES} from './LuxeIdentityCard';
import {LuxeShowcaseAccents} from './LuxeShowcaseAccents';
import {luxeShowcaseCard,luxeShowcasePetBox,luxeShowcaseSide} from '../../core/luxe-showcase-identity-layout';
import {memo,useMemo,useState,type ReactNode} from 'react';
import {Animated,Image,StyleSheet,View,useWindowDimensions,type ImageSourcePropType} from 'react-native';
import {useCosmeticMotionPolicy,useLoopProgress} from '../anim/motion';
import {ParadoxBorderLight} from './ParadoxBorderLight';
import {PARADOX_STAGE as S,PARADOX_CYCLE_MS,PARADOX_AMBIENT_PATHS,paradoxAmbientEnergy,paradoxStageSupported} from '../../core/paradox-showcase-layout';

export type ParadoxSceneAssets={background:ImageSourcePropType;border:ImageSourcePropType;glint:ImageSourcePropType;aura:ImageSourcePropType};
type Props={assets:ParadoxSceneAssets;alternatePetSource?:ImageSourcePropType;petAccessibilityLabel?:string;portrait:ReactNode;identity:ReactNode;combatPower?:number;badges?:ReactNode;guild?:ReactNode;fallback:ReactNode;fullSet?:boolean;active?:boolean;reduceMotion?:boolean;
 /** Review tooling only: an externally driven 0..1 scene clock. */
 reviewClock?:Animated.Value};
const pos=(k:number,x:number,y:number,w:number,h:number)=>({position:'absolute' as const,left:x*k,top:y*k,width:w*k,height:h*k});
const Decorative=({children}:{children:ReactNode})=><View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>{children}</View>;
const ParadoxAmbient=memo(function ParadoxAmbient({clock,k,source}:{clock:Animated.Value;k:number;source:ImageSourcePropType}){
 const tracks=useMemo(()=>doubleProfilePaths(PARADOX_AMBIENT_PATHS).map((p,i)=>{
  const inputRange=p.map((_,j)=>j/(p.length-1));
  const illumination=paradoxAmbientEnergy(i);
  return {size:i>=3?6:8,x:clock.interpolate({inputRange,outputRange:p.map(([x])=>x*k)}),y:clock.interpolate({inputRange,outputRange:p.map(([,y])=>y*k)}),opacity:clock.interpolate({inputRange:illumination.phase,outputRange:illumination.opacity})};
 }),[clock,k]);
 return <Decorative>{tracks.map((t,i)=><Animated.Image key={i} source={source} fadeDuration={0} resizeMode="contain" style={[pos(k,-t.size/2,-t.size/2,t.size,t.size),{opacity:t.opacity,transform:[{translateX:t.x},{translateY:t.y}]}]}/>)}</Decorative>;
});
/** Pet-independent native showcase with one shared loop. */
export const ParadoxEternalPreview=memo(function ParadoxEternalPreview({assets,alternatePetSource,petAccessibilityLabel,portrait,identity,combatPower,badges,guild,fallback,fullSet=false,active=false,reduceMotion=false,reviewClock}:Props){
 const [width,setWidth]=useState(0),{fontScale}=useWindowDimensions();
 const supported=paradoxStageSupported(width,fontScale),policy=useCosmeticMotionPolicy(active&&supported&&!reviewClock,reduceMotion);
 const ownClock=useLoopProgress(PARADOX_CYCLE_MS,policy.running);
 const clock=reviewClock??ownClock,running=reviewClock?active&&supported&&!reduceMotion:policy.running;
 const k=width/S.width,verifiedFullSet=fullSet;
 // Identity sits in the quiet left of the veil; an ordinary pet stands by the portal.
 const side=luxeShowcaseSide('right',!!alternatePetSource),card=luxeShowcaseCard(side),pet=alternatePetSource&&side!=='center'?luxeShowcasePetBox(side):undefined;
 return <View style={s.outer} onLayout={e=>{const w=Math.max(0,e.nativeEvent.layout.width-6);setWidth(old=>Math.abs(old-w)<.5?old:w);}}>
  {!supported?fallback:<View style={[s.card,{height:S.height*k}]}>
   <Decorative>
    <LuxeBackdrop source={assets.background} clock={clock} running={running}/>
    {running?<LuxeSignatureLighting clock={clock} ratio={k} theme="paradox" primary={assets.aura} secondary={assets.aura}/>:null}
    {running?<ParadoxAmbient clock={clock} k={k} source={assets.glint}/>:null}
    {running?<LuxeShowcaseAccents clock={clock} ratio={k} theme="paradox" layer="scene" plate={card.plate} pet={pet} glow={assets.aura} particle={assets.glint} radius={LUXE_CARD_THEMES.paradox.radius}/>:null}
   </Decorative>
   {alternatePetSource&&side!=='center'?<LuxeShowcasePet source={alternatePetSource} label={petAccessibilityLabel} ratio={k} cardSide={side} clock={clock} running={running}/>:null}
   <LuxeIdentityCard theme="paradox" ratio={k} side={side} clock={clock} running={running} fullSet={verifiedFullSet} glow={assets.aura} particle={assets.glint}
    portrait={portrait} identity={identity} badges={badges} guild={guild} combatPower={combatPower}/>
   <Decorative><Image source={assets.border} fadeDuration={0} resizeMode="stretch" style={s.fill}/>
    {running?<LuxeShowcaseAccents clock={clock} ratio={k} theme="paradox" layer="frame" plate={card.plate} glow={assets.aura} particle={assets.glint} frame={assets.border}/>:null}
    {running?<ParadoxBorderLight clock={clock} width={width} height={S.height*k} art={assets} showcase fullSet={verifiedFullSet}/>:null}
   </Decorative>
  </View>}
 </View>;
});
const s=StyleSheet.create({
 outer:{width:'100%',maxWidth:480,alignSelf:'center',paddingHorizontal:3,paddingVertical:3},card:{width:'100%',position:'relative',overflow:'hidden',backgroundColor:'#100e21'},
 fill:{...StyleSheet.absoluteFill,width:'100%',height:'100%'},
});
