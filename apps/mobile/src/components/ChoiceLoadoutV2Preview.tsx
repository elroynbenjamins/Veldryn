/** Hidden host, injected authenticated repository only. No live navigation. */
import React,{useEffect,useRef,useState} from 'react';
import {Text,View,StyleSheet,useWindowDimensions} from 'react-native';
import {spacing,radii,typography,type ThemeColors} from '../theme/theme';
import {ChoiceLoadoutGearV2} from './ChoiceLoadoutGearV2';
import {ChoiceLoadoutSkillsV2} from './ChoiceLoadoutSkillsV2';
import {ChoiceLoadoutExtrasV2} from './ChoiceLoadoutExtrasV2';
import {GameButton} from './GameButton';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {PassiveTreeV2Modal,type PassiveTreeCommandV2} from './PassiveTreeV2Modal';
import {useGameTheme} from '../theme/ThemeContext';
import type {ChoiceLoadoutRepositoryV2,LoadoutSlotV2,LoadoutViewV2,LoadoutActionV2} from '../core/choice-loadout-repository-v2';
export function ChoiceLoadoutV2Preview({repository,onClose}:{repository:ChoiceLoadoutRepositoryV2;onClose:()=>void}){
 // Remount the whole controller on session/character/repository changes.
 return <LoadoutHost key={repository.accountId+'|'+repository.characterId+'|'+repository.version} repository={repository} onClose={onClose}/>;
}
function LoadoutHost({repository,onClose}:{repository:ChoiceLoadoutRepositoryV2;onClose:()=>void}){
 const C=useGameTheme(),s=styles(C),{width,fontScale}=useWindowDimensions(),compact=width<360||fontScale>1.2;
 const [loaded,setLoaded]=useState<{repository:ChoiceLoadoutRepositoryV2;view:LoadoutViewV2}|null>(null),[slot,setSlot]=useState<LoadoutSlotV2|null>(null),[extrasSlot,setExtrasSlot]=useState<LoadoutSlotV2|null>(null),[skillsSlot,setSkillsSlot]=useState<LoadoutSlotV2|null>(null),[gearSlot,setGearSlot]=useState<LoadoutSlotV2|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const view=loaded?.repository===repository?loaded.view:null;
 const pending=useRef(false),epoch=useRef(0);
 async function run(work:()=>Promise<LoadoutViewV2>){
  if(pending.current)throw Error('loadout_pending');
  const generation=epoch.current;pending.current=true;setBusy(true);setError('');
  try{const next=await work();if(epoch.current===generation){setLoaded({repository,view:next});setSlot(s=>s!==null&&next.slots.some(x=>x.slot===s&&x.tree)?s:null);setExtrasSlot(s=>s!==null&&next.extrasOptions&&next.slots.some(x=>x.slot===s&&x.tree)?s:null);setSkillsSlot(s=>s!==null&&next.skillOptions&&next.slots.some(x=>x.slot===s&&x.tree&&x.skills)?s:null);setGearSlot(s=>s!==null&&next.gearOptions&&next.slots.some(x=>x.slot===s&&x.tree&&x.gear)?s:null);} }
  catch(e){if(epoch.current===generation)setError('Changes not confirmed. Refresh to continue.');throw e;}
  finally{if(epoch.current===generation){pending.current=false;setBusy(false);}}
 }
 const refresh=()=>run(()=>repository.refresh());
 useEffect(()=>{epoch.current++;pending.current=false;setLoaded(null);setSlot(null);setExtrasSlot(null);setSkillsSlot(null);setGearSlot(null);void refresh().catch(()=>{});return()=>{epoch.current++;};},[repository]);
 const execute=(request:LoadoutActionV2)=>run(()=>repository.execute(request));
 const chosen=view?.slots.find(s=>s.slot===slot);
 const tree=chosen?.tree;
 const mutate=(command:PassiveTreeCommandV2)=>{
  if(slot===null||!tree||command.characterId!==tree.characterId||command.policyVersion!==tree.version||command.expectedRevision!==tree.revision)throw Error('loadout_tree_scope');
  return execute({action:'tree',slot,expectedRevision:command.expectedRevision,operation:command.operation});
 };
 return <View style={s.root}>
  <View style={s.header}><Text accessibilityRole="header" style={s.title}>Combat loadouts</Text><Text style={s.muted}>{view?view.slots.filter(x=>x.name!==null).length+'/'+view.slots.length+' saved':''}</Text></View>
  {view?.busy?<Text style={{color:C.warning}}>Changes locked during combat.</Text>:null}
  {error?<View style={s.notice}><Text accessibilityLiveRegion="polite" style={s.body}>{error}</Text><GameButton compact title="Refresh" disabled={busy} onPress={()=>refresh().catch(()=>{})}/></View>:null}
  {!view&&!error?<Text style={{color:C.muted}}>Loading loadouts…</Text>:null}
  {view?.slots.map(item=><View key={item.slot} style={[s.card,view.activeSlot===item.slot&&s.activeCard]}>
   <View style={s.header}>
    <Text style={[s.name,s.flex]}>{item.name??'Empty loadout'}</Text>
    <Text style={view.activeSlot===item.slot&&item.allowed?s.good:s.muted}>{!item.allowed?'Locked':view.activeSlot===item.slot?'Active':'Saved'}</Text>
   </View>
   {item.tree?<><View style={s.header}><Text style={s.muted}>{item.skillCount} skills</Text><Text style={s.body}>{item.tree.pointsSpent}/{item.tree.pointsTotal} points</Text></View>
    <View style={s.track} accessibilityRole="progressbar" accessibilityLabel={item.tree.pointsSpent+' of '+item.tree.pointsTotal+' passive points'} accessibilityValue={{min:0,max:100,now:Math.floor(Math.max(0,Math.min(100,item.tree.pointsTotal?100*item.tree.pointsSpent/item.tree.pointsTotal:0)))}}><View style={{height:4,backgroundColor:C.accent,width:`${Math.max(0,Math.min(100,item.tree.pointsTotal?100*item.tree.pointsSpent/item.tree.pointsTotal:0))}%` as `${number}%`}}/></View>
    {item.extrasIssue?<Text style={s.warning}>{item.extrasIssue==='extras_unresolved'?'Set up faith & companions.':'Review saved choices.'}</Text>:null}
    <View style={[s.actions,compact&&s.stack]}>
     {item.gear&&view.gearOptions?<GameButton compact tone="secondary" style={s.flex} title="Equipment" disabled={busy||!!error||view.busy||extrasSlot!==null||skillsSlot!==null||gearSlot!==null} onPress={()=>setGearSlot(item.slot)}/>:null}
     <GameButton compact tone="secondary" style={s.flex} title="Stats" accessibilityLabel="Open stat tree" disabled={busy||!!error||extrasSlot!==null||skillsSlot!==null||gearSlot!==null} onPress={()=>setSlot(item.slot)}/>
     {item.skills&&view.skillOptions?<GameButton compact tone="secondary" style={s.flex} title="Abilities" accessibilityLabel="Open ability choices" disabled={busy||!!error||view.busy||extrasSlot!==null||skillsSlot!==null||gearSlot!==null} onPress={()=>setSkillsSlot(item.slot)}/>:null}
    </View>
    <View style={[s.actions,compact&&s.stack]}>
     {view.extrasOptions?<GameButton compact tone="secondary" style={s.flex} title="Faith & pets" accessibilityLabel="Faith, pet and companion" disabled={busy||!!error||view.busy||extrasSlot!==null||skillsSlot!==null||gearSlot!==null} onPress={()=>setExtrasSlot(item.slot)}/>:null}
    </View>
    {view.activeSlot!==item.slot?<GameButton title="Activate" disabled={busy||!!error||extrasSlot!==null||skillsSlot!==null||gearSlot!==null||!item.activationAllowed} onPress={()=>execute({action:'activate',slot:item.slot,expectedRevision:view.revision}).catch(()=>{})}/>:null}
    {gearSlot===item.slot&&item.gear&&view.gearOptions?<ChoiceLoadoutGearV2 key={item.slot+'|'+view.revision} initial={item.gear} options={view.gearOptions} busy={busy} locked={view.busy} needsRecovery={!!error} onRecover={async()=>{try{await refresh();setGearSlot(null);}catch{/* keep recovery visible */}}} onCancel={()=>setGearSlot(null)} onSave={async selected=>{await execute({action:'gear',slot:item.slot,expectedRevision:view.revision,selected});setGearSlot(null);}}/>:null}
    {skillsSlot===item.slot&&item.skills&&view.skillOptions?<ChoiceLoadoutSkillsV2 key={item.slot+'|'+view.revision} initial={item.skills} options={view.skillOptions} busy={busy} locked={view.busy} needsRecovery={!!error} onRecover={async()=>{try{await refresh();setSkillsSlot(null);}catch{/* keep recovery visible */}}} onCancel={()=>setSkillsSlot(null)} onSave={async selected=>{await execute({action:'skills',slot:item.slot,expectedRevision:view.revision,selected});setSkillsSlot(null);}}/>:null}
    {extrasSlot===item.slot&&view.extrasOptions?<ChoiceLoadoutExtrasV2 key={item.slot+'|'+view.revision} initial={item.extras??null} options={view.extrasOptions} active={view.activeSlot===item.slot} busy={busy} locked={view.busy} needsRecovery={!!error} onRecover={async()=>{try{await refresh();setExtrasSlot(null);}catch{/* keep recovery visible */}}} onCancel={()=>setExtrasSlot(null)} onSave={async selected=>{await execute({action:'extras',slot:item.slot,expectedRevision:view.revision,selected});setExtrasSlot(null);}}/>:null}</>:<Text style={s.muted}>{item.allowed?'No saved build.':'Build retained while locked.'}</Text>}
  </View>)}
  {!error?<GameButton compact title="Refresh" tone="secondary" disabled={busy||extrasSlot!==null||skillsSlot!==null||gearSlot!==null} onPress={()=>refresh().catch(()=>{})}/>:null}
  <GameButton title="Back" tone="secondary" disabled={busy||extrasSlot!==null||skillsSlot!==null||gearSlot!==null} onPress={onClose}/>
  {tree&&slot!==null?<PassiveTreeV2Modal key={slot} visible tree={tree} onClose={()=>{if(!pending.current)setSlot(null);}} onMutate={mutate} onRefresh={refresh}/>:null}
 </View>;
}

const styles=(C:ThemeColors)=>StyleSheet.create({root:{padding:spacing.sm,gap:spacing.sm},header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:spacing.sm,flexWrap:'wrap'},title:{...typography.title,color:gameplayAccentV2(C,'combat')},name:{...typography.bodyStrong,color:C.text},body:{...typography.bodyStrong,color:C.text},muted:{...typography.caption,color:C.muted},good:{...typography.bodyStrong,color:C.good},warning:{...typography.caption,color:C.warning},card:{padding:spacing.md,gap:spacing.sm,borderBottomWidth:1,borderColor:C.line},activeCard:{borderLeftWidth:3,borderLeftColor:C.selectionLine,backgroundColor:C.panel},flex:{flex:1,minWidth:0},track:{height:4,borderRadius:2,overflow:'hidden',backgroundColor:C.stage},actions:{flexDirection:'row',gap:spacing.sm},stack:{flexDirection:'column'},notice:{padding:spacing.sm,gap:spacing.xs,borderRadius:radii.sm,backgroundColor:C.warningSurface}});
