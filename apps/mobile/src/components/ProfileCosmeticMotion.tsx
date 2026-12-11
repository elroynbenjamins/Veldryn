import {doubleProfileMotionTracks,doubleProfileGlowTracks,secondaryProfileGlowPoint,profileDensityUpgradeEnabled} from '../core/profile-effect-density';
import {memo,useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Animated,Easing,Image,StyleSheet,View,type ImageSourcePropType,type LayoutChangeEvent,type NativeScrollEvent,type NativeSyntheticEvent} from 'react-native';
import {profileFrameSegments,profileSceneFrameSegments,profileSceneGlowBounds,profileSceneArtworkGlowBounds} from '../core/profile-frame-layout';
import {sampleCosmeticTrack,samplePresentedCosmeticTrack,standardCosmeticTracks,isStandardCosmeticMotion,samplePresentedCosmeticGlow,signatureFrameTimeline,signatureSceneFrameTimeline,ambientFrameTimeline,standardTrackInterpolation,type MotionTrack,standardOrnamentFrame,cosmeticViewportVisible,MOTION_STEPS as steps} from '../core/profile-cosmetic-motion-v2';
import type {CosmeticRenderArt,CosmeticSceneEffectArt} from '../theme/profile-cosmetic-render-art';
import {isPremiumCosmeticMotion,usesArtworkGlowAnchors,type ProfileCosmeticRuntime,type ProfileParticleKind} from '../theme/profile-cosmetic-runtime-v1';
import {useCosmeticMotionPolicy,LOOP_NATIVE_DRIVER} from './anim/motion';
const SW=768,SH=432;
const SIGNATURE_ATLAS={
 gloamward:require('../../assets/profile-cosmetics-signatures/gloamward.png'),
 frostbound:require('../../assets/profile-cosmetics-signatures/frostbound.png'),
 amberglass:require('../../assets/profile-cosmetics-signatures/amberglass.png'),
 briarbound:require('../../assets/profile-cosmetics-signatures/briarbound.png'),
 tideborne:require('../../assets/profile-cosmetics-signatures/tideborne.png'),
 clockwork:require('../../assets/profile-cosmetics-signatures/clockwork.png'),
 stormforged:require('../../assets/profile-cosmetics-signatures/stormforged.png'),
 'crimson-oath':require('../../assets/profile-cosmetics-signatures/crimson-oath.png'),
} as const;
// Frostbound only: three small, transparent, hand-authored pixel silhouettes.
const FROST_PARTICLES={
 distant:require('../../assets/profile-cosmetics-frost/far.png'),
 crystal:require('../../assets/profile-cosmetics-frost/crystal.png'),
 flake:require('../../assets/profile-cosmetics-frost/flake.png'),
} as const;
// Original standard collections: custom art for every ambient track. The
// other three retain their animated signature atlas on the two lead tracks.
const AMBIENT_PARTICLES={
 gloamward:{main:require('../../assets/profile-cosmetics-ambient/wisp.png'),small:require('../../assets/profile-cosmetics-ambient/arcane-spark.png')},
 amberglass:{main:require('../../assets/profile-cosmetics-ambient/ember.png'),small:require('../../assets/profile-cosmetics-ambient/ember-spark.png')},
 briarbound:{main:require('../../assets/profile-cosmetics-ambient/leaf.png'),small:require('../../assets/profile-cosmetics-ambient/firefly.png')},
} as const;
// Add richer primary sprites to Wave 2 while retaining its authored secondary
// sprites, four-frame signature atlases and certified source manifests.
const WAVE2_AMBIENT={
 tideborne:require('../../assets/profile-cosmetics-ambient/pearl-bubble.png'),
 clockwork:require('../../assets/profile-cosmetics-ambient/brass-gear.png'),
 stormforged:require('../../assets/profile-cosmetics-ambient/lightning-branch.png'),
 'crimson-oath':require('../../assets/profile-cosmetics-ambient/scarlet-petal.png'),
} as const;
// Premium collections use their own authored Ascendant sprites, never procedural shapes.
const PREMIUM_PARTICLES={
 celestial:require('../../assets/ascendant/celestial/celestial_star.webp'),
 draconic:require('../../assets/ascendant/draconic/ember.webp'),
 abyssal:require('../../assets/ascendant/abyssal/abyssal_mote.webp'),
 paradox:require('../../assets/ascendant/paradox/paradox_glint.webp'),
} as const;
const PREMIUM_HALO=require('../../assets/ascendant/shared/soft_glow.webp') as ImageSourcePropType;
function ambientParticle(profile:Parameters<typeof isStandardCosmeticMotion>[0],index:number):ImageSourcePropType|undefined{
 if(isPremiumCosmeticMotion(profile))return PREMIUM_PARTICLES[profile];
 if(profile==='tideborne'&&index>=0&&index<=2)return WAVE2_AMBIENT.tideborne;
 if(profile==='clockwork'&&(index===0||index===3))return WAVE2_AMBIENT.clockwork;
 if(profile==='stormforged'&&(index===0||index===1))return WAVE2_AMBIENT.stormforged;
 if(profile==='crimson-oath'&&index>=0&&index<=2)return WAVE2_AMBIENT['crimson-oath'];
 if(profile==='frostbound')return index>=7?FROST_PARTICLES.distant:index===1||index===3||index===4?FROST_PARTICLES.distant:index===0||index===6?FROST_PARTICLES.crystal:FROST_PARTICLES.flake;
 if(profile!=='gloamward'&&profile!=='amberglass'&&profile!=='briarbound')return undefined;
 const pair=AMBIENT_PARTICLES[profile];
 const small=profile==='briarbound'?index>=3:index===3||index===4;
 return small?pair.small:pair.main;
}
// One hero ambient particle per standard set gets genuine frame changes.
const AMBIENT_ATLAS={
 'gloamward':require('../../assets/profile-cosmetics-ambient-motion/gloamward.png'),
 'frostbound':require('../../assets/profile-cosmetics-ambient-motion/frostbound.png'),
 'amberglass':require('../../assets/profile-cosmetics-ambient-motion/amberglass.png'),
 'briarbound':require('../../assets/profile-cosmetics-ambient-motion/briarbound.png'),
 'tideborne':require('../../assets/profile-cosmetics-ambient-motion/tideborne.png'),
 'clockwork':require('../../assets/profile-cosmetics-ambient-motion/clockwork.png'),
 'stormforged':require('../../assets/profile-cosmetics-ambient-motion/stormforged.png'),
 'crimson-oath':require('../../assets/profile-cosmetics-ambient-motion/crimson-oath.png'),
} as const;
type SignatureSprite={source:ImageSourcePropType;translateX:Animated.AnimatedInterpolation<number>};
function signatureSprite(profile:Parameters<typeof isStandardCosmeticMotion>[0],index:number,width:number,clock:Animated.Value,ornament=false,track?:MotionTrack):SignatureSprite|undefined{
 // Candidate effects use their own procedural shapes until matching atlases are approved.
 if(profile==='nightreaver'||profile==='amethyst-sanctum'||profile==='sunforged-crown')return undefined;
 if(!ornament&&isStandardCosmeticMotion(profile)&&index===0&&width>=7){
  const timeline=ambientFrameTimeline(profile,track);
  return {source:AMBIENT_ATLAS[profile],translateX:clock.interpolate({inputRange:timeline.inputRange,outputRange:timeline.frames.map(frame=>-frame*width)})};
 }
 if(!isStandardCosmeticMotion(profile)||(!ornament&&profile==='frostbound')||(ornament?!standardOrnamentFrame(profile,index,width):(index<5||index>6)))return undefined;
 const timeline=ornament?signatureFrameTimeline(index===0?0:3,4):signatureSceneFrameTimeline(profile,index);
 return {source:SIGNATURE_ATLAS[profile],translateX:clock.interpolate({inputRange:timeline.inputRange,outputRange:timeline.frames.map(frame=>-frame*width)})};
}
const SignatureSpriteFrame=memo(function SignatureSpriteFrame({sprite,size}:{sprite:SignatureSprite;size:number}){
 return <View style={{width:size,height:size,overflow:'hidden'}}><Animated.Image source={sprite.source} fadeDuration={0} resizeMode="stretch" style={{position:'absolute',left:0,top:0,width:size*4,height:size,transform:[{translateX:sprite.translateX}]}}/></View>;
});
const StaticSignatureSprite=memo(function StaticSignatureSprite({profile,size}:{profile:Parameters<typeof isStandardCosmeticMotion>[0];size:number}){
 if(profile==='nightreaver'||profile==='amethyst-sanctum'||profile==='sunforged-crown'||!isStandardCosmeticMotion(profile))return null;
 return <View style={{width:size,height:size,overflow:'hidden'}}><Image source={SIGNATURE_ATLAS[profile]} fadeDuration={0} resizeMode="stretch" style={{position:'absolute',left:-size*2,top:0,width:size*4,height:size}}/></View>;
});
type Segment=ReturnType<typeof profileFrameSegments>[number];
type Rect=readonly [number,number,number,number];
export function mapCosmeticSprite(p:Segment,[sx,sy,sw,sh]:Rect){
 const scaleX=p.imageWidth/SW,scaleY=p.imageHeight/SH;
 const x=p.x+p.imageLeft+sx*scaleX,y=p.y+p.imageTop+sy*scaleY;
 const width=sw*scaleX,height=sh*scaleY;
 const left=Math.max(x,p.x),top=Math.max(y,p.y),right=Math.min(x+width,p.x+p.width),bottom=Math.min(y+height,p.y+p.height);
 if(right<=left||bottom<=top)return null;
 return {left,top,width:right-left,height:bottom-top,imageLeft:x-left,imageTop:y-top,imageWidth:width,imageHeight:height};
}
/** Scroll handlers update React state only when the card enters/leaves the viewport.
 * No polling, measurement bridge calls, or per-frame React animation work. */
