import {memo,useEffect,useMemo,useRef,useState} from 'react';
import {AccessibilityInfo,Animated,AppState,Easing,StyleSheet,View} from 'react-native';
import {FROSTFALL_SNOW_COUNTS,FROSTFALL_SNOW_PERIOD_MS,frostfallSnowTrack,type FrostfallSnowDensity} from '../core/frostfall-ambient-motion';

type Props={reduceMotion?:boolean;variant:'snow'|'lights'|'reward'|'snow-and-lights';density?:FrostfallSnowDensity;lightCount?:number};
// One native-driven clock per visible surface; no per-frame JS, timers or images.
export const FrostfallAmbient=memo(function FrostfallAmbient({reduceMotion=false,variant,density='hero',lightCount=5}:Props){
 const value=useRef(new Animated.Value(0)).current;
 const [size,setSize]=useState({width:0,height:0});
 const {width,height}=size;
 const measured=width>0&&height>0;
 const [systemReduced,setSystemReduced]=useState(true);
 const reduced=reduceMotion||systemReduced;
 const snow=variant==='snow'||variant==='snow-and-lights',warm=variant==='lights'||variant==='snow-and-lights';
 useEffect(()=>{
  let mounted=true,changed=false;
  const subscription=AccessibilityInfo.addEventListener('reduceMotionChanged',enabled=>{if(mounted){changed=true;setSystemReduced(enabled);}});
  void AccessibilityInfo.isReduceMotionEnabled().then(enabled=>{if(mounted&&!changed)setSystemReduced(enabled);}).catch(()=>{});
  return()=>{mounted=false;subscription.remove();};
 },[]);
 useEffect(()=>{
  let loop:Animated.CompositeAnimation|undefined;
  const sync=(state:typeof AppState.currentState)=>{
   if(reduced||!measured||state!=='active'){
    loop?.stop();loop=undefined;return;
   }
   if(loop)return;
   value.setValue(0);
   loop=Animated.loop(Animated.timing(value,{toValue:1,duration:FROSTFALL_SNOW_PERIOD_MS,easing:Easing.linear,useNativeDriver:true,isInteraction:false}));
   loop.start();
  };
  sync(AppState.currentState);const subscription=AppState.addEventListener('change',sync);
  return()=>{subscription.remove();loop?.stop();value.stopAnimation();};
 },[reduced,measured,value]);
 const tracks=useMemo(()=>!snow||reduced||!height||!width?[]:Array.from({length:FROSTFALL_SNOW_COUNTS[density]},(_,i)=>{
  const t=frostfallSnowTrack(i,height,density,width);
  return {size:t.size,left:t.left,opacity:value.interpolate({inputRange:t.inputRange,outputRange:t.opacity}),x:value.interpolate({inputRange:t.inputRange,outputRange:t.translateX}),y:value.interpolate({inputRange:t.inputRange,outputRange:t.translateY})};
 }),[density,height,width,snow,reduced,value]);
 const glowTracks=useMemo(()=>[value.interpolate({inputRange:[0,.25,.5,.75,1],outputRange:[.25,.60,.32,.49,.25]}),value.interpolate({inputRange:[0,.25,.5,.75,1],outputRange:[.47,.26,.56,.27,.47]})],[value]);
 const combat=density==='combat'||density==='boss';
 const stillPositions=combat?[16,83]:density==='compact'?[14,76,89]:[9,38,69,87];
 const lights=Math.min(8,Math.max(0,Math.floor(lightCount)));
 const glowOpacity=reduced ? .28 : glowTracks[0];
 return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[StyleSheet.absoluteFill,{overflow:'hidden'}]} onLayout={({nativeEvent:{layout}})=>setSize(old=>old.height===layout.height&&old.width===layout.width?old:{height:layout.height,width:layout.width})}>
  {snow&&!combat?<View style={{position:'absolute',top:0,left:0,right:0,height:1,backgroundColor:'#b9ebff',opacity:.20}}/>:null}
  {snow&&(reduced?stillPositions.map((left,i)=><View key={left} style={{position:'absolute',left:`${left}%`,top:`${13+i*19}%`,width:2,height:2,backgroundColor:'#e3faff',opacity:.23}}/>):tracks.map((t,i)=><Animated.View key={i} style={{position:'absolute',left:`${t.left}%`,top:0,width:t.size,height:t.size,borderRadius:t.size>3?1:0,backgroundColor:i%3===0?'#f5fcff':i%3===1?'#a9d9f2':'#c8efff',opacity:t.opacity,transform:[{translateX:t.x},{translateY:t.y}]}}/>))}
  {warm?[0,1].map(group=><Animated.View key={group} style={[StyleSheet.absoluteFill,{opacity:reduced ? .28 : glowTracks[group]}]}>{Array.from({length:lights},(_,i)=>i%2===group?<View key={i} style={{position:'absolute',left:`${9+i*11}%`,top:`${20+(i*17)%47}%`,width:i%3===0?5:3,height:i%3===0?5:3,borderRadius:3,backgroundColor:i%3===0?'#fff0bf':'#ffce87'}}/>:null)}</Animated.View>):null}
  {variant==='reward'?<Animated.View style={{position:'absolute',top:0,right:0,left:0,height:2,backgroundColor:'#dbffff',opacity:glowOpacity}}/>:null}
 </View>;
});
