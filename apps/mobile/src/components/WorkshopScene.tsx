import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Animated,Easing,View,type StyleProp,type ViewStyle} from 'react-native';
import type {ActiveActivity} from '../core/types';
import {workshopSceneModel,type WorkshopSceneModel} from '../core/workshop-scene';
import {ballisticTracks,clipDurationMs,frameStarts,heldSteps,windowTrack,type BallisticParticle} from '../core/sprite-animation';
import {CRAFTER_LAYOUT,CRAFTER_SHEETS,GATHER_FX,PIXEL_SCENE,PIXEL_UNIT,WORKSHOPS} from '../theme/pixel-scene-assets';
import {SpriteFrames} from './anim/SpriteFrames';
import {playSound} from '../storage/audio';
import {LOOP_NATIVE_DRIVER,track,useActionCompleted,useLoopCue,useLoopProgress,useMotionEnabled,type Progress} from './anim/motion';
import type {SoundEffectId} from '../theme/audio-assets';
import {Blink,Drifter,FxWindow,GroundShadow,Layer,Pixel,sceneStyles,type SceneProps} from './GatheringScene';

const AMBIENT_MS=6_400;
const clamp='clamp' as const;
type Clock=SceneProps['clock'];
type Shop=typeof WORKSHOPS[keyof typeof WORKSHOPS];

/**
 * A miniature pixel-art workshop for a running Smithing, Tailoring, Alchemy, Cooking or Enchanting batch.
 *
 * Purely decorative: it reads the batch's recipe and clock, never writes game state and
 * never requests anything. The hammering, stitching, stirring, frying and casting loops are aesthetic; the
 * finished piece only appears when the activity clock crosses a real batch boundary.
 * Motion stops in the background, when `working` is false, and under either reduce-motion
 * preference, leaving a still frame.
 */
export function WorkshopScene({activity,cycleSeconds,reduceMotion=false,working=true,style}:{
  activity:ActiveActivity;cycleSeconds?:number;reduceMotion?:boolean;working?:boolean;style?:StyleProp<ViewStyle>;
}){
  const model=useMemo(()=>workshopSceneModel(activity),[activity.kind,activity.brew,activity.processing]);
  if(!model)return null;
  // A batch reserves its own cycle length when it starts.
  const clock={lastClaimAtMs:activity.lastClaimAtMs,progressFraction:activity.progressFraction,cycleSeconds:cycleSeconds??(activity.brew??activity.processing)?.cycleSeconds??60};
  return <WorkshopSceneView key={activity.startedAtMs} model={model} clock={clock} reduceMotion={reduceMotion} working={working} style={style}/>;
}

/** The same scene for anything with a recipe and a clock: a batch, or one timed craft in the forge queue. */
export function WorkshopSceneView({model,clock,reduceMotion=false,working=true,style}:{
  model:WorkshopSceneModel;clock:Clock;reduceMotion?:boolean;working?:boolean;style?:StyleProp<ViewStyle>;
}){
  const [width,setWidth]=useState(0);
  const motion=useMotionEnabled(reduceMotion,working);
  // Whole-number scale: the art never lands between device pixels.
  const unit=Math.max(PIXEL_UNIT,Math.min(6,Math.ceil(width/PIXEL_SCENE.width)));
  return <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none"
    onLayout={event=>{const next=Math.round(event.nativeEvent.layout.width);setWidth(current=>current===next?current:next);}}
    style={[sceneStyles.window,{height:PIXEL_SCENE.height*unit},style]}>
    <View style={{width:PIXEL_SCENE.width*unit,height:PIXEL_SCENE.height*unit}}>
      <Workshop key={model.station+':'+model.recipeId} model={model} unit={unit} motion={motion} clock={clock}/>
    </View>
  </View>;
}

