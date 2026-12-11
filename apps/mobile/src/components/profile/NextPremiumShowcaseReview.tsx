import {doubleProfileKeyframeSprites} from '../../core/profile-effect-density';
import {LuxeCombatPower} from './LuxeCombatPower';
import {UltraLuxeIdentityMotionProvider} from './UltraLuxeIdentityMotion';
import {LUXE_CENTERED_IDENTITY} from '../../core/luxe-showcase-identity-layout';
import {useCosmeticMotionPolicy,useLoopProgress} from '../anim/motion';
import {LuxeSignatureLighting} from './LuxeSignatureLighting';
import {nextPremiumStandardBorderTracks} from '../../core/next-premium-standard-border';
import {memo,useMemo,useState,type ReactNode} from 'react';
import {Animated,Image,StyleSheet,View,type ImageSourcePropType} from 'react-native';
import {NEXT_PREMIUM_SETS,NEXT_PREMIUM_STAGE,nextPremiumBoxes,nextPremiumStageSupported,type NextPremiumSet} from '../../core/next-premium-set-review';
import {ORNAMENT_PHASE,sakuraV2OrnamentTracks,stormforgedV2OrnamentTracks} from '../../core/next-premium-motion-review';
import {NEXT_ENVIRONMENT_PHASE,nextPremiumEnvironmentTracks} from '../../core/next-premium-environment-review';
import {getNextPremiumReviewFrame} from '../../theme/next-premium-frame-review-assets';
import {getNextPremiumReviewBackground} from '../../theme/next-premium-background-review-assets';
import {getNextPremiumReviewDecoration} from '../../theme/next-premium-decoration-review-assets';
import {nextPremiumSignatureTracks} from '../../core/next-premium-signature-review';

