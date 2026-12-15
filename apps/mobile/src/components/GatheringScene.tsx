import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Animated,Easing,Image,StyleSheet,View,type ImageSourcePropType,type StyleProp,type ViewStyle} from 'react-native';
import type {ActiveActivity} from '../core/types';
import {gatheringSceneModel,nextFishingPhase,type FishingScenePhase,type GatheringSceneModel} from '../core/gathering-scene';
import {ballisticTracks,clipDurationMs,frameStarts,heldSteps,windowTrack,type BallisticParticle} from '../core/sprite-animation';
import {BIOME_PARTICLES,CAVE_POOL_BACKGROUND,CHUNK_SIZE,FALLBACK_FISH_CATCH,FISH_CATCHES,GATHERER_SHEETS,GATHERING_LAYOUT as L,GATHER_FX,HERB_NODES,LOG_SIZE,ORE_NODES,PIXEL_SCENE,PIXEL_UNIT,SCENE_BACKGROUNDS,SPRIG_SIZE,WATER_FX,WOOD_NODES,type PixelSpriteSheet} from '../theme/pixel-scene-assets';
import {SpriteFrames} from './anim/SpriteFrames';
import {playSound} from '../storage/audio';
import {LOOP_NATIVE_DRIVER,track,useActionCompleted,useLoopCue,useLoopProgress,useMotionEnabled,type Progress} from './anim/motion';

const AMBIENT_MS=6_400;
/** Wing beats and tail flicks: quick two-frame loops for the small creatures. */
const FLUTTER_MS=340;
const clamp='clamp' as const;

/**
 * A miniature pixel-art scene for a running Mining, Woodcutting, Fishing or Herbalism activity.
 *
 * Purely decorative: it reads the activity's node and clock, never writes game state and
 * never requests anything. The swing loops are aesthetic; the only moments tied to
 * progress (the ore/log pop and the fishing catch) fire when the activity clock crosses a
 * real action boundary. Motion stops in the background, when `working` is false, and
 * under either reduce-motion preference, leaving a still frame.
 */
export function GatheringScene({activity,cycleSeconds,reduceMotion=false,working=true,style}:{
  activity:ActiveActivity;cycleSeconds:number;reduceMotion?:boolean;working?:boolean;style?:StyleProp<ViewStyle>;
}){
  const model=useMemo(()=>gatheringSceneModel(activity),[activity.kind,activity.targetId]);
  const [width,setWidth]=useState(0);
  const motion=useMotionEnabled(reduceMotion,working);
  if(!model)return null;
  // Whole-number scale: the art never lands between device pixels.
  const unit=Math.max(PIXEL_UNIT,Math.min(6,Math.ceil(width/PIXEL_SCENE.width)));
  const clock={lastClaimAtMs:activity.lastClaimAtMs,progressFraction:activity.progressFraction,cycleSeconds};
  const Scene=model.kind==='fishing'?FishingScene:model.kind==='herbalism'?HarvestScene:SwingScene;
  return <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none"
    onLayout={event=>{const next=Math.round(event.nativeEvent.layout.width);setWidth(current=>current===next?current:next);}}
    style={[sceneStyles.window,{height:PIXEL_SCENE.height*unit},style]}>
    <View style={{width:PIXEL_SCENE.width*unit,height:PIXEL_SCENE.height*unit}}>
      <Scene key={model.kind+':'+model.itemId+':'+activity.startedAtMs} model={model} unit={unit} motion={motion} clock={clock} startedAtMs={activity.startedAtMs}/>
    </View>
  </View>;
}

export type SceneProps={model:GatheringSceneModel;unit:number;motion:boolean;clock:{lastClaimAtMs:number;progressFraction?:number;cycleSeconds:number};startedAtMs:number};

export function Layer({source,left,top,width,height,unit,style}:{source:ImageSourcePropType;left:number;top:number;width:number;height:number;unit:number;style?:any}){
  return <Animated.Image source={source} fadeDuration={0} resizeMode="stretch" style={[{position:'absolute',left:left*unit,top:top*unit,width:width*unit,height:height*unit},style]}/>;
}
/** One flat-colour art pixel (or a small block of them). */
export function Pixel({x,y,size=1,width,color,unit,opacity,translateX,translateY}:{x:number;y:number;size?:number;width?:number;color:string;unit:number;opacity?:any;translateX?:any;translateY?:any}){
  const transform=[...(translateX!==undefined?[{translateX}]:[]),...(translateY!==undefined?[{translateY}]:[])];
  return <Animated.View style={{position:'absolute',left:x*unit,top:y*unit,width:(width??size)*unit,height:size*unit,backgroundColor:color,opacity,transform}}/>;
}