/** What each craft sounds like on the frame its tool lands. */
const WORK_SOUNDS:Record<WorkshopSceneModel['station'],{id:SoundEffectId;gain:number}>={
  smithing:{id:'mine_hit',gain:.7},tailoring:{id:'ui_tap',gain:.3},alchemy:{id:'tonic',gain:.35},cooking:{id:'fish_splash',gain:.3},enchanting:{id:'cast',gain:.45},
};
/** Fat spitting out of the pan when the food is turned. */
const PAN_SPITS:readonly (Omit<BallisticParticle,'at'>&{tone:0|1})[]=[
  {dx:-6,dy:-7,gravity:11,life:.3,tone:0},{dx:4,dy:-9,gravity:12,life:.32,tone:1},{dx:8,dy:-5,gravity:10,life:.26,tone:0},{dx:-2,dy:-11,gravity:12,life:.34,tone:1},
];
/** Sparks thrown off the anvil by each hammer blow. */
const ANVIL_SPARKS:readonly (Omit<BallisticParticle,'at'>&{color:string;size:number})[]=[
  {dx:-9,dy:-8,gravity:12,life:.3,color:'#ffd08a',size:1},{dx:-5,dy:-12,gravity:13,life:.34,color:'#ffffff',size:1},{dx:6,dy:-10,gravity:12,life:.3,color:'#ffb04a',size:1},
  {dx:10,dy:-6,gravity:11,life:.28,color:'#ff7a3c',size:1},{dx:-12,dy:-4,gravity:9,life:.24,color:'#ff7a3c',size:1},{dx:3,dy:-14,gravity:12,life:.32,color:'#ffd08a',size:2},
  {dx:13,dy:-10,gravity:10,life:.26,color:'#ffffff',size:1},
];

function Workshop({model,unit,motion,clock}:{model:WorkshopSceneModel;unit:number;motion:boolean;clock:Clock}){
  const shop:Shop=WORKSHOPS[model.station],sheet=CRAFTER_SHEETS[model.station];
  const loop=useLoopProgress(clipDurationMs(sheet.durationsMs),motion);
  const ambient=useLoopProgress(AMBIENT_MS,motion);
  const impactAt=frameStarts(sheet.durationsMs)[sheet.impactFrame];
  // The sound is cued off the clip itself, so it lands on the impact frame every time.
  const sound=WORK_SOUNDS[model.station];
  useLoopCue(loop,impactAt,motion,()=>playSound(sound.id,sound.gain));
  // The food hops when it is turned; the crystal hangs in the air and bobs.
  const lift=useMemo(()=>model.station==='cooking'?heldSteps([0,impactAt,impactAt+.06,impactAt+.12,impactAt+.18,1],[0,-2*unit,-3*unit,-unit,0])
    :model.station==='enchanting'?heldSteps([0,.25,.5,.75,1],[0,-unit,0,unit]):undefined,[model.station,impactAt,unit]);
  const station=<Layer source={shop.station.source} left={shop.station.left} top={shop.station.top} width={shop.station.width} height={shop.station.height} unit={unit}/>;
  const work=<Layer source={shop.work.source} left={shop.work.left} top={shop.work.top} width={shop.work.width} height={shop.work.height} unit={unit}
    style={{tintColor:model.tint,transform:motion&&lift?[{translateY:track(model.station==='cooking'?loop:ambient,lift)}]:undefined}}/>;
  const crafter=<>
    <GroundShadow feet={CRAFTER_LAYOUT.feet} unit={unit}/>
    <SpriteFrames sheet={sheet} progress={motion?loop:undefined} unit={unit} style={{position:'absolute',left:CRAFTER_LAYOUT.left*unit,top:CRAFTER_LAYOUT.top*unit}}/>
  </>;
  return <>
    <Layer source={shop.background} left={0} top={0} width={PIXEL_SCENE.width} height={PIXEL_SCENE.height} unit={unit}/>
    {motion?<Flame at={shop.fire} ambient={ambient} unit={unit} large={model.station==='smithing'||model.station==='cooking'}/>:null}
    {motion?<WindowMotes at={shop.window} ambient={ambient} unit={unit}/>:null}
    {/* The cauldron stands in front of the alchemist so the stirring rod goes into it. */}
    {shop.front?<>{crafter}{station}{work}</>:<>{station}{work}{crafter}</>}
    {motion?model.station==='smithing'?<ForgeFx shop={shop} loop={loop} impactAt={impactAt} unit={unit}/>
      :model.station==='tailoring'?<StitchFx shop={shop} loop={loop} impactAt={impactAt} tint={model.tint} unit={unit}/>
      :model.station==='cooking'?<FryFx shop={shop} loop={loop} ambient={ambient} impactAt={impactAt} tint={model.tint} unit={unit}/>
      :model.station==='enchanting'?<CastFx shop={shop} loop={loop} ambient={ambient} impactAt={impactAt} tint={model.tint} unit={unit}/>
      :<BrewFx shop={shop} loop={loop} ambient={ambient} impactAt={impactAt} tint={model.tint} unit={unit}/>:null}
    <ProductPop shop={shop} tint={model.tint} unit={unit} clock={clock} enabled={motion}/>
  </>;
}

