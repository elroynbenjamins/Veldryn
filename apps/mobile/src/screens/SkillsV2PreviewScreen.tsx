/**
 * Combat build screen (Skills 2.0): action bar, skills and variants, and the
 * talent tree. Stat growth is its own screen (StatTreeScreen).
 *
 * The tabs at the top select which server build slot is being edited. Every
 * deliberate edit saves only to that build. Hydration and tab switches never
 * issue mutations. A live character without a repository is read-only.
 */
import {contentText} from '../i18n/content-text';
import {gameErrorText} from '../i18n/game-error-text';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {ClassId,GameState} from '../core/types';
import {LoadoutTabStrip} from '../components/LoadoutTabStrip';
import {CombinedClassMasteryV2} from '../components/CombinedClassMasteryV2';
import type {CombinedClassMasteryEvidenceV2,CombinedMasteryReadV2} from '../core/combined-class-mastery-preview-v2';
import {skillsV2PreviewFor} from '../content/skills-v2-preview';
import type {ChoiceLoadoutRepositoryV2,LoadoutActionV2,LoadoutSlotV2,LoadoutViewV2} from '../core/choice-loadout-repository-v2';
import {skillDraftIssuesV2} from '../core/choice-loadout-skill-draft-v2';
import {CHOICE_LOADOUT_SLOT_COUNT} from '../core/choice-loadout-repository-v2';
import {skillsDraftFromServerV2,skillsDraftToServerV2,skillsSelectionSignatureV2,type SkillsDraftV2} from '../core/skills-v2-server-bridge';
import {Panel} from '../components/Panel';
import {SectionV2,DisclosureV2,TabsV2} from '../components/GameUiV2';
import {ClassResourceMeterV2} from '../components/ClassResourceMeterV2';
import {GameButton} from '../components/GameButton';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {SkillIconV2} from '../components/SkillIconV2';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textC} from '../i18n/screen-copy-c';

