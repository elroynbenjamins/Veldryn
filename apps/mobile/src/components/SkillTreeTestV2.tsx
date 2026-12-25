/** Tester-only skill tree screen (loadout and branches).
 *
 * Local preview: the build stays in memory on this device, is never saved or
 * sent to the server and does not change the character. Never mount for
 * regular players.
 */
import {useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {ClassId} from '../core/types';
import {SKILL_UNLOCK_LEVELS_V2,skillsV2PreviewFor} from '../content/skills-v2-preview';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,touchTargetMin,typography,type ThemeColors} from '../theme/theme';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {ProgressLineV2,SectionV2} from './GameUiV2';
import {SkillIconV2} from './SkillIconV2';
import {TestLevelPicker} from './StatTreeTestV2';

const TALENT_LEVELS=[10,15,20,25,30,35,40,45,50] as const;
const VARIANT_LEVEL=20,SPEC_LEVEL=10,CAPSTONE_LEVEL=50,MAX_RANK=3;
type Build={equipped:(number|null)[];variants:number[];ranks:Record<string,number>;spec:number|null};
const fresh=():Build=>({equipped:[0,1,null],variants:[0,0,0,0,0,0],ranks:{},spec:null});
const builds=new Map<ClassId,Build>();
const key=(branch:number,node:number)=>branch+':'+node;
type Focus={kind:'skill';index:number}|{kind:'talent';branch:number;node:number}|null;