/** A hearth, candle or burner flickering at a point painted into the backdrop. */
function Flame({at,ambient,unit,large}:{at:{x:number;y:number};ambient:Progress;unit:number;large:boolean}){
  const glow=useMemo(()=>heldSteps([0,.12,.2,.38,.5,.64,.8,.9,1],[.1,.2,.12,.22,.1,.18,.24,.12]),[]);
  const reach=large?3:1;
  return <>
    <Pixel x={at.x-reach-2} y={at.y-reach-2} width={reach*2+5} size={reach+4} color="#ff9a3c" unit={unit} opacity={track(ambient,glow)}/>
    {[[0,-1,.02,.2,'#ffe7a8'],[-1,0,.16,.36,'#ffb04a'],[1,-1,.3,.52,'#ffd08a'],[0,-2,.46,.6,'#ffe7a8'],[-1,-1,.58,.78,'#ffb04a'],[1,0,.72,.9,'#ff7a3c'],[0,-1,.86,.99,'#ffd08a']]
      .map(([dx,dy,from,to,color],index)=><Blink key={index} ambient={ambient} unit={unit} color={color as string} x={at.x+(dx as number)*(large?2:1)} y={at.y+(dy as number)*(large?2:1)} from={from as number} to={to as number} size={large?2:1}/>)}
    {large?[[-2,.04,.4],[2,.32,.7],[0,.6,.96]].map(([dx,from,to],index)=>
      <Drifter key={'e'+index} ambient={ambient} unit={unit} color={index%2?'#ffb04a':'#ff7a3c'} x={at.x+dx} y={at.y-4} dx={index%2?3:-2} dy={-16} from={from} to={to}/>):null}
  </>;
}

/** Dust catching the light that falls through the window. */
function WindowMotes({at,ambient,unit}:{at:{x:number;y:number};ambient:Progress;unit:number}){
  return <>{[[-3,2,.04,.46],[4,6,.3,.78],[0,10,.56,.98]].map(([dx,dy,from,to],index)=>
    <Drifter key={index} ambient={ambient} unit={unit} color="rgba(255,244,214,.55)" x={at.x+dx} y={at.y+dy} dx={index%2?-4:5} dy={9} from={from} to={to}/>)}</>;
}

/** The bar flares white-hot under each blow and throws sparks. */
function ForgeFx({shop,loop,impactAt,unit}:{shop:Shop;loop:Progress;impactAt:number;unit:number}){
  const contact=shop.contact;
  const heat=useMemo(()=>heldSteps([0,impactAt,impactAt+.08,impactAt+.22,impactAt+.4,1],[.3,.95,.7,.5,.3]),[impactAt]);
  const flash=useMemo(()=>windowTrack(impactAt,impactAt+.06),[impactAt]);
  const sparks=useMemo(()=>ANVIL_SPARKS.map(particle=>({particle,tracks:ballisticTracks({...particle,at:impactAt},unit,8)})),[impactAt,unit]);
  return <>
    <Layer source={shop.work.source} left={shop.work.left} top={shop.work.top} width={shop.work.width} height={shop.work.height} unit={unit}
      style={{tintColor:'#ffb04a',opacity:track(loop,heat)}}/>
    <FxWindow sheet={GATHER_FX.spark} source={loop} from={impactAt} to={impactAt+.2} x={contact.x-8} y={contact.y-8} unit={unit} tint="#ffd08a"/>
    <Pixel x={contact.x-1} y={contact.y-1} size={3} color="#ffffff" unit={unit} opacity={track(loop,flash)}/>
    {sparks.map(({particle,tracks},index)=><Pixel key={index} x={contact.x} y={contact.y} size={particle.size} color={particle.color} unit={unit}
      opacity={track(loop,tracks.opacity)}
      translateX={track(loop,tracks.x)} translateY={track(loop,tracks.y)}/>)}
  </>;
}

