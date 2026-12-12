import {useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {GatheringToolDef} from '../content/gathering-tools';
import {GATHERING_TOOL_BASE_RARITY,GATHERING_TOOL_RARITY_CHANCES,gatheringToolCombinedReduction,gatheringToolBonusRange,gatheringToolQualityMultiplier} from '../core/gathering-tool-rolls';
import {gatheringToolPercent} from '../core/gathering-tool-presentation';
import {rarityMeta,type ItemRarity} from '../core/item-rarity';
import {useGameplayText} from '../i18n/gameplay';
import {useGameTheme} from '../theme/ThemeContext';

const rarityNames={common:'Common',uncommon:'Uncommon',rare:'Rare',epic:'Epic',legendary:'Legendary',mythic:'Mythic'} as const;
const rarities=Object.keys(rarityNames) as ItemRarity[];
const STEP=1, INSET=9;
const rangeLabel=(range:readonly [number,number])=>'+'+range[0]/100+'–'+range[1]/100+'%';

export function ToolStatsPreview({tool}:{tool:GatheringToolDef}){
 const C=useGameTheme(),{gt,gl}=useGameplayText();
 const [rarity,setRarity]=useState<ItemRarity>('uncommon'),[quality,setQuality]=useState(50),[trackWidth,setTrackWidth]=useState(0);
 const dragOrigin=useRef<{pageX:number;localX:number}|null>(null);
 const speed=gatheringToolBonusRange(tool.id,'speed')!,rare=gatheringToolBonusRange(tool.id,'rarity')!,xp=gatheringToolBonusRange(tool.id,'xp');
 // Same base contribution and remaining-time speed roll as gatheringToolEffects.
 const base=(1-tool.actionTimeMultiplier)*GATHERING_TOOL_BASE_RARITY[rarity]*gatheringToolQualityMultiplier(quality);
 const effective=(bps:number)=>gatheringToolCombinedReduction(base,1-bps/10000);
 const position=(quality+'%') as `${number}%`;
 const changeQuality=(x:number)=>{
  const width=trackWidth-2*INSET;
  if(width>0&&Number.isFinite(x))setQuality(Math.round(100*Math.max(0,Math.min(1,(x-INSET)/width))));
 };
 const adjust=(delta:number)=>setQuality(value=>Math.max(0,Math.min(100,value+delta)));
 const pct=(value:number)=>gatheringToolPercent(value*100)+'%';
 return <View style={[s.card,{borderColor:C.line,backgroundColor:C.panel2}]}>
  <View style={s.row}><Text style={[s.heading,{color:C.text}]}>{gt('Rarity & quality')}</Text><Text style={[s.note,{color:C.muted}]}>{gt('Chance')}</Text></View>
  <View style={s.rarityGrid}>
   {rarities.map(value=>{
    const meta=rarityMeta(value),selected=value===rarity,chance=(GATHERING_TOOL_RARITY_CHANCES[value]*100).toFixed(2)+'%';
    return <Pressable key={value} accessibilityRole="button" accessibilityState={{selected}} accessibilityLabel={gt(rarityNames[value])+', '+chance+' '+gt('Chance')} onPress={()=>setRarity(value)}
     style={[s.rarity,{backgroundColor:selected?meta.surface:C.panel,borderColor:selected?meta.color:C.line}]}>
     <Text style={[s.rarityText,{color:C.dark?meta.color:meta.lightTextColor}]}>{gt(rarityNames[value])}{selected?' ✓':''}</Text>
     <Text style={[s.note,{color:C.muted}]}>{chance}</Text>
    </Pressable>;
   })}
  </View>
  <View style={s.row}><Text style={[s.heading,{color:C.text}]}>{gt('Quality preview')}</Text><Text style={[s.heading,{color:C.text}]}>Q{quality}</Text></View>
  <View style={s.sliderRow}>
   <Pressable accessibilityRole="button" accessibilityLabel={gt('Decrease quality')} accessibilityState={{disabled:quality===0}} disabled={quality===0} onPress={()=>adjust(-STEP)} style={[s.step,{borderColor:C.line,backgroundColor:C.panel,opacity:quality===0?.45:1}]}><Text style={[s.stepText,{color:C.text}]}>−</Text></Pressable>
   <View accessible accessibilityRole="adjustable" accessibilityLabel={gt('Quality preview')} accessibilityValue={{min:0,max:100,now:quality}}
    accessibilityActions={[{name:'increment'},{name:'decrement'}]} onAccessibilityAction={event=>{if(event.nativeEvent.actionName==='increment')adjust(STEP);if(event.nativeEvent.actionName==='decrement')adjust(-STEP)}}
    onLayout={event=>setTrackWidth(event.nativeEvent.layout.width)} onStartShouldSetResponder={()=>true} onMoveShouldSetResponder={()=>true} onResponderTerminationRequest={()=>false}
    onResponderGrant={event=>{dragOrigin.current={pageX:event.nativeEvent.pageX,localX:event.nativeEvent.locationX};changeQuality(event.nativeEvent.locationX)}}
    onResponderMove={event=>{const origin=dragOrigin.current;if(origin)changeQuality(origin.localX+event.nativeEvent.pageX-origin.pageX)}}
    onResponderRelease={()=>{dragOrigin.current=null}} onResponderTerminate={()=>{dragOrigin.current=null}} style={s.sliderHit}>
    <View pointerEvents="none" style={[s.track,{backgroundColor:C.line}]}>
     <View style={[s.fill,{width:position,backgroundColor:C.accent}]}/><View style={[s.thumb,{left:position,backgroundColor:C.accent,borderColor:C.panel}]}/>
    </View>
   </View>
   <Pressable accessibilityRole="button" accessibilityLabel={gt('Increase quality')} accessibilityState={{disabled:quality===100}} disabled={quality===100} onPress={()=>adjust(STEP)} style={[s.step,{borderColor:C.line,backgroundColor:C.panel,opacity:quality===100?.45:1}]}><Text style={[s.stepText,{color:C.text}]}>+</Text></Pressable>
  </View>
  <View style={s.row}>{[0,50,100].map(value=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:quality===value}} accessibilityLabel={'Q'+value} onPress={()=>setQuality(value)} style={[s.anchor,{borderColor:quality===value?C.selectionLine:C.line,backgroundColor:quality===value?C.selection:C.panel}]}><Text style={[s.note,{color:C.text}]}>Q{value}</Text></Pressable>)}</View>
  <View style={[s.result,{borderColor:C.line,backgroundColor:C.panel}]}>
   <Text style={[s.note,{color:C.muted}]}>{gt('Tier contribution')}</Text>
   <Text accessibilityLiveRegion="polite" style={[s.value,{color:C.good}]}>{gt('{percent}% shorter action time',{percent:gatheringToolPercent(gatheringToolCombinedReduction(base)*100)})}</Text>
   <Text style={[s.note,{color:C.muted}]}>{gt('With a speed roll')}: {pct(effective(speed[0]))}–{pct(effective(speed[1]))}</Text>
   <Text style={[s.note,{color:C.muted}]}>{gt('Preview only · this tool, before other equipped tiers or buffs.')} {gt('Diminishing returns begin above 30% combined tool reduction.')}</Text>
  </View>
  <Text style={[s.heading,{color:C.text}]}>{gt('Bonus rolls')}</Text>
  <Text style={[s.note,{color:C.muted}]}>{gt('One random bonus per crafted tool.')}</Text>
  <View style={s.row}><Text style={[s.note,{color:C.text}]}>{gt('Gathering Speed')}</Text><Text style={[s.heading,{color:C.info}]}>{rangeLabel(speed)}</Text></View>
  <View style={s.row}><Text style={[s.note,{color:C.text}]}>{gt('Gathering Rarity Chance')}</Text><Text style={[s.heading,{color:C.info}]}>{rangeLabel(rare)}</Text></View>
  {xp?<View style={s.row}><Text style={[s.note,{color:C.text}]}>{gl(tool.skillId)} XP</Text><Text style={[s.heading,{color:C.info}]}>{rangeLabel(xp)}</Text></View>:null}
  <Text style={[s.note,{color:C.muted}]}>{gt('Rarity and quality roll on claim.')}</Text>
 </View>;
}

