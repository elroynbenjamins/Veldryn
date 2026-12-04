import {Animated,View,StyleSheet} from 'react-native';
import {bossTellArtV2,pixelRunsV2,type ElementVisualIdV2,type ElementFrameV2} from '../content/elemental-effects-v2';
import type {BossV2ReplayView} from '../content/boss-v2-replay-preview';
/** Static pixel motif, animated by its parent only. No timer or gameplay logic. */
export function ElementPixelEffectV2({element,frame=1}:{element:ElementVisualIdV2;frame?:ElementFrameV2}){
 return <View style={s.art} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
  {pixelRunsV2(element,frame).map(run=><View key={run.y+':'+run.x} style={{position:'absolute',left:run.x*4,top:run.y*4,width:run.width*4,height:4,backgroundColor:run.color}}/>)}
 </View>;
}
/** Cross-fade three authored frames using the parent's native progress value.
 * No frame timers, JS animation listeners, loops or extra subscriptions.
 * Reduced motion and minimal quality use one static impact motif.
 */
export function ElementPixelSequenceV2({element,progress,staticOnly}:{element:ElementVisualIdV2;progress:Animated.Value;staticOnly:boolean}){
 if(staticOnly)return <ElementPixelEffectV2 element={element}/>;
 const frames:readonly ElementFrameV2[]=[0,1,2];
 const weights=[[1,1,0,0],[0,0,1,0],[0,0,0,1]];
 return <View style={s.art} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
  {frames.map(frame=><Animated.View key={frame} style={[s.fill,{opacity:progress.interpolate({inputRange:[0,.18,.48,1],outputRange:weights[frame]})}]}><ElementPixelEffectV2 element={element} frame={frame}/></Animated.View>)}
 </View>;
}
/** Uses only the validated current cast projection supplied by the existing replay host.
 * No inferred hit, impact, target, phase or local countdown.
 */
export function BossCastTellV2({state,sampleId}:{state?:BossV2ReplayView;sampleId?:string}){
 const current=state?.currentCast;
 const id=state?(current&&current.remainingMs>0?current.abilityId:undefined):sampleId;
 const art=id?bossTellArtV2(id):undefined;
 return <View style={s.slot} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
  {art?<View style={[s.frame,art.frame==='shield'&&s.shield,art.frame==='mirror'&&s.mirror,art.frame==='fracture'&&s.fracture,art.frame==='wave'&&s.wave,art.frame==='mark'&&s.mark,art.frame==='burst'&&s.burst]}><ElementPixelEffectV2 element={art.element}/></View>:null}
 </View>;
}
const s=StyleSheet.create({fill:{position:'absolute',top:0,right:0,bottom:0,left:0},art:{width:36,height:36,position:'relative'},slot:{height:58,alignItems:'center',justifyContent:'center'},frame:{width:50,height:50,borderWidth:2,borderColor:'#9BADC5',alignItems:'center',justifyContent:'center'},shield:{borderRadius:8,borderColor:'#79BA75'},mirror:{borderStyle:'dashed',borderColor:'#D1B4F7'},fracture:{borderColor:'#8DDCFF',transform:[{rotate:'8deg'}]},wave:{borderRadius:25,borderColor:'#A4B5FF'},mark:{borderStyle:'dotted',borderColor:'#D1B4F7'},burst:{borderRadius:25,borderColor:'#F8CB62'}});
