import {useEffect,useMemo,useRef,useState} from 'react';
import {Animated,Easing,StyleSheet,View} from 'react-native';

// Three waves, each with three different origins. Nine locations across the
// measured viewport, 216 sparks in total, at most 72 animated views at once.
const colors=['#ffdc84','#d68bff','#7bd8ff','#ff9aa7','#a8f3b2','#ffe8ac'] as const;
export const REMEMBRANCE_FIREWORK_WAVES=3;
export const REMEMBRANCE_FIREWORK_BURSTS=3;
export const REMEMBRANCE_FIREWORK_SPARKS=24;
export const REMEMBRANCE_FIREWORK_ORIGINS=[
 [[0.18,0.18],[0.82,0.48],[0.50,0.78]],
 [[0.50,0.20],[0.18,0.48],[0.82,0.78]],
 [[0.82,0.18],[0.50,0.48],[0.18,0.78]]
] as const;
const bursts=Array.from({length:REMEMBRANCE_FIREWORK_WAVES},(_,w)=>
 Array.from({length:REMEMBRANCE_FIREWORK_BURSTS},(_,b)=>
  Array.from({length:REMEMBRANCE_FIREWORK_SPARKS},(_,i)=>{
   const a=(i/REMEMBRANCE_FIREWORK_SPARKS+w*.025)*Math.PI*2;
   const r=28+((i*37+b*19+w*13)%48);
   return {x:Math.round(Math.cos(a)*r),y:Math.round(Math.sin(a)*r),color:colors[(w*2+b)%colors.length],size:i%5===0?4:2};
  })));
export function RemembranceFireworks({onComplete}:{onComplete:()=>void}){
 const [{width,height},setBounds]=useState({width:0,height:0});
 const [wave,setWave]=useState(0),progress=useRef(new Animated.Value(0)).current;
 const callback=useRef(onComplete);callback.current=onComplete;
 const ready=width>0&&height>0;
 const layout=useMemo(()=>{
  const scale=Math.min(1,width/460,height/530);
  return REMEMBRANCE_FIREWORK_ORIGINS[wave].map(([x,y],b)=>({
   spark:bursts[wave][b],left:x*width,top:y*height,scale
  }));
 },[width,height,wave]);
 useEffect(()=>{
  if(!ready)return;
  let active=true;
  progress.setValue(0);
  const animation=Animated.timing(progress,{toValue:1,duration:900,easing:Easing.out(Easing.cubic),useNativeDriver:true,isInteraction:false});
  animation.start(({finished})=>{
   if(!finished||!active)return;
   if(wave+1===REMEMBRANCE_FIREWORK_WAVES)callback.current();
   else setWave(wave+1);
  });
  return()=>{active=false;animation.stop();};
 },[ready,wave,progress]);
 return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
  onLayout={e=>{const {width,height}=e.nativeEvent.layout;setBounds(old=>old.width===width&&old.height===height?old:{width,height})}} style={s.overlay}>
  {ready?layout.map(({spark,left,top,scale},b)=>spark.map((p,i)=><Animated.View key={b+':'+i} style={[s.spark,{left,top,width:p.size,height:p.size,backgroundColor:p.color,
   opacity:progress.interpolate({inputRange:[0,.12,.65,1],outputRange:[0,1,.85,0]}),
   transform:[{translateX:progress.interpolate({inputRange:[0,1],outputRange:[0,p.x*scale]})},{translateY:progress.interpolate({inputRange:[0,1],outputRange:[0,(p.y+22)*scale]})}]}]}/>)):null}
 </View>;
}
const s=StyleSheet.create({overlay:{position:'absolute',top:0,right:0,bottom:0,left:0,overflow:'hidden',zIndex:5},spark:{position:'absolute'}});
