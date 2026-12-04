/** Reusable hidden inspector panel. Input must already be skill-filtered;
 * this component has no player state or gameplay commands. */
import {useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {SectionV2,DisclosureV2,StatStripV2} from './GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {typography} from '../theme/theme';
import {buildGatheringBonusDisplayReview,type GatheringBonusDisplayInput} from '../core/gathering-bonus-display-review';
export function GatheringBonusReviewPanel({input,title='Gathering equipment bonuses'}:{input:GatheringBonusDisplayInput;title?:string}){
 const C=useGameTheme(),[details,setDetails]=useState(false);
 const b=buildGatheringBonusDisplayReview(input);
 const fmt=(n:number)=>'+'+Number(n.toFixed(2))+'%';
 const row=(label:string,value:string,muted=false)=><View style={s.row}><Text style={[s.label,{color:C.muted}]}>{label}</Text><Text style={[s.value,{color:muted?C.muted:C.good}]}>{value}</Text></View>;
 return <SectionV2 title={title} domain="gathering" summary={b.pieces+'/10 pieces'}>
  <StatStripV2 domain="gathering" items={[{label:'Action rate',value:fmt(b.effectiveSpeedPercent)},{label:'Skill XP',value:fmt(b.xpPercent)},{label:'Action time',value:(b.actionTimeReductionPercent>0?'−':'')+Number(b.actionTimeReductionPercent.toFixed(2))+'%'}]}/>
  {row('Rare material chance',fmt(b.rareRelativePercent)+' relative',!b.rareConsumerAvailable)}
  {!b.rareConsumerAvailable&&b.rareRelativePercent>0?<Text style={{...typography.caption,color:C.warning}}>Ordinary rare-material drops for this skill are not implemented yet.</Text>:null}
  <DisclosureV2 title="Calculation details" expanded={details} onToggle={()=>setDetails(v=>!v)}>
   {row('Gear speed rating',fmt(b.gearRawPercent),true)}
   {row('Set speed rating',fmt(b.setSpeedPercent),true)}
   {row('Total raw speed',fmt(b.rawSpeedPercent),true)}
   {row('Action duration reduction',b.actionTimeReductionPercent.toFixed(2)+'%')}
   <Text style={{...typography.caption,color:C.muted}}>Equipment only. Tools, pet, Faith and other buffs are separate. Speed increases action rate; it is not subtracted from duration.</Text>
   <View style={s.thresholds}>{[2,4,6,8,10].map(n=><View key={n} style={[s.threshold,{borderColor:b.unlockedThresholds.includes(n)?C.good:C.line}]}><Text style={{color:b.unlockedThresholds.includes(n)?C.good:C.muted,fontSize:11,fontWeight:'700'}}>{n} pc</Text></View>)}</View>
   <Text style={{...typography.caption,color:C.muted}}>{b.nextThreshold===null?'Full set bonus unlocked':'Next set bonus: '+b.nextThreshold+' pieces'}</Text>
  </DisclosureV2>
 </SectionV2>;
}
const s=StyleSheet.create({panel:{padding:8,borderRadius:8,borderWidth:1,gap:5},row:{flexDirection:'row',alignItems:'center',gap:6},header:{flex:1,fontSize:12,fontWeight:'800'},label:{flex:1,minWidth:0,fontSize:12},value:{fontSize:12,fontWeight:'800',textAlign:'right'},toggle:{minHeight:44,justifyContent:'center'},thresholds:{flexDirection:'row',flexWrap:'wrap',gap:5},threshold:{borderWidth:1,borderRadius:5,paddingHorizontal:7,paddingVertical:4}});