export function SkillTreeTestV2({visible,classId,ownLevel,reduceMotion,onClose}:{visible:boolean;classId:ClassId;ownLevel:number;reduceMotion?:boolean;onClose:()=>void}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const combat=gameplayAccentV2(C,'combat'),magic=gameplayAccentV2(C,'magic');
 const {width:screen}=useWindowDimensions();
 const [measured,setMeasured]=useState(0),width=Math.min(measured||screen,560);
 const data=useMemo(()=>skillsV2PreviewFor(classId),[classId]);
 const [level,setLevel]=useState(ownLevel);
 const [build,setBuild]=useState<Build>(()=>builds.get(classId)??fresh());
 const [slot,setSlot]=useState(0);
 const [focus,setFocus]=useState<Focus>(null);
 useEffect(()=>{setLevel(ownLevel);setBuild(builds.get(classId)??fresh());setFocus(null);setSlot(0);},[classId,ownLevel]);
 const slots=level>=10?3:2,points=TALENT_LEVELS.filter(value=>level>=value).length;
 const nextPoint=TALENT_LEVELS.find(value=>value>level);
 // Lowering the preview level drops whatever the new level no longer allows.
 useEffect(()=>{setBuild(current=>{
  const equipped=current.equipped.map((index,at)=>at<slots&&index!==null&&level>=SKILL_UNLOCK_LEVELS_V2[index]?index:null);
  const used=Object.values(current.ranks).reduce((sum,value)=>sum+value,0);
  return {equipped,variants:level>=VARIANT_LEVEL?current.variants:[0,0,0,0,0,0],ranks:used>points?{}:current.ranks,spec:level>=SPEC_LEVEL?current.spec:null};
 });setSlot(value=>Math.min(value,slots-1));},[level,slots,points]);
 useEffect(()=>{builds.set(classId,build);},[classId,build]);
 const used=Object.values(build.ranks).reduce((sum,value)=>sum+value,0),left=points-used;
 const rank=(branch:number,node:number)=>build.ranks[key(branch,node)]??0;
 const branchSpent=(branch:number)=>[0,1,2].reduce((sum,node)=>sum+rank(branch,node),0);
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
 const tile=(width-spacing.md*2-spacing.sm*2)/3;
 const variantOf=(index:number)=>data.skills[index].variants[build.variants[index]];

 return <GameModalSurface visible={visible} presentation="fullscreen" reduceMotion={reduceMotion} onClose={onClose}>
  <GameModalHeader eyebrow="2.0 TEST · SKILL TREE" title={data.name} onClose={onClose}/>
  <ScrollView style={{flex:1}} onLayout={event=>setMeasured(event.nativeEvent.layout.width)} contentContainerStyle={[s.body,{width}]} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
   <View style={s.summary}>
    <View style={s.points}><Text style={[typography.hero,{color:left>0?C.good:C.muted,fontVariant:['tabular-nums']}]}>{left}</Text><Text style={[typography.caption,{color:C.muted}]}>talent {left===1?'point':'points'}</Text></View>
    <View style={{flex:1,gap:spacing.xs}}>
     <Text style={[typography.caption,{color:C.muted}]}>{data.role} · level {level} · {used} of {points} spent</Text>
     <ProgressLineV2 label="Talent points spent" current={used} max={Math.max(1,points)} domain="magic"/>
     <Text style={[typography.caption,{color:C.muted}]}>{nextPoint?'Next point at level '+nextPoint:'All nine points earned'}</Text>
    </View>
   </View>

   <SectionV2 title="Loadout" domain="combat" summary={slots+' of 3 slots open'} style={s.first}>
    <View style={s.row}>{[0,1,2].map(at=>{
     const locked=at>=slots,index=build.equipped[at],skill=index!==null&&index!==undefined?data.skills[index]:undefined,active=!locked&&slot===at;
     return <Pressable key={at} accessibilityRole="button" accessibilityState={{selected:active,disabled:locked}} disabled={locked} testID={'skill-slot-'+at}
      accessibilityLabel={'Slot '+(at+1)+', '+(locked?'unlocks at level 10':skill?skill.name:'empty')} onPress={()=>{setSlot(at);if(index!==null&&index!==undefined)setFocus({kind:'skill',index});}}
      style={({pressed})=>[s.slot,{width:tile},active&&{borderColor:combat,backgroundColor:C.selection},locked&&{opacity:.5},pressed&&{opacity:.72}]}>
      <View style={[s.slotNumber,active&&{backgroundColor:combat}]}><Text style={[typography.caption,{fontWeight:'700',color:active?C.bg:C.muted}]}>{at+1}</Text></View>
      {skill?<SkillIconV2 classId={classId} name={skill.name} variant={variantOf(index!)} size={56}/>:<View style={s.emptyIcon}><Text style={[typography.title,{color:C.muted}]}>{locked?'—':'+'}</Text></View>}
      <Text numberOfLines={2} style={[typography.caption,s.center,{fontWeight:'700',color:skill?C.text:C.muted}]}>{skill?skill.name:locked?'Level 10':'Empty'}</Text>
     </Pressable>;})}</View>
    <Text style={[typography.caption,{color:C.muted}]}>Tap a slot, then pick a skill below to put it there.</Text>
   </SectionV2>

   <SectionV2 title="Skills" domain="combat" summary={data.skills.filter((_,index)=>level>=SKILL_UNLOCK_LEVELS_V2[index]).length+' of 6 unlocked'}>
    <View style={s.grid}>{data.skills.map((skill,index)=>{
     const locked=level<SKILL_UNLOCK_LEVELS_V2[index],equipped=build.equipped.includes(index),active=focus?.kind==='skill'&&focus.index===index;
     return <Pressable key={skill.name} accessibilityRole="button" accessibilityState={{selected:active}} testID={'skill-tile-'+index}
      accessibilityLabel={skill.name+', '+(locked?'unlocks at level '+SKILL_UNLOCK_LEVELS_V2[index]:equipped?'equipped':'available')} onPress={()=>setFocus(active?null:{kind:'skill',index})}
      style={({pressed})=>[s.tile,{width:tile},active&&{borderColor:combat,backgroundColor:C.panel2},pressed&&{opacity:.72}]}>
      <View>
       <SkillIconV2 classId={classId} name={skill.name} variant={variantOf(index)} size={56} locked={locked}/>
       {equipped?<View style={[s.tick,{backgroundColor:C.good}]}><Text style={{fontSize:11,lineHeight:14,fontWeight:'900',color:C.bg}}>✓</Text></View>:null}
      </View>
      <Text numberOfLines={2} style={[typography.caption,s.center,{fontWeight:'700',color:locked?C.muted:C.text}]}>{skill.name}</Text>
      <Text numberOfLines={1} style={[typography.caption,{color:locked?C.warning:equipped?C.good:C.muted}]}>{locked?'Level '+SKILL_UNLOCK_LEVELS_V2[index]:equipped?'Equipped':skill.cooldownSeconds+'s cooldown'}</Text>
     </Pressable>;})}</View>
    {focus?.kind==='skill'&&focusSkill?<View style={[s.detail,{borderColor:combat}]}>
     <View style={s.detailHead}>
      <SkillIconV2 classId={classId} name={focusSkill.name} variant={variantOf(focus.index)} size={44} locked={level<SKILL_UNLOCK_LEVELS_V2[focus.index]}/>
      <View style={{flex:1,minWidth:0}}><Text style={[typography.title,{color:C.text}]}>{focusSkill.name}</Text><Text style={[typography.caption,{color:C.muted}]}>{focusSkill.cooldownSeconds}s cooldown · variant {variantOf(focus.index)}</Text></View>
     </View>
     <Text style={[typography.body,{color:C.text}]}>{focusSkill.description}</Text>
     <Text style={[typography.caption,{fontWeight:'700',color:level>=VARIANT_LEVEL?combat:C.warning}]}>{level>=VARIANT_LEVEL?'VARIANT':'VARIANTS UNLOCK AT LEVEL '+VARIANT_LEVEL}</Text>
     <View accessibilityRole="radiogroup" style={{gap:spacing.sm}}>{focusSkill.variants.map((name,at)=>{
      const chosen=build.variants[focus.index]===at,disabled=level<VARIANT_LEVEL;
      return <Pressable key={name} accessibilityRole="radio" accessibilityState={{selected:chosen,disabled}} disabled={disabled} onPress={()=>setBuild(current=>({...current,variants:current.variants.map((value,i)=>i===focus.index?at:value)}))}
       style={({pressed})=>[s.variant,chosen&&{borderColor:C.selectionLine,backgroundColor:C.selection},disabled&&!chosen&&{opacity:.5},pressed&&{opacity:.72}]}>
       <View style={[s.radio,{borderColor:chosen?C.selectionLine:C.lineStrong}]}>{chosen?<View style={[s.radioDot,{backgroundColor:C.selectionLine}]}/>:null}</View>
       <View style={{flex:1,minWidth:0}}><Text style={[typography.bodyStrong,{color:C.text}]}>{name}</Text>{focusSkill.variantEffects[at]?<Text style={[typography.caption,{color:C.muted}]}>{focusSkill.variantEffects[at]}</Text>:null}</View>
      </Pressable>;})}</View>
     {level<SKILL_UNLOCK_LEVELS_V2[focus.index]?<Text style={[typography.caption,{color:C.warning}]}>Unlocks at level {SKILL_UNLOCK_LEVELS_V2[focus.index]}.</Text>
      :build.equipped.includes(focus.index)?<GameButton compact tone="secondary" title="Unequip" testID="skill-unequip" onPress={()=>unequip(focus.index)}/>
      :<GameButton compact title={'Equip in slot '+(slot+1)} testID="skill-equip" onPress={()=>equip(focus.index)}/>}
    </View>:null}
   </SectionV2>

   <SectionV2 title="Talents" domain="magic" summary={left+' to spend'}>
    <Text style={[typography.caption,{color:C.muted}]}>Up to {MAX_RANK} ranks each. A talent opens once the one above it has a rank.</Text>
    <View style={s.row}>{data.branches.map((branch,b)=><View key={branch.name} style={[s.branch,{width:tile}]}>
     <Text numberOfLines={1} style={[typography.bodyStrong,{color:magic}]}>{branch.name}</Text>
     <Text style={[typography.caption,{color:C.muted,marginBottom:spacing.sm}]}>{branchSpent(b)} {branchSpent(b)===1?'point':'points'}</Text>
     {branch.nodes.map((name,n)=>{
      const value=rank(b,n),open=n===0||rank(b,n-1)>0,active=focus?.kind==='talent'&&focus.branch===b&&focus.node===n,ready=open&&left>0&&value<MAX_RANK;
      return <View key={name} style={{alignItems:'center',width:'100%'}}>
       {n>0?<View style={[s.stem,{backgroundColor:value>0?magic:C.line}]}/>:null}
       <Pressable accessibilityRole="button" accessibilityState={{selected:active}} testID={'talent-'+b+'-'+n} accessibilityLabel={name+', rank '+value+' of '+MAX_RANK+(open?'':', locked')} onPress={()=>setFocus(active?null:{kind:'talent',branch:b,node:n})}
        style={({pressed})=>[s.talent,{borderColor:active?C.text:value>0?magic:ready?C.good:C.line,backgroundColor:value>0?C.specialSurface:C.panel},!open&&{opacity:.5},pressed&&{opacity:.72}]}>
        <Text numberOfLines={2} style={[typography.caption,s.center,{fontWeight:'700',color:C.text}]}>{name}</Text>
        <View style={s.pips}>{[0,1,2].map(pip=><View key={pip} style={[s.pip,{backgroundColor:pip<value?magic:C.lineStrong}]}/>)}</View>
       </Pressable>
      </View>;})}
    </View>)}</View>
    {focus?.kind==='talent'?<View style={[s.detail,{borderColor:magic}]}>
     <View style={s.between}><Text style={[typography.title,{flex:1,color:C.text}]}>{data.branches[focus.branch].nodes[focus.node]}</Text><Text style={[typography.caption,{color:magic,fontWeight:'700'}]}>Rank {rank(focus.branch,focus.node)} / {MAX_RANK}</Text></View>
     <Text style={[typography.body,{color:C.text}]}>{data.branches[focus.branch].nodeDescriptions[focus.node]??''}</Text>
     <View style={s.row}>
      <View style={{flex:1}}><GameButton compact tone="secondary" title="Remove rank" disabled={!canLower(focus.branch,focus.node)} testID="talent-lower" onPress={()=>change(focus.branch,focus.node,-1)}/></View>
      <View style={{flex:1}}><GameButton compact title={rank(focus.branch,focus.node)>=MAX_RANK?'Max rank':focus.node>0&&rank(focus.branch,focus.node-1)===0?'Locked':left<=0?'No points left':'Add rank'} disabled={!canRaise(focus.branch,focus.node)} testID="talent-raise" onPress={()=>change(focus.branch,focus.node,1)}/></View>
     </View>
    </View>:null}
   </SectionV2>

   <SectionV2 title="Specialization" domain="quests" summary={level>=CAPSTONE_LEVEL?'Capstone unlocked':level>=SPEC_LEVEL?'Capstone at level '+CAPSTONE_LEVEL:'Unlocks at level '+SPEC_LEVEL}>
    <View accessibilityRole="radiogroup" style={{gap:spacing.sm}}>{data.specializations.map((spec,at)=>{
     const chosen=build.spec===at,disabled=level<SPEC_LEVEL;
     return <Pressable key={spec.name} accessibilityRole="radio" accessibilityState={{selected:chosen,disabled}} disabled={disabled} testID={'spec-'+at} onPress={()=>setBuild(current=>({...current,spec:current.spec===at?null:at}))}
      style={({pressed})=>[s.spec,chosen&&{borderColor:C.selectionLine,backgroundColor:C.selection},disabled&&{opacity:.5},pressed&&{opacity:.72}]}>
      <SkillIconV2 classId={classId} name={spec.capstone} capstone size={56} locked={level<CAPSTONE_LEVEL}/>
      <View style={{flex:1,minWidth:0,gap:2}}>
       <Text style={[typography.title,{color:C.text}]}>{spec.name}</Text>
       <Text style={[typography.caption,{color:C.muted}]}>{spec.theme}</Text>
       <Text style={[typography.caption,{fontWeight:'700',color:C.accent,marginTop:spacing.xs}]}>CAPSTONE · {spec.capstone}</Text>
       {spec.capstoneDescription?<Text style={[typography.caption,{color:C.muted}]}>{spec.capstoneDescription}</Text>:null}
      </View>
      <View style={[s.radio,{borderColor:chosen?C.selectionLine:C.lineStrong}]}>{chosen?<View style={[s.radioDot,{backgroundColor:C.selectionLine}]}/>:null}</View>
     </Pressable>;})}</View>
   </SectionV2>

   <SectionV2 title="Tester tools" domain="quests">
    <TestLevelPicker ownLevel={ownLevel} level={level} onChange={setLevel}/>
    <GameButton compact tone="secondary" title="Reset build" testID="skill-build-reset" onPress={()=>{setBuild(fresh());setFocus(null);}}/>
   </SectionV2>
  </ScrollView>
 </GameModalSurface>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 body:{alignSelf:'center',padding:spacing.md,gap:spacing.sm,paddingBottom:spacing.xl},
 first:{borderTopWidth:0},
 between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:spacing.sm},
 row:{flexDirection:'row',gap:spacing.sm,alignItems:'flex-start'},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm},
 center:{textAlign:'center'},
 summary:{flexDirection:'row',alignItems:'center',gap:spacing.md,padding:spacing.md,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel},
 points:{alignItems:'center',minWidth:72},
 slot:{minHeight:124,alignItems:'center',justifyContent:'center',gap:6,padding:spacing.sm,borderWidth:1.5,borderColor:C.line,borderRadius:12,backgroundColor:C.panel},
 slotNumber:{position:'absolute',left:4,top:4,zIndex:1,width:18,height:18,alignItems:'center',justifyContent:'center',borderRadius:10,backgroundColor:C.panelRaised},
 emptyIcon:{width:56,height:56,alignItems:'center',justifyContent:'center',borderWidth:1,borderStyle:'dashed',borderColor:C.lineStrong,borderRadius:10},
 tile:{minHeight:124,alignItems:'center',gap:spacing.xs,padding:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel},
 tick:{position:'absolute',right:-6,top:-6,width:20,height:20,alignItems:'center',justifyContent:'center',borderRadius:10,borderWidth:2,borderColor:C.panel},
 detail:{gap:spacing.sm,padding:spacing.md,borderWidth:1,borderLeftWidth:3,borderRadius:10,backgroundColor:C.panel2},
 detailHead:{flexDirection:'row',alignItems:'center',gap:spacing.sm},
 variant:{minHeight:touchTargetMin+8,flexDirection:'row',alignItems:'center',gap:spacing.sm,padding:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel},
 radio:{width:20,height:20,alignItems:'center',justifyContent:'center',borderWidth:2,borderRadius:10},
 radioDot:{width:10,height:10,borderRadius:5},
 branch:{alignItems:'center'},
 stem:{width:2,height:16},
 talent:{width:'100%',minHeight:72,alignItems:'center',justifyContent:'center',gap:6,padding:6,borderWidth:1.5,borderRadius:10},
 pips:{flexDirection:'row',gap:4},
 pip:{width:16,height:4,borderRadius:2},
 spec:{flexDirection:'row',alignItems:'center',gap:spacing.md,padding:spacing.md,borderWidth:1.5,borderColor:C.line,borderRadius:12,backgroundColor:C.panel},
});}
