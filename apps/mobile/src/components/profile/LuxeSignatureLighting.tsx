import {memo,useMemo} from 'react';
import {Animated,StyleSheet,View,type ImageSourcePropType} from 'react-native';
import {constantProfileChannel} from '../../core/profile-effect-density';
import {LUXE_LIGHTING_PHASE,luxeSignatureLightingTracks,type LuxeLightingTheme} from '../../core/luxe-signature-lighting';

type Props={clock:Animated.Value;ratio:number;theme:LuxeLightingTheme;primary:ImageSourcePropType;secondary:ImageSourcePropType};
/** Local atmospheric light behind identity content. Parent owns lifecycle and
 * the native clock; this layer does not run independent loops or animate text. */
export const LuxeSignatureLighting=memo(function LuxeSignatureLighting({clock,ratio,theme,primary,secondary}:Props){
 const tracks=useMemo(()=>luxeSignatureLightingTracks(theme).map(track=>{
  const sample=(key:'x'|'y'|'opacity'|'scaleX'|'scaleY',factor=1)=>{
   const outputRange=track.frames.map(frame=>frame[key]*factor);
   return constantProfileChannel(outputRange)??clock.interpolate({inputRange:LUXE_LIGHTING_PHASE,outputRange,extrapolate:'clamp'});
  };
  return {track,width:track.width*ratio,height:track.height*ratio,opacity:sample('opacity'),
   x:sample('x',ratio),y:sample('y',ratio),sx:sample('scaleX'),sy:sample('scaleY')};
 }),[clock,ratio,theme]);
 return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
  {tracks.map(({track,width,height,opacity,x,y,sx,sy})=><Animated.Image key={track.key}
   source={track.texture==='primary'?primary:secondary} resizeMode="stretch" fadeDuration={0}
   style={{position:'absolute',left:-width/2,top:-height/2,width,height,tintColor:track.tint,opacity,
    transform:[{translateX:x},{translateY:y},{scaleX:sx},{scaleY:sy}]}}/>)}
 </View>;
});
