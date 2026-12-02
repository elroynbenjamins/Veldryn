/** Internal detached preview; no public route, state mutation or gameplay commands. */
import {useMemo,useState,type ReactNode} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import {buildToolManagementPreview,TOOL_PREVIEW_SKILLS,type ToolPreviewSkill,type ToolPreviewTier,type ToolPreviewCopy} from '../core/gathering-tool-management-review';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
type Props={state:GameState;ownedCharacterIds:readonly string[];renderArtwork?:(itemId:string,size:number)=>ReactNode};
const names={mining:'Mining',woodcutting:'Woodcutting',fishing:'Fishing',herbalism:'Herbalism'};
const percent=(n:number)=>(n>0?'+':'')+(Math.round(n*100)/100).toString()+'%';
const metrics=[['actionRatePercent','Action rate'],['actionTimePercent','Action time reduction'],['skillXpPercent','Skill XP'],['rareRelativePercent','Relative rare chance']] as const;
export function GatheringToolManagementPreview({state,ownedCharacterIds,renderArtwork}:Props){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{width,fontScale}=useWindowDimensions();
 const stacked=width<350||fontScale>=1.3;
 const [skill,setSkill]=useState<ToolPreviewSkill>('mining'),[filter,setFilter]=useState<'all'|ToolPreviewTier>('all'),[selected,setSelected]=useState<ToolPreviewTier|null>(null);
 const view=useMemo(()=>{try{return buildToolManagementPreview(state,ownedCharacterIds,skill,true);}catch{return null;}},[state,ownedCharacterIds,skill]);
 const changeSkill=(value:ToolPreviewSkill)=>{setSkill(value);setFilter('all');setSelected(null);};
 const changeTier=(value:'all'|ToolPreviewTier)=>{setFilter(value);setSelected(null);};
 const chip=(label:string,active:boolean,onPress:()=>void,key:string)=><Pressable key={key} accessibilityRole="button" accessibilityState={{selected:active}} onPress={onPress} style={[s.chip,active&&s.selected]}><Text style={s.label}>{label}</Text></Pressable>;
 const item=(title:string,copy:ToolPreviewCopy|null,candidate:boolean)=><View style={[s.slot,stacked&&s.full]}>
  <Text style={s.note}>{title}</Text>
  {copy?<><View style={s.line}>{renderArtwork?<View style={s.art}>{renderArtwork(copy.itemId,36)}</View>:null}<Text style={s.label}>{copy.name}</Text></View>
   <Text style={s.note}>{copy.roll?copy.roll.rarity+' · Q'+copy.roll.quality:'Legacy · no bonus roll'}</Text>
   {copy.roll?<Text style={[s.label,{color:title==='Active'?C.good:C.muted}]}>{percent(copy.roll.bonus.basisPoints/100)} {copy.roll.bonus.stat==='xp'?'Skill XP':copy.roll.bonus.stat==='speed'?'rolled speed reduction':'relative rare chance'}</Text>:null}</>:<Text style={s.note}>{candidate?'Not registered':'Empty'}</Text>}
 </View>;
 const comparison=selected!==null?view?.compare(selected):null;
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.root}>
  <Text accessibilityRole="header" style={s.title}>Gathering tools</Text>
  <Text style={s.note}>Internal preview · no equip or save commands</Text>
  <View style={s.chips}>{TOOL_PREVIEW_SKILLS.map(k=>chip(names[k],skill===k,()=>changeSkill(k),k))}</View>
  {!view?<Text accessibilityLiveRegion="polite" style={s.warning}>Tool custody could not be verified. No comparison available.</Text>:<>
   <View style={s.panel}><Text style={s.label}>{names[skill]} · Lv {view.level}</Text>
    <Text style={s.note}>{view.activeCount} active · {view.reserveCount} reserve</Text>
    {view.current?metrics.map(([key,label])=><View key={key} style={s.metric}><Text style={s.note}>{label}</Text><Text style={s.label}>{percent(view.current![key])}</Text></View>):<Text style={s.warning}>{view.warning}</Text>}
    <Text style={s.note}>{skill==='herbalism'?'Hand gathering remains available. Sickle effects are not registered.':'Tools only, compared with base action duration. Reserve tools do not contribute.'}</Text>
   </View>
   <View style={s.chips}>{chip('All tiers',filter==='all',()=>changeTier('all'),'all')}{([1,2,3,4,5] as const).map(t=>chip('T'+t,filter===t,()=>changeTier(t),'T'+t))}</View>
   {view.rows.filter(r=>filter==='all'||r.tier===filter).map(row=><View key={row.tier} style={s.panel}>
    <View style={s.metric}><Text style={s.label}>T{row.tier} · {row.name}</Text><Text style={s.note}>{row.candidateOnly?'Candidate':row.active?'Equipped':'Not equipped'}</Text></View>
    {row.candidateOnly?<Text style={s.note}>Pending registration and unlock policy</Text>:<Text style={s.note}>Existing unlock: skill {row.professionLevel} · character {row.characterLevel}</Text>}
    <View style={[s.slots,stacked&&s.stack]}>{item('Active',row.active,row.candidateOnly)}{item('Reserve',row.reserve,row.candidateOnly)}</View>
    {row.swapPreviewAvailable?chip(selected===row.tier?'Hide comparison':'Compare reserve',selected===row.tier,()=>setSelected(old=>old===row.tier?null:row.tier),'compare-'+row.tier):null}
    {selected===row.tier&&comparison?<View style={s.comparison}><Text style={s.label}>If reserve became active</Text>{metrics.map(([key,label])=><View key={key} style={s.metric}><Text style={s.note}>{label}</Text><Text style={[s.label,{color:comparison.after[key]>comparison.before[key]?C.good:comparison.after[key]<comparison.before[key]?C.bad:C.text}]}>{percent(comparison.before[key])} → {percent(comparison.after[key])}</Text></View>)}<Text style={s.note}>Comparison only. No swap was made.</Text></View>:null}
   </View>)}
  </>}
 </ScrollView>;
}
function styles(C:ThemeColors){return StyleSheet.create({root:{padding:8,gap:8,paddingBottom:24,backgroundColor:C.panel},title:{fontSize:18,lineHeight:24,fontWeight:'800',color:C.text},label:{fontSize:13,lineHeight:18,fontWeight:'700',color:C.text,flexShrink:1},note:{fontSize:12,lineHeight:17,color:C.muted,flexShrink:1},warning:{fontSize:12,lineHeight:17,color:C.warning},chips:{flexDirection:'row',flexWrap:'wrap',gap:4},chip:{minHeight:44,justifyContent:'center',paddingHorizontal:9,paddingVertical:5,borderWidth:1,borderRadius:7,borderColor:C.line,backgroundColor:C.panel2},selected:{borderColor:C.selectionLine,backgroundColor:C.selection},panel:{padding:8,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2,gap:5},metric:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:5},slots:{flexDirection:'row',gap:5},stack:{flexDirection:'column'},slot:{flex:1,minWidth:0,gap:3,padding:6,borderRadius:6,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},full:{flex:0},line:{flexDirection:'row',alignItems:'center',gap:4},art:{width:36,height:36},comparison:{borderTopWidth:1,borderTopColor:C.line,paddingTop:6,gap:4}});}
