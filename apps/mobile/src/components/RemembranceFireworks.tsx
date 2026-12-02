import {useEffect,useMemo,useRef} from 'react';
import {Animated,StyleSheet,View,useWindowDimensions} from 'react-native';

// Three waves of three bursts, 24 sparks per burst. A shared native-driver
// progress value per wave keeps work bounded and avoids JS per-frame timers.
const colors=['#ffdc84','#d68bff','#7bd8ff'] as const;
export const REMEMBRANCE_FIREWORK_WAVES=3;
export const REMEMBRANCE_FIREWORK_BURSTS=3;
export const REMEMBRANCE_FIREWORK_SPARKS=24;
const bursts=Array.from({length:REMEMBRANCE_FIREWORK_BURSTS},(_,b)=>
 Array.from({length:REMEMBRANCE_FIREWORK_SPARKS},(_,i)=>{
 const a=i/REMEMBRANCE_FIREWORK_SPARKS*Math.PI*2;
 const r=28+((i*37+b*19)%48);
 return {x:Math.round(Math.cos(a)*r),y:Math.round(Math.sin(a)*r),color:colors[b],size:i%5===0?4:2};
 }));
export function RemembranceFireworks({onComplete}:{onComplete:()=>void}){
 const {width}=useWindowDimensions(),progress=useRef(new Animated.Value(0)).current;
 const wave=useRef(0),mounted=useRef(true),callback=useRef(onComplete);callback.current=onComplete;
 const layout=useMemo(()=>bursts.map((spark,b)=>({spark,left:(.24+b*.26)*Math.min(width,500),top:52+(b%2)*52})),[width]);
 useEffect(()=>{
  mounted.current=true;wave.current=0;
  let animation:Animated.CompositeAnimation|undefined;
  const next=()=>{
   if(!mounted.current)return;
   if(wave.current>=REMEMBRANCE_FIREWORK_WAVES){callback.current();return;}
   wave.current++;progress.setValue(0);
   animation=Animated.timing(progress,{toValue:1,duration:820,useNativeDriver:true,isInteraction:false});
   animation.start(({finished})=>{if(finished&&mounted.current)next();});
  };
  next();
  return()=>{mounted.current=false;animation?.stop();};
 },[progress]);
 return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.overlay}>
  {layout.map(({spark,left,top},b)=>spark.map((p,i)=><Animated.View key={b+':'+i} style={[s.spark,{left,top,width:p.size,height:p.size,backgroundColor:p.color,
   opacity:progress.interpolate({inputRange:[0,.12,.65,1],outputRange:[0,1,.85,0]}),
   transform:[{translateX:progress.interpolate({inputRange:[0,1],outputRange:[0,p.x]})},{translateY:progress.interpolate({inputRange:[0,1],outputRange:[0,p.y+22]})}]}]}/>))}
 </View>;
}
const s=StyleSheet.create({overlay:{position:'absolute',top:0,right:0,bottom:0,left:0,overflow:'hidden',zIndex:5},spark:{position:'absolute'}});