/** A soft contact shadow that plants the gatherer on the ground. */
export function GroundShadow({feet,unit}:{feet:{x:number;y:number};unit:number}){
  return <>
    <Pixel x={feet.x-2} y={feet.y} width={13} color="#000000" unit={unit} opacity={.2}/>
    <Pixel x={feet.x} y={feet.y+1} width={9} color="#000000" unit={unit} opacity={.14}/>
  </>;
}

// ------------------------------------------------------------------ mining & woodcutting
/** `x`/`y` move a particle's origin away from the strike point (leaves shaken out of the canopy). */
type SwingParticle=Omit<BallisticParticle,'at'>&{tone:0|1|2|3;size:number;delay?:number;x?:number;y?:number};
const SWING_PARTICLES:Record<'mining'|'woodcutting',readonly SwingParticle[]>={
  mining:[
    {dx:-8,dy:-9,gravity:11,life:.3,tone:0,size:2},{dx:-4,dy:-12,gravity:12,life:.34,tone:0,size:1},{dx:5,dy:-10,gravity:12,life:.3,tone:0,size:2},
    {dx:-12,dy:-6,gravity:13,life:.36,tone:0,size:1},{dx:8,dy:-6,gravity:11,life:.3,tone:0,size:1},
    {dx:-10,dy:-4,gravity:8,life:.24,tone:1,size:1},{dx:2,dy:-13,gravity:10,life:.28,tone:2,size:1},{dx:-6,dy:-7,gravity:6,life:.2,tone:2,size:1},
    {dx:-13,dy:-11,gravity:5,life:.16,tone:3,size:1},{dx:6,dy:-14,gravity:6,life:.18,tone:2,size:1},{dx:-2,dy:-16,gravity:7,life:.2,tone:3,size:1},
  ],
  woodcutting:[
    {dx:-9,dy:-7,gravity:10,life:.3,tone:1,size:2},{dx:-5,dy:-11,gravity:12,life:.34,tone:1,size:1},{dx:-11,dy:-2,gravity:8,life:.26,tone:0,size:1},{dx:-3,dy:-6,gravity:9,life:.24,tone:0,size:2},
    {dx:-13,dy:-9,gravity:13,life:.36,tone:1,size:1},{dx:-7,dy:-14,gravity:14,life:.38,tone:2,size:1},{dx:-15,dy:-5,gravity:10,life:.3,tone:0,size:1},
    // Each blow shakes a few leaves out of the crown.
    {dx:-4,dy:2,gravity:16,life:.44,tone:3,size:2,delay:.03,x:L.tree.left+9,y:L.tree.top+22},
    {dx:3,dy:1,gravity:18,life:.46,tone:3,size:1,delay:.06,x:L.tree.left+24,y:L.tree.top+26},
    {dx:5,dy:2,gravity:15,life:.42,tone:3,size:1,delay:.01,x:L.tree.left+37,y:L.tree.top+21},
  ],
};
/** Veins that catch the lantern light between swings, in rock-sprite pixels. */
const ORE_GLINTS:readonly [number,number,number][]=[[6,9,.08],[17,8,.42],[21,13,.76]];