export function useCosmeticScrollVisibility(){
 const geometry=useRef({sceneTop:0,sceneHeight:0,scrollTop:0,viewportHeight:0});
 const [visible,setVisible]=useState(false);
 const last=useRef(false);
 const refresh=useCallback(()=>{
  const g=geometry.current,next=cosmeticViewportVisible(g.sceneTop,g.sceneHeight,g.scrollTop,g.viewportHeight);
  if(next!==last.current){last.current=next;setVisible(next);}
 },[]);
 const onSceneLayout=useCallback((event:LayoutChangeEvent)=>{
  const {y,height}=event.nativeEvent.layout;geometry.current.sceneTop=y;geometry.current.sceneHeight=height;refresh();
 },[refresh]);
 const onViewportLayout=useCallback((event:LayoutChangeEvent)=>{
  geometry.current.viewportHeight=event.nativeEvent.layout.height;refresh();
 },[refresh]);
 const onScroll=useCallback((event:NativeSyntheticEvent<NativeScrollEvent>)=>{
  geometry.current.scrollTop=event.nativeEvent.contentOffset.y;geometry.current.viewportHeight=event.nativeEvent.layoutMeasurement.height;refresh();
 },[refresh]);
 return {visible,onSceneLayout,onViewportLayout,onScroll};
}
function useClock(enabled:boolean,period:number){
 const [clock]=useState(()=>new Animated.Value(0));
 const [entryOpacity]=useState(()=>new Animated.Value(0));
 useEffect(()=>{
  clock.stopAnimation();entryOpacity.stopAnimation();entryOpacity.setValue(0);
  if(!enabled)return;
  // Restart behind a short native opacity transition rather than flashing a reset phase.
  clock.setValue(0);
  const loop=Animated.loop(Animated.timing(clock,{toValue:1,duration:period,easing:Easing.linear,useNativeDriver:LOOP_NATIVE_DRIVER,isInteraction:false}));
  const entry=Animated.timing(entryOpacity,{toValue:1,duration:180,easing:Easing.out(Easing.quad),useNativeDriver:LOOP_NATIVE_DRIVER,isInteraction:false});
  loop.start();entry.start();
  return()=>{entry.stop();loop.stop();clock.stopAnimation();entryOpacity.stopAnimation();entryOpacity.setValue(0);};
 },[clock,entryOpacity,enabled,period]);
 return {clock,entryOpacity};
}
export const AnimatedProfileBorderGlows=memo(function AnimatedProfileBorderGlows({art,active,reduceMotion:requestedReduceMotion=false}:{art:CosmeticRenderArt;active:boolean;reduceMotion?:boolean}){
 const {reduced:reduceMotion,running}=useCosmeticMotionPolicy(active,requestedReduceMotion);
 const [size,setSize]=useState({width:0,height:0});const enabled=running&&size.width>0&&size.height>0;const {clock,entryOpacity}=useClock(running&&enabled,12000);
 const segments=useMemo(()=>profileSceneFrameSegments(size.width,size.height,16/9),[size.width,size.height]);
 const layers=useMemo(()=>!active||(!running&&!reduceMotion)||!size.width||!size.height?[]:art.glows.flatMap((g,index)=>{
  const pieces=segments.flatMap(p=>{const box=mapCosmeticSprite(p,g.sourceRect);return box?[{key:p.key,box}]:[];});
  if(!pieces.length)return [];
  // Composite only the sprite's clipped footprint, never a full card per glow.
  const left=Math.min(...pieces.map(p=>p.box.left)),top=Math.min(...pieces.map(p=>p.box.top));
  const right=Math.max(...pieces.map(p=>p.box.left+p.box.width)),bottom=Math.max(...pieces.map(p=>p.box.top+p.box.height));
  const samples=reduceMotion?[]:steps.map(f=>samplePresentedCosmeticGlow(art.motionProfile,f,g.periodMs,g.phaseMs,g.peakOpacity,(g.sourceRect[0]+g.sourceRect[2]/2)/SW,(g.sourceRect[1]+g.sourceRect[3]/2)/SH,index>=12));
  const opacity=reduceMotion?g.peakOpacity*.28:clock.interpolate({inputRange:steps,outputRange:samples.map(p=>p.opacity)});
  const scale=reduceMotion||!isStandardCosmeticMotion(art.motionProfile)?1:clock.interpolate({inputRange:steps,outputRange:samples.map(p=>p.scale)});
  const diameter=Math.min(right-left,bottom-top);
  const ornament=reduceMotion||pieces.length!==1?undefined:signatureSprite(art.motionProfile,index,diameter,clock,true);
  const [sx,sy]=secondaryProfileGlowPoint((left+right)/2/size.width,(top+bottom)/2/size.height,index);
  const secondaryBounds=reduceMotion||!profileDensityUpgradeEnabled(art.motionProfile)?null:profileSceneGlowBounds(size.width,size.height,sx,sy,Math.min(7,Math.max(3,diameter*.48)));
  const secondaryOpacity=reduceMotion||!profileDensityUpgradeEnabled(art.motionProfile)?0:clock.interpolate({inputRange:steps,outputRange:steps.map(f=>samplePresentedCosmeticGlow(art.motionProfile,f,g.periodMs,g.phaseMs+g.periodMs*.41,g.peakOpacity*.74,sx,sy,index>=12).opacity)});
  return [{g,index,opacity,scale,pieces,left,top,width:right-left,height:bottom-top,diameter,ornament,secondaryBounds,secondaryOpacity}];
 }),[active,running,reduceMotion,art,clock,segments,size.width,size.height]);
 if(!active)return null;
 return <Animated.View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{zIndex:11,opacity:reduceMotion?1:entryOpacity}]} onLayout={({nativeEvent:{layout}})=>setSize(old=>old.width===layout.width&&old.height===layout.height?old:{width:layout.width,height:layout.height})}>
  {layers.map(({index,secondaryBounds:b,secondaryOpacity})=>b?<Animated.View key={'secondary-'+index} style={{position:'absolute',left:b.x,top:b.y,width:b.width,height:b.height,opacity:secondaryOpacity,alignItems:'center',justifyContent:'center',overflow:'hidden'}}>{ambientParticle(art.motionProfile,index)?<Image source={ambientParticle(art.motionProfile,index)} fadeDuration={0} resizeMode="contain" style={{width:b.width,height:b.height}}/>:<View style={{width:b.width*.55,height:b.height*.55,backgroundColor:'#F7E5BC',transform:[{rotate:'45deg'}]}}/>}</Animated.View>:null)}
  {layers.map(({g,index,opacity,scale,pieces,left,top,width,height,diameter,ornament})=><Animated.View key={index} style={{position:'absolute',left,top,width,height,opacity,transform:[{scale}],overflow:'hidden'}}>{pieces.map(({key,box})=><View key={key} style={{position:'absolute',left:box.left-left,top:box.top-top,width:box.width,height:box.height,overflow:'hidden'}}><Image source={g.source} fadeDuration={0} resizeMode="stretch" style={{position:'absolute',left:box.imageLeft,top:box.imageTop,width:box.imageWidth,height:box.imageHeight}}/></View>)}{ornament&&<View style={{position:'absolute',left:(width-diameter)/2,top:(height-diameter)/2}}><SignatureSpriteFrame sprite={ornament} size={diameter}/></View>}</Animated.View>)}
 </Animated.View>;
});
export const ProfileCosmeticExteriorMatte=memo(function ProfileCosmeticExteriorMatte({source,color}:{source:ImageSourcePropType;color:string}){
 const [size,setSize]=useState({width:0,height:0});
 const segments=useMemo(()=>profileFrameSegments(size.width,size.height,16/9),[size.width,size.height]);
 return <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill} onLayout={({nativeEvent:{layout}})=>setSize(old=>old.width===layout.width&&old.height===layout.height?old:{width:layout.width,height:layout.height})}>
 {segments.map(p=><View key={p.key} style={{position:'absolute',left:p.x,top:p.y,width:p.width,height:p.height,overflow:'hidden'}}><Image source={source} fadeDuration={0} resizeMode="stretch" style={{position:'absolute',left:p.imageLeft,top:p.imageTop,width:p.imageWidth,height:p.imageHeight,tintColor:color}}/></View>)}
 </View>;
});
export const ProfileSceneEffect=memo(function ProfileSceneEffect({art,active,reduceMotion:requestedReduceMotion=false}:{art:CosmeticSceneEffectArt;active:boolean;reduceMotion?:boolean}){
 const {reduced:reduceMotion,running}=useCosmeticMotionPolicy(active,requestedReduceMotion);
 const [size,setSize]=useState({width:0,height:0});const enabled=running&&size.width>0&&size.height>0;const {clock,entryOpacity}=useClock(running&&enabled,art.effectPeriodMs);
 const items=useMemo(()=>!enabled?[]:(profileDensityUpgradeEnabled(art.motionProfile)?doubleProfileMotionTracks(standardCosmeticTracks(art.motionProfile,art.tracks)):standardCosmeticTracks(art.motionProfile,art.tracks)).map((t,i)=>{
  const {inputRange,samples}=standardTrackInterpolation(art.motionProfile,t,size.width,size.height,i,f=>samplePresentedCosmeticTrack(art.motionProfile,t,f,size.width,size.height,i));
  const interp=(key:'x'|'y'|'opacity'|'scale')=>clock.interpolate({inputRange,outputRange:samples.map(p=>p[key])});
  const rotation=clock.interpolate({inputRange,outputRange:samples.map(p=>p.rotation+'deg')});
  return {i,source:ambientParticle(art.motionProfile,i)??t.source,width:samples[0].width,height:samples[0].height,opacity:interp('opacity'),x:interp('x'),y:interp('y'),rotation,scale:isStandardCosmeticMotion(art.motionProfile)?interp('scale'):1,signature:signatureSprite(art.motionProfile,i,samples[0].width,clock,false,t)};
 }),[enabled,art,clock,size.width,size.height]);
 if(!active||reduceMotion)return reduceMotion&&active?<View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{overflow:'hidden'}]}><Image source={art.staticEffect} fadeDuration={0} resizeMode="stretch" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%',opacity:.55}]}/></View>:null;
 if(!active)return null;
 return <Animated.View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{overflow:'hidden',opacity:reduceMotion?1:entryOpacity}]} onLayout={({nativeEvent:{layout}})=>setSize(old=>old.width===layout.width&&old.height===layout.height?old:{width:layout.width,height:layout.height})}>
 {size.width>0&&size.height>0&&items.map(p=>p.signature?<Animated.View key={p.i} style={{position:'absolute',left:0,top:0,width:p.width,height:p.height,opacity:p.opacity,transform:[{translateX:p.x},{translateY:p.y},{rotate:p.rotation},{scale:p.scale}]}}><SignatureSpriteFrame sprite={p.signature} size={p.width}/></Animated.View>:<Animated.Image key={p.i} source={p.source} fadeDuration={0} resizeMode="contain" style={{position:'absolute',left:0,top:0,width:p.width,height:p.height,opacity:p.opacity,transform:[{translateX:p.x},{translateY:p.y},{rotate:p.rotation},{scale:p.scale}]}}/>)}
 </Animated.View>;
});