/** The needle glints as it goes through, and the thread pulls taut behind it. */
function StitchFx({shop,loop,impactAt,tint,unit}:{shop:Shop;loop:Progress;impactAt:number;tint:string;unit:number}){
  const contact=shop.contact;
  const thread=useMemo(()=>windowTrack(impactAt+.1,impactAt+.4,.8),[impactAt]);
  return <>
    <FxWindow sheet={GATHER_FX.twinkle} source={loop} from={impactAt} to={impactAt+.26} x={contact.x-3} y={contact.y-4} unit={unit} tint="#ffffff"/>
    <Pixel x={contact.x-4} y={contact.y-1} width={4} color={tint} unit={unit} opacity={track(loop,thread)}/>
    <Pixel x={contact.x-5} y={contact.y-2} color="#ffffff" unit={unit} opacity={track(loop,thread)}/>
  </>;
}

/** Bubbles break on the surface, steam curls off it, and each pinch of reagent makes it flare. */
function BrewFx({shop,loop,ambient,impactAt,tint,unit}:{shop:Shop;loop:Progress;ambient:Progress;impactAt:number;tint:string;unit:number}){
  const left=shop.work.left,top=shop.work.top;
  const flare=useMemo(()=>windowTrack(impactAt+.04,impactAt+.2,.7),[impactAt]);
  return <>
    {[[3,.02,.2],[10,.16,.36],[6,.34,.52],[13,.48,.66],[2,.62,.8],[9,.78,.96]].map(([x,from,to],index)=>
      <Drifter key={index} ambient={ambient} unit={unit} color={index%3===0?'#ffffff':tint} x={left+x} y={top-1} dx={index%2?1:-1} dy={-5} from={from} to={to} size={index%3===2?2:1}/>)}
    {[[4,.0,.44],[11,.28,.74],[7,.56,.99]].map(([x,from,to],index)=>
      <Drifter key={'s'+index} ambient={ambient} unit={unit} color="rgba(255,255,255,.28)" x={left+x} y={top-5} dx={index%2?-4:3} dy={-14} from={from} to={to} size={2}/>)}
    <Layer source={shop.work.source} left={left} top={top} width={shop.work.width} height={shop.work.height} unit={unit} style={{tintColor:'#ffffff',opacity:track(loop,flare)}}/>
    <FxWindow sheet={GATHER_FX.twinkle} source={loop} from={impactAt+.04} to={impactAt+.28} x={shop.contact.x-3} y={shop.contact.y-5} unit={unit} tint={tint}/>
  </>;
}

/** Steam off the pan, and a spit of fat when the food is turned. */
function FryFx({shop,loop,ambient,impactAt,tint,unit}:{shop:Shop;loop:Progress;ambient:Progress;impactAt:number;tint:string;unit:number}){
  const contact=shop.contact;
  const spits=useMemo(()=>PAN_SPITS.map(particle=>({particle,tracks:ballisticTracks({...particle,at:impactAt},unit,8)})),[impactAt,unit]);
  return <>
    {[[-3,.0,.4],[2,.26,.7],[-1,.54,.98]].map(([x,from,to],index)=>
      <Drifter key={index} ambient={ambient} unit={unit} color="rgba(255,255,255,.3)" x={contact.x+x} y={contact.y-4} dx={index%2?-3:4} dy={-13} from={from} to={to} size={2}/>)}
    {spits.map(({particle,tracks},index)=><Pixel key={'s'+index} x={contact.x} y={contact.y-1} color={particle.tone?'#ffe7a8':tint} unit={unit}
      opacity={track(loop,tracks.opacity)} translateX={track(loop,tracks.x)} translateY={track(loop,tracks.y)}/>)}
  </>;
}