function SwingScene({model,unit,motion,clock}:SceneProps){
  const kind=model.kind as 'mining'|'woodcutting';
  const sheet=GATHERER_SHEETS[kind],ore=ORE_NODES[model.itemId],wood=WOOD_NODES[model.itemId];
  // A node without dedicated art keeps the region's generic rock or tree rather than a wrong one.
  const fallback=kind==='mining'
    ?Object.values(ORE_NODES).find(entry=>entry.biome===model.biome)??ORE_NODES.COPPER_ORE
    :Object.values(WOOD_NODES).find(entry=>entry.biome===model.biome)??WOOD_NODES.GREENWOOD_LOG;
  const oreNode=kind==='mining'?(ore??fallback as typeof ORE_NODES[string]):undefined;
  const woodNode=kind==='woodcutting'?(wood??fallback as typeof WOOD_NODES[string]):undefined;
  const swing=useLoopProgress(clipDurationMs(sheet.durationsMs),motion);
  const ambient=useLoopProgress(AMBIENT_MS,motion);
  const impactAt=frameStarts(sheet.durationsMs)[sheet.impactFrame];
  const contact=kind==='mining'?L.miningContact:L.choppingContact;
  // Each swing lands with a pick or axe sound, timed to the sprite's impact frame.
  useLoopCue(swing,impactAt,motion,()=>playSound(kind==='mining'?'mine_hit':'chop_hit'));
  const tones=oreNode?[oreNode.fragment,oreNode.spark,oreNode.sparkLight,'#ffffff']:[woodNode!.chip,woodNode!.chipLight,woodNode!.chipLight,woodNode!.leaf];
  const accent=oreNode?oreNode.sparkLight:woodNode!.chipLight;
  const particles=useMemo(()=>SWING_PARTICLES[kind].map(particle=>({particle,tracks:ballisticTracks({...particle,at:impactAt+(particle.delay??0)},unit,8)})),[kind,impactAt,unit]);
  // The node answers each blow with a one-pixel jolt.
  const jolt=useMemo(()=>heldSteps([0,impactAt,impactAt+.07,impactAt+.14,1],kind==='mining'?[0,unit,0,0]:[0,unit,-unit,0]),[impactAt,kind,unit]);
  const flash=useMemo(()=>windowTrack(impactAt,impactAt+.06),[impactAt]);
  const node=oreNode?L.rock:L.tree;
  const background=SCENE_BACKGROUNDS[kind==='mining'?'cave':'forest'][model.biome];
  return <>
    <Layer source={background} left={0} top={0} width={PIXEL_SCENE.width} height={PIXEL_SCENE.height} unit={unit}/>
    {kind==='mining'?<CaveAmbient biome={model.biome} ambient={ambient} unit={unit} motion={motion}/>:null}
    <Layer source={oreNode?oreNode.rock:woodNode!.tree} left={node.left} top={node.top} width={node.width} height={node.height} unit={unit}
      style={motion?{transform:[{translateX:swing.interpolate({...jolt,extrapolate:clamp})}]}:undefined}/>
    {motion&&oreNode?ORE_GLINTS.map(([x,y,at],index)=><FxWindow key={index} sheet={GATHER_FX.twinkle} source={ambient} from={at} to={at+.07} x={node.left+x-3} y={node.top+y-3} unit={unit} tint={oreNode.sparkLight}/>):null}
    <GroundShadow feet={L.feet.swing} unit={unit}/>
    <SpriteFrames sheet={sheet} progress={motion?swing:undefined} unit={unit} style={{position:'absolute',left:L.swing.left*unit,top:L.swing.top*unit}}/>
    {motion?<>
      {/* Dust off the cave floor, sawdust out of the cut. */}
      <FxWindow sheet={GATHER_FX.dust} source={swing} from={impactAt+.02} to={impactAt+.38} x={contact.x-11} y={oreNode?PIXEL_SCENE.ground-9:contact.y-5} unit={unit}
        tint={oreNode?BIOME_PARTICLES[model.biome].dust:woodNode!.chipLight} opacity={.75}/>
      <FxWindow sheet={GATHER_FX.spark} source={swing} from={impactAt} to={impactAt+.2} x={contact.x-8} y={contact.y-8} unit={unit} tint={accent}/>
      <Pixel x={contact.x-1} y={contact.y-1} size={3} color="#ffffff" unit={unit} opacity={swing.interpolate({...flash,extrapolate:clamp})}/>
      {particles.map(({particle,tracks},index)=><Pixel key={index} x={particle.x??contact.x} y={particle.y??contact.y} size={particle.size} color={tones[particle.tone]} unit={unit}
        opacity={swing.interpolate({...tracks.opacity,extrapolate:clamp})}
        translateX={swing.interpolate({...tracks.x,extrapolate:clamp})} translateY={swing.interpolate({...tracks.y,extrapolate:clamp})}/>)}
    </>:null}
    {kind==='woodcutting'?<ForestAmbient biome={model.biome} leaf={woodNode!.leaf} ambient={ambient} unit={unit} motion={motion}/>:null}
    <YieldPop source={oreNode?oreNode.chunk:woodNode!.log} size={oreNode?CHUNK_SIZE:LOG_SIZE} x={node.left+(oreNode?9:14)} y={oreNode?node.top-2:L.choppingContact.y-6}
      travel={oreNode?-13:-6} accent={accent} unit={unit} clock={clock} enabled={motion}/>
  </>;
}

// ------------------------------------------------------------------ herbalism
const HARVEST_PARTICLES:readonly SwingParticle[]=[
  {dx:-7,dy:-9,gravity:10,life:.3,tone:1,size:1},{dx:-3,dy:-12,gravity:11,life:.34,tone:1,size:2},{dx:4,dy:-11,gravity:11,life:.32,tone:0,size:1},
  {dx:-10,dy:-5,gravity:8,life:.28,tone:2,size:1},{dx:7,dy:-8,gravity:10,life:.3,tone:3,size:1},{dx:1,dy:-14,gravity:9,life:.3,tone:2,size:1},
];
/**
 * The forager stoops to a patch of the herb this node actually yields and cuts a stem with each
 * pass of the sickle. Quieter than a pick or an axe: the patch rustles and sheds a few leaves.
 */
