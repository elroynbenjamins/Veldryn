import {useEffect,useRef} from 'react';
import {Animated,AppState,StyleSheet,View} from 'react-native';

type Props={reduceMotion?:boolean;variant:'snow'|'lights'|'reward'};
// One native-driven opacity/translation loop per surface. No timers, touch capture,
// accessibility focus, image decoding, or JavaScript work on animation frames.
export function FrostfallAmbient({reduceMotion=true,variant}:Props){
 const value=useRef(new Animated.Value(0)).current;
 useEffect(()=>{
  let loop:Animated.CompositeAnimation|undefined;
  const sync=()=>{
   loop?.stop();value.setValue(0);
   if(reduceMotion||AppState.currentState!=='active')return;
   loop=Animated.loop(Animated.sequence([
    Animated.timing(value,{toValue:1,duration:2600,useNativeDriver:true,isInteraction:false}),
    Animated.timing(value,{toValue:0,duration:2600,useNativeDriver:true,isInteraction:false}),
   ]));loop.start();
  };
  sync();const subscription=AppState.addEventListener('change',sync);
  return()=>{subscription.remove();loop?.stop();value.stopAnimation();};
 },[reduceMotion,value]);
 const snow=variant==='snow',warm=variant==='lights';
 const opacity=reduceMotion?0.35:value.interpolate({inputRange:[0,1],outputRange:[0.18,0.65]});
 return <Animated.View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[StyleSheet.absoluteFill,{opacity,transform:[{translateY:snow&&!reduceMotion?value.interpolate({inputRange:[0,1],outputRange:[-3,5]}):0}]}]}>
  {snow||warm?[9,25,48,69,87].map((left,i)=><View key={left} style={{position:'absolute',left:`${left}%`,top:snow?`${9+(i*13)%53}%`:`${18+(i*7)%29}%`,width:i%2?3:2,height:i%2?3:2,borderRadius:2,backgroundColor:warm?'#ffdda0':'#e3faff'}}/>):<View style={{position:'absolute',top:0,right:0,left:0,height:2,backgroundColor:'#dbffff'}}/>}
 </Animated.View>;
}
