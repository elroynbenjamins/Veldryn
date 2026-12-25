import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {contentText} from '../i18n/content-text';
import {guildBossArenaArtV2,type GuildBossArenaKeyV2} from '../theme/guild-boss-arena-art-v2';
import {useCombatEffectQualityV2} from '../storage/combat-effect-preferences-v2';
import {useEffect,useMemo,useRef,useState} from 'react';
import {AccessibilityInfo,Animated,AppState,Easing,Image,Platform,StyleSheet,Text,View} from 'react-native';
import {projectCombatCardStateV2,type CombatCardStateV2} from '../content/combat-card-state-v2';
import {CombatBossWarningV2} from './CombatBossWarningV2';
import {projectCombatBossWarningV2,type CombatBossWarningV2 as BossWarningState} from '../content/combat-boss-warning-v2';
import {CombatActorPortraitV2} from './CombatActorPortraitV2';
import type {CombatPortraitActorV2} from '../content/combat-portrait-policy-v2';
import {prepareReplayTimelineV2,projectReplayCuesV2,type VisualReplayCursorV2,type VisualReplayEventV2} from '../content/combat-replay-cues-v2';
import {replayCueVisualV2,replayVisualAnchorV2,type ReplayActorAnchorV2} from '../content/replay-cue-visuals-v2';
import {ElementPixelSequenceV2} from './ElementPixelEffectV2';
import {weaponEffectRunsV2} from '../content/weapon-effect-pixels-v2';
import type {EffectQualityV2} from '../content/skill-effects-v2';
import {PARTY_CARD_HEIGHT_V2,PARTY_ARENA_GAP_V2,partyVisualStageHeightV2,partyVisualCardWidthV2,partyVisualPortraitPointV2,validatePartyVisualAnchorsV2} from '../content/party-visual-anchors-v2';
type CueVisual=NonNullable<ReturnType<typeof replayCueVisualV2>>;
export type ReplayVisualActorV2=CombatPortraitActorV2;
/** Read-only decoration. Caller owns authentication, immutable replay revision,
 * event stream and cursor. Only mounted in explicitly synthetic QA today. */