function HarvestScene({model,unit,motion,clock}:SceneProps){
  const sheet=GATHERER_SHEETS.herbalism,herb=HERB_NODES[model.itemId]??HERB_NODES.DEWLEAF;
  const swing=useLoopProgress(clipDurationMs(sheet.durationsMs),motion);
  const ambient=useLoopProgress(AMBIENT_MS,motion);
  const impactAt=frameStarts(sheet.durationsMs)[sheet.impactFrame];
  // Stems are cut a little above the soil.
  const cut={x:L.harvestContact.x+2,y:L.harvestContact.y-4};
  const tones=[herb.stem,herb.leaf,herb.bloom,herb.bloomLight];
  const particles=useMemo(()=>HARVEST_PARTICLES.map(particle=>({particle,tracks:ballisticTracks({...particle,at:impactAt},unit,8)})),[impactAt,unit]);
  const rustle=useMemo(()=>heldSteps([0,impactAt,impactAt+.05,impactAt+.1,impactAt+.15,1],[0,unit,-unit,unit,0]),[impactAt,unit]);
  // A soft cut as the sickle goes through the stems.
  useLoopCue(swing,impactAt,motion,()=>playSound('chop_hit',.45));
  return <>
    <Layer source={model.underground?SCENE_BACKGROUNDS.cave[model.biome]:SCENE_BACKGROUNDS.meadow[model.biome]} left={0} top={0} width={PIXEL_SCENE.width} height={PIXEL_SCENE.height} unit={unit}/>
    {model.underground?<CaveAmbient biome={model.biome} ambient={ambient} unit={unit} motion={motion}/>:null}
    <GroundShadow feet={L.feet.swing} unit={unit}/>
    <SpriteFrames sheet={sheet} progress={motion?swing:undefined} unit={unit} style={{position:'absolute',left:L.swing.left*unit,top:L.swing.top*unit}}/>
    {/* The patch grows in front of the forager's boots, so it is drawn over them. */}
    <Layer source={herb.patch} left={L.herb.left} top={L.herb.top} width={L.herb.width} height={L.herb.height} unit={unit}
      style={motion?{transform:[{translateX:swing.interpolate({...rustle,extrapolate:clamp})}]}:undefined}/>
    {motion?<>
      <FxWindow sheet={GATHER_FX.twinkle} source={swing} from={impactAt} to={impactAt+.14} x={cut.x-3} y={cut.y-3} unit={unit} tint={herb.bloomLight}/>
      {particles.map(({particle,tracks},index)=><Pixel key={index} x={cut.x} y={cut.y} size={particle.size} color={tones[particle.tone]} unit={unit}
        opacity={swing.interpolate({...tracks.opacity,extrapolate:clamp})}
        translateX={swing.interpolate({...tracks.x,extrapolate:clamp})} translateY={swing.interpolate({...tracks.y,extrapolate:clamp})}/>)}
      {!model.underground?<MeadowAmbient biome={model.biome} ambient={ambient} unit={unit}/>:null}
    </>:null}
    <YieldPop source={herb.sprig} size={SPRIG_SIZE} x={L.herb.left+9} y={L.herb.top-2} travel={-13} accent={herb.bloomLight} unit={unit} clock={clock} enabled={motion}/>
  </>;
}
/** Open-field life: a bird overhead, two butterflies working the flowers, and the region's weather. */
function MeadowAmbient({biome,ambient,unit}:{biome:GatheringSceneModel['biome'];ambient:Progress;unit:number}){
  const temperate=BIOME_PARTICLES[biome].ambient==='motes';
  return <>
    {biome!=='ashlands'?<Bird ambient={ambient} unit={unit} y={8} from={.3} to={.78}/>:null}
    {temperate?<>
      <Drifter ambient={ambient} unit={unit} color="#fff2a8" x={136} y={40} dx={12} dy={-7} from={.04} to={.4}/>
      <Drifter ambient={ambient} unit={unit} color="#ffffff" x={148} y={33} dx={-9} dy={6} from={.4} to={.7}/>
      <Drifter ambient={ambient} unit={unit} color="#ffb3c7" x={22} y={38} dx={10} dy={-5} from={.52} to={.94}/>
    </>:null}
    <BiomeDrift biome={biome} ambient={ambient} unit={unit}/>
  </>;
}

/**
 * When an action has actually completed, a piece of the resource breaks free in a flash,
 * arcs toward the gatherer, bounces once where it lands and glints before it fades.
 */
