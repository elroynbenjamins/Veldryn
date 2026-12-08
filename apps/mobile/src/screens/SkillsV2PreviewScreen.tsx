/**
 * Combat build screen (Skills 2.0): action bar, skills and variants, skill
 * tree, stat tree and saved builds.
 *
 * All actions edit a local draft only unless a private authenticated review
 * repository is explicitly injected; the connected host is separate from the
 * local draft. Connect authenticated, versioned server build APIs and
 * translations before these choices change a live character.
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
import {SectionV2,DisclosureV2,TabsV2} from '../components/GameUiV2';
import {ClassResourceMeterV2} from '../components/ClassResourceMeterV2';
import {GameButton} from '../components/GameButton';
import {PassiveTreeV2Modal,type PassiveTreeUiV2,type PassiveTreeCommandV2} from '../components/PassiveTreeV2Modal';
import {StatTreeBoardV2} from '../components/StatTreeBoardV2';
import {statTreePointsV2,statTreeSanitizeV2,statTreeV2} from '../core/stat-tree-concept-v2';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {CombatGlyph} from '../components/CombatGlyph';
import {SkillIconV2} from '../components/SkillIconV2';

/** 'overview' is kept for older callers; it opens the Skills tab. */
type Tab='skills'|'talents'|'stats'|'builds';
export type SkillsV2Tab=Tab|'overview';
type Draft={
 specialization:number;
 equipped:(number|null)[];
 variants:Record<number,number>;
 talentRanks:Record<string,number>;
 signatureIds:string[];
};
type Saved={name:string;draft:Draft}|null;
/** Short labels fit four tabs in one row on a phone; Talents is the skill tree, Stats the stat tree. */
const TAB_LABELS:Readonly<Record<Tab,string>>={skills:'Skills',talents:'Talents',stats:'Stats',builds:'Builds'};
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
/** Local stat tree picks per character, kept while the app is open. */
const statPicks=new Map<string,readonly string[]>();
/** Dev and store-capture fixtures only: preload a character's local stat tree picks. */
export function seedStatTreePicksForReview(characterId:string|undefined,classId:ClassId,taken:readonly string[]){statPicks.set((characterId??'local')+':'+classId,taken);}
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
 classId,level,characterLabel,characterId,masteryEvidence,masteryReader,onClose,passiveTree,onPassiveMutation,onPassiveRefresh,loadoutRepository,initialTab:initialTabProp,
}:{classId:ClassId;level:number;characterLabel?:string;characterId?:string;masteryEvidence?:CombinedClassMasteryEvidenceV2;masteryReader?:CombinedMasteryReadV2;onClose?:()=>void;passiveTree?:PassiveTreeUiV2;onPassiveMutation?:(command:PassiveTreeCommandV2)=>Promise<void>;onPassiveRefresh?:()=>Promise<void>;loadoutRepository?:ChoiceLoadoutRepositoryV2;initialTab?:SkillsV2Tab}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {width,fontScale}=useWindowDimensions();
 const compact=width<375||fontScale>=1.3;
 const data=skillsV2PreviewFor(classId);
 const startTab:Tab=!initialTabProp||initialTabProp==='overview'?'skills':initialTabProp;
 const [tab,setTab]=useState<Tab>(startTab);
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
 // Local stat tree picks: one set per character, trimmed to what the level allows.
 const statKey=(characterId??'local')+':'+classId,statTree=statTreeV2(classId);
 const [statTaken,setStatTaken]=useState<readonly string[]>(()=>statTreeSanitizeV2(statTree,statPicks.get(statKey)??[],level));
 useEffect(()=>{
  // Never carry another character's draft, talent ranks or selected build.
  setDraft(newDraft(level));setSaved([null,null]);setSelectedSlot(0);
  setTab(startTab);setNotice('');setExpanded(null);setResourceOpen(false);setTalentFocus(nodeId(0,0));
  setStatTaken(statTreeSanitizeV2(statTreeV2(classId),statPicks.get((characterId??'local')+':'+classId)??[],level));
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[classId,characterId,characterLabel,level]);
 useEffect(()=>{if(initialTabProp)setTab(initialTabProp==='overview'?'skills':initialTabProp);},[initialTabProp]);
 const changeStats=(next:readonly string[])=>{statPicks.set(statKey,next);setStatTaken(next);};
 const points=tpoints(level);
 const used=Object.values(draft.talentRanks).reduce((sum,v)=>sum+v,0);
 const available=points-used;
 const statLeft=scopedTree?scopedTree.pointsAvailable:statTreePointsV2(level)-statTaken.length;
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
  setNotice('Equipped in slot '+(Math.min(selectedSlot,capacity-1)+1)+' (preview).');
 };
 const chooseVariant=(skillIndex:number,variantIndex:number)=>{
  if(level<20&&variantIndex>0)return;
  setDraft(current=>({...current,variants:{...current.variants,[skillIndex]:variantIndex}}));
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
  setNotice('Saved as '+name+'. Builds stay on this device for now.');
 };
 const applyPreview=()=>{
  const chosen=saved[slot];
  if(!chosen)return;
  setDraft(clone(chosen.draft));
  setNotice(chosen.name+' build loaded.');
 };
 const skillTag=(index:number)=>{
  const at=draft.equipped.indexOf(index);
  if(at!==-1)return {label:'SLOT '+(at+1),fg:C.good,bg:C.goodSurface};
  if(level>=UNLOCK_SKILL[index])return {label:'READY',fg:C.text,bg:C.panel2};
  return {label:'LV '+UNLOCK_SKILL[index],fg:C.muted,bg:'transparent'};
 };

 // Skills tab ---------------------------------------------------------------
 const renderActionBar=()=>{
  const cells=Array.from({length:3},(_,i)=>i);
  return <SectionV2 title="Action bar" domain="combat" summary={'Tap a slot, then a skill'}>
   <View style={s.bar}>
    {cells.map(i=>{
     const open=i<capacity,index=open?draft.equipped[i]:null,skill=index===null||index===undefined?null:data.skills[index];
     const variant=skill?skill.variants[draft.variants[index!]??0]:undefined,selected=open&&selectedSlot===i;
     return <Pressable key={i} accessibilityRole="button" accessibilityState={{selected,disabled:!open}} disabled={!open}
      accessibilityLabel={open?'Slot '+(i+1)+', '+(skill?skill.name+', '+variant:'empty')+', select slot':'Slot '+(i+1)+', unlocks at level 10'}
      onPress={()=>{setSelectedSlot(i);if(index!==null&&index!==undefined)setExpanded(index);}}
      style={({pressed})=>[s.barCell,{borderColor:selected?gameplayAccentV2(C,'combat'):C.line,backgroundColor:selected?C.selection:open?C.panel2:'transparent'},pressed&&{opacity:.74}]}>
      {skill?<SkillIconV2 classId={classId} name={skill.name} variant={variant} size={44}/>:<View style={[s.barEmpty,{borderColor:open?C.lineStrong:C.line}]}><Text style={[typography.title,{color:open?C.muted:C.disabled}]}>{open?'+':'—'}</Text></View>}
      <Text numberOfLines={2} style={[s.barName,{color:skill?C.text:C.muted}]}>{skill?skill.name:open?'Empty':'Lv 10'}</Text>
      <Text style={[s.barSlot,{color:selected?gameplayAccentV2(C,'combat'):C.muted}]}>SLOT {i+1}</Text>
     </Pressable>;
    })}
   </View>
   <View style={s.resource}>
    <ClassResourceMeterV2 value={{label:data.resource,current:0,max:data.cap}} preview/>
    <Text style={s.mutedSmall}>Early spender: {data.coreSpender} · up to 1 stack</Text>
    <DisclosureV2 title="How the resource works" expanded={resourceOpen} onToggle={()=>setResourceOpen(v=>!v)}>
     <Text style={s.helper}>Gain stacks: {resourceHelp[classId].gain}</Text>
     <Text style={s.helper}>Advanced spenders: {resourceHelp[classId].spend}</Text>
     <Text style={s.mutedSmall}>Base cooldowns and provisional skill modifiers are shown. Final values come from server combat balance.</Text>
    </DisclosureV2>
   </View>
  </SectionV2>;
 };
 const renderSpecialization=()=><SectionV2 title="Specialization" domain="magic" summary={level>=10?undefined:'Unlocks at Lv 10'}>
  <View style={[s.specRow,compact&&s.specStack]}>
   {data.specializations.map((spec,i)=>{
    const active=draft.specialization===i,locked=level<10;
    return <Pressable key={spec.name} accessibilityRole="radio" accessibilityState={{selected:active,disabled:locked}} disabled={locked}
     accessibilityLabel={spec.name+', '+spec.theme+', capstone '+spec.capstone}
     onPress={()=>setDraft(current=>({...current,specialization:i}))}
     style={({pressed})=>[s.specCard,{borderColor:active&&!locked?gameplayAccentV2(C,'magic'):C.line,backgroundColor:active&&!locked?C.selection:C.panel2,opacity:locked?.6:pressed?.74:1}]}>
     <View style={s.specIdentity}><SkillIconV2 classId={classId} name={spec.capstone} capstone size={36} locked={level<50}/>
      <View style={s.flex}><Text style={[s.skillName,active&&!locked&&{color:gameplayAccentV2(C,'magic')}]}>{spec.name}</Text><Text style={s.mutedSmall}>Lv 50 capstone: {spec.capstone}</Text></View></View>
     <Text style={s.helper}>{spec.theme}</Text>
     <Text style={s.mutedSmall}>Core skill change (provisional): {spec.earlyStyle}</Text>
    </Pressable>;
   })}
  </View>
 </SectionV2>;
 const skillRow=(index:number)=>{
  const skill=data.skills[index],unlocked=level>=UNLOCK_SKILL[index];
  const equipped=draft.equipped.includes(index),open=expanded===index&&unlocked;
  const variantIndex=draft.variants[index]??0,tag=skillTag(index);
  return <View key={index} style={[s.skillCard,{borderColor:open?gameplayAccentV2(C,'combat'):C.line,opacity:unlocked?1:.6}]}>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:open,disabled:!unlocked}} disabled={!unlocked}
    accessibilityLabel={skill.name+', '+(equipped?'equipped':unlocked?'not equipped':'unlocks at level '+UNLOCK_SKILL[index])+', base cooldown '+skill.cooldownSeconds+' seconds'}
    onPress={()=>setExpanded(open?null:index)}
    style={({pressed})=>[s.skillHeading,pressed&&{opacity:.74}]}>
    <SkillIconV2 classId={classId} name={skill.name} variant={skill.variants[variantIndex]} size={48} locked={!unlocked}/>
    <View style={s.flex}>
     <Text style={s.skillName}>{skill.name}</Text>
     <View style={s.timingRow}><CombatGlyph kind="cooldown" size={15}/><Text style={s.mutedSmall}>Base {skill.cooldownSeconds}s cooldown{unlocked?' · '+skill.variants[variantIndex]:''}</Text></View>
    </View>
    <View style={[s.tag,{backgroundColor:tag.bg,borderColor:tag.bg==='transparent'?C.line:tag.bg}]}><Text style={[s.tagText,{color:tag.fg}]}>{tag.label}</Text></View>
   </Pressable>
   {open?<View style={s.detail}>
    <Text style={s.helper}>{skill.description}</Text>
    <Text style={s.fieldLabel}>VARIANT{level<20?' · more unlock at Lv 20':''}</Text>
    {skill.variants.map((variant,k)=>{
     const active=variantIndex===k,locked=level<20&&k>0;
     return <Pressable key={variant} accessibilityRole="radio" accessibilityState={{selected:active,disabled:locked}} disabled={locked}
      accessibilityLabel={variant+', '+skill.variantEffects[k]+(locked?', unlocks at level 20':'')}
      onPress={()=>chooseVariant(index,k)}
      style={({pressed})=>[s.variant,{borderColor:active?gameplayAccentV2(C,'magic'):C.line,backgroundColor:active?C.selection:C.panel,opacity:locked?.5:pressed?.74:1}]}>
      <SkillIconV2 classId={classId} name={skill.name} variant={variant} size={30} locked={locked}/>
      <View style={s.flex}><Text style={[typography.bodyStrong,{color:active?gameplayAccentV2(C,'magic'):C.text}]}>{variant}{locked?' · Lv 20':''}</Text>
       <Text style={s.mutedSmall}>{skill.variantEffects[k]}</Text></View>
     </Pressable>;
    })}
    <GameButton title={equipped?'Equipped in slot '+(draft.equipped.indexOf(index)+1):'Equip to slot '+(Math.min(selectedSlot,capacity-1)+1)}
      disabled={equipped} onPress={()=>assign(index)}/>
    <Text style={s.mutedSmall}>Preview values are design targets. Final effects are validated by the server.</Text>
   </View>:null}
  </View>;
 };
 const renderSkills=()=><View style={s.section}>
  {renderActionBar()}
  {renderSpecialization()}
  <SectionV2 title="Skills" domain="combat" summary={data.skills.filter((_,i)=>level>=UNLOCK_SKILL[i]).length+' of '+data.skills.length+' unlocked'}>
   <View style={s.skillList}>{data.skills.map((_,i)=>skillRow(i))}</View>
  </SectionV2>
  {masteryEvidence||masteryReader?<CombinedClassMasteryV2 classId={classId} characterId={characterId} evidence={masteryEvidence} reader={masteryReader}/>:null}
 </View>;

 // Skill tree tab -----------------------------------------------------------
 const renderTalents=()=><View style={s.section}>
  <Panel style={s.panel}>
   <View style={s.between}><Text style={s.sectionLabel}>TALENT POINTS</Text>
    <Text style={s.pointCount}>{available} available / {points} earned</Text></View>
   <Text style={s.helper}>One point every 5 levels from Lv 10–50, up to 3 ranks per node. From Lv 30 you can slot two invested talents as signatures ({level<30?'Lv 30':draft.signatureIds.length+'/2'}).</Text>
   <GameButton title="Reset talents" tone="secondary" compact disabled={used===0}
     onPress={()=>{setDraft(old=>({...old,talentRanks:{},signatureIds:[]}));setNotice('Talents reset.');}}/>
  </Panel>
  <Panel style={s.panel}>
   <View style={s.treeCrown}><Text style={s.treeCrownText}>{level>=10?specialization?.name??'Class':data.name}</Text></View>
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
        <Text style={[s.treeRank,{color:rank>0?C.text:unlocked?C.good:C.muted}]}>{level<UNLOCK_NODE[index]?'Lv '+UNLOCK_NODE[index]:rank+'/3'}</Text>
        {draft.signatureIds.includes(key)?<View style={[s.treeSignature,{backgroundColor:C.accent}]}/>:null}
       </Pressable>
       <Text numberOfLines={2} style={[s.treeNodeName,selected&&{color:C.text}]}>{node}</Text>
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
   return <Panel style={[s.panel,{borderColor:gameplayAccentV2(C,'magic')}]}>
    <Text style={s.branchName}>{branch.name} · {node}</Text>
    <Text style={s.helper}>{branch.nodeDescriptions[index]}</Text>
    <Text style={s.mutedSmall}>Rank {rank}/3 · Lv {UNLOCK_NODE[index]}{prereq?'':' · Needs '+(index===2?'2 ranks':'1 rank')+' in '+branch.nodes[index-1]}</Text>
    <View style={[s.talentRow,compact&&s.talentStack]}>
     <View style={s.flex}><Chip title={draft.signatureIds.includes(key)?'Signature ✓':'Make signature'}
       hint={level<30?'Unlocks at Lv 30':rank===0?'Invest first':undefined}
       disabled={level<30||rank===0||(!draft.signatureIds.includes(key)&&draft.signatureIds.length>=2)}
       active={draft.signatureIds.includes(key)} onPress={()=>toggleSignature(key)} C={C}/></View>
     <Chip title="−" hint={'Refund '+node} disabled={!canSubtract(branchIndex,index)} onPress={()=>changeTalent(branchIndex,index,-1)} C={C}/>
     <Chip title="+" hint={'Add '+node} disabled={!unlocked||rank>=3||available<=0} onPress={()=>changeTalent(branchIndex,index,1)} C={C}/>
    </View>
   </Panel>;
  })()}
 </View>;

 // Stat tree tab ------------------------------------------------------------
 // Stat growth is its own tree with its own points, separate from the skill tree.
 const renderStats=()=><View style={s.section}>
  {scopedTree?<Panel style={s.panel}>
   <View style={s.between}><Text style={s.sectionLabel}>STAT TREE</Text><Text style={s.pointCount}>{scopedTree.pointsAvailable} available / {scopedTree.pointsTotal} earned</Text></View>
   <Text style={s.helper}>Separate from the skill tree. Choose your character stat growth along {scopedTree.paths.length||'its'} paths.</Text>
   {scopedTree.effects.length?scopedTree.effects.slice(0,8).map(effect=><View key={effect.stat} style={s.between}><Text style={s.mutedSmall}>{effect.label}</Text><Text style={s.skillName}>{(effect.value>0?'+':'')+String(Math.round(effect.value*100)/100)+(effect.unit==='flat'?'':'%')}</Text></View>)
     :<Text style={s.mutedSmall}>No stat nodes allocated yet.</Text>}
   <GameButton title="Open stat tree" onPress={()=>setShowPassiveTree(true)}/>
  </Panel>:<StatTreeBoardV2 classId={classId} level={level} taken={statTaken} onChange={changeStats}/>}
 </View>;

 // Builds tab ---------------------------------------------------------------
 const renderBuilds=()=><View style={s.section}>
  {[0,1].map(i=>{
   const entry=saved[i],active=slot===i,name=i===0?'Farming':'Dungeon',source=entry?.draft;
   return <Pressable key={i} accessibilityRole="radio" accessibilityState={{selected:active}} accessibilityLabel={name+' build, '+(entry?'saved':'empty')}
    onPress={()=>setSlot(i as 0|1)} style={({pressed})=>[s.buildCard,{borderColor:active?gameplayAccentV2(C,'magic'):C.line},pressed&&{opacity:.8}]}>
    <View style={s.between}><Text style={[typography.title,{color:active?gameplayAccentV2(C,'magic'):C.text}]}>{name}</Text>
     <Text style={[s.tagText,{color:entry?C.good:C.muted}]}>{entry?'SAVED':'EMPTY'}</Text></View>
    {source?<>
     <View style={s.buildIcons}>{source.equipped.map((index,k)=>index===null||index===undefined?null:<SkillIconV2 key={k} classId={classId} name={data.skills[index].name} variant={data.skills[index].variants[source.variants[index]??0]} size={36}/>)}</View>
     <Text style={s.mutedSmall}>{data.specializations[source.specialization].name} · {Object.values(source.talentRanks).reduce((a,b)=>a+b,0)} talent points</Text>
    </>:<Text style={s.mutedSmall}>Save your current skills, variants and talents here.</Text>}
    {active?<View style={s.row}>
     <View style={s.slotChip}><GameButton title={entry?'Overwrite':'Save current'} tone="secondary" onPress={savePreview}/></View>
     <View style={s.slotChip}><GameButton title="Load build" disabled={!entry} onPress={applyPreview}/></View>
    </View>:null}
   </Pressable>;
  })}
  <SectionV2 title="Gear for this class" domain="inventory">
    <Text style={s.skillName}>Weapon: {GEAR_GUIDANCE_V2[classId].weapon}</Text>
    <Text style={s.helper}>Role-set families: {GEAR_GUIDANCE_V2[classId].sets}</Text>
    <Text style={s.mutedSmall}>Useful stats: {GEAR_GUIDANCE_V2[classId].stats}</Text>
    <Text style={s.mutedSmall}>Suggestions, not mandatory builds. Actual gear eligibility and owned item instances are checked by the server. Existing items are never rerolled here.</Text>
  </SectionV2>
 </View>;

 if(loadoutRepository?.classId===classId)return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.root}><CombinedClassMasteryV2 classId={classId} characterId={loadoutRepository.characterId} evidence={masteryEvidence} reader={masteryReader}/><ChoiceLoadoutV2Preview repository={loadoutRepository} onClose={onClose??(()=>{})}/></ScrollView>;
 const tabOptions=(['skills','talents','stats','builds'] as const).map(id=>({id,label:TAB_LABELS[id],
  badge:id==='talents'&&available>0?String(available):id==='stats'&&statLeft>0?String(statLeft):undefined}));
 return <><ScrollView showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.root}
  showsVerticalScrollIndicator={false}>
  <View style={s.topRow}>
   <View style={s.flex}><Text accessibilityRole="header" style={s.title}>Combat build</Text>
    <Text style={s.subtitle}>{characterLabel&&characterLabel!==data.name?characterLabel+' · ':''}{data.name} · {data.role} · Lv {level}</Text></View>
   {onClose?<GameButton title="Close" tone="secondary" compact onPress={onClose}/>:null}
  </View>
  <TabsV2<Tab> options={tabOptions} active={tab} domain="magic" maxColumns={4} onChange={id=>{setTab(id);setNotice('');}}/>
  {tab==='skills'?renderSkills():tab==='talents'?renderTalents():tab==='stats'?renderStats():renderBuilds()}
  {!!notice?<View accessibilityLiveRegion="polite" style={s.message}><Text style={s.messageText}>{notice}</Text></View>:null}
  <Text style={s.previewText}>Preview · choices here are not saved to your character yet.</Text>
 </ScrollView>{scopedTree?<PassiveTreeV2Modal visible={showPassiveTree} tree={scopedTree} onClose={()=>setShowPassiveTree(false)} onMutate={onPassiveMutation} onRefresh={onPassiveRefresh}/>:null}</>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{padding:spacing.md,paddingBottom:40,gap:spacing.md,maxWidth:720,width:'100%',alignSelf:'center'},
 flex:{flex:1,minWidth:0},topRow:{flexDirection:'row',alignItems:'center',gap:8},
 title:{...typography.hero,color:gameplayAccentV2(C,'magic')},subtitle:{...typography.caption,color:C.muted},
 previewText:{...typography.caption,color:C.muted,textAlign:'center'},
 resource:{gap:8,paddingTop:spacing.sm,borderTopWidth:1,borderColor:C.line},
 section:{gap:spacing.md},panel:{gap:spacing.sm},
 sectionLabel:{...typography.bodyStrong,color:gameplayAccentV2(C,'magic')},
 skillName:{...typography.bodyStrong,color:C.text},
 mutedSmall:{...typography.caption,color:C.muted},
 helper:{...typography.body,color:C.muted},
 between:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'},
 bar:{flexDirection:'row',gap:spacing.sm},
 barCell:{flex:1,minWidth:0,minHeight:118,alignItems:'center',justifyContent:'center',gap:4,padding:spacing.sm,borderRadius:radii.lg,borderWidth:2},
 barEmpty:{width:44,height:44,borderRadius:10,borderWidth:1.5,borderStyle:'dashed',alignItems:'center',justifyContent:'center'},
 barName:{...typography.caption,fontWeight:'700',textAlign:'center',minHeight:32},
 barSlot:{fontSize:10,lineHeight:12,fontWeight:'800',letterSpacing:.6},
 specRow:{flexDirection:'row',gap:8},specStack:{flexDirection:'column'},
 specCard:{flex:1,minWidth:0,minHeight:44,gap:6,padding:spacing.md,borderRadius:radii.lg,borderWidth:1.5},
 specIdentity:{flexDirection:'row',alignItems:'center',gap:8},
 skillList:{gap:spacing.sm},
 skillCard:{borderWidth:1,borderRadius:radii.lg,backgroundColor:C.panel2,overflow:'hidden'},
 skillHeading:{flexDirection:'row',alignItems:'center',minHeight:64,gap:12,padding:spacing.sm,paddingRight:spacing.md},
 tag:{paddingHorizontal:8,paddingVertical:3,borderRadius:radii.sm,borderWidth:1},
 tagText:{...typography.caption,fontWeight:'800',letterSpacing:.4},
 detail:{gap:8,borderTopWidth:1,borderColor:C.line,padding:spacing.md,paddingTop:spacing.sm},
 variant:{flexDirection:'row',alignItems:'center',gap:10,minHeight:44,padding:spacing.sm,borderRadius:radii.md,borderWidth:1.5},
 fieldLabel:{...typography.caption,fontWeight:'700',color:C.accent,letterSpacing:.6},
 row:{flexDirection:'row',gap:8,flexWrap:'wrap',alignItems:'center'},timingRow:{flexDirection:'row',gap:5,alignItems:'center',flexWrap:'wrap'},
 slotChip:{flex:1,minWidth:100},
 pointCount:{...typography.bodyStrong,color:C.good},
 branchName:{...typography.title,color:gameplayAccentV2(C,'magic')},
 treeCrown:{alignSelf:'center',minHeight:44,justifyContent:'center',paddingHorizontal:16,borderRadius:22,borderWidth:2,borderColor:gameplayAccentV2(C,'magic'),backgroundColor:C.selection},
 treeCrownText:{...typography.bodyStrong,color:C.text},treeLink:{alignSelf:'center',width:2,height:14,backgroundColor:C.line},
 treeBar:{height:2,marginHorizontal:'16.6%',backgroundColor:C.line},treeColumns:{flexDirection:'row'},treeColumn:{flex:1,minWidth:0,alignItems:'center'},
 treeBranch:{...typography.caption,fontWeight:'800',textAlign:'center',minHeight:34,paddingHorizontal:2,color:gameplayAccentV2(C,'magic')},treeStep:{alignItems:'center',alignSelf:'stretch'},
 treeNode:{width:56,height:56,borderRadius:28,borderWidth:2,alignItems:'center',justifyContent:'center'},treeRank:{...typography.bodyStrong},
 treeSignature:{position:'absolute',top:2,right:2,width:10,height:10,borderRadius:5},treeNodeName:{...typography.caption,color:C.muted,textAlign:'center',minHeight:34,paddingHorizontal:2,marginTop:2},
 talentRow:{minHeight:56,flexDirection:'row',alignItems:'center',gap:8,paddingTop:4},talentStack:{flexWrap:'wrap'},
 buildCard:{gap:spacing.sm,padding:spacing.md,borderWidth:1.5,borderRadius:radii.lg,backgroundColor:C.panel},
 buildIcons:{flexDirection:'row',gap:spacing.sm},
 message:{padding:10,borderWidth:1,borderColor:C.info,borderRadius:radii.md,backgroundColor:C.infoSurface},
 messageText:{...typography.caption,color:C.text},
});}
