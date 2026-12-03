import {useState} from 'react';
import {StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
import {GEAR_RARITIES} from '../core/item-rarity';
import {inspectionPresentationV2,inspectionLocationV2,type InspectionV2} from '../core/equipment-crafting-v2-inspection-preview';
import {ItemArtwork} from './ItemArtwork';
import {GameButton} from './GameButton';
export function ExactEquipmentInspectionV2({payload,selectedId}:{payload:InspectionV2;selectedId:string}){
 const C=useGameTheme(),{width,fontScale}=useWindowDimensions(),stack=width<360||fontScale>=1.25;
 const [showSame,setShowSame]=useState(false);
 const model=inspectionPresentationV2(payload,selectedId);
 if(!model)return <Text style={{color:C.warning}}>Exact item data unavailable.</Text>;
 const {selected,other,comparable,groups}=model;
 const summaryColor=model.gains&&model.losses?C.warning:model.gains?C.good:model.losses?C.bad:C.muted;
 const header=(item:typeof selected,title:string)=><View style={[s.item,{borderColor:C.line,backgroundColor:C.panel2}]}><Text style={[typography.caption,{color:C.muted}]}>{title}</Text><View style={s.line}><ItemArtwork itemId={item.itemId} size={36}/><View style={s.flex}><Text style={[typography.bodyStrong,{color:GEAR_RARITIES.find(r=>r.id===item.rarity)?.color??C.text}]}>{item.name}</Text><Text style={[typography.caption,{color:C.text}]}>T{item.tier} · {item.rarity} · Q{item.quality}%</Text></View></View><Text style={[typography.caption,{color:C.muted}]}>{inspectionLocationV2(item.location)} · Lv {item.wearLevel}{item.classRestriction?' · '+item.classRestriction:''}</Text></View>;
 return <View style={[s.panel,{borderColor:C.line,backgroundColor:C.panel}]}>
  <Text accessibilityRole="header" style={[typography.title,{color:C.text}]}>{comparable?'Compare equipment':'Equipment stats'}</Text>
  <View style={[s.headers,stack&&s.vertical]}>{other?header(other,other.location==='equipped'?'Currently equipped':'Comparison item'):null}{header(selected,'Selected item')}</View>
  {!comparable&&payload.selectedId===selectedId&&payload.comparisonTarget?<Text style={[typography.caption,{color:C.muted}]}>{payload.comparisonTarget==='empty_slot'?'No item equipped in this slot':payload.comparisonTarget==='already_equipped'?'Already equipped':payload.comparisonTarget==='legacy_slot'?'Legacy item equipped · direct comparison unavailable':'Comparison unavailable'}</Text>:null}
  {comparable?<View style={[s.summary,{borderColor:C.line}]}><Text style={[typography.bodyStrong,{color:summaryColor}]}>{model.summary}</Text><Text style={[typography.body,{color:C.text}]}><Text style={{color:C.good}}>↑ {model.gains} higher</Text> · <Text style={{color:C.bad}}>↓ {model.losses} lower</Text></Text>{model.setChanged||model.handsChanged?<Text style={[typography.caption,{color:C.warning}]}>Set or weapon configuration changes. Full character effects not calculated.</Text>:null}</View>:null}
  {groups.map(g=>{const visible=g.rows.filter(r=>!comparable||showSame||r.direction!=='same');return <View key={g.title} style={s.section}><Text accessibilityRole="header" style={[typography.bodyStrong,{color:C.text}]}>{g.title}</Text>{visible.length?visible.map((r,i)=><View key={r.label+'-'+i} style={[s.stat,stack&&s.vertical,{borderColor:C.line}]} accessibilityLabel={r.label+', '+(comparable?r.before+' to '+r.after+', '+r.delta:r.after)}><Text style={[typography.body,s.flex,{color:C.text}]}>{r.label}</Text><View style={[s.values,stack&&s.full]}>{comparable?<Text style={[typography.caption,{color:C.muted}]}>{r.before} → </Text>:null}<Text style={[typography.bodyStrong,{color:C.text}]}>{r.after}</Text>{comparable?<Text style={[typography.bodyStrong,s.delta,{color:r.direction==='gain'?C.good:r.direction==='loss'?C.bad:C.muted}]}>{r.direction==='gain'?'↑ ':r.direction==='loss'?'↓ ':''}{r.delta}</Text>:null}</View></View>):<Text style={[typography.caption,{color:C.muted}]}>{g.rows.length?'No differences':'None'}</Text>}</View>})}
  {comparable?<GameButton compact tone="secondary" title={showSame?'Hide unchanged stats':'Show unchanged stats'} onPress={()=>setShowSame(v=>!v)}/>:null}
  <Text style={[typography.caption,{color:C.muted}]}>Item-only comparison · percentage points (pp) differ from relative % · CP and set effects pending. Review only.</Text>
 </View>;
}
const s=StyleSheet.create({panel:{padding:spacing.sm,gap:spacing.sm,borderWidth:1,borderRadius:8},headers:{flexDirection:'row',gap:spacing.xs},vertical:{flexDirection:'column',alignItems:'stretch'},item:{flex:1,minWidth:0,gap:spacing.xs,borderWidth:1,borderRadius:6,padding:spacing.sm},line:{flexDirection:'row',alignItems:'center',gap:spacing.xs},flex:{flex:1,minWidth:0},summary:{gap:spacing.xs,borderBottomWidth:1,paddingBottom:spacing.sm},section:{gap:spacing.xs},stat:{flexDirection:'row',alignItems:'center',gap:spacing.xs,borderBottomWidth:1,paddingVertical:spacing.xs},values:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',justifyContent:'flex-end',gap:2},full:{justifyContent:'flex-start'},delta:{marginLeft:spacing.sm}});