function YieldPop({source,size,x,y,travel,accent,unit,clock,enabled}:{source:ImageSourcePropType;size:{width:number;height:number};x:number;y:number;travel:number;accent:string;unit:number;clock:SceneProps['clock'];enabled:boolean}){
  const pop=useRef(new Animated.Value(0)).current,[shown,setShown]=useState(false);
  const play=useCallback(()=>{
    playSound('gather_yield');
    setShown(true);pop.stopAnimation();pop.setValue(0);
    Animated.timing(pop,{toValue:1,duration:980,easing:Easing.linear,useNativeDriver:LOOP_NATIVE_DRIVER,isInteraction:false}).start(({finished})=>{if(finished)setShown(false);});
  },[pop]);
  useActionCompleted(clock,enabled,play);
  useEffect(()=>{if(!enabled){pop.stopAnimation();setShown(false);}},[enabled,pop]);
  const land=PIXEL_SCENE.ground-size.height-y;
  const tracks=useMemo(()=>{
    const samples=8,starts:number[]=[],xs:number[]=[],ys:number[]=[];
    for(let i=0;i<=samples;i++){
      const t=i/samples;
      starts.push(t*.46);xs.push(Math.round(travel*t)*unit);ys.push(Math.round(-11*4*t*(1-t)+land*t)*unit);
    }
    // One small bounce, then it rests.
    starts.push(.53,.6,1);xs.push((travel-1)*unit,(travel-1)*unit);ys.push((land-2)*unit,land*unit);
    return {x:heldSteps(starts,xs),y:heldSteps(starts,ys),opacity:heldSteps([0,.01,.86,.93,1],[0,1,.55,0])};
  },[travel,land,unit]);
  if(!shown)return null;
  return <>
    <FxWindow sheet={GATHER_FX.spark} source={pop} from={.004} to={.2} x={x+size.width/2-8} y={y+size.height/2-8} unit={unit} tint={accent}/>
    <Layer source={source} left={x} top={y} width={size.width} height={size.height} unit={unit}
      style={{opacity:pop.interpolate({...tracks.opacity,extrapolate:clamp}),transform:[{translateX:pop.interpolate({...tracks.x,extrapolate:clamp})},{translateY:pop.interpolate({...tracks.y,extrapolate:clamp})}]}}/>
    <FxWindow sheet={GATHER_FX.twinkle} source={pop} from={.6} to={.84} x={x+travel+size.width-5} y={y+land-3} unit={unit} tint="#ffffff"/>
  </>;
}

