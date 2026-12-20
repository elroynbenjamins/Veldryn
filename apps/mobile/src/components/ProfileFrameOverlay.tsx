import {useState} from 'react';
import {Image,StyleSheet,View,type ImageSourcePropType} from 'react-native';
import {profileFrameSegments,profileSceneFrameSegments,profileSceneFrameCorner,profileSceneUsesWholeFrame,profileStandardFramePieces} from '../core/profile-frame-layout';

/** Last sibling in the card: no rounded clipping, no second CSS border. */
export function ProfileFrameOverlay({source,minCorner,sceneSafe=false,borderId}:{source:ImageSourcePropType;minCorner?:number;sceneSafe?:boolean;borderId?:string|null}){
 const [size,setSize]=useState({width:0,height:0});
 // React Native Web has no resolveAssetSource; this catalog is authored at 16:9.
 const asset=Image.resolveAssetSource?.(source),aspect=asset?.width&&asset?.height?asset.width/asset.height:16/9;
 const whole=sceneSafe&&profileSceneUsesWholeFrame(size.width,size.height,aspect,borderId);
 return <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{zIndex:10}]} onLayout={({nativeEvent:{layout}})=>setSize(previous=>previous.width===layout.width&&previous.height===layout.height?previous:{width:layout.width,height:layout.height})}>
  {whole?<Image accessible={false} source={source} resizeMode="stretch" fadeDuration={0} style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>: ((sceneSafe?profileStandardFramePieces(size.width,size.height,aspect,borderId):null)??(sceneSafe?profileSceneFrameSegments:profileFrameSegments)(size.width,size.height,aspect,sceneSafe?profileSceneFrameCorner(size.width,size.height,borderId,minCorner):minCorner)).map(p=><View key={p.key} style={{position:'absolute',overflow:'hidden',left:p.x,top:p.y,width:p.width,height:p.height}}>
   <Image accessible={false} source={source} resizeMode="stretch" fadeDuration={0} style={{position:'absolute',left:p.imageLeft,top:p.imageTop,width:p.imageWidth,height:p.imageHeight}}/>
  </View>)}
 </View>;
}
