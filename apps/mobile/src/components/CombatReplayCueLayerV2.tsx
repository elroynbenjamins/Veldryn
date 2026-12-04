import {useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,Animated,AppState,Easing,Platform,StyleSheet,Text,View} from 'react-native';
import type {ClassId} from '../core/types';
import {projectReplayCuesV2,type VisualReplayCursorV2,type VisualReplayEventV2} from '../content/combat-replay-cues-v2';
import {replayCueVisualV2} from '../content/replay-cue-visuals-v2';
import type {EffectQualityV2} from '../content/skill-effects-v2';
type CueVisual=NonNullable<ReturnType<typeof replayCueVisualV2>>;
export interface ReplayVisualActorV2{readonly id:string;readonly classId?:ClassId}
/** Read-only decoration. Caller owns authentication, immutable replay revision,
 * event stream and cursor. Only mounted in explicitly synthetic QA today. */
export function CombatReplayCueLayerV2({encounterId,revision,actors,events,serverCursorMs,quality='standard'}:{
 encounterId:string;revision:string;actors:readonly ReplayVisualActorV2[];events:readonly VisualReplayEventV2[];serverCursorMs:number;quality?:EffectQualityV2;
}){
 const [active,setActive]=useState(AppState.currentState==='active'),[reduced,setReduced]=useState(true);
 const [visuals,setVisuals]=useState<readonly CueVisual[]>([]);
 const progress=useRef(new Animated.Value(0)).current;
 const animation=useRef<Animated.CompositeAnimation|null>(null);
 const previous=useRef<VisualReplayCursorV2|undefined>(undefined);
 const generation=useRef(0);
 const scope=useRef('');
 const stop=()=>{generation.current++;animation.current?.stop();animation.current=null;progress.setValue(0);};
 useEffect(()=>{
  let mounted=true,changed=false;
  const motion=AccessibilityInfo.addEventListener('reduceMotionChanged',v=>{changed=true;stop();previous.current=undefined;setVisuals([]);setReduced(v);});
  void AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(mounted&&!changed){previous.current=undefined;setReduced(v);}}).catch(()=>{});
  const app=AppState.addEventListener('change',v=>{stop();previous.current=undefined;setVisuals([]);setActive(v==='active');});
  return()=>{mounted=false;motion.remove();app.remove();stop();};
 },[progress]);
 useEffect(()=>{
  const key=JSON.stringify([encounterId,revision,quality,actors.map(a=>[a.id,a.classId])]);
  if(scope.current!==key){scope.current=key;previous.current=undefined;stop();setVisuals([]);}
  const prior=previous.current;
  const next=projectReplayCuesV2({encounterId,actorIds:actors.map(a=>a.id),events,serverCursorMs,foreground:active&&quality!=='off',previous:prior});
  previous.current=next.cursor??undefined;
  if(!next.cursor||!prior||prior.atMs>serverCursorMs||prior.consumed>next.cursor.consumed||!active||quality==='off'){stop();setVisuals([]);return;}
  const resolved=next.cues.map(c=>replayCueVisualV2(c,actors.find(a=>a.id===c.actorId)?.classId)).filter((v):v is CueVisual=>!!v);
  const batch=resolved.slice(quality==='minimal'?-1:-4);
  if(!batch.length){if(reduced&&prior.atMs!==serverCursorMs)setVisuals([]);return;}
  stop();setVisuals(batch);
  if(reduced){progress.setValue(.5);return;}
  const token=generation.current;
  animation.current=Animated.timing(progress,{toValue:1,duration:Math.max(...batch.map(v=>v.durationMs)),easing:Easing.out(Easing.cubic),useNativeDriver:Platform.OS!=='web',isInteraction:false});
  animation.current.start(({finished})=>{if(finished&&generation.current===token){animation.current=null;setVisuals([]);}});
 },[encounterId,revision,actors,events,serverCursorMs,quality,active,reduced,progress]);
 const opacity=reduced?1:progress.interpolate({inputRange:[0,.16,.68,1],outputRange:[0,1,1,0]});
 const scale=reduced?1:progress.interpolate({inputRange:[0,.25,1],outputRange:[.8,1.12,1]});
 return <View style={s.slot} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
  {visuals.map((v,i)=><Animated.View key={i} style={[s.cue,{borderColor:v.color,opacity,transform:[{scale}]}]}><Text numberOfLines={1} style={[s.glyph,{color:v.color}]}>{v.glyph}</Text><Text numberOfLines={1} style={[s.label,{color:v.color}]}>{v.label}</Text></Animated.View>)}
 </View>;
}
const s=StyleSheet.create({slot:{height:54,flexDirection:'row',alignItems:'center',gap:4,overflow:'hidden'},cue:{flex:1,minWidth:0,maxWidth:110,height:48,borderWidth:1,borderRadius:6,alignItems:'center',justifyContent:'center',paddingHorizontal:3},glyph:{fontSize:18,lineHeight:22},label:{fontSize:10,lineHeight:13}});