// ------------------------------------------------------------------ ambient layers
/** A pixel drifting along a straight path during one window of the ambient loop. */
export function Drifter({ambient,unit,color,x,y,dx,dy,from,to,size=1}:{ambient:Progress;unit:number;color:string;x:number;y:number;dx:number;dy:number;from:number;to:number;size?:number}){
  const tracks=useMemo(()=>{
    const samples=Math.max(2,Math.min(14,Math.max(Math.abs(dx),Math.abs(dy)))),starts=[0],xs=[0],ys=[0],alpha=[0];
    for(let i=0;i<samples;i++){
      const t=i/(samples-1);
      starts.push(from+(to-from)*i/samples);xs.push(Math.round(dx*t)*unit);ys.push(Math.round(dy*t)*unit);alpha.push(1);
    }
    starts.push(to);xs.push(0);ys.push(0);alpha.push(0);starts.push(1);
    return {x:heldSteps(starts,xs),y:heldSteps(starts,ys),opacity:heldSteps(starts,alpha)};
  },[dx,dy,from,to,unit]);
  return <Pixel x={x} y={y} size={size} color={color} unit={unit} opacity={track(ambient,tracks.opacity)}
    translateX={track(ambient,tracks.x)} translateY={track(ambient,tracks.y)}/>;
}
export function Blink({ambient,unit,color,x,y,from,to,size=1,width,opacity=1}:{ambient:Progress;unit:number;color:string;x:number;y:number;from:number;to:number;size?:number;width?:number;opacity?:number}){
  const visible=useMemo(()=>windowTrack(from,to,opacity),[from,to,opacity]);
  return <Pixel x={x} y={y} size={size} width={width} color={color} unit={unit} opacity={track(ambient,visible)}/>;
}
/** Regional weather: restrained snow, embers or drifting sand. Temperate regions get none. */
function BiomeDrift({biome,ambient,unit}:{biome:GatheringSceneModel['biome'];ambient:Progress;unit:number}){
  const kind=BIOME_PARTICLES[biome].ambient;
  if(kind==='snow')return <>{[[18,.02,.5],[62,.3,.82],[104,.14,.66],[146,.46,.96],[182,.6,.99]].map(([x,from,to],index)=>
    <Drifter key={index} ambient={ambient} unit={unit} color="#ffffff" x={x} y={2} dx={index%2?-5:4} dy={36} from={from} to={to}/>)}</>;
  if(kind==='embers')return <>{[[30,.05,.42],[92,.34,.7],[136,.56,.94],[170,.2,.52]].map(([x,from,to],index)=>
    <Drifter key={index} ambient={ambient} unit={unit} color={index%2?'#ffb04a':'#ff7a3c'} x={x} y={46} dx={index%2?4:-3} dy={-26} from={from} to={to}/>)}</>;
  if(kind==='sand')return <>{[[10,40,.04,.4],[70,43,.5,.86],[130,41,.24,.6]].map(([x,y,from,to],index)=>
    <Drifter key={index} ambient={ambient} unit={unit} color="#f6dfa8" x={x} y={y} dx={22} dy={-2} from={from} to={to}/>)}</>;
  return null;
}
/** A bird crossing the far sky once per ambient loop. */
function Bird({ambient,unit,y,from,to}:{ambient:Progress;unit:number;y:number;from:number;to:number}){
  const flutter=useLoopProgress(FLUTTER_MS,true);
  const tracks=useMemo(()=>{
    const steps=54,starts=[0],xs=[0],ys=[0],alpha=[0];
    for(let i=0;i<steps;i++){starts.push(from+(to-from)*i/steps);xs.push(i*4*unit);ys.push((Math.floor(i/7)%2)*unit);alpha.push(1);}
    starts.push(to);xs.push(0);ys.push(0);alpha.push(0);starts.push(1);
    return {x:heldSteps(starts,xs),y:heldSteps(starts,ys),opacity:heldSteps(starts,alpha)};
  },[from,to,unit]);
  return <Animated.View style={{position:'absolute',left:-8*unit,top:y*unit,opacity:track(ambient,tracks.opacity),transform:[{translateX:track(ambient,tracks.x)},{translateY:track(ambient,tracks.y)}]}}>
    <SpriteFrames sheet={GATHER_FX.bird} progress={flutter} unit={unit}/>
  </Animated.View>;
}
function CaveAmbient({biome,ambient,unit,motion}:{biome:GatheringSceneModel['biome'];ambient:Progress;unit:number;motion:boolean}){
  if(!motion)return null;
  const palette=BIOME_PARTICLES[biome];
  return <>
    {L.caveCrystals.map((crystal,index)=><Blink key={index} ambient={ambient} unit={unit} color="#ffffff" x={crystal.x+1} y={crystal.y} from={.06+index*.23} to={.11+index*.23}/>)}
    {/* Lantern flicker. */}
    <Blink ambient={ambient} unit={unit} color="#fff2c4" x={L.caveLamp.x-1} y={L.caveLamp.y-2} size={2} from={.18} to={.24} opacity={.55}/>
    <Blink ambient={ambient} unit={unit} color="#fff2c4" x={L.caveLamp.x-1} y={L.caveLamp.y-2} size={2} from={.64} to={.68} opacity={.55}/>
    {/* Slow dust motes. */}
    <Drifter ambient={ambient} unit={unit} color={palette.dust} x={86} y={14} dx={-3} dy={12} from={.08} to={.52}/>
    <Drifter ambient={ambient} unit={unit} color={palette.dust} x={132} y={10} dx={2} dy={14} from={.48} to={.94}/>
    {/* A drip from the roof, and the two-pixel splash where it lands. */}
    <Drifter ambient={ambient} unit={unit} color={palette.glintLight} x={142} y={6} dx={0} dy={39} from={.7} to={.78}/>
    <Blink ambient={ambient} unit={unit} color={palette.glintLight} x={140} y={45} from={.78} to={.81}/>
    <Blink ambient={ambient} unit={unit} color={palette.glintLight} x={144} y={45} from={.78} to={.81}/>
    {palette.ambient==='embers'?<BiomeDrift biome={biome} ambient={ambient} unit={unit}/>:null}
  </>;
}
function ForestAmbient({biome,leaf,ambient,unit,motion}:{biome:GatheringSceneModel['biome'];leaf:string;ambient:Progress;unit:number;motion:boolean}){
  if(!motion)return null;
  const tuft=BIOME_PARTICLES[biome].leaf;
  return <>
    {/* Occasional leaves let go of the canopy. */}
    <Drifter ambient={ambient} unit={unit} color={leaf} x={L.tree.left+8} y={L.tree.top+24} dx={-6} dy={22} from={.1} to={.5} size={2}/>
    <Drifter ambient={ambient} unit={unit} color={leaf} x={L.tree.left+36} y={L.tree.top+22} dx={5} dy={24} from={.56} to={.97}/>
    {/* Grass tips lean and return. */}
    {[[24,46],[58,47],[136,46],[172,47]].map(([x,y],index)=><Blink key={index} ambient={ambient} unit={unit} color={tuft} x={x} y={y} from={.12+index*.2} to={.24+index*.2}/>)}
    {biome!=='ashlands'?<Bird ambient={ambient} unit={unit} y={9} from={.16} to={.6}/>:null}
    <BiomeDrift biome={biome} ambient={ambient} unit={unit}/>
  </>;
}

