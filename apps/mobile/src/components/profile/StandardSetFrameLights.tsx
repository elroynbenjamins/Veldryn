import {memo,useMemo,useState} from 'react';
import {Animated,Image,StyleSheet,View} from 'react-native';
import {useCosmeticMotionPolicy,useLoopProgress} from '../anim/motion';
import {STANDARD_SET_FRAME_LIGHTS,STANDARD_SET_FRAME_LIGHT_LOOP_MS,STANDARD_SET_FRAME_LIGHT_STILL_AT,standardSetFrameLightPoint,type FrameLight} from '../../core/standard-set-frame-lights';

const GLOW=require('../../../assets/ascendant/shared/soft_glow.webp'),SPARKLE=require('../../../assets/ascendant/shared/luxe_sparkle.webp');
type Size={w:number;h:number};
type Placed={light:FrameLight;x:number;y:number;d:number};
const Light=memo(function Light({item:{light,x,y,d},clock,accent,rim}:{item:Placed;clock:Animated.Value;accent:string;rim:string}){
 const style=useMemo(()=>({opacity:clock.interpolate({inputRange:[...light.phase],outputRange:[...light.opacity],extrapolate:'clamp'}),
  transform:[{scale:clock.interpolate({inputRange:[...light.phase],outputRange:[...light.scale],extrapolate:'clamp'})}]}),[clock,light]);
 return <Animated.View style={[s.node,{left:x-d/2,top:y-d/2,width:d,height:d},style]}>
  <Image accessible={false} source={GLOW} fadeDuration={0} resizeMode="stretch" style={[StyleSheet.absoluteFill,s.fill,{tintColor:accent}]}/>
  <Image accessible={false} source={SPARKLE} fadeDuration={0} resizeMode="contain" style={[s.spark,{tintColor:rim}]}/>
 </Animated.View>;
});
/** Breathing lights on a standard animated frame's emblem, gems and corners, and one glint
 * that laps the rail. Sits above the frame; draws nothing where the frame is a small chip. */
export const StandardSetFrameLights=memo(function StandardSetFrameLights({borderId,accent,rim,active,reduceMotion=false}:{borderId:string;accent:string;rim:string;active:boolean;reduceMotion?:boolean}){
 const [size,setSize]=useState<Size>();
 const {reduced,running}=useCosmeticMotionPolicy(active,reduceMotion);
 const clock=useLoopProgress(STANDARD_SET_FRAME_LIGHT_LOOP_MS,running&&!!size);
 const placed=useMemo(()=>!size?[]:STANDARD_SET_FRAME_LIGHTS.flatMap((light):Placed[]=>{
  const p=standardSetFrameLightPoint(size.w,size.h,light.x,light.y,borderId);
  return p?[{light,x:p.x,y:p.y,d:light.size*p.scale}]:[];
 }),[size,borderId]);
 if(!active)return null;
 return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill,s.layer]} onLayout={e=>{const {width:w,height:h}=e.nativeEvent.layout;setSize(v=>v&&v.w===w&&v.h===h?v:{w,h});}}>
  {running?placed.map(item=><Light key={borderId+':'+item.light.key} item={item} clock={clock} accent={accent} rim={rim}/>)
   :reduced?placed.map(({light,x,y,d})=>{
    const o=light.opacity[Math.round((light.phase.length-1)*STANDARD_SET_FRAME_LIGHT_STILL_AT)]*.7;
    return o<.05?null:<View key={borderId+':'+light.key} style={[s.node,{left:x-d/2,top:y-d/2,width:d,height:d,opacity:o}]}>
     <Image accessible={false} source={GLOW} fadeDuration={0} resizeMode="stretch" style={[StyleSheet.absoluteFill,s.fill,{tintColor:accent}]}/>
     <Image accessible={false} source={SPARKLE} fadeDuration={0} resizeMode="contain" style={[s.spark,{tintColor:rim}]}/>
    </View>;
   }):null}
 </View>;
});
const s=StyleSheet.create({layer:{zIndex:11},node:{position:'absolute',alignItems:'center',justifyContent:'center'},fill:{width:'100%',height:'100%'},spark:{width:'62%',height:'62%'}});