/** The crystal drinks in each cast: it flares, sparks, and motes rise off the plinth around it. */
function CastFx({shop,loop,ambient,impactAt,tint,unit}:{shop:Shop;loop:Progress;ambient:Progress;impactAt:number;tint:string;unit:number}){
  const contact=shop.contact;
  const flare=useMemo(()=>heldSteps([0,impactAt,impactAt+.08,impactAt+.2,impactAt+.34,1],[0,.9,.6,.3,0]),[impactAt]);
  const bob=useMemo(()=>heldSteps([0,.25,.5,.75,1],[0,-unit,0,unit]),[unit]);
  return <>
    {[[-7,6,.02,.4],[7,8,.2,.6],[-4,10,.44,.82],[5,5,.62,.98],[0,9,.3,.7]].map(([x,y,from,to],index)=>
      <Drifter key={index} ambient={ambient} unit={unit} color={index%2?'#ffffff':tint} x={contact.x+x} y={contact.y+y} dx={index%2?1:-1} dy={-12} from={from} to={to}/>)}
    <Layer source={shop.work.source} left={shop.work.left} top={shop.work.top} width={shop.work.width} height={shop.work.height} unit={unit}
      style={{tintColor:'#ffffff',opacity:track(loop,flare),transform:[{translateY:track(ambient,bob)}]}}/>
    <FxWindow sheet={GATHER_FX.spark} source={loop} from={impactAt} to={impactAt+.22} x={contact.x-8} y={contact.y-8} unit={unit} tint={tint}/>
    <FxWindow sheet={GATHER_FX.twinkle} source={loop} from={impactAt+.2} to={impactAt+.5} x={contact.x+2} y={contact.y-7} unit={unit} tint="#ffffff"/>
  </>;
}

/**
 * When a batch has actually completed, the finished piece lifts off the bench in a flash,
 * hangs for a moment with a glint and fades.
 */
function ProductPop({shop,tint,unit,clock,enabled}:{shop:Shop;tint:string;unit:number;clock:Clock;enabled:boolean}){
  const pop=useRef(new Animated.Value(0)).current,[shown,setShown]=useState(false);
  const play=useCallback(()=>{
    playSound('craft_complete');
    setShown(true);pop.stopAnimation();pop.setValue(0);
    Animated.timing(pop,{toValue:1,duration:1_100,easing:Easing.linear,useNativeDriver:LOOP_NATIVE_DRIVER,isInteraction:false}).start(({finished})=>{if(finished)setShown(false);});
  },[pop]);
  useActionCompleted(clock,enabled,play);
  useEffect(()=>{if(!enabled){pop.stopAnimation();setShown(false);}},[enabled,pop]);
  const {width,height}=shop.product,x=Math.round(shop.contact.x-width/2),y=shop.contact.y-height-1;
  const tracks=useMemo(()=>({
    y:heldSteps([0,.05,.1,.16,.24,.34,.6,.72,1],[0,-3,-6,-8,-10,-11,-10,-11].map(step=>step*unit)),
    opacity:heldSteps([0,.01,.84,.92,1],[0,1,.55,0]),
  }),[unit]);
  if(!shown)return null;
  const style={opacity:pop.interpolate({...tracks.opacity,extrapolate:clamp}),transform:[{translateY:pop.interpolate({...tracks.y,extrapolate:clamp})}]};
  return <>
    <FxWindow sheet={GATHER_FX.spark} source={pop} from={.004} to={.2} x={x+width/2-8} y={y+height/2-8} unit={unit} tint={tint}/>
    <Layer source={shop.product.tint} left={x} top={y} width={width} height={height} unit={unit} style={{...style,tintColor:tint}}/>
    <Layer source={shop.product.line} left={x} top={y} width={width} height={height} unit={unit} style={style}/>
    <FxWindow sheet={GATHER_FX.twinkle} source={pop} from={.36} to={.62} x={x+width-3} y={y-13} unit={unit} tint="#ffffff"/>
  </>;
}
