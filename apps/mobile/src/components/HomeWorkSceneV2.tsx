/** Decorative private Home scene. No clocks, rolls, rewards, or gameplay commands. */
import {Animated,Image,StyleSheet,View} from 'react-native';
import type {GameState} from '../core/types';
import {HERB_NODES} from '../content/herbalism';
import {gatheringSceneBiome} from '../core/gathering-scene';
import {activityIconId} from '../core/activity-icon';
import {SCENE_BACKGROUNDS} from '../theme/pixel-scene-assets';
import {useGameTheme} from '../theme/ThemeContext';
import {ActivityArtwork} from './ActivityArtwork';
import {ItemArtwork} from './ItemArtwork';
import {track,useCosmeticMotionPolicy,useLoopProgress} from './anim/motion';

/** Actual reserved batch details take precedence; unknown targets use a neutral skill illustration. */
export function HomeWorkSceneV2({state,working}:{state:GameState;working:boolean}){
 const C=useGameTheme(),activity=state.activity;
 const herb=activity?.kind==='herbalism'?HERB_NODES.find(node=>node.id===activity.targetId):undefined;
 const batch=activity?.kind==='processing'?activity.processing:activity?.kind==='alchemy'?activity.brew:undefined;
 const scenic=!activity||!!herb;
 const biome=gatheringSceneBiome(herb?.zoneId??state.currentRegionId??undefined);
 const {running}=useCosmeticMotionPolicy(working&&!!(herb||batch),state.settings.reduceMotion);
 const pulse=useLoopProgress(4400,running);
 const glow=track(pulse,{inputRange:[0,.5,1],outputRange:[.12,.32,.12]});
 const lift=track(pulse,{inputRange:[0,.5,1],outputRange:[0,-3,0]});
 return <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none" style={[s.stage,{backgroundColor:C.panel2,borderColor:C.line}]}>
  {scenic?<Image source={SCENE_BACKGROUNDS[herb?.zoneId==='OLD_MINES'?'cave':'forest'][biome]} resizeMode="cover" fadeDuration={0} style={StyleSheet.absoluteFill}/>:null}
  {!scenic?<View style={[s.workbench,{backgroundColor:C.panelRaised,borderColor:C.line}]}/>:null}
  {activity?<View style={s.lane}>
   {batch?<View style={s.inputs}>{batch.inputsPerBatch.slice(0,2).map((input,index)=><ItemArtwork key={input.itemId+':'+index} itemId={input.itemId} size={28}/>)}</View>:null}
   <View style={s.station}>
    <Animated.View style={[s.glow,{backgroundColor:herb?'#70c69a':activity.kind==='alchemy'?'#ad72ff':'#e6b96b',opacity:running?glow:.12}]}/>
    <ActivityArtwork id={activityIconId(activity)} size={58}/>
   </View>
   {herb||batch?<Animated.View style={[s.resource,{transform:[{translateY:running?lift:0}]}]}><ItemArtwork itemId={herb?.itemId??batch!.outputPerBatch.itemId} size={38}/></Animated.View>:null}
  </View>:null}
 </View>;
}
const s=StyleSheet.create({stage:{height:112,width:'100%',overflow:'hidden',borderRadius:8,borderWidth:1,justifyContent:'center',alignItems:'center'},lane:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:12},inputs:{gap:2},station:{width:72,height:72,alignItems:'center',justifyContent:'center'},glow:{position:'absolute',width:70,height:70,borderRadius:35},workbench:{position:'absolute',left:'12%',right:'12%',bottom:14,height:22,borderRadius:6,borderWidth:1},resource:{width:44,height:44,alignItems:'center',justifyContent:'center'}});
