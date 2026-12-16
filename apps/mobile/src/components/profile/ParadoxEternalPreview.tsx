import {LuxeSignatureLighting} from './LuxeSignatureLighting';
import {doubleProfilePaths} from '../../core/profile-effect-density';
import {LuxeCombatPower} from './LuxeCombatPower';
import {luxeIdentityBoxes} from '../../core/luxe-showcase-identity-layout';
import {memo,useMemo,useState,type ReactNode} from 'react';
import {Animated,Image,StyleSheet,View,useWindowDimensions,type ImageSourcePropType} from 'react-native';
import {useCosmeticMotionPolicy,useLoopProgress} from '../anim/motion';
import {ParadoxBorderLight} from './ParadoxBorderLight';
import {UltraLuxeIdentityMotionProvider} from './UltraLuxeIdentityMotion';
import {PARADOX_BOXES as B,PARADOX_STAGE as S,PARADOX_CYCLE_MS,PARADOX_AMBIENT_PATHS,paradoxAmbientEnergy,paradoxStageSupported} from '../../core/paradox-showcase-layout';

export type ParadoxSceneAssets={background:ImageSourcePropType;border:ImageSourcePropType;glint:ImageSourcePropType;aura:ImageSourcePropType};
type Props={assets:ParadoxSceneAssets;alternatePetSource?:ImageSourcePropType;petAccessibilityLabel?:string;portrait:ReactNode;identity:ReactNode;combatPower?:number;badges?:ReactNode;guild?:ReactNode;fallback:ReactNode;fullSet?:boolean;active?:boolean;reduceMotion?:boolean};
const pos=(k:number,x:number,y:number,w:number,h:number)=>({position:'absolute' as const,left:x*k,top:y*k,width:w*k,height:h*k});
const box=(k:number,b:{x:number;y:number;w:number;h:number})=>pos(k,b.x,b.y,b.w,b.h);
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
export const ParadoxEternalPreview=memo(function ParadoxEternalPreview({assets,alternatePetSource,petAccessibilityLabel,portrait,identity,combatPower,badges,guild,fallback,fullSet=false,active=false,reduceMotion=false}:Props){
 const [width,setWidth]=useState(0),{fontScale}=useWindowDimensions();
 const supported=paradoxStageSupported(width,fontScale),{running}=useCosmeticMotionPolicy(active&&supported,reduceMotion);
 const clock=useLoopProgress(PARADOX_CYCLE_MS,running);
 const k=width/S.width,verifiedFullSet=fullSet;
 const identityBoxes=luxeIdentityBoxes(B,!!alternatePetSource);
 return <View style={s.outer} onLayout={e=>{const w=Math.max(0,e.nativeEvent.layout.width-6);setWidth(old=>Math.abs(old-w)<.5?old:w);}}>
  {!supported?fallback:<View style={[s.card,{height:S.height*k}]}>
   <Decorative>
    <Image source={assets.background} fadeDuration={0} resizeMode="cover" style={s.fill}/>
    {running?<LuxeSignatureLighting clock={clock} ratio={k} theme="paradox" primary={assets.aura} secondary={assets.aura}/>:null}
    {running?<ParadoxAmbient clock={clock} k={k} source={assets.glint}/>:null}
    {alternatePetSource?<Image source={alternatePetSource} fadeDuration={0} resizeMode="contain" style={box(k,B.alternate)}/>:null}
   </Decorative>
   {alternatePetSource&&petAccessibilityLabel?<View accessible accessibilityLabel={petAccessibilityLabel} pointerEvents="none" style={box(k,B.alternate)}/>:null}
  <LuxeCombatPower value={combatPower} ratio={k} theme="paradox"/>
   <View style={[box(k,identityBoxes.plate),s.plate]}/>
   <View style={[box(k,identityBoxes.portrait),s.portrait]}>{portrait}</View>
   <UltraLuxeIdentityMotionProvider clock={clock} fullSet={verifiedFullSet} active={running}>
    <View style={[box(k,identityBoxes.identity),s.protected]}>{identity}</View>
   </UltraLuxeIdentityMotionProvider>
   {badges?<View style={[box(k,identityBoxes.badges),s.badges]}>{badges}</View>:null}
   {guild?<View style={[box(k,identityBoxes.guild),s.guild]}>{guild}</View>:null}
   <Decorative><Image source={assets.border} fadeDuration={0} resizeMode="stretch" style={s.fill}/>
    {running?<ParadoxBorderLight clock={clock} width={width} height={S.height*k} art={assets} showcase fullSet={verifiedFullSet}/>:null}
   </Decorative>
  </View>}
 </View>;
});
const s=StyleSheet.create({
 outer:{width:'100%',maxWidth:480,alignSelf:'center',paddingHorizontal:3,paddingVertical:3},card:{width:'100%',position:'relative',overflow:'hidden',backgroundColor:'#100e21'},
 fill:{...StyleSheet.absoluteFill,width:'100%',height:'100%'},plate:{backgroundColor:'#151127',borderColor:'#8773af',borderWidth:1,borderRadius:6},
 portrait:{backgroundColor:'#151127',borderColor:'#bca3e5',borderWidth:1,borderRadius:5},protected:{overflow:'hidden'},
 badges:{justifyContent:'center',alignItems:'flex-start'},guild:{backgroundColor:'#211832',borderColor:'#8773af',borderWidth:1,borderRadius:4,justifyContent:'center'},
});