/** 'overview' is kept for older callers; it opens the Skills tab. */
type Tab='skills'|'talents';
export type SkillsV2Tab=Tab|'overview';
type Draft=SkillsDraftV2;
/** Stats and saved builds are their own screens; this screen is Skills and Talents. */
const TAB_LABELS:Readonly<Record<Tab,string>>={skills:'Skills',talents:'Talents'};
const UNLOCK_SKILL=[1,1,10,20,30,40];
const UNLOCK_NODE=[10,20,30];
const TALENT_LEVELS=[10,15,20,25,30,35,40,45,50];
const tpoints=(level:number)=>TALENT_LEVELS.filter(x=>level>=x).length;
const newDraft=(level:number):Draft=>({
 specialization:0,capstoneEquipped:false,equipped:level>=10?[0,1,2]:[0,1],
 variants:{},talentRanks:{},signatureIds:[],
});
const clone=(draft:Draft):Draft=>({
 specialization:draft.specialization,capstoneEquipped:draft.capstoneEquipped,equipped:[...draft.equipped],
 variants:{...draft.variants},talentRanks:{...draft.talentRanks},signatureIds:[...draft.signatureIds],
});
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
 classId,level:previewLevel,characterLabel,characterId,masteryEvidence,masteryReader,onClose,loadoutRepository,initialTab:initialTabProp,initialSlot,state,
}:{classId:ClassId;level:number;characterLabel?:string;characterId?:string;masteryEvidence?:CombinedClassMasteryEvidenceV2;masteryReader?:CombinedMasteryReadV2;onClose?:()=>void;loadoutRepository?:ChoiceLoadoutRepositoryV2;initialTab?:SkillsV2Tab;initialSlot?:LoadoutSlotV2;state?:GameState}){
 const language=useGameLanguage(),tx=(source:string,params?:Record<string,string|number>)=>textC(language,source,params);
 /** Names and descriptions of the skill catalogue. Icons and saved choices keep the English name. */
 const say=(source:string|undefined)=>source===undefined?'':contentText(language,source);
 const [loadoutIndex,setLoadoutIndex]=useState<number>(initialSlot??0);
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {width,fontScale}=useWindowDimensions();
 const compact=width<375||fontScale>=1.3;
 const data=useMemo(()=>skillsV2PreviewFor(classId),[classId]);
 const startTab:Tab=!initialTabProp||initialTabProp==='overview'?'skills':initialTabProp;
 const [tab,setTab]=useState<Tab>(startTab);
 const [talentFocus,setTalentFocus]=useState(()=>nodeId(0,0));
 const [resourceOpen,setResourceOpen]=useState(false);
 const [previewDraft,setDraft]=useState<Draft>(()=>newDraft(previewLevel));
 const requiresServer=!!characterId||!!loadoutRepository;
 const [serverRead,setServerRead]=useState<{owner:ChoiceLoadoutRepositoryV2;view:LoadoutViewV2}|null>(null);
 const repoView=serverRead&&serverRead.owner===loadoutRepository&&serverRead.view.classId===classId&&(!characterId||serverRead.view.characterId===characterId)?serverRead.view:null;
 const level=repoView?.level??previewLevel;
 const [selectedSlot,setSelectedSlot]=useState(0);
 const [expanded,setExpanded]=useState<number|null>(null);
 const [notice,setNotice]=useState('');
 useEffect(()=>{
  // Never carry another character's draft or talent ranks.
  if(!requiresServer)setDraft(newDraft(level));setSelectedSlot(0);
  setTab(startTab);setNotice('');setExpanded(null);setResourceOpen(false);setTalentFocus(nodeId(0,0));
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[classId,characterId,characterLabel,level]);
 useEffect(()=>{if(initialTabProp)setTab(initialTabProp==='overview'?'skills':initialTabProp);},[initialTabProp]);
 // The editor is read from the exact authenticated repository and slot. The
 // only write entry point below is invoked by a deliberate player action.
 const [repoError,setRepoError]=useState('');
 const [repoBusy,setRepoBusy]=useState(false);
 const pendingRef=useRef(false),epochRef=useRef(0),landedRef=useRef(false);
 const [staged,setStaged]=useState<{owner:ChoiceLoadoutRepositoryV2;slot:LoadoutSlotV2;revision:number;draft:Draft}|null>(null);
 const repoSlot:LoadoutSlotV2=(loadoutIndex===1?1:0) as LoadoutSlotV2;
 const skillOptions=repoView?.skillOptions;
 const repoSkills=repoView?.slots.find(x=>x.slot===repoSlot)?.skills??null;
 const repoTabSlots=repoView?repoView.slots.map(x=>({
  name:x.name??tx('Loadout {number}',{number:x.slot+1}),
  meta:!x.allowed?tx('Locked'):repoView.activeSlot===x.slot?tx('● Active'):x.skillCount?tx('{count} skills',{count:x.skillCount}):tx('Empty'),
  locked:!x.allowed||repoBusy,
 })):Array.from({length:CHOICE_LOADOUT_SLOT_COUNT},(_,i)=>({name:tx('Loadout {number}',{number:i+1}),locked:requiresServer}));
 const repoRefresh=useCallback(async()=>{
  if(!loadoutRepository||pendingRef.current)return;
  const gen=epochRef.current;pendingRef.current=true;setRepoBusy(true);setRepoError('');setNotice('');
  try{
   const v=await loadoutRepository.refresh();
   if(epochRef.current!==gen)return;
   setServerRead({owner:loadoutRepository,view:v});setStaged(null);
   if(!landedRef.current){landedRef.current=true;setLoadoutIndex(initialSlot??v.activeSlot??0);}
  }catch(e){if(epochRef.current===gen)setRepoError(gameErrorText(language,e,'Could not load your builds.'));}
  finally{if(epochRef.current===gen){pendingRef.current=false;setRepoBusy(false);}}
 },[loadoutRepository,initialSlot]);
 useEffect(()=>{
  epochRef.current++;pendingRef.current=false;landedRef.current=false;
  setServerRead(null);setStaged(null);setRepoError('');setRepoBusy(false);
  setLoadoutIndex(initialSlot??0);
  if(loadoutRepository)void repoRefresh();
  return()=>{epochRef.current++;};
 },[loadoutRepository,characterId,repoRefresh,initialSlot]);
 const confirmedDraft=useMemo(()=>repoSkills&&skillOptions?skillsDraftFromServerV2(repoSkills,data,skillOptions):null,[repoSkills,skillOptions,data]);
 const draft=requiresServer?(staged&&staged.owner===loadoutRepository&&staged.slot===repoSlot&&staged.revision===repoView?.revision?staged.draft:confirmedDraft??newDraft(level)):previewDraft;
 const deferredSkillEdit=repoView?.busy===true&&repoView.busyReason==='combat'&&repoView.deferredSkillEdit===true;
 const editBlocked=requiresServer&&(!loadoutRepository||!repoView||!repoSkills||!confirmedDraft||!skillOptions||(repoView.busy&&!deferredSkillEdit)||repoBusy||!!repoError);
 const repoExecute=async(request:Extract<LoadoutActionV2,{action:'skills'}>,nextDraft:Draft)=>{
  if(!loadoutRepository||pendingRef.current)return;
  const gen=epochRef.current;pendingRef.current=true;setRepoBusy(true);setRepoError('');setNotice('');
  try{
   const v=await loadoutRepository.execute(request);
   if(epochRef.current!==gen)return;
   setServerRead({owner:loadoutRepository,view:v});
   const confirmed=v.slots.find(x=>x.slot===request.slot)?.skills;
   if(!confirmed||skillsSelectionSignatureV2(confirmed)!==skillsSelectionSignatureV2(request.selected)){
    setStaged(null);setRepoError('The server returned a different build. Review the saved choices before editing again.');return;
   }
   // Retain only the local variant preferences for unequipped skills in this
   // slot, and only while this exact confirmed revision is displayed.
   setStaged({owner:loadoutRepository,slot:request.slot,revision:v.revision,draft:nextDraft});
   setNotice(v.activeSlot!==null&&v.activeSlot!==request.slot?'Skills and talents saved to this loadout. Select it as active to use it in combat.':v.busy?'Skills and talents saved for your next hunt. Current combat is unchanged.':'Skills and talents saved.');
   if(!v.busy&&v.activeSlot===null&&v.slots.find(x=>x.slot===request.slot)?.activationAllowed){
    const a=await loadoutRepository.execute({action:'activate',slot:request.slot,expectedRevision:v.revision});
    if(epochRef.current===gen){setServerRead({owner:loadoutRepository,view:a});setStaged(null);}
   }
  }catch(e){
   if(epochRef.current!==gen)return;
   // Read/recover under the existing lock, not via a helper that refuses to
   // run while pendingRef is true. Do not retry a rejected mutation.
   const message=gameErrorText(language,e,'Skills were not saved.');
   setStaged(null);setNotice('');
   try{const v=await loadoutRepository.refresh();if(epochRef.current===gen)setServerRead({owner:loadoutRepository,view:v});}catch{/* manual refresh remains available */}
   if(epochRef.current===gen)setRepoError(message);
  }finally{if(epochRef.current===gen){pendingRef.current=false;setRepoBusy(false);}}
 };
 const editDraft=(transform:(current:Draft)=>Draft)=>{
  if(!requiresServer){setDraft(transform);return;}
  if(editBlocked||pendingRef.current||!loadoutRepository||!repoView||!repoSkills||!skillOptions)return;
  const next=transform(draft),selected=skillsDraftToServerV2(next,data,skillOptions);
  if(!selected){setNotice('This selection is not available on the server.');return;}
  const issues=skillDraftIssuesV2(selected,skillOptions);
  if(issues.length){setNotice(issues.map(issue=>{const count=/^Choose (\d+) active skills\.$/.exec(issue)?.[1];return count?tx('Choose {count} active skills.',{count}):tx(issue);}).join(' '));return;}
  if(skillsSelectionSignatureV2(selected)===skillsSelectionSignatureV2(repoSkills)){
   setStaged({owner:loadoutRepository,slot:repoSlot,revision:repoView.revision,draft:next});
   setNotice(JSON.stringify(next.variants)!==JSON.stringify(draft.variants)?'Variant staged. Equip this skill to save its variant.':'');return;
  }
  void repoExecute({action:'skills',slot:repoSlot,expectedRevision:repoView.revision,selected},next);
 };
 const selectLoadout=(index:number)=>{
  if(pendingRef.current||repoBusy)return;
  setStaged(null);setNotice('');setLoadoutIndex(index);
 };

 const points=skillOptions?.talentPoints??tpoints(level);
 const used=Object.values(draft.talentRanks).reduce((sum,v)=>sum+v,0);
 const available=points-used;
 const specialization=data.specializations[draft.specialization];
 const capacity=skillOptions?.activeSlots??activeCount(level);
 const capstoneAvailable=level>=50&&(!requiresServer||skillOptions?.specializations.some(x=>x.label===specialization?.name&&x.unlocked&&x.capstoneUnlocked));
 // The saved editor is not the encounter receipt. Report actual frozen hunt
 // coverage only for the current authenticated character and active slot.
 const currentHunt=state?.character?.id===characterId&&state?.account.longTermAccountScopeId===loadoutRepository?.accountId&&repoView?.activeSlot===repoSlot&&state?.activity?.kind==='combat'?state.activity:undefined;
 const huntTree=currentHunt?.soloHuntTreeV2;
 const frozenSkills=huntTree?.characterId===characterId&&huntTree?.accountId===loadoutRepository?.accountId?huntTree?.compactSkills:undefined;
 const omitted=frozenSkills&&Array.isArray(huntTree?.omittedEffects)?huntTree!.omittedEffects!:[];
 const omissionLabels=omitted.map(raw=>{
  const split=raw.indexOf(':'),kind=raw.slice(0,split),id=raw.slice(split+1);
  if(kind==='passive')return say(skillOptions?.talents.find(x=>x.id===id)?.label)||tx('A talent effect');
  if(kind==='capstone')return say(skillOptions?.specializations.find(x=>x.capstoneId===id)?.capstoneLabel)||tx('A capstone effect');
  const ability=[...(frozenSkills?.direct??[]),...(frozenSkills?.support??[])].find(x=>x.id===id);
  return ability?say(ability.name):kind==='resource'||kind==='guard_timeline'||kind==='evade_timeline'?tx('Class resource timing'):tx('A skill mechanic');
 });
 const assign=(index:number)=>{
  if(level<UNLOCK_SKILL[index])return;
  editDraft(current=>{
   const next=clone(current),slot=Math.min(selectedSlot,capacity-1);
   const existing=next.equipped.indexOf(index);
   if(existing!==-1)next.equipped[existing]=next.equipped[slot]??null;
   next.equipped[slot]=index;return next;
  });

 };
 const chooseVariant=(skillIndex:number,variantIndex:number)=>{
  if(level<20&&variantIndex>0)return;
  editDraft(current=>({...current,variants:{...current.variants,[skillIndex]:variantIndex}}));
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
  editDraft(current=>{
   const next=clone(current),n=(next.talentRanks[key]??0)+delta;
   if(n)next.talentRanks[key]=n;else{
      delete next.talentRanks[key];next.signatureIds=next.signatureIds.filter(id=>id!==key);
   }
   return next;
  });
 };
 const toggleSignature=(key:string)=>{
  if(level<30||(draft.talentRanks[key]??0)===0)return;
  editDraft(current=>{
    const next=clone(current);
    if(next.signatureIds.includes(key)){
      next.signatureIds=next.signatureIds.filter(id=>id!==key);
    }else if(next.signatureIds.length<2){
      next.signatureIds=[...next.signatureIds,key];
    }
    return next;
  });
 };
 const skillTag=(index:number)=>{
  const at=draft.equipped.indexOf(index);
  if(at!==-1)return {label:tx('SLOT {slot}',{slot:at+1}),fg:C.good,bg:C.goodSurface};
  if(level>=UNLOCK_SKILL[index])return {label:tx('READY'),fg:C.text,bg:C.panel2};
  return {label:tx('LV {level}',{level:UNLOCK_SKILL[index]}),fg:C.muted,bg:'transparent'};
 };

 // Skills tab ---------------------------------------------------------------
 const renderActionBar=()=>{
  const cells=Array.from({length:3},(_,i)=>i);
  return <SectionV2 title={tx('Action bar')} domain="combat" summary={tx('Tap a slot, then a skill')}>
   <View style={s.bar}>
    {cells.map(i=>{
     const open=i<capacity,index=open?draft.equipped[i]:null,skill=index===null||index===undefined?null:data.skills[index];
     const variant=skill?skill.variants[draft.variants[index!]??0]:undefined,selected=open&&selectedSlot===i;
     return <Pressable key={i} accessibilityRole="button" accessibilityState={{selected,disabled:!open}} disabled={!open}
      accessibilityLabel={!open?tx('Slot {slot}, unlocks at level 10',{slot:i+1}):skill?tx('Slot {slot}, {skill}, {variant}, select slot',{slot:i+1,skill:say(skill.name),variant:variant?say(variant):''}):tx('Slot {slot}, empty, select slot',{slot:i+1})}
      onPress={()=>{setSelectedSlot(i);if(index!==null&&index!==undefined)setExpanded(index);}}
      style={({pressed})=>[s.barCell,{borderColor:selected?gameplayAccentV2(C,'combat'):C.line,backgroundColor:selected?C.selection:open?C.panel2:'transparent'},pressed&&{opacity:.74}]}>
      {skill?<SkillIconV2 classId={classId} name={skill.name} variant={variant} size={44}/>:<View style={[s.barEmpty,{borderColor:open?C.lineStrong:C.line}]}><Text style={[typography.title,{color:open?C.muted:C.disabled}]}>{open?'+':'—'}</Text></View>}
      <Text numberOfLines={2} style={[s.barName,{color:skill?C.text:C.muted}]}>{skill?say(skill.name):open?tx('Empty'):'Lv 10'}</Text>
      <Text style={[s.barSlot,{color:selected?gameplayAccentV2(C,'combat'):C.muted}]}>{tx('SLOT {slot}',{slot:i+1})}</Text>
     </Pressable>;
    })}
   </View>
   <View style={s.resource}>
    <ClassResourceMeterV2 value={{label:say(data.resource),current:0,max:data.cap}} preview/>
    <Text style={s.mutedSmall}>{tx('Early spender: {spender} · up to 1 stack',{spender:say(data.coreSpender)})}{classId==='DAWNKEEPER'||classId==='STONECALLER'?' · '+tx('LV {level}',{level:10}):''}</Text>
    <DisclosureV2 title={tx('How the resource works')} expanded={resourceOpen} onToggle={()=>setResourceOpen(v=>!v)}>
     <Text style={s.helper}>{tx('Gain stacks: {gain}',{gain:tx(resourceHelp[classId].gain)})}</Text>
     <Text style={s.helper}>{tx('Advanced spenders: {spend}',{spend:tx(resourceHelp[classId].spend)})}</Text>
     <Text style={s.mutedSmall}>{tx('Base cooldowns and provisional skill modifiers are shown. Final values come from server combat balance.')}</Text>
    </DisclosureV2>
   </View>
  </SectionV2>;
 };
 const renderSpecialization=()=><SectionV2 title={tx('Specialization')} domain="magic" summary={level>=10?undefined:tx('Unlocks at Lv 10')}>
  <View style={[s.specRow,compact&&s.specStack]}>
   {data.specializations.map((spec,i)=>{
    const active=draft.specialization===i,locked=level<10||editBlocked;
    return <Pressable key={spec.name} accessibilityRole="radio" accessibilityState={{selected:active,disabled:locked}} disabled={locked}
     accessibilityLabel={tx('{name}, {theme}, capstone {capstone}',{name:say(spec.name),theme:say(spec.theme),capstone:say(spec.capstone)})}
     onPress={()=>editDraft(current=>({...current,specialization:i}))}
     style={({pressed})=>[s.specCard,{borderColor:active&&!locked?gameplayAccentV2(C,'magic'):C.line,backgroundColor:active&&!locked?C.selection:C.panel2,opacity:locked?.6:pressed?.74:1}]}>
     <View style={s.specIdentity}><SkillIconV2 classId={classId} name={spec.capstone} capstone size={36} locked={level<50}/>
      <View style={s.flex}><Text style={[s.skillName,active&&!locked&&{color:gameplayAccentV2(C,'magic')}]}>{say(spec.name)}</Text><Text style={s.mutedSmall}>{tx('Lv 50 capstone: {capstone}',{capstone:say(spec.capstone)})}</Text></View></View>
     <Text style={s.helper}>{say(spec.theme)}</Text>
     <Text style={s.mutedSmall}>{tx('Core skill change (provisional): {style}',{style:say(spec.earlyStyle)})}</Text>
    </Pressable>;
   })}
  </View>
  {capstoneAvailable&&specialization?<GameButton compact tone="secondary" title={tx(draft.capstoneEquipped?'Capstone equipped: {capstone}':'Equip capstone: {capstone}',{capstone:specialization.capstone})} disabled={editBlocked}
    onPress={()=>editDraft(current=>({...current,capstoneEquipped:!current.capstoneEquipped}))}/>:null}
 </SectionV2>;
 const skillRow=(index:number)=>{
  const skill=data.skills[index],unlocked=level>=UNLOCK_SKILL[index];
  const equipped=draft.equipped.includes(index),open=expanded===index&&unlocked;
  const variantIndex=draft.variants[index]??0,tag=skillTag(index);
  return <View key={index} style={[s.skillCard,{borderColor:open?gameplayAccentV2(C,'combat'):C.line,opacity:unlocked?1:.6}]}>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:open,disabled:!unlocked}} disabled={!unlocked}
    accessibilityLabel={tx('{name}, {status}, base cooldown {seconds} seconds',{name:say(skill.name),status:equipped?tx('equipped'):unlocked?tx('not equipped'):tx('unlocks at level {level}',{level:UNLOCK_SKILL[index]}),seconds:skill.cooldownSeconds})}
    onPress={()=>setExpanded(open?null:index)}
    style={({pressed})=>[s.skillHeading,pressed&&{opacity:.74}]}>
    <SkillIconV2 classId={classId} name={skill.name} variant={skill.variants[variantIndex]} size={48} locked={!unlocked}/>
    <View style={s.flex}>
     <Text style={s.skillName}>{say(skill.name)}</Text>
     <Text style={s.mutedSmall}>{tx('Base {seconds}s cooldown',{seconds:skill.cooldownSeconds})}{unlocked?' · '+say(skill.variants[variantIndex]):''}</Text>
    </View>
    <View style={[s.tag,{backgroundColor:tag.bg,borderColor:tag.bg==='transparent'?C.line:tag.bg}]}><Text style={[s.tagText,{color:tag.fg}]}>{tag.label}</Text></View>
   </Pressable>
   {open?<View style={s.detail}>
    <Text style={s.helper}>{say(skill.description)}</Text>
    <Text style={s.fieldLabel}>{tx(level<20?'VARIANT · more unlock at Lv 20':'VARIANT')}</Text>
    {skill.variants.map((variant,k)=>{
     const active=variantIndex===k,locked=editBlocked||(level<20&&k>0);
     return <Pressable key={variant} accessibilityRole="radio" accessibilityState={{selected:active,disabled:locked}} disabled={locked}
      accessibilityLabel={locked?tx('{variant}, {effect}, unlocks at level 20',{variant:say(variant),effect:say(skill.variantEffects[k])}):say(variant)+', '+say(skill.variantEffects[k])}
      onPress={()=>chooseVariant(index,k)}
      style={({pressed})=>[s.variant,{borderColor:active?gameplayAccentV2(C,'magic'):C.line,backgroundColor:active?C.selection:C.panel,opacity:locked?.5:pressed?.74:1}]}>
      <SkillIconV2 classId={classId} name={skill.name} variant={variant} size={30} locked={locked}/>
      <View style={s.flex}><Text style={[typography.bodyStrong,{color:active?gameplayAccentV2(C,'magic'):C.text}]}>{say(variant)}{locked?' · Lv 20':''}</Text>
       <Text style={s.mutedSmall}>{say(skill.variantEffects[k])}</Text></View>
     </Pressable>;
    })}
    <GameButton title={equipped?tx('Equipped in slot {slot}',{slot:draft.equipped.indexOf(index)+1}):tx('Equip to slot {slot}',{slot:Math.min(selectedSlot,capacity-1)+1})}
      disabled={equipped||editBlocked} onPress={()=>assign(index)}/>
    <Text style={s.mutedSmall}>{tx('Final effects are validated by the server.')}</Text>
   </View>:null}
  </View>;
 };
 const renderSkills=()=><View style={s.section}>
  {renderActionBar()}
  {renderSpecialization()}
  <SectionV2 title={tx('Skills')} domain="combat" summary={tx('{count} of {total} unlocked',{count:data.skills.filter((_,i)=>level>=UNLOCK_SKILL[i]).length,total:data.skills.length})}>
   <View style={s.skillList}>{data.skills.map((_,i)=>skillRow(i))}</View>
  </SectionV2>
  {masteryEvidence||masteryReader?<CombinedClassMasteryV2 classId={classId} characterId={characterId} evidence={masteryEvidence} reader={masteryReader}/>:null}
 </View>;

 // Skill tree tab -----------------------------------------------------------
 const renderTalents=()=><View style={s.section}>
  <Panel style={s.panel}>
   <View style={s.between}><Text style={s.sectionLabel}>{tx('TALENT POINTS')}</Text>
    <Text style={s.pointCount}>{tx('{available} available / {earned} earned',{available,earned:points})}</Text></View>
   <Text style={s.helper}>{tx('One point every 5 levels from Lv 10–50, up to 3 ranks per node. From Lv 30 you can slot two invested talents as signatures ({status}). A signature does not grant a second copy of the invested talent effect.',{status:level<30?'Lv 30':draft.signatureIds.length+'/2'})}</Text>
   <GameButton title={tx('Reset talents')} tone="secondary" compact disabled={used===0||editBlocked}
     onPress={()=>editDraft(old=>({...old,talentRanks:{},signatureIds:[]}))}/>
  </Panel>
  <Panel style={s.panel}>
   <View style={s.treeCrown}><Text style={s.treeCrownText}>{level>=10?specialization?say(specialization.name):tx('Class'):say(data.name)}</Text></View>
   <View style={s.treeLink}/>
   <View style={s.treeBar}/>
   <View style={s.treeColumns}>
    {data.branches.map((branch,branchIndex)=><View key={branchIndex} style={s.treeColumn}>
     <View style={s.treeLink}/>
     <Text numberOfLines={2} style={s.treeBranch}>{say(branch.name)}</Text>
     {branch.nodes.map((node,index)=>{
      const key=nodeId(branchIndex,index),rank=draft.talentRanks[key]??0;
      const requirement=index>0?(index===2?2:1):0,before=index>0?draft.talentRanks[nodeId(branchIndex,index-1)]??0:0;
      const unlocked=level>=UNLOCK_NODE[index]&&before>=requirement,selected=talentFocus===key;
      return <View key={key} style={s.treeStep}>
       {index>0?<View style={[s.treeLink,before>=requirement&&{backgroundColor:gameplayAccentV2(C,'magic')}]}/>:null}
       <Pressable accessibilityRole="button" accessibilityLabel={tx(unlocked?'{name}, rank {rank} of 3':'{name}, rank {rank} of 3, locked',{name:say(node),rank})} accessibilityState={{selected}}
         onPress={()=>setTalentFocus(key)}
         style={({pressed})=>[s.treeNode,{borderColor:selected?C.accent:rank>0?gameplayAccentV2(C,'magic'):unlocked?C.good:C.line,backgroundColor:rank>0?C.selection:C.panel2},pressed&&{opacity:.72}]}>
        <Text style={[s.treeRank,{color:rank>0?C.text:unlocked?C.good:C.muted}]}>{level<UNLOCK_NODE[index]?'Lv '+UNLOCK_NODE[index]:rank+'/3'}</Text>
        {draft.signatureIds.includes(key)?<View style={[s.treeSignature,{backgroundColor:C.accent}]}/>:null}
       </Pressable>
       <Text numberOfLines={2} style={[s.treeNodeName,selected&&{color:C.text}]}>{say(node)}</Text>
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
    <Text style={s.branchName}>{say(branch.name)} · {say(node)}</Text>
    <Text style={s.helper}>{say(branch.nodeDescriptions[index])}</Text>
    <Text style={s.mutedSmall}>{tx('Rank {rank}/3 · Lv {level}',{rank,level:UNLOCK_NODE[index]})}{prereq?'':' · '+tx(index===2?'Needs 2 ranks in {name}':'Needs 1 rank in {name}',{name:say(branch.nodes[index-1])})}</Text>
    <View style={[s.talentRow,compact&&s.talentStack]}>
     <View style={s.flex}><Chip title={tx(draft.signatureIds.includes(key)?'Signature ✓':'Make signature')}
       hint={level<30?tx('Unlocks at Lv 30'):rank===0?tx('Invest first'):undefined}
       disabled={editBlocked||level<30||rank===0||(!draft.signatureIds.includes(key)&&draft.signatureIds.length>=2)}
       active={draft.signatureIds.includes(key)} onPress={()=>toggleSignature(key)} C={C}/></View>
     <Chip title="−" hint={tx('Refund {name}',{name:say(node)})} disabled={editBlocked||!canSubtract(branchIndex,index)} onPress={()=>changeTalent(branchIndex,index,-1)} C={C}/>
     <Chip title="+" hint={tx('Add {name}',{name:say(node)})} disabled={editBlocked||!unlocked||rank>=3||available<=0} onPress={()=>changeTalent(branchIndex,index,1)} C={C}/>
    </View>
   </Panel>;
  })()}
 </View>;

 const tabOptions=(['skills','talents'] as const).map(id=>({id,label:tx(TAB_LABELS[id]),
  badge:id==='talents'&&available>0?String(available):undefined}));
 return <><ScrollView showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.root}
  showsVerticalScrollIndicator={false}>
  <View style={s.topRow}>
   <View style={s.flex}><Text accessibilityRole="header" style={s.title}>{tx('Combat build')}</Text>
    <Text style={s.subtitle}>{characterLabel&&characterLabel!==data.name?characterLabel+' · ':''}{say(data.name)} · {tx(data.role)} · Lv {level}</Text></View>
   {onClose?<GameButton title={tx('Close')} tone="secondary" compact onPress={onClose}/>:null}
  </View>
  {/* The build slot comes first: it decides what Skills and Talents are editing,
      so reading it after the tabs put the question after the answer. */}
  <LoadoutTabStrip state={state} slots={repoTabSlots} selectedIndex={loadoutIndex} onSelect={selectLoadout}/>
  <TabsV2<Tab> options={tabOptions} active={tab} domain="magic" maxColumns={2} onChange={id=>{setTab(id);setNotice('');}}/>
  {requiresServer&&(!repoView||!repoSkills||!confirmedDraft||repoBusy||repoError||repoView.busy)
    ?<View accessibilityLiveRegion="polite" style={s.message}>
      <Text style={[s.messageText,{color:repoError?C.warning:C.text}]}>{repoBusy?tx('Waiting for server confirmation…'):repoError?tx('Could not confirm changes: {error}',{error:tx(repoError)}):tx(!loadoutRepository?'Your saved build is unavailable. Reopen this screen after connecting.':!repoView?'Your saved build is not loaded.':!repoSkills?'No saved build in this slot. Set it up in Loadout Manager.':!confirmedDraft?'This saved build is incompatible with the current skill catalogue. Refresh or update the game.':deferredSkillEdit?'Changes are saved for your next hunt. Your current hunt keeps its existing skills and talents.':'Finish or stop your current encounter, then refresh to edit skills and talents.')}</Text>
      {loadoutRepository?<GameButton compact title={tx('Refresh saved build')} tone="secondary" loading={repoBusy} onPress={()=>void repoRefresh()}/>:null}
     </View>:null}
  {!!notice?<View accessibilityLiveRegion="polite" style={s.message}><Text style={s.messageText}>{tx(notice)}</Text></View>:null}
  {currentHunt?<View style={s.message} accessibilityLiveRegion="polite">
   <Text style={[s.messageText,{color:!frozenSkills||omitted.length?C.warning:C.text}]}>{!frozenSkills?tx('Current hunt: no confirmed Skills 2.0 profile. Saved skills may take effect in a new supported hunt.'):omitted.length?tx('Current hunt: {count} skill or talent mechanics are not applied by this combat mode.',{count:omitted.length}):tx('Current hunt: compiled Skills 2.0 profile is loaded.')}</Text>
   {omitted.length>0?<Text style={s.mutedSmall}>{[...new Set(omissionLabels)].join(' · ')}</Text>:null}
  </View>:null}
  {(!requiresServer||!!confirmedDraft)&&(tab==='skills'?renderSkills():renderTalents())}
 </ScrollView></>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{padding:spacing.md,paddingBottom:40,gap:spacing.md,maxWidth:720,width:'100%',alignSelf:'center'},
 flex:{flex:1,minWidth:0},topRow:{flexDirection:'row',alignItems:'center',gap:8},
 title:{...typography.hero,color:gameplayAccentV2(C,'magic')},subtitle:{...typography.caption,color:C.muted},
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
 row:{flexDirection:'row',gap:8,flexWrap:'wrap',alignItems:'center'},
 pointCount:{...typography.bodyStrong,color:C.good},
 branchName:{...typography.title,color:gameplayAccentV2(C,'magic')},
 treeCrown:{alignSelf:'center',minHeight:44,justifyContent:'center',paddingHorizontal:16,borderRadius:22,borderWidth:2,borderColor:gameplayAccentV2(C,'magic'),backgroundColor:C.selection},
 treeCrownText:{...typography.bodyStrong,color:C.text},treeLink:{alignSelf:'center',width:2,height:14,backgroundColor:C.line},
 treeBar:{height:2,marginHorizontal:'16.6%',backgroundColor:C.line},treeColumns:{flexDirection:'row'},treeColumn:{flex:1,minWidth:0,alignItems:'center'},
 treeBranch:{...typography.caption,fontWeight:'800',textAlign:'center',minHeight:34,paddingHorizontal:2,color:gameplayAccentV2(C,'magic')},treeStep:{alignItems:'center',alignSelf:'stretch'},
 treeNode:{width:56,height:56,borderRadius:28,borderWidth:2,alignItems:'center',justifyContent:'center'},treeRank:{...typography.bodyStrong},
 treeSignature:{position:'absolute',top:2,right:2,width:10,height:10,borderRadius:5},treeNodeName:{...typography.caption,color:C.muted,textAlign:'center',minHeight:34,paddingHorizontal:2,marginTop:2},
 talentRow:{minHeight:56,flexDirection:'row',alignItems:'center',gap:8,paddingTop:4},talentStack:{flexWrap:'wrap'},
 message:{padding:10,borderWidth:1,borderColor:C.info,borderRadius:radii.md,backgroundColor:C.infoSurface},
 messageText:{...typography.caption,color:C.text},
});}