// ------------------------------------------------------------------ fishing
/** A shadow noses in toward the float, lingers, and darts off. It promises nothing: only a completed action lands a fish. */
const SHADOW_PATH=(()=>{
  const starts=[0],xs=[44],alpha=[0];
  for(let i=0;i<=12;i++){starts.push(.3+i*.016);xs.push(44-i*3);alpha.push(1);}
  starts.push(.56,.6);xs.push(9,8);alpha.push(1,1);
  for(let i=1;i<=4;i++){starts.push(.62+i*.012);xs.push(8+i*9);alpha.push(1);}
  starts.push(.69,1);xs.push(44);alpha.push(0);
  return {starts,xs,alpha};
})();
function FishShadow({ambient,unit}:{ambient:Progress;unit:number}){
  const flick=useLoopProgress(FLUTTER_MS+100,true);
  const tracks=useMemo(()=>({x:heldSteps(SHADOW_PATH.starts,SHADOW_PATH.xs.map(x=>x*unit)),opacity:heldSteps(SHADOW_PATH.starts,SHADOW_PATH.alpha)}),[unit]);
  return <Animated.View style={{position:'absolute',left:L.bobber.x*unit,top:(L.bobber.y+2)*unit,opacity:track(ambient,tracks.opacity),transform:[{translateX:track(ambient,tracks.x)}]}}>
    <SpriteFrames sheet={GATHER_FX.fishShadow} progress={flick} unit={unit}/>
  </Animated.View>;
}
/**
 * The fish on the line: the species this pool actually yields, at its own size and in its own
 * colours, hung from wherever the catch clip's line ends and flipped frame to frame as it thrashes.
 */
function HookedFish({itemId,progress,unit}:{itemId:string;progress:Progress;unit:number}){
  const fish=FISH_CATCHES[itemId]??FALLBACK_FISH_CATCH;
  const tracks=useMemo(()=>{
    const starts=frameStarts(GATHERER_SHEETS.fishingPull.durationsMs),hooks=L.catchHooks,origin=hooks.find(hook=>hook)!;
    return {
      origin,
      x:heldSteps(starts,hooks.map(hook=>((hook??origin).x-origin.x)*unit)),
      y:heldSteps(starts,hooks.map(hook=>((hook??origin).y-origin.y)*unit)),
      flip:heldSteps(starts,hooks.map((_,frame)=>frame%2?1:-1)),
      opacity:heldSteps(starts,hooks.map(hook=>hook?1:0)),
    };
  },[unit]);
  return <Layer source={fish.source} left={tracks.origin.x-Math.floor(fish.width/2)} top={tracks.origin.y} width={fish.width} height={fish.height} unit={unit}
    style={{opacity:track(progress,tracks.opacity),transform:[{translateX:track(progress,tracks.x)},{translateY:track(progress,tracks.y)},{scaleX:track(progress,tracks.flip)}]}}/>;
}
const SHIMMER:readonly [number,number,number,0|1][]=[[118,31,5,0],[150,33,4,1],[172,36,6,0],[132,40,4,1],[160,47,6,0],[112,51,5,1],[186,44,4,1]];
const RIPPLE_SHEET=WATER_FX.ripple,SPLASH_SHEET=WATER_FX.splash;

