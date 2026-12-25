import {constantProfileChannel,doubleProfileKeyframeSprites} from '../../core/profile-effect-density';
import {LuxeBackdrop,LuxeIdentityCard,LuxeShowcasePet,LUXE_CARD_THEMES} from './LuxeIdentityCard';
import {LuxeShowcaseAccents} from './LuxeShowcaseAccents';
import {luxeShowcaseCard,luxeShowcasePetBox,luxeShowcaseSide} from '../../core/luxe-showcase-identity-layout';
import {useCosmeticMotionPolicy,useLoopProgress} from '../anim/motion';
import {LuxeSignatureLighting} from './LuxeSignatureLighting';
import {nextPremiumStandardBorderTracks} from '../../core/next-premium-standard-border';
import {memo,useMemo,useState,type ReactNode} from 'react';
import {Animated,Image,StyleSheet,View,type ImageSourcePropType} from 'react-native';
import {NEXT_PREMIUM_SETS,NEXT_PREMIUM_STAGE,nextPremiumStageSupported,type NextPremiumSet} from '../../core/next-premium-set-review';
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
  const sample=(outputRange:number[])=>constantProfileChannel(outputRange)??clock.interpolate({inputRange:phase,outputRange,extrapolate:'clamp'});
  const rotations=values.map(f=>(f.rotate??0)+'deg');
  return {opacity:sample(values.map(f=>f.opacity)),
   transform:[
    {translateX:sample(values.map(f=>f.x*ratio-size/2))},
    {translateY:sample(values.map(f=>f.y*ratio-size/2))},
    {scale:sample(values.map(f=>f.scale))},
    {rotate:constantProfileChannel(rotations)??clock.interpolate({inputRange:phase,outputRange:rotations,extrapolate:'clamp'})},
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
 const theme=set.motion==='petal-waltz'?'sakura':'stormforged';
 // With an ordinary pet the card takes the artwork's quiet side; without one it is centered.
 const side=luxeShowcaseSide(set.petSide,!!alternatePetArt),card=luxeShowcaseCard(side),pet=alternatePetArt&&side!=='center'?luxeShowcasePetBox(side):undefined;
 const synchronized=fullSet;
 return <View style={[s.stage,{width,height}]}>
  <LuxeBackdrop source={background} clock={clock} running={running} resizeMode="stretch"/>
  {running&&<LuxeSignatureLighting clock={clock} ratio={ratio} theme={theme} primary={art.glow} secondary={set.motion==='petal-waltz'?art.haze:art.particle}/>}
  {running&&<FxLayer set={set} art={art} clock={clock} ratio={ratio} fullSet={synchronized} environment/>}
  {running&&<LuxeShowcaseAccents clock={clock} ratio={ratio} theme={theme} layer="scene" plate={card.plate} pet={pet} glow={art.glow} particle={art.particle} particleB={art.particleB} particleC={art.particleC} radius={LUXE_CARD_THEMES[theme].radius}/>}
  {alternatePetArt&&side!=='center'&&<LuxeShowcasePet source={alternatePetArt} ratio={ratio} cardSide={side} clock={clock} running={running}/>}
  <LuxeIdentityCard theme={theme} ratio={ratio} side={side} clock={clock} running={running} fullSet={fullSet} glow={art.glow} particle={art.particle}
   portrait={portrait} identity={identity} guild={guild} combatPower={combatPower}
   badges={badges??(badgeId===set.badge?<Image accessible accessibilityLabel={set.badgeName} source={art.badge} resizeMode="contain" fadeDuration={0} style={{width:16*ratio,height:16*ratio}}/>:undefined)}/>
  <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
   <Image accessible={false} source={border} resizeMode="stretch" fadeDuration={0} style={s.cover}/>
   {running&&<FxLayer set={set} art={art} clock={clock} ratio={ratio} fullSet={synchronized} environment={false}/>}
   {running&&<LuxeShowcaseAccents clock={clock} ratio={ratio} theme={theme} layer="frame" plate={card.plate} glow={art.glow} particle={art.particle} particleB={art.particleB} particleC={art.particleC} frame={border}/>}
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
/** What each signature effect brings to another scene: its weather. Lanterns, torches and
 * water belong to the set's own painting, and the card events need the showcase card. */
const LUXE_EFFECT_WEATHER={sakura:['petal','petal-curl','blossom','shower','shower-blossom','mist'],
 stormforged:['rain','squall','sky-flash','bolt-main','bolt-ground','bolt-fork','sky-flash-far','bolt-far','bolt-far-ground']} as const;
const LUXE_EFFECT_PLATE=luxeShowcaseCard('center').plate;
/** The set's signature effect on an ordinary profile stage, when it is worn without the
 * matching scene and frame. The caller verifies ownership; this only draws. */
export function LuxeSignatureSceneEffect({setId,active,reduceMotion=false}:{setId:string;active:boolean;reduceMotion?:boolean}){
 const [width,setWidth]=useState(0),set=NEXT_PREMIUM_SETS.find(row=>row.id===setId),art=getNextPremiumReviewDecoration(setId);
 const theme=set?.motion==='petal-waltz'?'sakura':'stormforged';
 const {running}=useCosmeticMotionPolicy(active&&!!set&&!!art&&width>0,reduceMotion);
 const clock=useLoopProgress(NEXT_PREMIUM_STAGE.loopMs,running),ratio=width/NEXT_PREMIUM_STAGE.width;
 return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill,{overflow:'hidden'}]}
  onLayout={({nativeEvent:{layout}})=>setWidth(old=>Math.abs(old-layout.width)<.5?old:layout.width)}>
  {running&&set&&art?<>
   <LuxeSignatureLighting clock={clock} ratio={ratio} theme={theme} primary={art.glow} secondary={set.motion==='petal-waltz'?art.haze:art.particle}/>
   <FxLayer set={set} art={art} clock={clock} ratio={ratio} fullSet environment/>
   <LuxeShowcaseAccents clock={clock} ratio={ratio} theme={theme} layer="scene" plate={LUXE_EFFECT_PLATE} only={LUXE_EFFECT_WEATHER[theme]} glow={art.glow} particle={art.particle} particleB={art.particleB} particleC={art.particleC}/>
  </>:null}
 </View>;
}
/** Still wardrobe tile for a signature effect, from the set's own three sprites. */
export function LuxeEffectThumbnail({setId}:{setId:string}){
 const art=getNextPremiumReviewDecoration(setId);
 if(!art)return null;
 return <View pointerEvents="none" accessible={false} style={s.thumb}>
  <Image source={art.glow} resizeMode="contain" fadeDuration={0} style={[s.thumbSprite,{left:'15%',top:'15%',width:'70%',height:'70%',opacity:.55}]}/>
  <Image source={art.particle} resizeMode="contain" fadeDuration={0} style={[s.thumbSprite,{left:'14%',top:'16%',width:'32%',height:'32%'}]}/>
  <Image source={art.particleC} resizeMode="contain" fadeDuration={0} style={[s.thumbSprite,{left:'52%',top:'34%',width:'30%',height:'30%'}]}/>
  <Image source={art.particleB} resizeMode="contain" fadeDuration={0} style={[s.thumbSprite,{left:'26%',top:'58%',width:'26%',height:'26%'}]}/>
 </View>;
}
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
 thumb:{width:'100%',height:'100%',overflow:'hidden',backgroundColor:'rgba(0,0,0,.12)'},
 thumbSprite:{position:'absolute'},
});
