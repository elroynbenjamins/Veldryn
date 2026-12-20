import {memo,useMemo,useState} from 'react';
import {Animated,Image,StyleSheet,View,type ImageSourcePropType} from 'react-native';
import {useCosmeticMotionPolicy,useLoopProgress} from '../anim/motion';
import {constantProfileChannel} from '../../core/profile-effect-density';
import {STANDARD_SET_AMBIENCE_LOOP_MS,STANDARD_SET_AMBIENCE_STILL_AT,standardSetAmbienceTracks,type AmbienceSprite,type AmbienceTrack,type StandardSetAmbienceKey} from '../../core/standard-set-ambience';

const SHARED:Record<Exclude<AmbienceSprite,'a'|'b'>,ImageSourcePropType>={
 sparkle:require('../../../assets/ascendant/shared/luxe_sparkle.webp'),
 glow:require('../../../assets/ascendant/shared/soft_glow.webp'),
 ray:require('../../../assets/ascendant/shared/luxe_ray.webp'),
};
const SPRITES:Record<StandardSetAmbienceKey,{a:ImageSourcePropType;b:ImageSourcePropType}>={
 frostbound:{a:require('../../../assets/profile-cosmetics-standard/frostbound_a.webp'),b:require('../../../assets/profile-cosmetics-standard/frostbound_b.webp')},
 tideborne:{a:require('../../../assets/profile-cosmetics-standard/tideborne_a.webp'),b:require('../../../assets/profile-cosmetics-standard/tideborne_b.webp')},
 briarbound:{a:require('../../../assets/profile-cosmetics-standard/briarbound_a.webp'),b:require('../../../assets/profile-cosmetics-standard/briarbound_b.webp')},
 amberglass:{a:require('../../../assets/profile-cosmetics-standard/amberglass_a.webp'),b:require('../../../assets/profile-cosmetics-standard/amberglass_b.webp')},
 'crimson-oath':{a:require('../../../assets/profile-cosmetics-standard/crimson_oath_a.webp'),b:require('../../../assets/profile-cosmetics-standard/crimson_oath_b.webp')},
 nightreaver:{a:require('../../../assets/profile-cosmetics-standard/nightreaver_a.webp'),b:require('../../../assets/profile-cosmetics-standard/nightreaver_b.webp')},
 'amethyst-sanctum':{a:require('../../../assets/profile-cosmetics-standard/amethyst_sanctum_a.webp'),b:require('../../../assets/profile-cosmetics-standard/amethyst_sanctum_b.webp')},
 'sunforged-crown':{a:require('../../../assets/profile-cosmetics-standard/sunforged_crown_a.webp'),b:require('../../../assets/profile-cosmetics-standard/sunforged_crown_b.webp')},
};
type Size={w:number;h:number};
const sourceOf=(set:StandardSetAmbienceKey,t:AmbienceTrack)=>t.sprite==='a'||t.sprite==='b'?SPRITES[set][t.sprite]:SHARED[t.sprite];
const Node=memo(function Node({set,track:t,clock,size}:{set:StandardSetAmbienceKey;track:AmbienceTrack;clock:Animated.Value;size:Size}){
 const k=size.w/340,width=t.size*k,height=width*t.aspect;
 const style=useMemo(()=>{
  const channel=(outputRange:number[])=>constantProfileChannel(outputRange)??clock.interpolate({inputRange:t.phase,outputRange,extrapolate:'clamp'});
  const turns=t.rotate.map(r=>r+'deg');
  return {opacity:channel(t.opacity),transform:[
   {translateX:channel(t.x.map(x=>x*size.w-width/2))},{translateY:channel(t.y.map(y=>y*size.h-height/2))},
   {rotate:constantProfileChannel(turns)??clock.interpolate({inputRange:t.phase,outputRange:turns,extrapolate:'clamp'})},
   {scale:channel(t.scale)},{scaleX:channel(t.flip)},
  ]};
 },[clock,t,size.w,size.h,width,height]);
 return <Animated.Image accessible={false} source={sourceOf(set,t)} resizeMode="stretch" fadeDuration={0} style={[s.node,{width,height},t.tint?{tintColor:t.tint}:null,style]}/>;
});
/** The moving scene effect of a standard animated set, drawn behind the identity.
 * With motion off it draws one still moment at reduced strength. */
export const StandardSetAmbience=memo(function StandardSetAmbience({set,active,reduceMotion=false}:{set:StandardSetAmbienceKey;active:boolean;reduceMotion?:boolean}){
 const [size,setSize]=useState<Size>();
 const {reduced,running}=useCosmeticMotionPolicy(active,reduceMotion);
 const clock=useLoopProgress(STANDARD_SET_AMBIENCE_LOOP_MS,running&&!!size);
 const tracks=standardSetAmbienceTracks(set);
 if(!active)return null;
 return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill,s.clip]} onLayout={e=>{const {width:w,height:h}=e.nativeEvent.layout;setSize(v=>v&&v.w===w&&v.h===h?v:{w,h});}}>
  {!size?null:running?tracks.map(t=><Node key={set+":"+t.key} set={set} track={t} clock={clock} size={size}/>)
   :reduced?tracks.map(t=>{
    const i=Math.round((t.phase.length-1)*STANDARD_SET_AMBIENCE_STILL_AT),k=size.w/340,width=t.size*k,height=width*t.aspect;
    return t.opacity[i]<.05?null:<Image key={set+":"+t.key} accessible={false} source={sourceOf(set,t)} resizeMode="stretch" fadeDuration={0}
     style={[s.node,{width,height,opacity:t.opacity[i]*.8,transform:[{translateX:t.x[i]*size.w-width/2},{translateY:t.y[i]*size.h-height/2},{rotate:t.rotate[i]+'deg'},{scale:t.scale[i]},{scaleX:t.flip[i]}]},t.tint?{tintColor:t.tint}:null]}/>;
   }):null}
 </View>;
});
const s=StyleSheet.create({clip:{overflow:'hidden'},node:{position:'absolute',left:0,top:0}});