const s=StyleSheet.create({
 card:{gap:8,padding:10,borderWidth:1,borderRadius:8},
 heading:{fontSize:12,lineHeight:17,fontWeight:'800'},note:{fontSize:11,lineHeight:16,flexShrink:1},
 row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6},
 rarityGrid:{flexDirection:'row',flexWrap:'wrap',gap:5},
 rarity:{flexGrow:1,flexBasis:78,minWidth:0,minHeight:54,paddingVertical:5,paddingHorizontal:5,justifyContent:'center',alignItems:'center',borderWidth:1,borderRadius:7},
 rarityText:{fontSize:11,lineHeight:16,fontWeight:'800',textAlign:'center'},
 sliderRow:{flexDirection:'row',alignItems:'center',gap:5},step:{minWidth:42,minHeight:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:8},stepText:{fontSize:21,fontWeight:'700'},
 sliderHit:{flex:1,minHeight:44,justifyContent:'center',paddingHorizontal:INSET},track:{height:6,borderRadius:5,position:'relative',justifyContent:'center'},
 fill:{height:6,borderRadius:5,position:'absolute',left:0},thumb:{width:18,height:18,borderRadius:10,borderWidth:2,position:'absolute',marginLeft:-9},
 anchor:{flex:1,minHeight:44,borderWidth:1,borderRadius:7,justifyContent:'center',alignItems:'center'},
 result:{padding:10,gap:4,borderRadius:8,borderWidth:1},value:{fontSize:18,lineHeight:24,fontWeight:'800'},
});