export function CombatReplayCueLayerV2({encounterId,revision,actors,events,serverCursorMs,quality:qualityOverride,anchors:rawAnchors,focusActorId,onActorPress,actorStates,bossWarning,showBossWarning=false,reduceMotionSetting=false,companionAssist,actorStateCursorMs,guildBossArenaKey,visibleEventCount}:{
 encounterId:string;revision:string;actors:readonly ReplayVisualActorV2[];events:readonly VisualReplayEventV2[];serverCursorMs:number;quality?:EffectQualityV2;anchors?:readonly ReplayActorAnchorV2[];focusActorId?:string;onActorPress?:(id:string)=>void;actorStates?:readonly CombatCardStateV2[];actorStateCursorMs?:number;visibleEventCount?:number;guildBossArenaKey?:GuildBossArenaKeyV2;bossWarning?:BossWarningState;showBossWarning?:boolean;reduceMotionSetting?:boolean;companionAssist?:{encounterId:string;revision:string;atMs:number;actorId:string;companionId:string};
}){
 const language=useGameLanguage();
 const deviceQuality=useCombatEffectQualityV2(),quality=qualityOverride??deviceQuality;
 const [active,setActive]=useState(AppState.currentState==='active'),[systemReduced,setReduced]=useState(true);
 const reduced=reduceMotionSetting||systemReduced;
 const [stageWidth,setStageWidth]=useState(0);
 const actorById=useMemo(()=>new Map(actors.map(a=>[a.id,a])),[actors]);
 const anchors=useMemo(()=>validatePartyVisualAnchorsV2(rawAnchors,actors.map(a=>a.id)),[rawAnchors,actors]);
 const timeline=useMemo(()=>prepareReplayTimelineV2(events),[events,revision]);
 const stateById=useMemo(()=>{
  const rows=actorStates??[],map=new Map<string,CombatCardStateV2>();
  if(rows.length>actors.length)return map;
  for(const a of rows){if(!a||!actorById.has(a.actorId)||map.has(a.actorId))return new Map<string,CombatCardStateV2>();map.set(a.actorId,a);}
  return map;
 },[actorStates,actorById,actors.length]);
 const stateCursor=actorStateCursorMs===undefined?serverCursorMs:Number.isSafeInteger(actorStateCursorMs)&&actorStateCursorMs>=0&&actorStateCursorMs<=serverCursorMs?actorStateCursorMs:-1;
 const [visuals,setVisuals]=useState<readonly CueVisual[]>([]);
 const progress=useRef(new Animated.Value(0)).current;
 const animation=useRef<Animated.CompositeAnimation|null>(null);
 const previous=useRef<VisualReplayCursorV2|undefined>(undefined);
 const generation=useRef(0);
 const scope=useRef('');
 const priorBoundTimeline=useRef<readonly VisualReplayEventV2[]|null>(null);
 const stop=()=>{generation.current++;animation.current?.stop();animation.current=null;progress.setValue(0);};
 useEffect(()=>{
  let mounted=true,changed=false;
  const motion=AccessibilityInfo.addEventListener('reduceMotionChanged',v=>{changed=true;stop();previous.current=undefined;setVisuals([]);setReduced(v);});
  void AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(mounted&&!changed){previous.current=undefined;setReduced(v);}}).catch(()=>{});
  const app=AppState.addEventListener('change',v=>{stop();previous.current=undefined;setVisuals([]);setActive(v==='active');});
  return()=>{mounted=false;motion.remove();app.remove();stop();};
 },[progress]);
 useEffect(()=>{
  const key=JSON.stringify([encounterId,revision,quality,reduced,focusActorId,actors.map(a=>[a.id,a.classId]),anchors]);
  if(scope.current!==key){scope.current=key;previous.current=undefined;stop();setVisuals([]);}
  if(!timeline){previous.current=undefined;stop();setVisuals([]);return;}
  if(visibleEventCount!==undefined&&priorBoundTimeline.current!==timeline){previous.current=undefined;stop();setVisuals([]);}
  priorBoundTimeline.current=visibleEventCount===undefined?null:timeline;
  const prior=previous.current;
  const next=projectReplayCuesV2({encounterId,actorIds:actors.map(a=>a.id),events:timeline,serverCursorMs,visibleEventCount,foreground:active&&quality!=='off',focusActorId,maxCues:quality==='minimal'?1:4,previous:prior});
  previous.current=next.cursor??undefined;
  if(!next.cursor||!prior||prior.atMs>serverCursorMs||prior.consumed>next.cursor.consumed||!active||quality==='off'){stop();setVisuals([]);return;}
  const resolved=next.cues.map(c=>replayCueVisualV2(c,actorById.get(c.actorId)?.classId)).filter((v):v is CueVisual=>!!v);
  const batch=resolved;
  if(!batch.length){if(reduced&&(prior.atMs!==serverCursorMs||prior.consumed!==next.cursor.consumed))setVisuals([]);return;}
  stop();setVisuals(batch);
  if(reduced){progress.setValue(.5);return;}
  const token=generation.current;
  animation.current=Animated.timing(progress,{toValue:1,duration:Math.max(...batch.map(v=>v.durationMs)),easing:Easing.out(Easing.cubic),useNativeDriver:Platform.OS!=='web',isInteraction:false});
  animation.current.start(({finished})=>{if(finished&&generation.current===token){animation.current=null;setVisuals([]);}});
 },[encounterId,revision,actors,actorById,timeline,anchors,serverCursorMs,visibleEventCount,quality,focusActorId,active,reduced,progress]);
 const opacity=reduced?1:progress.interpolate({inputRange:[0,.16,.68,1],outputRange:[0,1,1,0]});
 const enemyCount=anchors?.filter(a=>a.y<.5).length??0,allyCount=(anchors?.length??0)-enemyCount;
 const stageHeight=partyVisualStageHeightV2(allyCount,enemyCount);
 const arenaArt=enemyCount===1?guildBossArenaArtV2(guildBossArenaKey):undefined;
 const cardWidth=(anchor:ReplayActorAnchorV2)=>partyVisualCardWidthV2(stageWidth,enemyCount===1&&anchor.y<.5);
 const middle=enemyCount>0?Math.max(...(anchors??[]).filter(a=>a.y<.5).map(a=>a.y*stageHeight))+PARTY_CARD_HEIGHT_V2/2+PARTY_ARENA_GAP_V2/2:stageHeight/2;
 const feedbackOpacity=reduced?1:progress.interpolate({inputRange:[0,.12,.75,1],outputRange:[0,1,1,0]});
 const feedbackLift=reduced?0:progress.interpolate({inputRange:[0,.2,1],outputRange:[2,0,-2]});
 const feedbackByActor=new Map<string,{text:string;color:string}>();
 for(const v of visuals)if(v.targetId&&'feedback' in v&&v.feedback)feedbackByActor.set(v.targetId,v.feedback);
 const warning=projectCombatBossWarningV2(bossWarning,{encounterId,revision,serverCursorMs,enemyIds:(anchors??[]).filter(a=>a.y<.5).map(a=>a.id)});
 const scale=reduced?1:progress.interpolate({inputRange:[0,.25,1],outputRange:[.8,1.12,1]});
 return <View>
 {showBossWarning?<CombatBossWarningV2 warning={warning}/>:null}
 {anchors?<View style={[s.stage,{height:stageHeight}]} onLayout={e=>setStageWidth(e.nativeEvent.layout.width)}>
  {arenaArt?<View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[StyleSheet.absoluteFill,s.arenaClip]}><Image source={arenaArt.arena} resizeMode="cover" fadeDuration={0} style={StyleSheet.absoluteFill}/><View style={[StyleSheet.absoluteFill,s.arenaShade]}/></View>:null}
  <View pointerEvents="none" style={[s.midline,{top:middle}]}/>
  {stageWidth>0?anchors.map(a=>{const actor=actorById.get(a.id),feedback=feedbackByActor.get(a.id),actorWidth=cardWidth(a);return actor?<View key={a.id} style={[s.actor,{left:stageWidth*a.x-actorWidth/2,top:stageHeight*a.y-PARTY_CARD_HEIGHT_V2/2}]}><CombatActorPortraitV2 actor={actor} enemy={a.y<.5} enemyArtwork={a.y<.5?arenaArt?.portrait:undefined} focused={a.id===focusActorId} width={actorWidth} companionAssistId={companionAssist?.encounterId===encounterId&&companionAssist.revision===revision&&companionAssist.atMs===serverCursorMs&&companionAssist.actorId===a.id&&a.y>.5?companionAssist.companionId:undefined} feedback={feedback?{...feedback,opacity:feedbackOpacity,lift:feedbackLift}:undefined} state={projectCombatCardStateV2(stateById.get(a.id),{encounterId,revision,actorId:a.id,serverCursorMs:stateCursor})} onPress={onActorPress?()=>onActorPress(a.id):undefined}/></View>:null;}):null}
  <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
  {stageWidth>0?visuals.map((v,i)=>{const anchor=replayVisualAnchorV2(v,anchors);if(!anchor)return null;
   const sourcePoint=partyVisualPortraitPointV2(anchor.source,stageWidth,stageHeight,cardWidth(anchor.source)),targetPoint=partyVisualPortraitPointV2(anchor.target,stageWidth,stageHeight,cardWidth(anchor.target));
   const dx=sourcePoint.x-targetPoint.x,dy=sourcePoint.y-targetPoint.y;
   const travel=anchor.travel&&!reduced&&quality!=='minimal';
   const tx=travel?progress.interpolate({inputRange:[0,.55,1],outputRange:[dx,0,0]}):0;
   const ty=travel?progress.interpolate({inputRange:[0,.55,1],outputRange:[dy,0,0]}):0;
   return <Animated.View key={i} style={[s.positioned,{left:targetPoint.x-20,top:targetPoint.y-20,opacity,transform:[{translateX:tx},{translateY:ty},{scale}]}]}>{'element' in v&&v.element?<ElementPixelSequenceV2 element={v.element} progress={progress} staticOnly={reduced||quality!=='enhanced'}/>:<OutcomeArt shape={v.shape} color={v.color} glyph={v.glyph} detailed={quality==='enhanced'&&!reduced} rotation={anchor.travel?Math.atan2(-dy,-dx)*180/Math.PI:0}/>}</Animated.View>;
  }):null}
  </View>
 </View>:null}
 <View style={s.slot} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
  {visuals.map((v,i)=><Animated.View key={i} style={[s.cue,{borderColor:v.color,opacity,transform:[{scale}]}]}><Text numberOfLines={1} style={[s.glyph,{color:v.color}]}>{v.glyph}</Text><Text numberOfLines={1} style={[s.label,{color:v.color}]}>{contentText(language,v.label)}</Text></Animated.View>)}
 </View></View>;
}
function OutcomeArt({shape,color,glyph,detailed,rotation}:{shape:CueVisual['shape'];color:string;glyph:string;detailed:boolean;rotation:number}){
 const pixels=weaponEffectRunsV2(shape),ring=['shield','heal','rune','burst','quake'].includes(shape);
 return <View style={s.art}>
  {ring?<View style={[s.ring,{borderColor:color,borderRadius:shape==='shield'?6:20,transform:[{scaleY:shape==='quake'?.45:1}]}]}/>:null}
  {pixels?<View style={[s.pixelArt,{transform:[{rotate:rotation+'deg'}]}]}>{pixels.map(run=><View key={run.y+':'+run.x} style={{position:'absolute',left:run.x*4,top:run.y*4,width:run.width*4,height:4,backgroundColor:run.tone==='3'?'#FFF3D6':color,opacity:run.tone==='1'?.45:1}}/>)}</View>:<Text style={[s.glyph,{color}]}>{glyph}</Text>}
  {detailed?<>{[0,1,2,3].map(i=><View key={i} style={[s.pixel,{backgroundColor:color,left:i%2?34:3,top:i<2?3:34}]}/>)}</>:null}
 </View>;
}
const s=StyleSheet.create({
 arenaClip:{overflow:'hidden',borderRadius:8},arenaShade:{backgroundColor:'rgba(8,15,24,0.70)'},stage:{position:'relative',overflow:'hidden',borderRadius:6,backgroundColor:'#101722'},midline:{position:'absolute',left:12,right:12,height:1,backgroundColor:'#273649'},actor:{position:'absolute'},positioned:{position:'absolute',width:40,height:40},art:{width:40,height:40,alignItems:'center',justifyContent:'center'},ring:{position:'absolute',width:36,height:36,borderWidth:2},pixelArt:{width:36,height:36,position:'relative'},pixel:{position:'absolute',width:3,height:3},slot:{height:54,flexDirection:'row',alignItems:'center',gap:4,overflow:'hidden'},cue:{flex:1,minWidth:0,maxWidth:110,height:48,borderWidth:1,borderRadius:6,alignItems:'center',justifyContent:'center',paddingHorizontal:3},glyph:{fontSize:18,lineHeight:22},label:{fontSize:10,lineHeight:13}});
