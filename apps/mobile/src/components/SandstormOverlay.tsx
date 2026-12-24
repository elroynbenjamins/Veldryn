import {useEffect,useMemo,useRef,useState} from 'react';
import {Animated,Easing,StyleSheet,View} from 'react-native';

export type SandstormStrength=1|2|3;

/** Wind layers, weakest first. A stronger storm adds faster, denser layers on top
 * of the ones already blowing, so a phase change never restarts the sand. */
const LAYERS=[
  {grains:30,periodMs:4200,length:7,thickness:1.5,opacity:.55,color:'#f3dcae'},
  {grains:70,periodMs:2300,length:13,thickness:1.2,opacity:.6,color:'#e8b96f'},
  {grains:130,periodMs:1200,length:24,thickness:1,opacity:.6,color:'#ffe8bd'},
] as const;
const HAZE_OPACITY:Record<SandstormStrength,number>={1:.05,2:.14,3:.3};

/** Stable scatter: the same grain stays in the same place across renders. */
const scatter=(index:number,salt:number)=>{const value=Math.sin(index*127.1+salt*311.7)*43758.5453;return value-Math.floor(value);};

function WindLayer({layer,width,height,salt}:{layer:typeof LAYERS[number];width:number;height:number;salt:number}){
  const drift=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    const loop=Animated.loop(Animated.timing(drift,{toValue:1,duration:layer.periodMs,easing:Easing.linear,useNativeDriver:true,isInteraction:false}));
    loop.start();return()=>loop.stop();
  },[drift,layer.periodMs]);
  const grains=useMemo(()=>Array.from({length:layer.grains},(_,index)=>({
    x:scatter(index,salt)*width,y:scatter(index,salt+1)*height,
    length:layer.length*(.55+scatter(index,salt+2)*.9),
  })),[layer,width,height,salt]);
  // Two copies side by side: when the first has blown off, the second is exactly in its place.
  return <Animated.View style={[StyleSheet.absoluteFill,{opacity:layer.opacity,transform:[{translateX:drift.interpolate({inputRange:[0,1],outputRange:[0,-width]})}]}]}>
    {[0,width].flatMap(offset=>grains.map((grain,index)=><View key={offset+':'+index} style={{position:'absolute',left:offset+grain.x,top:grain.y,
      width:grain.length,height:layer.thickness,borderRadius:layer.thickness,backgroundColor:layer.color,transform:[{rotate:'-7deg'}]}}/>))}
  </Animated.View>;
}

/** Blowing sand over its parent. With reduced motion only the haze is drawn. */
export function SandstormOverlay({strength,reduceMotion}:{strength:SandstormStrength;reduceMotion:boolean}){
  const [size,setSize]=useState({width:0,height:0});
  const haze=useRef(new Animated.Value(HAZE_OPACITY[strength])).current;
  useEffect(()=>{
    if(reduceMotion){haze.setValue(HAZE_OPACITY[strength]);return;}
    const fade=Animated.timing(haze,{toValue:HAZE_OPACITY[strength],duration:900,useNativeDriver:true});
    fade.start();return()=>fade.stop();
  },[haze,strength,reduceMotion]);
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill,{overflow:'hidden'}]}
    onLayout={({nativeEvent:{layout}})=>setSize(old=>old.width===layout.width&&old.height===layout.height?old:{width:layout.width,height:layout.height})}>
    <Animated.View style={[StyleSheet.absoluteFill,{backgroundColor:'#b9833f',opacity:haze}]}/>
    {!reduceMotion&&size.width>0?LAYERS.slice(0,strength).map((layer,index)=><WindLayer key={index} layer={layer} width={size.width} height={size.height} salt={index*17+3}/>):null}
  </View>;
}
