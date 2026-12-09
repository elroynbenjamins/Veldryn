/** Hidden skill editor. A draft is never combat authority. */
import React,{useMemo,useState} from 'react';
import {Modal,ScrollView,Text,View,StyleSheet,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {GameButton} from './GameButton';
import {TabsV2,DisclosureV2} from './GameUiV2';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import type {LoadoutSkillsV2,LoadoutSkillOptionsV2} from '../core/choice-loadout-repository-v2';
import {skillDraftIssuesV2,changeTalentDraftV2,toggleSkillDraftV2} from '../core/choice-loadout-skill-draft-v2';
export function ChoiceLoadoutSkillsV2({initial,options,busy,locked,needsRecovery,onSave,onRecover,onCancel,creating=false,initialTab='skills'}:{initial:LoadoutSkillsV2;options:LoadoutSkillOptionsV2;busy:boolean;locked:boolean;needsRecovery:boolean;onSave:(selected:LoadoutSkillsV2)=>Promise<void>;onRecover:()=>Promise<void>;onCancel:()=>void;creating?:boolean;initialTab?:'skills'|'talents'}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{width,fontScale}=useWindowDimensions(),compact=width<360||fontScale>1.2;
 const [draft,setDraft]=useState<LoadoutSkillsV2>(()=>({...initial,activeSkills:initial.activeSkills.map(x=>({...x})),talentRanks:{...initial.talentRanks},signaturePassiveIds:[...initial.signaturePassiveIds]}));
 const [tab,setTab]=useState<'skills'|'talents'>(initialTab),[expanded,setExpanded]=useState<string|null>(null),[discard,setDiscard]=useState(false);
 const dirty=JSON.stringify(draft)!==JSON.stringify(initial),blocked=busy||locked||needsRecovery;
 const issues=skillDraftIssuesV2(draft,options),spent=Object.values(draft.talentRanks).reduce((a,b)=>a+b,0);
 const spec=options.specializations.find(x=>x.id===draft.specializationId);
 const close=()=>{if(busy)return;if(dirty)setDiscard(true);else onCancel();};
 return <Modal visible presentationStyle="fullScreen" allowSwipeDismissal={false} onRequestClose={close}>
  <SafeAreaView style={s.safe} edges={['top','bottom','left','right']} accessibilityViewIsModal>
   <View style={s.row}><GameButton compact tone="secondary" title="Back" disabled={busy} onPress={close}/><Text accessibilityRole="header" style={[s.title,s.flex]}>{creating?'Create test build':'Skills & talents'}</Text></View>
   <TabsV2<'skills'|'talents'> domain="magic" active={tab} onChange={setTab} options={[{id:'skills',label:'Skills '+draft.activeSkills.length+'/'+options.activeSlots},{id:'talents',label:'Talents '+spent+'/'+options.talentPoints}]}/>
   {locked?<Text style={s.warning}>Changes locked during combat.</Text>:null}
   {needsRecovery?<View style={s.notice}><Text style={s.body} accessibilityLiveRegion="polite">Save not confirmed.</Text><GameButton compact title="Refresh" disabled={busy} onPress={onRecover}/></View>:null}
   <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
    {tab==='skills'?<>
     <Text accessibilityRole="header" style={s.section}>SPECIALIZATION</Text>
     <View style={[s.row,compact&&s.stack]}>{options.specializations.map(x=><GameButton key={x.id} style={s.flex} compact tone="secondary" selected={draft.specializationId===x.id} title={x.label+(x.unlocked?'':' · Lv 10')} disabled={blocked||!x.unlocked} onPress={()=>setDraft(d=>d.specializationId===x.id?d:{...d,specializationId:x.id,capstoneId:null})}/>)}</View>
     {spec?.capstoneUnlocked?<GameButton compact tone="secondary" selected={draft.capstoneId===spec.capstoneId} title={spec.capstoneLabel+(draft.capstoneId===spec.capstoneId?' · Equipped':' · Equip')} disabled={blocked} onPress={()=>setDraft(d=>({...d,capstoneId:d.capstoneId===spec.capstoneId?null:spec.capstoneId}))}/>:null}
     <Text accessibilityRole="header" style={s.section}>ACTIVE SKILLS</Text>
     {[...draft.activeSkills.filter(a=>!options.skills.some(x=>x.id===a.skillId)).map(a=><GameButton key={a.skillId} compact tone="secondary" title="Remove unavailable skill" disabled={blocked} onPress={()=>setDraft(d=>({...d,activeSkills:d.activeSkills.filter(x=>x.skillId!==a.skillId)}))}/>),...options.skills.map(x=>{
      const equipped=draft.activeSkills.find(a=>a.skillId===x.id),variant=x.variants.find(v=>v.id===equipped?.variantId),open=expanded===x.id;
      return <View key={x.id} style={s.card}><View style={s.row}><View style={s.flex}><Text style={s.body}>{x.label}</Text><Text style={s.muted}>{x.unlocked?(x.baseCooldownMs/1000)+'s base cooldown'+(equipped?' · '+(variant?.label??'Review variant'):''):'Unlocks Lv '+x.unlockLevel}</Text></View><GameButton compact tone="secondary" title={equipped?'Remove':'Equip'} selected={!!equipped} disabled={blocked||!equipped&&(!x.unlocked||draft.activeSkills.length>=options.activeSlots)} onPress={()=>setDraft(d=>toggleSkillDraftV2(d,options,x.id)??d)}/></View>
      {equipped?<DisclosureV2 title="Variants" expanded={open} onToggle={()=>setExpanded(open?null:x.id)}>{x.variants.map(v=><GameButton key={v.id} compact tone="secondary" title={v.label+(v.unlocked?'':' · Lv 20')} selected={equipped.variantId===v.id} disabled={blocked||!v.unlocked} onPress={()=>setDraft(d=>({...d,activeSkills:d.activeSkills.map(a=>a.skillId===x.id?{...a,variantId:v.id}:a)}))}/>)}</DisclosureV2>:null}</View>;
     })]}
    </>:<>
     <Text accessibilityRole="header" style={s.section}>TALENT POINTS</Text>
     <Text style={s.body}>{Math.max(0,options.talentPoints-spent)} available · {draft.signaturePassiveIds.length}/{options.signatureSlots} signatures</Text>
     {Object.keys(draft.talentRanks).some(id=>!options.talents.some(t=>t.id===id))||draft.signaturePassiveIds.some(id=>!options.talents.some(t=>t.id===id))?<GameButton compact tone="secondary" title="Clear unavailable talents" disabled={blocked} onPress={()=>setDraft(d=>({...d,talentRanks:Object.fromEntries(Object.entries(d.talentRanks).filter(([id])=>options.talents.some(t=>t.id===id))),signaturePassiveIds:d.signaturePassiveIds.filter(id=>options.talents.some(t=>t.id===id))}))}/>:null}
     {options.talents.map(t=>{const rank=draft.talentRanks[t.id]??0,signature=draft.signaturePassiveIds.includes(t.id),prereq=options.talents.find(x=>x.id===t.prerequisite?.id);return <View key={t.id} style={s.card}><View style={[s.row,compact&&s.wrap]}><View style={s.flex}><Text style={s.body}>{t.label}</Text><Text style={s.muted}>{!t.unlocked?'Lv '+t.unlockLevel:prereq&&rank===0?'Requires '+prereq.label+' '+t.prerequisite!.rank:'/ '+t.maxRank+' ranks'}</Text></View><GameButton compact tone="secondary" accessibilityLabel={'Refund '+t.label} title="−" disabled={blocked||!changeTalentDraftV2(draft,options,t.id,-1)} onPress={()=>setDraft(d=>changeTalentDraftV2(d,options,t.id,-1)??d)}/><Text style={s.body}>{rank}/{t.maxRank}</Text><GameButton compact tone="secondary" accessibilityLabel={'Add '+t.label} title="+" disabled={blocked||!changeTalentDraftV2(draft,options,t.id,1)} onPress={()=>setDraft(d=>changeTalentDraftV2(d,options,t.id,1)??d)}/></View>
      {rank>0&&options.signatureSlots>0?<GameButton compact tone="secondary" title={signature?'Signature · Equipped':'Set signature'} selected={signature} disabled={blocked||!signature&&draft.signaturePassiveIds.length>=options.signatureSlots} onPress={()=>setDraft(d=>({...d,signaturePassiveIds:signature?d.signaturePassiveIds.filter(id=>id!==t.id):[...d.signaturePassiveIds,t.id]}))}/>:null}</View>;})}
    </>}
   </ScrollView>
   <View style={s.footer}>{issues.length?<Text style={s.warning}>{issues[0]}</Text>:null}{discard?<><Text style={s.body}>Discard unsaved changes?</Text><View style={s.row}><GameButton compact tone="secondary" title="Keep editing" style={s.flex} onPress={()=>setDiscard(false)}/><GameButton compact tone="danger" title="Discard" style={s.flex} onPress={onCancel}/></View></>:<GameButton title={creating?"Create test build":"Save build skills"} disabled={blocked||(!creating&&!dirty)||issues.length>0} onPress={()=>onSave(draft)}/>}</View>
  </SafeAreaView>
 </Modal>;
}
const styles=(C:ThemeColors)=>StyleSheet.create({safe:{flex:1,paddingHorizontal:spacing.md,gap:spacing.sm,backgroundColor:C.bg},row:{flexDirection:'row',alignItems:'center',gap:spacing.sm},wrap:{flexWrap:'wrap'},stack:{flexDirection:'column',alignItems:'stretch'},flex:{flex:1,minWidth:0},title:{...typography.title,color:C.text},body:{...typography.bodyStrong,color:C.text},muted:{...typography.caption,color:C.muted},warning:{...typography.caption,color:C.warning},section:{...typography.bodyStrong,color:gameplayAccentV2(C,'magic'),marginTop:spacing.sm},card:{paddingVertical:spacing.sm,gap:spacing.xs,borderBottomWidth:1,borderColor:C.line},content:{gap:spacing.sm,paddingBottom:spacing.sm},footer:{gap:spacing.sm,borderTopWidth:1,borderColor:C.line,paddingVertical:spacing.sm},notice:{gap:spacing.xs,padding:spacing.sm,backgroundColor:C.warningSurface,borderRadius:radii.sm}});
