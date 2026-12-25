import {memo,useMemo} from 'react';
import {Animated,StyleSheet,View,type ImageSourcePropType} from 'react-native';
import {constantProfileChannel} from '../../core/profile-effect-density';
import {luxeShowcaseAccentTracks,type LuxeAccentLayer,type LuxeAccentTheme,type LuxeAccentTrack} from '../../core/luxe-showcase-accents';

const SPARKLE=require('../../../assets/ascendant/shared/luxe_sparkle.webp') as ImageSourcePropType;
const SHEEN=require('../../../assets/ascendant/shared/luxe_sheen.webp') as ImageSourcePropType;
const STREAK=require('../../../assets/ascendant/shared/luxe_streak.webp') as ImageSourcePropType;
const RAY=require('../../../assets/ascendant/shared/luxe_ray.webp') as ImageSourcePropType;
const RING=require('../../../assets/ascendant/shared/luxe_ring.webp') as ImageSourcePropType;
const FLARE=require('../../../assets/ascendant/shared/luxe_flare.webp') as ImageSourcePropType;
type Rect={x:number;y:number;w:number;h:number};
type Props={clock:Animated.Value;ratio:number;theme:LuxeAccentTheme;layer:LuxeAccentLayer;plate:Rect;
 /** The set's own soft light and particle art. Shared light shapes are bundled here. */
 glow:ImageSourcePropType;particle:ImageSourcePropType;
 /** The set's second and third sprites. Tracks that need a missing one use `particle`. */
 particleB?:ImageSourcePropType;particleC?:ImageSourcePropType;radius?:number;
 /** The ordinary pet's box, when one stands beside the card. */
 pet?:Rect;
 /** The frame artwork, for the frame layer's bloom. Tracks that need it are skipped without it. */
 frame?:ImageSourcePropType;
 /** Leave out tracks whose key starts with this (e.g. the portrait orbit when there is no portrait). */
 omit?:string;
 /** Draw only these track families (the key before its `:`), e.g. a set's weather without its painting. */
 only?:readonly string[]};

const SHARED:Partial<Record<LuxeAccentTrack['texture'],ImageSourcePropType>>={sparkle:SPARKLE,sheen:SHEEN,streak:STREAK,ray:RAY,ring:RING,flare:FLARE};
const AccentNode=memo(function AccentNode({clock,track,ratio,origin,glow,particle,particleB,particleC,radius,frame}:{clock:Animated.Value;track:LuxeAccentTrack;ratio:number;origin:{x:number;y:number};glow:ImageSourcePropType;particle:ImageSourcePropType;particleB?:ImageSourcePropType;particleC?:ImageSourcePropType;radius:number;frame?:ImageSourcePropType}){
 const width=track.width*ratio,height=track.height*ratio;
 const style=useMemo(()=>{
  const channel=(outputRange:number[])=>constantProfileChannel(outputRange)??clock.interpolate({inputRange:track.phase,outputRange,extrapolate:'clamp'});
  const rotations=track.frames.map(f=>f.rotate+'deg');
  return {opacity:channel(track.frames.map(f=>f.opacity)),transform:[
   {translateX:channel(track.frames.map(f=>(f.x-origin.x)*ratio-width/2))},
   {translateY:channel(track.frames.map(f=>(f.y-origin.y)*ratio-height/2))},
   {rotate:constantProfileChannel(rotations)??clock.interpolate({inputRange:track.phase,outputRange:rotations,extrapolate:'clamp'})},
   {scaleX:channel(track.frames.map(f=>f.scaleX))},
   {scaleY:channel(track.frames.map(f=>f.scaleY))},
  ]};
 },[clock,track,ratio,origin,width,height]);
 if(track.texture==='outline')return <Animated.View style={[s.node,{width,height,borderWidth:Math.max(1,1.2*ratio),borderRadius:radius*ratio,borderColor:track.tint},style]}/>;
 const source=track.texture==='glow'?glow:track.texture==='particle'?particle:track.texture==='particleB'?particleB??particle:track.texture==='particleC'?particleC??particle:track.texture==='frame'?frame:SHARED[track.texture];
 if(!source)return null;
 return <Animated.Image accessible={false} source={source} resizeMode="stretch" fadeDuration={0} style={[s.node,{width,height},track.tint?{tintColor:track.tint}:null,style]}/>;
});
/** One themed layer of the shared showcase choreography. The parent owns the clock and
 * lifecycle and mounts this only while motion is running. Decorative and non-interactive. */
export const LuxeShowcaseAccents=memo(function LuxeShowcaseAccents({clock,ratio,theme,layer,plate,glow,particle,particleB,particleC,radius=6,pet,frame,omit,only}:Props){
 const {x,y,w,h}=plate,px=pet?.x,py=pet?.y,pw=pet?.w,ph=pet?.h;
 const tracks=useMemo(()=>luxeShowcaseAccentTracks(theme,{x,y,w,h},px==null||py==null||pw==null||ph==null?undefined:{x:px,y:py,w:pw,h:ph})
  .filter(track=>track.layer===layer&&!(omit&&track.key.startsWith(omit))&&(!only||only.includes(track.key.split(':')[0]))),[theme,layer,x,y,w,h,px,py,pw,ph,omit,only]);
 // Plate tracks are authored in stage space and drawn inside the plate's own clip.
 const origin=useMemo(()=>layer==='plate'?{x,y}:{x:0,y:0},[layer,x,y]);
 return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
  {tracks.map(track=><AccentNode key={track.key} clock={clock} track={track} ratio={ratio} origin={origin} glow={glow} particle={particle} particleB={particleB} particleC={particleC} radius={radius} frame={frame}/>)}
 </View>;
});
const s=StyleSheet.create({node:{position:'absolute',left:0,top:0}});