const PREMIUM_HALO=require('../../../assets/ascendant/shared/soft_glow.webp') as ImageSourcePropType;
type Sample={x:number;y:number;opacity:number;scale:number;rotate?:number};
type Track={kind:string;radius:number;frames:Sample[]};
type Art=NonNullable<ReturnType<typeof getNextPremiumReviewDecoration>>;
type Props={
 setId:string;width:number;fontScale:number;clock:Animated.Value;running:boolean;
 /** Review fixture explicitly supplies selections. This is not ownership validation. */
 alternatePetArt?:ImageSourcePropType;badgeId?:string;fullSet:boolean;
 identity:ReactNode;combatPower?:number;portrait?:ReactNode;badges?:ReactNode;guild?:ReactNode;fallback:ReactNode;
};
type LayerProps={clock:Animated.Value;track:Track;phase:number[];source:ImageSourcePropType;ratio:number;spread?:number;tint?:string};
const FxNode=memo(function FxNode({clock,track,phase,source,ratio,spread=1,tint}:LayerProps){
 // Inscribed square: rotating its corners cannot exceed the tested radial bound.
 const size=track.radius*Math.SQRT2*ratio*spread;
 const style=useMemo(()=>{
  const values=track.frames;
  return {opacity:clock.interpolate({inputRange:phase,outputRange:values.map(f=>f.opacity),extrapolate:'clamp'}),
   transform:[
    {translateX:clock.interpolate({inputRange:phase,outputRange:values.map(f=>f.x*ratio-size/2),extrapolate:'clamp'})},
    {translateY:clock.interpolate({inputRange:phase,outputRange:values.map(f=>f.y*ratio-size/2),extrapolate:'clamp'})},
    {scale:clock.interpolate({inputRange:phase,outputRange:values.map(f=>f.scale),extrapolate:'clamp'})},
    {rotate:clock.interpolate({inputRange:phase,outputRange:values.map(f=>(f.rotate??0)+'deg'),extrapolate:'clamp'})},
   ]};
 },[clock,track,phase,ratio,size]);
 return <Animated.Image accessible={false} source={source} resizeMode="contain" fadeDuration={0} style={[s.fx,{width:size,height:size},tint?{tintColor:tint}:null,style]}/>;
});
const FxLayer=memo(function FxLayer({set,art,clock,ratio,fullSet,environment}:{set:NextPremiumSet;art:Art;clock:Animated.Value;ratio:number;fullSet:boolean;environment:boolean}){
 const tracks=useMemo(()=>doubleProfileKeyframeSprites(nextPremiumSignatureTracks<Track>(set.motion,environment?nextPremiumEnvironmentTracks(set.motion,fullSet).filter(track=>track.kind!=='haze'&&track.kind!=='light'):
  set.motion==='petal-waltz'?sakuraV2OrnamentTracks('showcase',fullSet):stormforgedV2OrnamentTracks('showcase',fullSet),environment?'environment':'border',fullSet),340,205),[set,environment,fullSet]);
 const phase=environment?NEXT_ENVIRONMENT_PHASE:ORNAMENT_PHASE;
 return <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
  {tracks.map((track,i)=><FxNode key={i} clock={clock} track={track} phase={phase} ratio={ratio}
   source={track.kind==='haze'?art.haze:track.kind==='petal'||track.kind==='mote'||track.kind==='rail'?art.particle:art.glow}/>)}
 </View>;
});
const Stage=memo(function Stage({set,props,background,border,art}:{set:NextPremiumSet;props:Props;background:ImageSourcePropType;border:ImageSourcePropType;art:Art}){
 const {width,clock,running,alternatePetArt,badgeId,fullSet,identity,combatPower,portrait,badges,guild}=props;
 const ratio=width/NEXT_PREMIUM_STAGE.width,height=NEXT_PREMIUM_STAGE.height*ratio;
 const b=nextPremiumBoxes(set);
 const identityBox=alternatePetArt?b.identity:LUXE_CENTERED_IDENTITY.plate;
 const guildBox=alternatePetArt?b.guild:LUXE_CENTERED_IDENTITY.guild;
 const box=(v:{x:number;y:number;w:number;h:number})=>({position:'absolute' as const,left:v.x*ratio,top:v.y*ratio,width:v.w*ratio,height:v.h*ratio});
 const synchronized=fullSet;
 const palette=set.motion==='petal-waltz'?{plate:'#261625',outline:'#b26a94',portrait:'#f5a6c8',guild:'#362033'}:{plate:'#101e30',outline:'#47779e',portrait:'#63cfff',guild:'#182a40'};
 const plateStyle={backgroundColor:palette.plate,borderColor:palette.outline,borderWidth:1,borderRadius:6};
 const centered=!alternatePetArt;
 return <View style={[s.stage,{width,height}]}>
  <Image accessible={false} source={background} resizeMode="stretch" fadeDuration={0} style={s.cover}/>
  {running&&<LuxeSignatureLighting clock={clock} ratio={ratio} theme={set.motion==='petal-waltz'?'sakura':'stormforged'} primary={art.glow} secondary={set.motion==='petal-waltz'?art.haze:art.particle}/>}
  {running&&<FxLayer set={set} art={art} clock={clock} ratio={ratio} fullSet={synchronized} environment/>}
  {alternatePetArt&&<Image accessible={false} source={alternatePetArt} resizeMode="contain" fadeDuration={0} style={box(b.alternatePet)}/>}
  <LuxeCombatPower value={combatPower} ratio={ratio} theme={set.motion==='petal-waltz'?'sakura':'stormforged'}/>
  <UltraLuxeIdentityMotionProvider clock={clock} fullSet={fullSet} active={running}>
   {centered?<>
    <View pointerEvents="none" style={[box(LUXE_CENTERED_IDENTITY.plate),plateStyle]}/>
    {portrait!=null&&<View style={[box(LUXE_CENTERED_IDENTITY.portrait),s.portrait,{borderColor:palette.portrait,backgroundColor:palette.plate}]}>{portrait}</View>}
    <View style={[box(LUXE_CENTERED_IDENTITY.identity),s.protectedIdentity]}>{identity}</View>
    <View style={[box(LUXE_CENTERED_IDENTITY.badges),s.badges]}>
     {badges??(badgeId===set.badge?<Image accessible accessibilityLabel={set.badgeName} source={art.badge} resizeMode="contain" fadeDuration={0} style={{width:18*ratio,height:18*ratio}}/>:null)}
    </View>
   </>:<View style={[box(identityBox),s.identity,plateStyle]}>
    {portrait!=null&&<View style={[s.portrait,{width:40*ratio,height:40*ratio,borderColor:palette.portrait,backgroundColor:palette.plate,flexShrink:0}]}>{portrait}</View>}
    <View style={s.identityContent}>{identity}{badges!=null&&<View style={s.badges}>{badges}</View>}</View>
    {badges==null&&badgeId===set.badge&&<Image accessible accessibilityLabel={set.badgeName} source={art.badge} resizeMode="contain" fadeDuration={0} style={{width:18*ratio,height:18*ratio}}/>}
   </View>}
  </UltraLuxeIdentityMotionProvider>
  {guild!=null&&<View style={[box(guildBox),s.guild,{backgroundColor:palette.guild,borderColor:palette.outline,borderWidth:1}]}>{guild}</View>}
  <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
   <Image accessible={false} source={border} resizeMode="stretch" fadeDuration={0} style={s.cover}/>
   {running&&<FxLayer set={set} art={art} clock={clock} ratio={ratio} fullSet={synchronized} environment={false}/>}
  </View>
 </View>;
});
/** Composition only: the verified adapter supplies authenticated selections,
 * native clock (linear 0..1 over 24s), visibility and motion policy. This is
 * not an ownership authority; unverified callers must use the static fallback. */