function FishingScene({model,unit,motion,clock,startedAtMs}:SceneProps){
  // A session that has only just begun opens with its cast; otherwise the line is already out.
  const [phase,setPhase]=useState<FishingScenePhase>(()=>Date.now()-startedAtMs<4_000?'cast':'wait');
  const sheet=phase==='cast'?GATHERER_SHEETS.fishingCast:phase==='pull'?GATHERER_SHEETS.fishingPull:GATHERER_SHEETS.fishingWait;
  const progress=useRef(new Animated.Value(0)).current;
  const ambient=useLoopProgress(AMBIENT_MS,motion);
  const palette=BIOME_PARTICLES[model.biome];
  useEffect(()=>{
    progress.stopAnimation();progress.setValue(0);
    if(!motion)return;
    const duration=clipDurationMs(sheet.durationsMs);
    const timing=Animated.timing(progress,{toValue:1,duration,easing:Easing.linear,useNativeDriver:LOOP_NATIVE_DRIVER,isInteraction:false});
    if(phase==='wait'){const loop=Animated.loop(timing);loop.start();return()=>loop.stop();}
    timing.start(({finished})=>{if(finished)setPhase(current=>nextFishingPhase(current,'clipEnded'));});
    return()=>timing.stop();
  },[phase,motion,progress,sheet]);
  useEffect(()=>{if(!motion)setPhase('wait');},[motion]);
  // The catch reaction is earned: it only starts when a fishing action has really completed.
  useActionCompleted(clock,motion,()=>setPhase(current=>nextFishingPhase(current,'actionCompleted')));
  // Both splashes are heard on the frame they are seen: the float landing, then the fish breaking the surface.
  const splashAt=phase==='cast'?frameStarts(GATHERER_SHEETS.fishingCast.durationsMs)[GATHERER_SHEETS.fishingCast.landFrame]:frameStarts(GATHERER_SHEETS.fishingPull.durationsMs)[1];
  useLoopCue(progress,splashAt,motion&&phase!=='wait',()=>playSound('fish_splash',phase==='cast'?.45:1));
  const splash=useMemo(()=>{
    const landsAt=frameStarts(GATHERER_SHEETS.fishingCast.durationsMs)[GATHERER_SHEETS.fishingCast.landFrame];
    // The cast splashes where the float lands; the catch splashes as the fish breaks the surface.
    return phase==='cast'?{from:landsAt,to:Math.min(.999,landsAt+.34)}:{from:frameStarts(GATHERER_SHEETS.fishingPull.durationsMs)[1],to:.56};
  },[phase]);
  const shimmer=useMemo(()=>[0,1].map(group=>heldSteps([0,.125,.25,.375,.5,.625,.75,.875,1],[0,1,2,3,4,5,6,7].map(step=>step%2===group?.85:0))),[]);
  const waterLight=model.underground?'#8fd9d2':palette.waterLight;
  const caught=useMemo(()=>{
    const starts=frameStarts(GATHERER_SHEETS.fishingPull.durationsMs),hook=L.catchHooks[4]!,fish=FISH_CATCHES[model.itemId]??FALLBACK_FISH_CATCH;
    return {from:starts[4],to:starts[4]+.24,x:hook.x-3,y:hook.y+Math.floor(fish.height/2)-3};
  },[model.itemId]);
  return <>
    <Layer source={model.underground?CAVE_POOL_BACKGROUND:SCENE_BACKGROUNDS.water[model.biome]} left={0} top={0} width={PIXEL_SCENE.width} height={PIXEL_SCENE.height} unit={unit}/>
    {motion?<>
      {SHIMMER.map(([x,y,width,group],index)=><Pixel key={index} x={x} y={y} width={width} color={waterLight} unit={unit} opacity={ambient.interpolate({...shimmer[group],extrapolate:clamp})}/>)}
      {/* A stray ring further out, so the water is alive between bites. */}
      <FxWindow sheet={RIPPLE_SHEET} source={ambient} from={.58} to={.76} x={148} y={36} unit={unit} tint={waterLight}/>
      {phase==='wait'?<FxWindow sheet={RIPPLE_SHEET} source={ambient} from={.12} to={.3} x={L.bobber.x-10} y={L.bobber.y-3} unit={unit} tint={waterLight}/>:null}
      {phase==='wait'?<FishShadow ambient={ambient} unit={unit}/>:null}
      {!model.underground&&model.biome!=='ashlands'?<Bird ambient={ambient} unit={unit} y={6} from={.4} to={.86}/>:null}
      {!model.underground?<BiomeDrift biome={model.biome} ambient={ambient} unit={unit}/>:null}
    </>:null}
    <GroundShadow feet={L.feet.fishing} unit={unit}/>
    <SpriteFrames key={phase} sheet={sheet} progress={motion?progress:undefined} unit={unit} style={{position:'absolute',left:L.fishing.left*unit,top:L.fishing.top*unit}}/>
    {motion&&phase==='pull'?<HookedFish key={model.itemId} itemId={model.itemId} progress={progress} unit={unit}/>:null}
    {motion&&phase!=='wait'?<>
      <FxWindow key={'ring:'+phase} sheet={RIPPLE_SHEET} source={progress} from={splash.from} to={Math.min(.999,splash.to+.2)} x={L.bobber.x-10} y={L.bobber.y-3} unit={unit} tint={waterLight}/>
      <FxWindow key={'splash:'+phase} sheet={SPLASH_SHEET} source={progress} from={splash.from} to={splash.to} x={L.bobber.x-5} y={L.bobber.y-6} unit={unit}/>
    </>:null}
    {motion&&phase==='pull'?<FxWindow sheet={GATHER_FX.twinkle} source={progress} from={caught.from} to={caught.to} x={caught.x} y={caught.y} unit={unit} tint="#ffffff"/>:null}
  </>;
}

/** Plays a small sheet during one window of a longer progress value, hidden outside it. */
export function FxWindow({sheet,source,from,to,x,y,unit,tint,opacity:strength=1}:{sheet:PixelSpriteSheet;source:Progress;from:number;to:number;x:number;y:number;unit:number;tint?:string;opacity?:number}){
  const local=useMemo(()=>track(source,{inputRange:[from,to],outputRange:[0,1]}),[source,from,to]);
  const opacity=useMemo(()=>track(source,windowTrack(from,to,strength)),[source,from,to,strength]);
  return <Animated.View style={{position:'absolute',left:x*unit,top:y*unit,opacity}}><SpriteFrames sheet={sheet} progress={local} unit={unit} tintColor={tint}/></Animated.View>;
}

export const sceneStyles=StyleSheet.create({
  window:{width:'100%',overflow:'hidden',alignItems:'center',borderRadius:10,borderWidth:1,borderColor:'#1a1520',backgroundColor:'#10161d'},
});
