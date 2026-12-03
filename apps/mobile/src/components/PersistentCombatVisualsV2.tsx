import {View,StyleSheet,Text} from 'react-native';
import {projectPersistentVisualsV2,type PersistentVisualV2,type StatusSnapshotV2} from '../content/persistent-combat-visuals-v2';
const visuals:Record<PersistentVisualV2,{glyph:string;color:string}>={barrier:{glyph:'⬡',color:'#8AC7FF'},ward:{glyph:'◇',color:'#BBA3FA'},healing:{glyph:'+',color:'#94E6B1'},haste:{glyph:'»',color:'#9EE7E6'},buff:{glyph:'↑',color:'#94E6B1'},burn:{glyph:'✦',color:'#FCA15C'},frost:{glyph:'❄',color:'#8DDCFF'},poison:{glyph:'●',color:'#A8D86D'},bleed:{glyph:'◆',color:'#F07891'},hex:{glyph:'✧',color:'#BB92ED'},dot:{glyph:'·',color:'#F07891'},debuff:{glyph:'↓',color:'#F07891'}};
/** Fixed-size decorative overlay; the existing accessible status lanes remain
 * the complete text source. Never use this capped display as an effect count. */
export function PersistentCombatVisualsV2({snapshot,scope}:{snapshot:StatusSnapshotV2|null;scope:{encounterId:string;actorId:string;serverCursorMs:number}}){
 const active=projectPersistentVisualsV2(snapshot,scope),shown=active.slice(0,4);
 return <View style={s.slot} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
  {shown.map(id=><View key={id} style={[s.badge,{borderColor:visuals[id].color}]}><Text style={[s.glyph,{color:visuals[id].color}]}>{visuals[id].glyph}</Text></View>)}
  {active.length>shown.length?<Text style={s.overflow}>+{active.length-shown.length}</Text>:null}
 </View>;
}
const s=StyleSheet.create({slot:{height:28,flexDirection:'row',alignItems:'center',gap:4},badge:{height:22,width:22,borderWidth:1,borderRadius:4,alignItems:'center',justifyContent:'center'},glyph:{fontSize:15,lineHeight:19,fontWeight:'700'},overflow:{color:'#B7CBDC',fontSize:11}});