export const NextPremiumShowcaseReview=memo(function NextPremiumShowcaseReview(props:Props){
 const set=NEXT_PREMIUM_SETS.find(s=>s.id===props.setId);
 if(!set||!nextPremiumStageSupported(props.width,props.fontScale))return <>{props.fallback}</>;
 const background=getNextPremiumReviewBackground(set.background,'wide');
 const border=getNextPremiumReviewFrame(set.border,'showcase');
 const art=getNextPremiumReviewDecoration(set.id);
 if(!background||!border||!art)return <>{props.fallback}</>;
 return <Stage set={set} props={props} background={background} border={border} art={art}/>;
});
/** Ordinary profile frame: only six native nodes, mapped to the same
 * segmented artwork and safe rails as ProfileFrameOverlay. */
export function NextPremiumStandardBorderEffects({set,active,reduceMotion=false}:{set:NextPremiumSet;active:boolean;reduceMotion?:boolean}){
 const [size,setSize]=useState({width:0,height:0});
 const tracks=useMemo(()=>doubleProfileKeyframeSprites(nextPremiumStandardBorderTracks(set.motion,size.width,size.height),size.width,size.height),[set.motion,size.width,size.height]);
 const art=getNextPremiumReviewDecoration(set.id);
 const {running}=useCosmeticMotionPolicy(active&&!!art&&tracks.length>0,reduceMotion);
 const clock=useLoopProgress(NEXT_PREMIUM_STAGE.loopMs,running);
 return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill,{zIndex:11}]}
  onLayout={e=>{const {width,height}=e.nativeEvent.layout;setSize(old=>Math.abs(old.width-width)<.5&&Math.abs(old.height-height)<.5?old:{width,height});}}>
  {/* Premium parity: one soft halo under each of the six glints, as on the other premium frames. */}
  {running&&art?tracks.flatMap((track,i)=>{const key=track.kind+':'+i;return [
   <FxNode key={key+':halo'} clock={clock} track={track} phase={ORNAMENT_PHASE} ratio={1} source={PREMIUM_HALO} spread={1.3} tint={set.motion==='petal-waltz'?'#ffb7d5':'#9fd4ff'}/>,
   <FxNode key={key} clock={clock} track={track} phase={ORNAMENT_PHASE} ratio={1} source={track.kind==='rail'?art.particle:art.glow}/>,
  ];}):null}
 </View>;
}
const s=StyleSheet.create({
 stage:{position:'relative',overflow:'hidden'},
 cover:{position:'absolute',top:0,left:0,width:'100%',height:'100%'},
 fx:{position:'absolute',top:0,left:0},
 identity:{flexDirection:'row',alignItems:'center',paddingHorizontal:4,backgroundColor:'rgba(8,10,20,0.70)',borderRadius:5},
 portrait:{overflow:'hidden',borderWidth:1,borderRadius:5},
 protectedIdentity:{overflow:'hidden'},
 identityContent:{flex:1,minWidth:0,overflow:'hidden'},
 badges:{alignItems:'flex-start',justifyContent:'center',overflow:'hidden'},
 guild:{justifyContent:'center',paddingHorizontal:4,backgroundColor:'rgba(8,10,20,0.70)',borderRadius:4},
});
