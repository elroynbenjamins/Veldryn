/**
 * Skills 2.0 isolated design preview.
 *
 * IMPORTANT: intentionally NOT imported into live navigation. All actions
 * edit a local draft only unless a private authenticated review repository is
 * explicitly injected; the connected host is separate from the local draft.
 * Connect authenticated, versioned server build APIs and translations before
 * exposing any of these controls to players.
 */
import React,{useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {ClassId} from '../core/types';
import {CombinedClassMasteryV2} from '../components/CombinedClassMasteryV2';
import type {CombinedClassMasteryEvidenceV2,CombinedMasteryReadV2} from '../core/combined-class-mastery-preview-v2';
import {skillsV2PreviewFor} from '../content/skills-v2-preview';
import {ChoiceLoadoutV2Preview} from '../components/ChoiceLoadoutV2Preview';
import type {ChoiceLoadoutRepositoryV2} from '../core/choice-loadout-repository-v2';
import {Panel} from '../components/Panel';
import {SectionV2,DisclosureV2,TabsV2,StatStripV2} from '../components/GameUiV2';
import {ClassResourceMeterV2} from '../components/ClassResourceMeterV2';
import {GameButton} from '../components/GameButton';
import {PassiveTreeV2Modal,type PassiveTreeUiV2,type PassiveTreeCommandV2} from '../components/PassiveTreeV2Modal';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {CombatGlyph} from '../components/CombatGlyph';
import {SkillIconV2} from '../components/SkillIconV2';

type Tab='overview'|'skills'|'talents'|'stats'|'builds';
export type SkillsV2Tab=Tab;
type Draft={
 specialization:number;
 equipped:(number|null)[];
 variants:Record<number,number>;
 talentRanks:Record<string,number>;
 signatureIds:string[];
};
type Saved={name:string;draft:Draft}|null;
const TABS:readonly {id:Tab;label:string}[]=[
 {id:'overview',label:'Overview'},{id:'skills',label:'Skills'},
 {id:'talents',label:'Skill tree'},{id:'stats',label:'Stat tree'},{id:'builds',label:'Builds'},
];
const UNLOCK_SKILL=[1,1,10,20,30,40];
const UNLOCK_NODE=[10,20,30];
const TALENT_LEVELS=[10,15,20,25,30,35,40,45,50];
const tpoints=(level:number)=>TALENT_LEVELS.filter(x=>level>=x).length;
const newDraft=(level:number):Draft=>({
 specialization:0,equipped:level>=10?[0,1,2]:[0,1],
 variants:{},talentRanks:{},signatureIds:[],
});
const clone=(draft:Draft):Draft=>({
 specialization:draft.specialization,equipped:[...draft.equipped],
 variants:{...draft.variants},talentRanks:{...draft.talentRanks},signatureIds:[...draft.signatureIds],
});
/** Design guidance only. Server-authoritative class/role eligibility is
 * checked again against the actual item instance when activating a build. */
const GEAR_GUIDANCE_V2:Record<ClassId,{weapon:string;sets:string;stats:string}>={
 IRONWARDEN:{weapon:'Sword',sets:'Oathplate · Citadel · Bloodsteel · Vigilhide',stats:'Defense · HP · Ward'},
 BASTION:{weapon:'Tower shield',sets:'Oathplate · Citadel · Bloodsteel · Vigilhide',stats:'Ability Power · HP · Defense'},
 DREADGUARD:{weapon:'Chained weapon',sets:'Oathplate · Citadel · Bloodsteel · Vigilhide',stats:'Ability Power · HP · Defense'},
 WAYFINDER:{weapon:'Bow',sets:'Quickstep · Horizon · Blackscript · Breakerforge',stats:'Accuracy · Crit Rate · Speed'},
 RAVAGER:{weapon:'Two-handed weapon',sets:'Quickstep · Horizon · Blackscript · Breakerforge',stats:'Attack · Penetration · Speed'},
 HEXWEAVER:{weapon:'Wand + focus',sets:'Quickstep · Horizon · Blackscript · Breakerforge',stats:'Ability Power · Attack · Speed'},
 KNIFE_DANCER:{weapon:'Blades',sets:'Quickstep · Horizon · Blackscript · Breakerforge',stats:'Speed · Crit Rate · Attack'},
 DAWNKEEPER:{weapon:'Mace',sets:'Brightweave · Stormthread · Rootshield · Echohide',stats:'Ability Power · Ward · Speed'},
 STONECALLER:{weapon:'Staff',sets:'Brightweave · Stormthread · Rootshield · Echohide',stats:'Ability Power · Defense · Speed'},
};
const resourceHelp:Record<ClassId,{gain:string;spend:string}>={
 IRONWARDEN:{gain:'Taunts, interrupts and blocked shield damage',spend:'Runic Judgment and defensive finishers'},
 BASTION:{gain:'Granting barriers and absorbing attacks',spend:'Citadel Slam and reinforced protection'},
 DREADGUARD:{gain:'Taunts and taking direct damage',spend:'Harbinger Strike and self-sustain'},
 WAYFINDER:{gain:'Successful direct attacks',spend:'Perfect Quarry and Heartseeker'},
 RAVAGER:{gain:'Attacks and taking damage',spend:'Overpower and heavy finishers'},
 HEXWEAVER:{gain:'Successful curse and damage-over-time ticks',spend:'Hex Detonation and void bursts'},
 KNIFE_DANCER:{gain:'Direct hits and evading attacks',spend:'Final Dance and combo finishers'},
 DAWNKEEPER:{gain:'Effective healing and shield grants',spend:'Solar Hymn and emergency support'},
 STONECALLER:{gain:'Effective healing and shield grants',spend:'Resonance Burst and party protection'},
};
const activeCount=(level:number)=>level>=10?3:2;
const nodeId=(branch:number,index:number)=>String(branch)+':'+String(index);

type ChipProps={
 title:string;active?:boolean;disabled?:boolean;hint?:string;
 onPress:()=>void;C:ThemeColors;
};
function Chip({title,active,disabled=false,hint,onPress,C}:ChipProps){
 return <Pressable accessibilityRole="button"
   accessibilityLabel={title+(hint?', '+hint:'')}
   accessibilityState={{selected:active,disabled}}
   disabled={disabled}
   onPress={onPress}
   style={({pressed})=>[{
     minHeight:44,justifyContent:'center',alignItems:'center',borderRadius:radii.sm,
     paddingHorizontal:12,paddingVertical:8,borderWidth:1,
     borderColor:active?C.selectionLine:C.lineStrong,
     backgroundColor:active?C.selection:C.panel2,opacity:disabled ? .48 : pressed ? .74 : 1,
   }]}>
   <Text style={[typography.bodyStrong,{color:active?C.accent:C.text,textAlign:'center'}]}>{title}</Text>
 </Pressable>;
}

export function SkillsV2PreviewScreen({
 classId,level,characterLabel,characterId,masteryEvidence,masteryReader,onClose,passiveTree,onPassiveMutation,onPassiveRefresh,loadoutRepository,initialTab,
}:{classId:ClassId;level:number;characterLabel?:string;characterId?:string;masteryEvidence?:CombinedClassMasteryEvidenceV2;masteryReader?:CombinedMasteryReadV2;onClose?:()=>void;passiveTree?:PassiveTreeUiV2;onPassiveMutation?:(command:PassiveTreeCommandV2)=>Promise<void>;onPassiveRefresh?:()=>Promise<void>;loadoutRepository?:ChoiceLoadoutRepositoryV2;initialTab?:Tab}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {width,fontScale}=useWindowDimensions();
 const compact=width<375||fontScale>=1.3;
 const data=skillsV2PreviewFor(classId);
 const [tab,setTab]=useState<Tab>(initialTab??'overview');
 const [showPassiveTree,setShowPassiveTree]=useState(false);
 const [talentFocus,setTalentFocus]=useState(()=>nodeId(0,0));
 const [resourceOpen,setResourceOpen]=useState(false);
 useEffect(()=>{setShowPassiveTree(false);},[classId,characterId,passiveTree?.characterId,passiveTree?.version]);
 const scopedTree=passiveTree?.classId===classId&&(!characterId||passiveTree.characterId===characterId)?passiveTree:undefined;
 const [draft,setDraft]=useState<Draft>(()=>newDraft(level));
 const [selectedSlot,setSelectedSlot]=useState(0);
 const [expanded,setExpanded]=useState<number|null>(null);
 const [saved,setSaved]=useState<[Saved,Saved]>([null,null]);
 const [slot,setSlot]=useState<0|1>(0);
 const [notice,setNotice]=useState('');
 useEffect(()=>{
  // Never carry another character's draft, talent ranks or selected build.
  setDraft(newDraft(level));setSaved([null,null]);setSelectedSlot(0);
  setTab('overview');setNotice('');setExpanded(null);setResourceOpen(false);setTalentFocus(nodeId(0,0));
 },[classId,characterId,characterLabel,level]);
 const points=tpoints(level);
 const used=Object.values(draft.talentRanks).reduce((sum,v)=>sum+v,0);
 const available=points-used;
 const specialization=data.specializations[draft.specialization];
 const capacity=activeCount(level);
 const assign=(index:number)=>{
  if(level<UNLOCK_SKILL[index])return;
  setDraft(current=>{
   const next=clone(current),slot=Math.min(selectedSlot,capacity-1);
   const existing=next.equipped.indexOf(index);
   if(existing!==-1)next.equipped[existing]=next.equipped[slot]??null;
   next.equipped[slot]=index;return next;
  });
  setNotice('Updated local preview. Your live character is unchanged.');
 };
 const chooseVariant=(skillIndex:number,variantIndex:number)=>{
  if(level<20&&variantIndex>0)return;
  setDraft(current=>({...current,variants:{...current.variants,[skillIndex]:variantIndex}}));
  setNotice('Variant changed in preview only.');
 };
 const canSubtract=(branch:number,index:number)=>{
  const key=nodeId(branch,index),rank=draft.talentRanks[key]??0;
  if(rank<=0)return false;
  if(index===2)return true;
  const downstream=draft.talentRanks[nodeId(branch,index+1)]??0;
  return downstream===0||(index===0?rank-1>=1:rank-1>=2);
 };
 const changeTalent=(branch:number,index:number,delta:-1|1)=>{
  const key=nodeId(branch,index),value=draft.talentRanks[key]??0;
  if(level<UNLOCK_NODE[index]||value+delta<0||value+delta>3)return;
  if(delta===1){
   if(available<1)return;
   if(index>0&&(draft.talentRanks[nodeId(branch,index-1)]??0)<(index===2?2:1))return;
  }else if(!canSubtract(branch,index))return;
  setDraft(current=>{
   const next=clone(current),n=(next.talentRanks[key]??0)+delta;
   if(n)next.talentRanks[key]=n;else{
      delete next.talentRanks[key];next.signatureIds=next.signatureIds.filter(id=>id!==key);
   }
   return next;
  });
 };
 const toggleSignature=(key:string)=>{
  if(level<30||(draft.talentRanks[key]??0)===0)return;
  setDraft(current=>{
    const next=clone(current);
    if(next.signatureIds.includes(key)){
      next.signatureIds=next.signatureIds.filter(id=>id!==key);
    }else if(next.signatureIds.length<2){
      next.signatureIds=[...next.signatureIds,key];
    }
    return next;
  });
 };
 const savePreview=()=>{
  const name=slot===0?'Farming':'Dungeon';
  setSaved(current=>{
   const next:[Saved,Saved]=[current[0],current[1]];
   next[slot]={name,draft:clone(draft)};return next;
  });
  setNotice('Saved to this preview only — no character data was changed.');
 };
 const applyPreview=()=>{
  const chosen=saved[slot];
  if(!chosen)return;
  setDraft(clone(chosen.draft));
  setNotice('Applied to this preview only — live equipment and skills are unchanged.');
 };
 const skillRow=(index:number,showDetail:boolean)=>{
  const skill=data.skills[index],unlocked=level>=UNLOCK_SKILL[index];
  const equipped=draft.equipped.includes(index);
  const variantIndex=draft.variants[index]??0;
  return <View key={index} style={s.skillCard}>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:expanded===index}}
    accessibilityLabel={skill.name+', '+(equipped?'equipped':'unequipped')+', base cooldown '+skill.cooldownSeconds+' seconds'}
    onPress={()=>setExpanded(expanded===index?null:index)}
    style={s.skillHeading}>
    <View style={s.iconSquare}><SkillIconV2 classId={classId} name={skill.name} variant={skill.variants[variantIndex]} size={38} locked={!unlocked}/></View>
    <View style={s.flex}>
     <Text style={s.skillName}>{skill.name}</Text>
     <View style={s.timingRow}><CombatGlyph kind="cooldown" size={17}/><Text style={s.subtitle}>Base {skill.cooldownSeconds}s cooldown · {unlocked?'Available':'Unlocks Lv '+UNLOCK_SKILL[index]}</Text></View>
    </View>
    <Text style={[s.stateText,{color:equipped?C.good:C.muted}]}>{equipped?'EQUIPPED':unlocked?'VIEW':'LOCKED'}</Text>
   </Pressable>
   {showDetail||expanded===index?<View style={s.detail}>
    <Text style={s.helper}>{skill.description}</Text>
    <Text style={s.fieldLabel}>VARIANT</Text>
    {skill.variants.map((variant,k)=><View key={variant} style={s.variantChoice}>
      <Chip title={variant} hint={level<20&&k>0?'Unlocks at level 20':undefined}
        disabled={level<20&&k>0||!unlocked}
        active={variantIndex===k} onPress={()=>chooseVariant(index,k)} C={C}/>
      <Text style={s.mutedSmall}>{skill.variantEffects[k]}</Text>
    </View>)}
    <Text style={s.helper}>Preview values are design targets. Final effects are validated by the server.</Text>
    <GameButton title={equipped?'Choose a different skill':'Equip to selected slot'}
      disabled={!unlocked||equipped} onPress={()=>assign(index)} tone="secondary"/>
   </View>:null}
  </View>;
 };
 const navSkill=(index:number)=>{setExpanded(index);setTab('skills');};
 const renderOverview=()=><View style={s.section}>
  <SectionV2 title="Specialization" domain="magic">
   {level>=10?<View style={[s.specRow,compact&&s.specStack]}>
    {data.specializations.map((spec,i)=><View key={spec.name} style={s.specCell}>
     <View style={s.specIdentity}><SkillIconV2 classId={classId} name={spec.capstone} capstone size={34} locked={level<50}/><Text style={s.skillName}>{spec.capstone}</Text></View>
     <Chip title={spec.name} hint={'Capstone: '+spec.capstone} active={draft.specialization===i}
       onPress={()=>{setDraft(current=>({...current,specialization:i}));setNotice('Specialization changed in preview only.');}} C={C}/>
     <Text style={s.helper}>{spec.theme}</Text>
     <Text style={s.mutedSmall}>Core skill change (provisional): {spec.earlyStyle}</Text>
     <Text style={s.mutedSmall}>Lv 50 capstone: {spec.capstone}</Text>
    </View>)}
   </View>:<Text style={s.helper}>Choose one of two specializations at level 10.</Text>}
  </SectionV2>
  <SectionV2 title="Active skills" domain="combat" summary={capacity+' slots'}>
   {Array.from({length:capacity},(_,i)=>{
    const index=draft.equipped[i],skill=index===null||index===undefined?null:data.skills[index];
    return <Pressable key={i} accessibilityRole="button" accessibilityState={{selected:selectedSlot===i}}
      accessibilityLabel={'Skill slot '+(i+1)+', '+(skill?.name??'Empty')+', select slot'}
      onPress={()=>{setSelectedSlot(i);if(index!==null&&index!==undefined)navSkill(index);else setTab('skills');}}
      style={[s.slotRow,selectedSlot===i&&s.selectedSlot]}>
      <Text style={s.slotNumber}>{i+1}</Text>
      {skill?<View style={s.slotIcon}><SkillIconV2 classId={classId} name={skill.name} variant={skill.variants[draft.variants[index!]??0]} size={30}/></View>:null}
      <View style={s.flex}><Text style={s.skillName}>{skill?.name??'Empty slot'}</Text>
       {skill?<View style={s.timingRow}><CombatGlyph kind="cooldown" size={15}/><Text style={s.mutedSmall}>{skill.variants[draft.variants[index!]??0]+' · base '+skill.cooldownSeconds+'s'}</Text></View>:<Text style={s.mutedSmall}>Choose a skill</Text>}
      </View><Text style={s.mutedSmall}>Edit</Text>
    </Pressable>;
   })}
  </SectionV2>
  <SectionV2 title="Equipment 2.0 · preview" domain="inventory">
    <Text style={s.skillName}>Weapon identity: {GEAR_GUIDANCE_V2[classId].weapon}</Text>
    <Text style={s.helper}>Role-set families: {GEAR_GUIDANCE_V2[classId].sets}</Text>
    <Text style={s.mutedSmall}>Useful stats: {GEAR_GUIDANCE_V2[classId].stats}</Text>
    <Text style={s.helper}>Suggestions, not mandatory builds. Actual gear eligibility and owned item instances are checked by the server. Existing items are never rerolled by this preview.</Text>
  </SectionV2>
 </View>;
 const renderSkills=()=><View style={s.section}>
  <SectionV2 title="Edit active skills" domain="combat">
   <Text style={s.helper}>Select a slot, then expand a skill to equip it. Skill choices here are local preview changes.</Text>
   <View style={s.row}>
    {Array.from({length:capacity},(_,i)=><View key={i} style={s.slotChip}>
     <Chip title={'Slot '+(i+1)} active={selectedSlot===i} onPress={()=>setSelectedSlot(i)} C={C}/>
    </View>)}
   </View>
  </SectionV2>
  {data.skills.map((_,i)=>skillRow(i,false))}
 </View>;
 const renderTalents=()=><View style={s.section}>
  <Panel style={s.panel}>
   <View style={s.between}><Text style={s.sectionLabel}>TALENT POINTS</Text>
    <Text style={s.pointCount}>{available} available / {points} earned</Text></View>
   <Text style={s.helper}>One point every 5 levels from Lv 10–50, up to 3 ranks per node. Slots for two invested signature passives unlock at Lv 30.</Text>
   <Text style={s.mutedSmall}>{level<30?'Signature passives unlock at Lv 30':'Signature passives: '+draft.signatureIds.length+'/2 equipped'}</Text>
   <GameButton title="Reset preview talents" tone="secondary" disabled={used===0}
     onPress={()=>{setDraft(old=>({...old,talentRanks:{},signatureIds:[]}));setNotice('Preview talents reset. No Gold was spent.');}}/>
  </Panel>
  <Panel style={s.panel}>
   <Text style={s.sectionLabel}>SKILL TREE</Text>
   <View style={s.treeCrown}><Text style={s.treeCrownText}>{specialization?.name??'Class'}</Text></View>
   <View style={s.treeLink}/>
   <View style={s.treeBar}/>
   <View style={s.treeColumns}>
    {data.branches.map((branch,branchIndex)=><View key={branchIndex} style={s.treeColumn}>
     <View style={s.treeLink}/>
     <Text numberOfLines={2} style={s.treeBranch}>{branch.name}</Text>
     {branch.nodes.map((node,index)=>{
      const key=nodeId(branchIndex,index),rank=draft.talentRanks[key]??0;
      const requirement=index>0?(index===2?2:1):0,before=index>0?draft.talentRanks[nodeId(branchIndex,index-1)]??0:0;
      const unlocked=level>=UNLOCK_NODE[index]&&before>=requirement,selected=talentFocus===key;
      return <View key={key} style={s.treeStep}>
       {index>0?<View style={[s.treeLink,before>=requirement&&{backgroundColor:gameplayAccentV2(C,'magic')}]}/>:null}
       <Pressable accessibilityRole="button" accessibilityLabel={node+', rank '+rank+' of 3'+(unlocked?'':', locked')} accessibilityState={{selected}}
         onPress={()=>setTalentFocus(key)}
         style={({pressed})=>[s.treeNode,{borderColor:selected?C.accent:rank>0?gameplayAccentV2(C,'magic'):unlocked?C.good:C.line,backgroundColor:rank>0?C.selection:C.panel2},pressed&&{opacity:.72}]}>
        <Text style={[s.treeRank,{color:rank>0?C.text:unlocked?C.good:C.muted}]}>{rank}/3</Text>
        {draft.signatureIds.includes(key)?<View style={[s.treeSignature,{backgroundColor:C.accent}]}/>:null}
       </Pressable>
       <Text numberOfLines={2} style={s.treeNodeName}>{node}</Text>
      </View>;
     })}
    </View>)}
   </View>
  </Panel>
  {(()=>{
   const [branchIndex,index]=talentFocus.split(':').map(Number),branch=data.branches[branchIndex];
   if(!branch||branch.nodes[index]===undefined)return null;
   const node=branch.nodes[index],key=talentFocus,rank=draft.talentRanks[key]??0;
   const requirement=index>0?(index===2?2:1):0;
   const prereq=index>0?(draft.talentRanks[nodeId(branchIndex,index-1)]??0)>=requirement:true;
   const unlocked=level>=UNLOCK_NODE[index]&&prereq;
   return <Panel style={s.panel}>
    <Text style={s.branchName}>{branch.name}</Text>
    <View style={[s.talentRow,compact&&s.talentStack]}>
     <View style={s.flex}><Text style={s.skillName}>{node}</Text>
      <Text style={s.mutedSmall}>{branch.nodeDescriptions[index]}</Text>
      <Text style={s.mutedSmall}>Rank {rank}/3 · Lv {UNLOCK_NODE[index]}{prereq?'':' · Earlier node required'}</Text></View>
     <Chip title={draft.signatureIds.includes(key)?'Slotted':'Slot'}
       hint={level<30?'Unlocks at Lv 30':rank===0?'Invest first':undefined}
       disabled={level<30||rank===0||(!draft.signatureIds.includes(key)&&draft.signatureIds.length>=2)}
       active={draft.signatureIds.includes(key)} onPress={()=>toggleSignature(key)} C={C}/>
     <Chip title="−" hint={'Refund '+node} disabled={!canSubtract(branchIndex,index)} onPress={()=>changeTalent(branchIndex,index,-1)} C={C}/>
     <Chip title="+" hint={'Add '+node} disabled={!unlocked||rank>=3||available<=0} onPress={()=>changeTalent(branchIndex,index,1)} C={C}/>
    </View>
   </Panel>;
  })()}
  <Panel style={s.panel}><Text style={s.helper}>Signature slots alter your saved build, but do not double passive power. Final descriptions and values will come from the server.</Text></Panel>
 </View>;
 // Stat growth is its own tree with its own points, separate from the skill tree.
 const renderStats=()=><View style={s.section}>
  {scopedTree?<Panel style={s.panel}>
   <View style={s.between}><Text style={s.sectionLabel}>STAT TREE</Text><Text style={s.pointCount}>{scopedTree.pointsAvailable} available / {scopedTree.pointsTotal} earned</Text></View>
   <Text style={s.helper}>Separate from the skill tree. Choose your character stat growth along {scopedTree.paths.length||'its'} paths.</Text>
   {scopedTree.effects.length?scopedTree.effects.slice(0,8).map(effect=><View key={effect.stat} style={s.between}><Text style={s.mutedSmall}>{effect.label}</Text><Text style={s.skillName}>{(effect.value>0?'+':'')+String(Math.round(effect.value*100)/100)+(effect.unit==='flat'?'':'%')}</Text></View>)
     :<Text style={s.mutedSmall}>No stat nodes allocated yet.</Text>}
   <GameButton title="Open stat tree" onPress={()=>setShowPassiveTree(true)}/>
  </Panel>:<Panel style={s.panel}><Text style={s.sectionLabel}>STAT TREE</Text><Text style={s.helper}>Separate from the skill tree. It opens here once this character's stat tree has loaded.</Text></Panel>}
 </View>;
 const renderBuilds=()=><View style={s.section}>
  <Panel style={s.panel}>
   <Text style={s.sectionLabel}>PRESET LOADOUTS</Text>
   <Text style={s.helper}>Two example presets, Farming and Dungeon. These store a preview draft in memory only and do not overwrite existing equipment or companion loadouts.</Text>
   <View style={s.row}>
    {[0,1].map(i=><View key={i} style={s.slotChip}><Chip title={i===0?'Farming':'Dungeon'} active={slot===i} C={C}
      onPress={()=>setSlot(i as 0|1)}/></View>)}
   </View>
   <Text style={s.skillName}>{saved[slot]?'Saved preview':'Empty preset'}</Text>
   <Text style={s.mutedSmall}>Specialization: {saved[slot]?data.specializations[saved[slot]!.draft.specialization].name:specialization.name}</Text>
   <View style={s.row}>
    <View style={s.slotChip}><GameButton title="Save preview" tone="secondary" onPress={savePreview}/></View>
    <View style={s.slotChip}><GameButton title="Apply preview" disabled={!saved[slot]} onPress={applyPreview}/></View>
   </View>
  </Panel>
  <Panel style={s.panel}><Text style={s.sectionLabel}>BEFORE THE REAL RELEASE</Text>
   <Text style={s.helper}>Build changes will be validated by the server, blocked during combat, and linked to character-specific presets. Your current gear/companion presets will not be erased or automatically converted.</Text>
  </Panel>
 </View>;
 if(loadoutRepository?.classId===classId)return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.root}><CombinedClassMasteryV2 classId={classId} characterId={loadoutRepository.characterId} evidence={masteryEvidence} reader={masteryReader}/><ChoiceLoadoutV2Preview repository={loadoutRepository} onClose={onClose??(()=>{})}/></ScrollView>;
 return <><ScrollView showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.root}
  showsVerticalScrollIndicator={false}>
  <View style={s.topRow}>
   <View style={s.flex}><Text accessibilityRole="header" style={s.title}>Combat build</Text>
    <Text style={s.subtitle}>{characterLabel??data.name} · {data.name} ({data.role}) · Lv {level}</Text></View>
   {onClose?<GameButton title="Close" tone="secondary" compact onPress={onClose}/>:null}
  </View>
  <View style={s.previewNote}><Text style={s.previewText}>DEVELOPMENT PREVIEW · No live character changes</Text></View>
  <StatStripV2 domain="combat" items={[{label:'Active skills',value:draft.equipped.filter(x=>x!==null).length+'/'+capacity},{label:'Talent points',value:available+' available'},{label:'Signatures',value:level<30?'Lv 30':draft.signatureIds.length+'/2'}]}/>
  <TabsV2<Tab> options={TABS} active={tab} domain="magic" onChange={id=>{setTab(id);setNotice('');}}/>
  {tab==='overview'?<>
   <CombinedClassMasteryV2 classId={classId} characterId={characterId} evidence={masteryEvidence} reader={masteryReader}/>
  <SectionV2 title="Combat" domain="combat">
    <View style={s.row}>
      <Pressable accessibilityRole="button" accessibilityLabel="Stats, open stat tree" accessibilityState={{disabled:!scopedTree}} disabled={!scopedTree} onPress={()=>setShowPassiveTree(true)} style={({pressed})=>[s.slotChip,s.combatShortcut,{borderColor:gameplayAccentV2(C,'magic'),opacity:!scopedTree?0.55:pressed?0.74:1}]}>
        <Text style={[s.skillName,{color:gameplayAccentV2(C,'magic')}]}>Stats</Text><Text style={s.mutedSmall}>{scopedTree?scopedTree.pointsAvailable+' points available':'Stat tree unavailable'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Abilities, open ability choices" onPress={()=>setTab('skills')} style={({pressed})=>[s.slotChip,s.combatShortcut,{borderColor:gameplayAccentV2(C,'combat'),opacity:pressed?0.74:1}]}>
        <Text style={[s.skillName,{color:gameplayAccentV2(C,'combat')}]}>Abilities</Text><Text style={s.mutedSmall}>Active abilities & variants</Text>
      </Pressable>
    </View>
   </SectionV2>
   <SectionV2 title="Class resource" domain="combat">
    <ClassResourceMeterV2 value={{label:data.resource,current:0,max:data.cap}} preview/>
    <Text style={s.skillName}>Early spender: {data.coreSpender} · up to 1 stack</Text>
    <DisclosureV2 title="How the resource works" expanded={resourceOpen} onToggle={()=>setResourceOpen(v=>!v)}>
     <Text style={s.helper}>Gain stacks: {resourceHelp[classId].gain}</Text>
     <Text style={s.helper}>Advanced spenders: {resourceHelp[classId].spend}</Text>
     <Text style={s.mutedSmall}>Base cooldowns and provisional skill modifiers are shown. Final values come from server combat balance.</Text>
    </DisclosureV2>
   </SectionV2>
  </>:null}
  {tab==='overview'?renderOverview():tab==='skills'?renderSkills():tab==='talents'?renderTalents():tab==='stats'?renderStats():renderBuilds()}
  {!!notice?<View accessibilityLiveRegion="polite" style={s.message}><Text style={s.messageText}>{notice}</Text></View>:null}
 </ScrollView>{scopedTree?<PassiveTreeV2Modal visible={showPassiveTree} tree={scopedTree} onClose={()=>setShowPassiveTree(false)} onMutate={onPassiveMutation} onRefresh={onPassiveRefresh}/>:null}</>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{padding:spacing.md,paddingBottom:40,gap:spacing.md,maxWidth:720,width:'100%',alignSelf:'center'},
 flex:{flex:1,minWidth:0},topRow:{flexDirection:'row',alignItems:'center',gap:8},
 title:{...typography.hero,color:gameplayAccentV2(C,'magic')},subtitle:{...typography.caption,color:C.muted},
 previewNote:{borderWidth:1,borderColor:C.warning,borderRadius:radii.sm,padding:8,backgroundColor:C.warningSurface},
 previewText:{...typography.caption,color:C.text,fontWeight:'700',textAlign:'center'},
 resource:{gap:8},
 tabs:{flexDirection:'row',gap:5,flexWrap:'wrap'},
 compactTabs:{gap:4},tabCell:{flex:1,minWidth:72},
 section:{gap:spacing.md},panel:{gap:spacing.sm},
 sectionLabel:{...typography.bodyStrong,color:gameplayAccentV2(C,'magic')},
 skillName:{...typography.bodyStrong,color:C.text},
 mutedSmall:{...typography.caption,color:C.muted},
 helper:{...typography.body,color:C.muted},
 between:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'},
 specRow:{flexDirection:'row',gap:8},specStack:{flexDirection:'column'},
 specCell:{flex:1,minWidth:100,gap:4},
 slotRow:{minHeight:56,flexDirection:'row',alignItems:'center',gap:8,padding:8,borderRadius:8,
  borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 selectedSlot:{borderColor:C.selectionLine,backgroundColor:C.selection},
 slotNumber:{color:C.accent,...typography.bodyStrong,minWidth:24,textAlign:'center'},
 skillCard:{gap:8,borderBottomWidth:1,borderColor:C.line,paddingBottom:spacing.sm},
 skillHeading:{flexDirection:'row',alignItems:'center',minHeight:56,gap:10},
 iconSquare:{width:40,height:40,alignItems:'center',justifyContent:'center'},
 iconText:{...typography.bodyStrong,color:gameplayAccentV2(C,'magic')},
 slotIcon:{width:32,height:32,alignItems:'center',justifyContent:'center'},
 specIdentity:{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'},
 stateText:{...typography.caption,fontWeight:'800'},
 detail:{gap:6,borderTopWidth:1,borderColor:C.line,paddingTop:8},
 variantChoice:{gap:4,paddingBottom:7,borderBottomWidth:1,borderColor:C.line},
 fieldLabel:{...typography.caption,fontWeight:'700',color:C.accent},
 row:{flexDirection:'row',gap:8,flexWrap:'wrap',alignItems:'center'},timingRow:{flexDirection:'row',gap:5,alignItems:'center',flexWrap:'wrap'},
 slotChip:{flex:1,minWidth:100},combatShortcut:{minHeight:54,borderWidth:1,borderRadius:radii.sm,padding:10,backgroundColor:C.panel2,gap:3},
 pointCount:{...typography.bodyStrong,color:C.good},
 branchName:{...typography.title,color:gameplayAccentV2(C,'magic')},
 treeCrown:{alignSelf:'center',minHeight:44,justifyContent:'center',paddingHorizontal:16,borderRadius:22,borderWidth:2,borderColor:gameplayAccentV2(C,'magic'),backgroundColor:C.selection},
 treeCrownText:{...typography.bodyStrong,color:C.text},treeLink:{alignSelf:'center',width:2,height:14,backgroundColor:C.line},
 treeBar:{height:2,marginHorizontal:'16.6%',backgroundColor:C.line},treeColumns:{flexDirection:'row'},treeColumn:{flex:1,minWidth:0,alignItems:'center'},
 treeBranch:{...typography.caption,fontWeight:'800',textAlign:'center',minHeight:34,paddingHorizontal:2,color:gameplayAccentV2(C,'magic')},treeStep:{alignItems:'center',alignSelf:'stretch'},
 treeNode:{width:56,height:56,borderRadius:28,borderWidth:2,alignItems:'center',justifyContent:'center'},treeRank:{...typography.bodyStrong},
 treeSignature:{position:'absolute',top:2,right:2,width:10,height:10,borderRadius:5},treeNodeName:{...typography.caption,color:C.muted,textAlign:'center',minHeight:34,paddingHorizontal:2,marginTop:2},
 talentRow:{minHeight:56,flexDirection:'row',alignItems:'center',gap:8,
  borderTopWidth:1,borderColor:C.line,paddingVertical:7},talentStack:{flexWrap:'wrap'},
 message:{padding:10,borderWidth:1,borderColor:C.info,borderRadius:radii.md,backgroundColor:C.infoSurface},
 messageText:{...typography.caption,color:C.text},
});}
