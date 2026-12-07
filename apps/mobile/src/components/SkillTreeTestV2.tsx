/** Tester-only skill tree screen (loadout and branches).
 *
 * Local preview: the build stays in memory on this device, is never saved or
 * sent to the server and does not change the character. Never mount for
 * regular players.
 */
import {useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {ClassId} from '../core/types';
import {skillsV2PreviewFor} from '../content/skills-v2-preview';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {SkillIconV2} from './SkillIconV2';
import {TestLevelPicker} from './StatTreeTestV2';

const SKILL_LEVELS=[1,1,10,20,30,40] as const;
const TALENT_LEVELS=[10,15,20,25,30,35,40,45,50] as const;
const VARIANT_LEVEL=20,SPEC_LEVEL=10,CAPSTONE_LEVEL=50,MAX_RANK=3;
type Build={equipped:(number|null)[];variants:number[];ranks:Record<string,number>;spec:number|null};
const fresh=():Build=>({equipped:[0,1,null],variants:[0,0,0,0,0,0],ranks:{},spec:null});
const builds=new Map<ClassId,Build>();
const key=(branch:number,node:number)=>branch+':'+node;
type Focus={kind:'skill';index:number}|{kind:'talent';branch:number;node:number}|null;

export function SkillTreeTestV2({visible,classId,ownLevel,reduceMotion,onClose}:{visible:boolean;classId:ClassId;ownLevel:number;reduceMotion?:boolean;onClose:()=>void}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {width:screen}=useWindowDimensions();
 const [measured,setMeasured]=useState(0),width=Math.min(measured||screen,560);
 const data=useMemo(()=>skillsV2PreviewFor(classId),[classId]);
 const [level,setLevel]=useState(ownLevel);
 const [build,setBuild]=useState<Build>(()=>builds.get(classId)??fresh());
 const [slot,setSlot]=useState(0);
 const [focus,setFocus]=useState<Focus>(null);
 useEffect(()=>{setLevel(ownLevel);setBuild(builds.get(classId)??fresh());setFocus(null);setSlot(0);},[classId,ownLevel]);
 const slots=level>=10?3:2,points=TALENT_LEVELS.filter(value=>level>=value).length;
 // Lowering the preview level drops whatever the new level no longer allows.
 useEffect(()=>{setBuild(current=>{
  const equipped=current.equipped.map((index,at)=>at<slots&&index!==null&&level>=SKILL_LEVELS[index]?index:null);
  const used=Object.values(current.ranks).reduce((sum,value)=>sum+value,0);
  return {equipped,variants:level>=VARIANT_LEVEL?current.variants:[0,0,0,0,0,0],ranks:used>points?{}:current.ranks,spec:level>=SPEC_LEVEL?current.spec:null};
 });setSlot(value=>Math.min(value,slots-1));},[level,slots,points]);
 useEffect(()=>{builds.set(classId,build);},[classId,build]);
 const used=Object.values(build.ranks).reduce((sum,value)=>sum+value,0),left=points-used;
 const rank=(branch:number,node:number)=>build.ranks[key(branch,node)]??0;
 const canRaise=(branch:number,node:number)=>left>0&&rank(branch,node)<MAX_RANK&&(node===0||rank(branch,node-1)>0);
 const canLower=(branch:number,node:number)=>rank(branch,node)>1||(rank(branch,node)===1&&(node===2||rank(branch,node+1)===0));
 const change=(branch:number,node:number,by:number)=>setBuild(current=>({...current,ranks:{...current.ranks,[key(branch,node)]:Math.max(0,Math.min(MAX_RANK,(current.ranks[key(branch,node)]??0)+by))}}));
 const equip=(index:number)=>setBuild(current=>{
  const equipped=[...current.equipped],existing=equipped.indexOf(index);
  if(existing!==-1)equipped[existing]=equipped[slot]??null;
  equipped[slot]=index;return {...current,equipped};
 });
 const unequip=(index:number)=>setBuild(current=>({...current,equipped:current.equipped.map(value=>value===index?null:value)}));
 const focusSkill=focus?.kind==='skill'?data.skills[focus.index]:undefined;
 const tile=(width-24-16)/3;

 return <GameModalSurface visible={visible} presentation="fullscreen" reduceMotion={reduceMotion} onClose={onClose}>
  <GameModalHeader eyebrow="2.0 TEST · SKILL TREE" title={data.name+' skills'} onClose={onClose}/>
  <ScrollView style={{flex:1}} onLayout={event=>setMeasured(event.nativeEvent.layout.width)} contentContainerStyle={[s.body,{width}]} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
   <View style={s.between}>
    <View style={[s.pill,left>0&&{borderColor:C.good,backgroundColor:C.goodSurface}]}><Text style={[s.pillText,left>0&&{color:C.good}]}>{left} talent {left===1?'point':'points'}</Text></View>
    <Text style={s.small}>{data.role} · level {level}</Text>
   </View>
   <TestLevelPicker ownLevel={ownLevel} level={level} onChange={setLevel}/>

   <Text style={s.heading}>EQUIPPED</Text>
   <View style={s.row}>{[0,1,2].map(at=>{
    const locked=at>=slots,index=build.equipped[at],skill=index!==null&&index!==undefined?data.skills[index]:undefined,active=!locked&&slot===at;
    return <Pressable key={at} accessibilityRole="button" accessibilityState={{selected:active,disabled:locked}} disabled={locked} testID={'skill-slot-'+at}
     accessibilityLabel={'Slot '+(at+1)+', '+(locked?'unlocks at level 10':skill?skill.name:'empty')} onPress={()=>{setSlot(at);if(index!==null&&index!==undefined)setFocus({kind:'skill',index});}}
     style={({pressed})=>[s.slot,{width:tile},active&&{borderColor:C.accent,backgroundColor:C.accentSurface},locked&&{opacity:.5},pressed&&{opacity:.72}]}>
     {skill?<SkillIconV2 classId={classId} name={skill.name} variant={skill.variants[build.variants[index!]]} size={48}/>:<View style={s.emptyIcon}><Text style={s.small}>{locked?'Lv 10':'+'}</Text></View>}
     <Text numberOfLines={2} style={s.slotName}>{skill?skill.name:locked?'Locked':'Empty slot'}</Text>
    </Pressable>;})}</View>

   <Text style={s.heading}>SKILLS</Text>
   <View style={s.grid}>{data.skills.map((skill,index)=>{
    const locked=level<SKILL_LEVELS[index],equipped=build.equipped.includes(index),active=focus?.kind==='skill'&&focus.index===index;
    return <Pressable key={skill.name} accessibilityRole="button" accessibilityState={{selected:active}} testID={'skill-tile-'+index}
     accessibilityLabel={skill.name+', '+(locked?'unlocks at level '+SKILL_LEVELS[index]:equipped?'equipped':'available')} onPress={()=>setFocus({kind:'skill',index})}
     style={({pressed})=>[s.tile,{width:tile},active&&{borderColor:C.accent},pressed&&{opacity:.72}]}>
     <SkillIconV2 classId={classId} name={skill.name} variant={skill.variants[build.variants[index]]} size={52} locked={locked}/>
     <Text numberOfLines={2} style={[s.slotName,locked&&{color:C.muted}]}>{skill.name}</Text>
     <Text style={[s.small,equipped&&{color:C.good}]}>{locked?'Level '+SKILL_LEVELS[index]:equipped?'Equipped':skill.cooldownSeconds+'s'}</Text>
    </Pressable>;})}</View>
   {focus?.kind==='skill'&&focusSkill?<View style={s.detail}>
    <View style={s.between}><Text style={s.detailTitle}>{focusSkill.name}</Text><Text style={s.small}>{focusSkill.cooldownSeconds}s cooldown</Text></View>
    <Text style={s.detailBody}>{focusSkill.description}</Text>
    <Text style={s.small}>{level>=VARIANT_LEVEL?'Choose a variant':'Variants unlock at level '+VARIANT_LEVEL}</Text>
    <View accessibilityRole="radiogroup" style={{gap:6}}>{focusSkill.variants.map((name,at)=>{
     const chosen=build.variants[focus.index]===at,disabled=level<VARIANT_LEVEL;
     return <Pressable key={name} accessibilityRole="radio" accessibilityState={{selected:chosen,disabled}} disabled={disabled} onPress={()=>setBuild(current=>({...current,variants:current.variants.map((value,i)=>i===focus.index?at:value)}))}
      style={({pressed})=>[s.variant,chosen&&{borderColor:C.accent,backgroundColor:C.accentSurface},disabled&&!chosen&&{opacity:.5},pressed&&{opacity:.72}]}>
      <SkillIconV2 classId={classId} name={focusSkill.name} variant={name} size={32}/>
      <View style={{flex:1,minWidth:0}}><Text style={[s.slotName,{textAlign:'left'},chosen&&{color:C.accent}]}>{name}</Text>{focusSkill.variantEffects[at]?<Text style={s.small}>{focusSkill.variantEffects[at]}</Text>:null}</View>
     </Pressable>;})}</View>
    {level<SKILL_LEVELS[focus.index]?<Text style={s.small}>Unlocks at level {SKILL_LEVELS[focus.index]}.</Text>
     :build.equipped.includes(focus.index)?<GameButton compact tone="secondary" title="Unequip" testID="skill-unequip" onPress={()=>unequip(focus.index)}/>
     :<GameButton compact title={'Equip in slot '+(slot+1)} testID="skill-equip" onPress={()=>equip(focus.index)}/>}
   </View>:null}

   <Text style={s.heading}>TALENTS</Text>
   <Text style={s.small}>One point at levels 10, 15, 20 … 50. Up to {MAX_RANK} ranks each; a talent needs one rank in the one above it.</Text>
   <View style={s.row}>{data.branches.map((branch,b)=><View key={branch.name} style={[s.branch,{width:tile}]}>
    <Text numberOfLines={1} style={s.branchName}>{branch.name}</Text>
    {branch.nodes.map((name,n)=>{
     const value=rank(b,n),open=n===0||rank(b,n-1)>0,active=focus?.kind==='talent'&&focus.branch===b&&focus.node===n;
     return <View key={name} style={{alignItems:'center',width:'100%'}}>
      {n>0?<View style={[s.stem,{backgroundColor:value>0?C.special:C.lineStrong}]}/>:null}
      <Pressable accessibilityRole="button" accessibilityState={{selected:active}} testID={'talent-'+b+'-'+n} accessibilityLabel={name+', rank '+value+' of '+MAX_RANK+(open?'':', locked')} onPress={()=>setFocus({kind:'talent',branch:b,node:n})}
       style={({pressed})=>[s.talent,{borderColor:active?C.text:value>0?C.special:open&&left>0?C.good:C.lineStrong,backgroundColor:value>0?C.specialSurface:C.panel},!open&&{opacity:.55},pressed&&{opacity:.72}]}>
       <Text numberOfLines={2} style={s.talentName}>{name}</Text>
       <View style={s.pips}>{[0,1,2].map(pip=><View key={pip} style={[s.pip,{backgroundColor:pip<value?C.special:C.lineStrong}]}/>)}</View>
      </Pressable>
     </View>;})}
   </View>)}</View>
   {focus?.kind==='talent'?<View style={s.detail}>
    <View style={s.between}><Text style={s.detailTitle}>{data.branches[focus.branch].nodes[focus.node]}</Text><Text style={s.small}>{data.branches[focus.branch].name} · rank {rank(focus.branch,focus.node)} / {MAX_RANK}</Text></View>
    <Text style={s.detailBody}>{data.branches[focus.branch].nodeDescriptions[focus.node]??''}</Text>
    <View style={s.row}>
     <View style={{flex:1}}><GameButton compact tone="secondary" title="Remove rank" disabled={!canLower(focus.branch,focus.node)} testID="talent-lower" onPress={()=>change(focus.branch,focus.node,-1)}/></View>
     <View style={{flex:1}}><GameButton compact title={left<=0?'No points left':rank(focus.branch,focus.node)>=MAX_RANK?'Max rank':focus.node>0&&rank(focus.branch,focus.node-1)===0?'Locked':'Add rank'} disabled={!canRaise(focus.branch,focus.node)} testID="talent-raise" onPress={()=>change(focus.branch,focus.node,1)}/></View>
    </View>
   </View>:null}

   <Text style={s.heading}>SPECIALIZATION</Text>
   <Text style={s.small}>{level>=CAPSTONE_LEVEL?'Pick one. Its capstone is unlocked.':level>=SPEC_LEVEL?'Pick one. Its capstone unlocks at level '+CAPSTONE_LEVEL+'.':'Unlocks at level '+SPEC_LEVEL+'.'}</Text>
   {data.specializations.map((spec,at)=>{
    const chosen=build.spec===at,disabled=level<SPEC_LEVEL;
    return <Pressable key={spec.name} accessibilityRole="radio" accessibilityState={{selected:chosen,disabled}} disabled={disabled} testID={'spec-'+at} onPress={()=>setBuild(current=>({...current,spec:current.spec===at?null:at}))}
     style={({pressed})=>[s.spec,chosen&&{borderColor:C.accent,backgroundColor:C.accentSurface},disabled&&{opacity:.5},pressed&&{opacity:.72}]}>
     <SkillIconV2 classId={classId} name={spec.capstone} capstone size={52} locked={level<CAPSTONE_LEVEL}/>
     <View style={{flex:1,minWidth:0,gap:2}}>
      <View style={s.between}><Text style={[s.detailTitle,chosen&&{color:C.accent}]}>{spec.name}</Text>{chosen?<Text style={[s.small,{color:C.accent}]}>Chosen</Text>:null}</View>
      <Text style={s.small}>{spec.theme}</Text>
      <Text style={s.slotNameLeft}>{level>=CAPSTONE_LEVEL?'Capstone':'Level '+CAPSTONE_LEVEL+' capstone'} · {spec.capstone}</Text>
      {spec.capstoneDescription?<Text style={s.small}>{spec.capstoneDescription}</Text>:null}
     </View>
    </Pressable>;})}
   <GameButton compact tone="secondary" title="Reset build" testID="skill-build-reset" onPress={()=>{setBuild(fresh());setFocus(null);}}/>
  </ScrollView>
 </GameModalSurface>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 body:{alignSelf:'center',padding:12,gap:8,paddingBottom:28},
 between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 row:{flexDirection:'row',gap:8,alignItems:'flex-start'},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:8},
 pill:{paddingHorizontal:10,paddingVertical:5,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel},
 pillText:{fontSize:13,lineHeight:18,fontWeight:'800',color:C.muted},
 small:{fontSize:11,lineHeight:16,color:C.muted},
 heading:{marginTop:8,fontSize:11,lineHeight:15,fontWeight:'900',letterSpacing:.8,color:C.accent},
 slot:{minHeight:104,alignItems:'center',justifyContent:'center',gap:6,padding:8,borderWidth:1,borderColor:C.lineStrong,borderRadius:12,backgroundColor:C.panel},
 emptyIcon:{width:48,height:48,alignItems:'center',justifyContent:'center',borderWidth:1,borderStyle:'dashed',borderColor:C.lineStrong,borderRadius:10},
 slotName:{fontSize:12,lineHeight:16,fontWeight:'800',color:C.text,textAlign:'center'},
 slotNameLeft:{fontSize:12,lineHeight:16,fontWeight:'800',color:C.text},
 tile:{minHeight:112,alignItems:'center',gap:4,padding:8,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel},
 detail:{gap:8,padding:10,borderWidth:1,borderColor:C.lineStrong,borderRadius:12,backgroundColor:C.panel2},
 detailTitle:{flex:1,fontSize:14,lineHeight:19,fontWeight:'800',color:C.text},
 detailBody:{fontSize:12,lineHeight:18,color:C.text},
 variant:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,padding:8,borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel},
 branch:{alignItems:'center',gap:0},
 branchName:{marginBottom:6,fontSize:12,lineHeight:16,fontWeight:'900',color:C.special},
 stem:{width:2,height:14},
 talent:{width:'100%',minHeight:64,alignItems:'center',justifyContent:'center',gap:6,padding:6,borderWidth:1.5,borderRadius:10},
 talentName:{fontSize:11,lineHeight:15,fontWeight:'800',color:C.text,textAlign:'center'},
 pips:{flexDirection:'row',gap:4},
 pip:{width:14,height:4,borderRadius:2},
 spec:{flexDirection:'row',alignItems:'center',gap:10,padding:10,borderWidth:1,borderColor:C.lineStrong,borderRadius:12,backgroundColor:C.panel},
});}