const ParticleShape=memo(function ParticleShape({kind,accent,soft,size,detail=false}:{kind:ProfileParticleKind;accent:string;soft:string;size:number;detail?:boolean}){
 const bar={position:'absolute' as const,left:'46%' as const,top:'6%' as const,width:'8%' as const,height:'88%' as const,borderRadius:99,backgroundColor:accent};
 if(detail&&kind==='arcane')return <View style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}><View style={{position:'absolute',width:size*.66,height:size*.66,borderWidth:Math.max(1,size*.09),borderColor:accent,transform:[{rotate:'45deg'}]}}/><View style={{width:size*.22,height:size*.22,backgroundColor:'#F3E8FF',transform:[{rotate:'45deg'}]}}/></View>;
 if(detail&&kind==='snowflake')return <View style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}><View style={{width:size*.35,height:size*.80,backgroundColor:accent,borderRadius:2,transform:[{rotate:'30deg'}]}}/><View style={{position:'absolute',width:size*.12,height:size*.55,backgroundColor:'#FFFFFF',transform:[{rotate:'30deg'}]}}/></View>;
 if(detail&&kind==='ember')return <View style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}><View style={{width:size*.28,height:size*.85,backgroundColor:soft,borderRadius:99,transform:[{rotate:'22deg'}]}}/><View style={{position:'absolute',top:size*.14,width:size*.30,height:size*.30,borderRadius:99,backgroundColor:accent}}/></View>;
 if(detail&&kind==='leaf')return <View style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}><View style={{width:size*.60,height:size*.60,borderTopLeftRadius:size*.45,borderBottomRightRadius:size*.45,backgroundColor:soft,transform:[{rotate:'25deg'}]}}/><View style={{position:'absolute',width:size*.47,height:size*.12,backgroundColor:accent,transform:[{rotate:'-45deg'}]}}/></View>;
 if(kind==='snowflake')return <View style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}><View style={bar}/><View style={[bar,{transform:[{rotate:'60deg'}]}]}/><View style={[bar,{transform:[{rotate:'120deg'}]}]}/><View style={{width:size*.22,height:size*.22,borderRadius:99,backgroundColor:'#FFFFFF'}}/></View>;
 if(kind==='leaf')return <View style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}><View style={{width:size*.70,height:size*.42,borderTopLeftRadius:size*.5,borderBottomRightRadius:size*.5,borderTopRightRadius:size*.18,borderBottomLeftRadius:size*.18,backgroundColor:accent,transform:[{rotate:'-28deg'}]}}/><View style={{position:'absolute',width:size*.62,height:1.2,backgroundColor:soft,transform:[{rotate:'-28deg'}]}}/></View>;
 if(kind==='ember')return <View style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}><View style={{width:size*.55,height:size*.55,borderRadius:size*.18,backgroundColor:accent,transform:[{rotate:'45deg'}]}}/><View style={{position:'absolute',bottom:0,width:size*.18,height:size*.42,borderRadius:99,backgroundColor:soft}}/></View>;
 if(kind==='firefly')return <View style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}><View style={{position:'absolute',width:size,height:size,borderRadius:99,backgroundColor:soft,opacity:.20}}/><View style={{width:size*.34,height:size*.34,borderRadius:99,backgroundColor:accent}}/></View>;
 return <View style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}><View style={{position:'absolute',width:size*.78,height:size*.12,borderRadius:99,backgroundColor:soft}}/><View style={{position:'absolute',width:size*.12,height:size*.78,borderRadius:99,backgroundColor:soft}}/><View style={{width:size*.42,height:size*.42,backgroundColor:accent,transform:[{rotate:'45deg'}]}}/></View>;
});
const PremiumGlowCore=memo(function PremiumGlowCore({runtime,size}:{runtime:ProfileCosmeticRuntime;size:number}){
 if(!isPremiumCosmeticMotion(runtime.motionProfile))return null;
 // One tinted halo plus the sprite: two native images per glint keeps 12 premium lights at 24 images.
 return <><Image source={PREMIUM_HALO} fadeDuration={0} resizeMode="stretch" style={{position:'absolute',width:size*.9,height:size*.9,tintColor:runtime.accent,opacity:.85}}/><Image source={PREMIUM_PARTICLES[runtime.motionProfile]} fadeDuration={0} resizeMode="contain" style={{width:size*.78,height:size*.78}}/></>;
});
export const ProceduralProfileBorderGlows=memo(function ProceduralProfileBorderGlows({runtime,active,reduceMotion:requestedReduceMotion=false}:{runtime:ProfileCosmeticRuntime;active:boolean;reduceMotion?:boolean}){
 const {reduced:reduceMotion,running}=useCosmeticMotionPolicy(active,requestedReduceMotion);
 const [size,setSize]=useState({width:0,height:0}),{clock,entryOpacity}=useClock(running&&size.width>0&&size.height>0,12000);
 const artworkAnchors=usesArtworkGlowAnchors(runtime.motionProfile);
 const glows=useMemo(()=>!active||(!running&&!reduceMotion)||!size.width||!size.height?[]:(reduceMotion||!profileDensityUpgradeEnabled(runtime.motionProfile)?runtime.glows:doubleProfileGlowTracks(runtime.glows)).map((g,index)=>{
  const diameter=Math.min(isPremiumCosmeticMotion(runtime.motionProfile)?g.size*1.3:g.size,Math.max(4,size.width*(isPremiumCosmeticMotion(runtime.motionProfile)?.045:.035)));
  const samples=reduceMotion?[]:steps.map(f=>samplePresentedCosmeticGlow(runtime.motionProfile,f,g.periodMs,g.phaseMs,g.peakOpacity,g.x,g.y));
  const scale=reduceMotion||!artworkAnchors?1:clock.interpolate({inputRange:steps,outputRange:samples.map(p=>p.scale)});
  const bounds=artworkAnchors&&index<runtime.glows.length?profileSceneArtworkGlowBounds(size.width,size.height,g.x,g.y,diameter):profileSceneGlowBounds(size.width,size.height,g.x,g.y,diameter);
  const ornament=reduceMotion||!bounds?undefined:signatureSprite(runtime.motionProfile,index,bounds.width,clock,true);
  return {g,scale,ornament,opacity:reduceMotion?g.peakOpacity*.28:clock.interpolate({inputRange:steps,outputRange:samples.map(p=>p.opacity)}),bounds};
 }),[active,running,reduceMotion,clock,runtime,size.width,size.height,artworkAnchors]);
 const crystal=runtime.motionProfile==='gloamward'||runtime.motionProfile==='frostbound',premium=isPremiumCosmeticMotion(runtime.motionProfile);
 if(!active)return null;
 return <Animated.View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{zIndex:11,opacity:reduceMotion?1:entryOpacity}]} onLayout={({nativeEvent:{layout}})=>setSize(old=>old.width===layout.width&&old.height===layout.height?old:{width:layout.width,height:layout.height})}>
  {glows.map(({opacity,scale,bounds,ornament},i)=>{if(!bounds)return null;const d=bounds.width;return <Animated.View key={i} style={{position:'absolute',left:bounds.x,top:bounds.y,width:d,height:d,borderRadius:99,opacity,transform:[{scale}],backgroundColor:premium?'transparent':artworkAnchors?runtime.softAccent+'66':runtime.softAccent,alignItems:'center',justifyContent:'center',overflow:'hidden'}}>{ornament?<SignatureSpriteFrame sprite={ornament} size={d}/>:premium?<PremiumGlowCore runtime={runtime} size={d}/>:<View style={{width:d*.46,height:d*.46,borderRadius:crystal?1:99,backgroundColor:runtime.accent,transform:crystal?[{rotate:'45deg'}]:undefined}}/>}</Animated.View>})}
 </Animated.View>;
});
export const ProceduralProfileSceneEffect=memo(function ProceduralProfileSceneEffect({runtime,active,reduceMotion:requestedReduceMotion=false}:{runtime:ProfileCosmeticRuntime;active:boolean;reduceMotion?:boolean}){
 const {reduced:reduceMotion,running}=useCosmeticMotionPolicy(active,requestedReduceMotion);
 const [size,setSize]=useState({width:0,height:0}),enabled=running&&size.width>0&&size.height>0,{clock,entryOpacity}=useClock(running&&enabled,runtime.effectPeriodMs);
 const staticItems=useMemo(()=>!active||!reduceMotion||!size.width||!size.height?[]:runtime.tracks.map((t,i)=>({i,t,p:runtime.motionProfile==='frostbound'?samplePresentedCosmeticTrack(runtime.motionProfile,t,.38,size.width,size.height,i):sampleCosmeticTrack(t,.38,size.width,size.height)})),[active,reduceMotion,runtime,size.width,size.height]);
 const items=useMemo(()=>!enabled?[]:(profileDensityUpgradeEnabled(runtime.motionProfile)?doubleProfileMotionTracks(standardCosmeticTracks(runtime.motionProfile,runtime.tracks)):standardCosmeticTracks(runtime.motionProfile,runtime.tracks)).map((t,i)=>{const {inputRange,samples}=standardTrackInterpolation(runtime.motionProfile,t,size.width,size.height,i,f=>samplePresentedCosmeticTrack(runtime.motionProfile,t,f,size.width,size.height,i));const interp=(key:'x'|'y'|'opacity'|'scale')=>clock.interpolate({inputRange,outputRange:samples.map(p=>p[key])});const rotation=clock.interpolate({inputRange,outputRange:samples.map(p=>p.rotation+'deg')});return {i,t,ambient:ambientParticle(runtime.motionProfile,i),width:samples[0].width,opacity:interp('opacity'),x:interp('x'),y:interp('y'),rotation,scale:isStandardCosmeticMotion(runtime.motionProfile)?interp('scale'):1,signature:signatureSprite(runtime.motionProfile,i,samples[0].width,clock,false,t)};}),[enabled,clock,runtime,size.width,size.height]);
 if(!active)return null;
 return <Animated.View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{overflow:'hidden',opacity:reduceMotion?1:entryOpacity}]} onLayout={({nativeEvent:{layout}})=>setSize(old=>old.width===layout.width&&old.height===layout.height?old:{width:layout.width,height:layout.height})}>
  {staticItems.map(({i,t,p})=><View key={i} style={{position:'absolute',left:p.x,top:p.y,opacity:p.opacity*.55}}>{ambientParticle(runtime.motionProfile,i)?<Image source={ambientParticle(runtime.motionProfile,i)} fadeDuration={0} resizeMode="contain" style={{width:p.width,height:p.width}}/>:<ParticleShape kind={t.particle} accent={runtime.accent} soft={runtime.softAccent} size={p.width} detail={isStandardCosmeticMotion(runtime.motionProfile)&&i===2}/>}</View>)}
  {items.map(p=><Animated.View key={p.i} style={{position:'absolute',left:0,top:0,width:p.width,height:p.width,opacity:p.opacity,transform:[{translateX:p.x},{translateY:p.y},{rotate:p.rotation},{scale:p.scale}]}}>{p.signature?<SignatureSpriteFrame sprite={p.signature} size={p.width}/>:p.ambient?<Image source={p.ambient} fadeDuration={0} resizeMode="contain" style={{width:p.width,height:p.width}}/>:<ParticleShape kind={p.t.particle} accent={runtime.accent} soft={runtime.softAccent} size={p.width} detail={isStandardCosmeticMotion(runtime.motionProfile)&&p.i===2}/>}</Animated.View>)}
 </Animated.View>;
});
export const ProfileEffectThumbnail=memo(function ProfileEffectThumbnail({runtime,size=64}:{runtime:ProfileCosmeticRuntime;size?:number}){
 const [measured,setMeasured]=useState<{width:number;height:number}|null>(null);
 const width=measured?.width??size,height=measured?.height??size;
 const particles=useMemo(()=>runtime.tracks.slice(0,4).map((t,i)=>{
  const p=sampleCosmeticTrack(t,.32+i*.11,width,height),d=Math.min(width,height,Math.max(ambientParticle(runtime.motionProfile,i)?Math.min(9,width*.20,height*.20):isStandardCosmeticMotion(runtime.motionProfile)&&i===2?Math.min(14,width*.30,height*.30):7,p.width));
  return {t,p,d,x:Math.max(0,Math.min(width-d,p.x+(p.width-d)/2)),y:Math.max(0,Math.min(height-d,p.y+(p.height-d)/2))};
 }),[runtime,width,height]);
 return <View pointerEvents="none" accessible={false} onLayout={({nativeEvent:{layout}})=>setMeasured(old=>old?.width===layout.width&&old?.height===layout.height?old:{width:layout.width,height:layout.height})} style={{width:'100%',height:'100%',overflow:'hidden',backgroundColor:'rgba(0,0,0,.12)'}}>{particles.map(({t,d,x,y},i)=><View key={i} style={{position:'absolute',left:x,top:y,opacity:.7}}>{ambientParticle(runtime.motionProfile,i)?<Image source={ambientParticle(runtime.motionProfile,i)} fadeDuration={0} resizeMode="contain" style={{width:d,height:d}}/>:isStandardCosmeticMotion(runtime.motionProfile)&&i===2?<StaticSignatureSprite profile={runtime.motionProfile} size={d}/>:<ParticleShape kind={t.particle} accent={runtime.accent} soft={runtime.softAccent} size={d}/>}</View>)}</View>;
});
