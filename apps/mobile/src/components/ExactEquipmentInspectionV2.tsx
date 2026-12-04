import {useState} from 'react';
import {StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
import {GEAR_RARITIES} from '../core/item-rarity';
import {inspectionPresentationV2,inspectionLocationV2,type InspectionV2} from '../core/equipment-crafting-v2-inspection-preview';
import {characterImpactPresentationV2,type CharacterImpactV2} from '../core/equipment-crafting-v2-impact-preview';
import {OUTPUT_BONUS_LABELS_V2,OUTPUT_BONUS_DESCRIPTIONS_V2} from '../core/equipment-crafting-v2-output-labels';
import {ItemArtwork} from './ItemArtwork';
import {GameButton} from './GameButton';
import {GemArtwork} from './GemArtwork';
import {simplifiedGemInspectionPresentationV2,type SimplifiedGemInspectionV2} from '../core/simplified-gem-inspection-v2';
export function ExactEquipmentInspectionV2({payload,selectedId,impact,gems}:{payload:InspectionV2;selectedId:string;impact?:CharacterImpactV2;gems?:SimplifiedGemInspectionV2}){
 const C=useGameTheme(),{width,fontScale}=useWindowDimensions(),stack=width<360||fontScale>=1.25;
 const [showSame,setShowSame]=useState(false);
 const [showGemDetails,setShowGemDetails]=useState(false);
 const [tab,setTab]=useState<'item'|'impact'>('item');
 const projected=characterImpactPresentationV2(impact,payload.revision,selectedId);
 const showImpact=tab==='impact'&&projected!==null;
 const model=inspectionPresentationV2(payload,selectedId);
 if(!model)return <Text style={{color:C.warning}}>Exact item data unavailable.</Text>;
 const {selected,other,comparable,groups}=model;
 const sockets=simplifiedGemInspectionPresentationV2(gems,payload.revision,selectedId);
 const visibleLabels=showImpact&&projected?projected.ordered.filter(r=>showSame||r.direction!=='same').map(r=>r.label):groups.flatMap(g=>g.rows.filter(r=>!comparable||showSame||r.direction!=='same').map(r=>r.label));
 const summaryColor=model.gains&&model.losses?C.warning:model.gains?C.good:model.losses?C.bad:C.muted;
 const header=(item:typeof selected,title:string)=><View style={[s.item,{borderColor:C.line,backgroundColor:C.panel2}]}><Text style={[typography.caption,{color:C.muted}]}>{title}</Text><View style={s.line}><ItemArtwork itemId={item.itemId} size={36}/><View style={s.flex}><Text style={[typography.bodyStrong,{color:GEAR_RARITIES.find(r=>r.id===item.rarity)?.color??C.text}]}>{item.name}</Text><Text style={[typography.caption,{color:C.text}]}>T{item.tier} · {item.rarity} · Q{item.quality}%</Text></View></View><Text style={[typography.caption,{color:C.muted}]}>{inspectionLocationV2(item.location)} · Lv {item.wearLevel}{item.classRestriction?' · '+item.classRestriction:''}</Text></View>;
 return <View style={[s.panel,{borderColor:C.line,backgroundColor:C.panel}]}>
  <Text accessibilityRole="header" style={[typography.title,{color:C.text}]}>{comparable?'Compare equipment':'Equipment stats'}</Text>
  <View style={[s.headers,stack&&s.vertical]}>{other?header(other,other.location==='equipped'?'Currently equipped':'Comparison item'):null}{header(selected,'Selected item')}</View>
  {!comparable&&payload.selectedId===selectedId&&payload.comparisonTarget?<Text style={[typography.caption,{color:C.muted}]}>{payload.comparisonTarget==='empty_slot'?'No item equipped in this slot':payload.comparisonTarget==='already_equipped'?'Already equipped':payload.comparisonTarget==='legacy_slot'?'Legacy item equipped · direct comparison unavailable':'Comparison unavailable'}</Text>:null}
  {comparable?<View style={[s.summary,{borderColor:C.line}]}><Text style={[typography.bodyStrong,{color:summaryColor}]}>{model.summary}</Text><Text style={[typography.body,{color:C.text}]}><Text style={{color:C.good}}>↑ {model.gains} higher</Text> · <Text style={{color:C.bad}}>↓ {model.losses} lower</Text></Text>{model.setChanged||model.handsChanged?<Text style={[typography.caption,{color:C.warning}]}>Set or weapon configuration changes. Full character effects not calculated.</Text>:null}</View>:null}
  {projected?<View style={[s.headers,stack&&s.vertical]}><View style={s.flex}><GameButton compact tone={showImpact?'secondary':'primary'} title="Item stats" onPress={()=>setTab('item')}/></View><View style={s.flex}><GameButton compact tone={showImpact?'primary':'secondary'} title="Character impact" onPress={()=>setTab('impact')}/></View></View>:null}
  {!showImpact&&groups.map(g=>{const visible=g.rows.filter(r=>!comparable||showSame||r.direction!=='same');return <View key={g.title} style={s.section}><Text accessibilityRole="header" style={[typography.bodyStrong,{color:C.text}]}>{g.title}</Text>{visible.length?visible.map((r,i)=><View key={r.label+'-'+i} style={[s.stat,stack&&s.vertical,{borderColor:C.line}]} accessibilityLabel={r.label+', '+(comparable?r.before+' to '+r.after+', '+r.delta:r.after)}><Text style={[typography.body,s.flex,{color:C.text}]}>{r.label}</Text><View style={[s.values,stack&&s.full]}>{comparable?<Text style={[typography.caption,{color:C.muted}]}>{r.before} → </Text>:null}<Text style={[typography.bodyStrong,{color:C.text}]}>{r.after}</Text>{comparable?<Text style={[typography.bodyStrong,s.delta,{color:r.direction==='gain'?C.good:r.direction==='loss'?C.bad:C.muted}]}>{r.direction==='gain'?'↑ ':r.direction==='loss'?'↓ ':''}{r.delta}</Text>:null}</View></View>):<Text style={[typography.caption,{color:C.muted}]}>{g.rows.length?'No differences':'None'}</Text>}</View>})}
  {!showImpact&&sockets?<View style={[s.section,{borderTopWidth:1,borderColor:C.line,paddingTop:spacing.sm}]}>
   <Text accessibilityRole="header" style={[typography.bodyStrong,{color:C.text}]}>Gem sockets · QA</Text>
   <View style={[s.item,{borderColor:C.line,backgroundColor:C.panel2}]}>
    <Text style={[typography.caption,{color:C.muted}]}>Stat socket</Text>
    {sockets.stat?<View style={s.line}><GemArtwork itemId={sockets.stat.gemId} size={36} framed={false}/><View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{sockets.stat.title}</Text><Text style={[typography.bodyStrong,{color:C.good}]}>{sockets.stat.bonus}</Text>{showGemDetails?<Text style={[typography.caption,{color:C.muted}]}>{sockets.stat.description}</Text>:null}</View></View>:<Text style={[typography.caption,{color:C.muted}]}>Empty</Text>}
   </View>
   <View style={[s.item,{borderColor:C.line,backgroundColor:C.panel2}]}>
    <Text style={[typography.caption,{color:C.muted}]}>Effect socket</Text>
    {sockets.effect?<><View style={s.line}><GemArtwork itemId={sockets.effect.gemId} size={36} framed={false}/><View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{sockets.effect.title}</Text><Text style={[typography.bodyStrong,{color:C.good}]}>{sockets.effect.bonus}</Text><Text style={[typography.caption,{color:C.text}]}>{sockets.effect.description}</Text><Text style={[typography.caption,{color:C.muted}]}>Resonance · {sockets.effect.copies}/3 matching gems</Text></View></View>
     {showGemDetails?<>{sockets.effect.resonance.map(r=><Text key={r.copies} style={[typography.caption,{color:r.active?C.good:C.muted}]}>{r.active?'Reached':'Locked'} · {r.copies} gems: {r.text}</Text>)}{sockets.effect.limitations.map((v,i)=><Text key={i} style={[typography.caption,{color:C.warning}]}>{v}</Text>)}</>:null}</>:<Text style={[typography.caption,{color:C.muted}]}>Empty</Text>}
   </View>
   {sockets.stat||sockets.effect?<GameButton compact tone="secondary" title={showGemDetails?'Hide gem details':'Gem details'} onPress={()=>setShowGemDetails(v=>!v)}/>:null}
   <Text style={[typography.caption,{color:C.muted}]}>Selected copy only · socket comparison and combat totals not calculated here.</Text>
  </View>:!showImpact&&gems?<Text style={[typography.caption,{color:C.warning}]}>Socket data unavailable for this copy or revision.</Text>:null}
  {!showImpact&&comparable?<GameButton compact tone="secondary" title={showSame?'Hide unchanged stats':'Show unchanged stats'} onPress={()=>setShowSame(v=>!v)}/>:null}
  {showImpact&&projected?<View style={s.section}>
   <Text style={[typography.bodyStrong,{color:C.text}]}>Character impact · QA</Text>
   {projected.status==='set_effects_pending'?<Text style={[typography.caption,{color:C.warning}]}>Full totals unavailable: active set effects are not fully implemented.</Text>:null}
   {projected.status==='permanent_only_projection'?<Text style={[typography.caption,{color:C.warning}]}>Permanent stats only · {projected.conditionalPending.length} conditional set effects excluded. Review gained and lost effects below.</Text>:null}
   {projected.status==='static_set_candidate_projection'?<Text style={[typography.caption,{color:C.warning}]}>Includes provisional static set effects.</Text>:null}
   {projected.focus?<Text style={[typography.caption,{color:C.muted}]}>{projected.focus.specializationName??projected.focus.className} · build-relevant stats first (not an upgrade score)</Text>:null}
   {projected.ordered.filter(r=>showSame||r.direction!=='same').map((r,i)=><View key={r.stat+'-'+i} style={[s.stat,stack&&s.vertical,{borderColor:C.line}]}><Text style={[typography.body,s.flex,{color:r.priority?C.text:C.muted}]}>{r.label}{r.priority?' · Focus':''}</Text><View style={[s.values,stack&&s.full]}><Text style={[typography.caption,{color:C.muted}]}>{r.before} → </Text><Text style={[typography.bodyStrong,{color:C.text}]}>{r.after}</Text><Text style={[typography.bodyStrong,s.delta,{color:r.direction==='gain'?C.good:r.direction==='loss'?C.bad:C.muted}]}>{r.direction==='gain'?'↑ ':r.direction==='loss'?'↓ ':''}{r.delta}</Text></View></View>)}
   {projected.stats.length?<GameButton compact tone="secondary" title={showSame?'Hide unchanged stats':'Show unchanged stats'} onPress={()=>setShowSame(v=>!v)}/>:null}
   <Text style={[typography.bodyStrong,{color:C.text}]}>Set bonus changes</Text>
   {projected.sets.length?projected.sets.map(set=><View key={set.setId} style={[s.item,{borderColor:C.line,backgroundColor:C.panel2}]}><Text style={[typography.bodyStrong,{color:C.text,textTransform:'capitalize'}]}>{set.name}</Text><Text style={[typography.caption,{color:C.muted}]}>{set.before} → {set.after}{set.memberCount?'/'+set.memberCount:''} pieces</Text>{!set.thresholdsVerified?<Text style={[typography.caption,{color:C.warning}]}>Thresholds unverified</Text>:null}{set.milestones.map(m=><View key={m.pieces} style={s.section}><Text style={[typography.bodyStrong,{color:m.change==='gained'?C.good:m.change==='lost'?C.bad:C.muted}]}>{m.change==='gained'?'↑ Gained':m.change==='lost'?'↓ Lost':m.afterReached?'Reached':'Locked'} · {m.pieces}-piece</Text><Text style={[typography.caption,{color:C.text}]}>{m.description}</Text><Text style={[typography.caption,{color:C.muted}]}>{m.conditionalOnly?'Conditional effect · excluded from permanent stats':m.staticCandidate?'Static candidate · not live':'Effect pending · not live'}</Text></View>)}</View>):<Text style={[typography.caption,{color:C.muted}]}>No set membership</Text>}
  </View>:null}
  {Object.entries(OUTPUT_BONUS_LABELS_V2).filter(([,label])=>visibleLabels.includes(label)).map(([key,label])=><View key={key} style={s.section}><Text style={[typography.caption,{color:C.text}]}>{label}</Text><Text style={[typography.caption,{color:C.muted}]}>{OUTPUT_BONUS_DESCRIPTIONS_V2[key as keyof typeof OUTPUT_BONUS_DESCRIPTIONS_V2]}</Text></View>)}
  <Text style={[typography.caption,{color:C.muted}]}>Review only · CP not calculated · percentage points (pp) differ from relative %.</Text>
 </View>;
}
const s=StyleSheet.create({panel:{padding:spacing.sm,gap:spacing.sm,borderWidth:1,borderRadius:8},headers:{flexDirection:'row',gap:spacing.xs},vertical:{flexDirection:'column',alignItems:'stretch'},item:{flex:1,minWidth:0,gap:spacing.xs,borderWidth:1,borderRadius:6,padding:spacing.sm},line:{flexDirection:'row',alignItems:'center',gap:spacing.xs},flex:{flex:1,minWidth:0},summary:{gap:spacing.xs,borderBottomWidth:1,paddingBottom:spacing.sm},section:{gap:spacing.xs},stat:{flexDirection:'row',alignItems:'center',gap:spacing.xs,borderBottomWidth:1,paddingVertical:spacing.xs},values:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',justifyContent:'flex-end',gap:2},full:{justifyContent:'flex-start'},delta:{marginLeft:spacing.sm}});
