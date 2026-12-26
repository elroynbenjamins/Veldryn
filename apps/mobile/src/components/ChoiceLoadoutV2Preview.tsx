/** Hidden host, injected authenticated repository only. No live navigation. */
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {gameErrorText} from '../i18n/game-error-text';
import React,{useEffect,useRef,useState} from 'react';
import {Modal,Pressable,Text,View,StyleSheet,useWindowDimensions} from 'react-native';
import {spacing,radii,typography,type ThemeColors} from '../theme/theme';
import {confirmedTreeDisplayTotalsV2} from '../core/stat-tree-display-v2';
import {StatTreeBoardV2} from './StatTreeBoardV2';
import {CONSTELLATION_POLICY_VERSION_V2,statTreeV2} from '../core/stat-tree-concept-v2';
import type {ClassId} from '../core/types';
import {ChoiceLoadoutGearV2} from './ChoiceLoadoutGearV2';
import {ChoiceLoadoutSkillsV2} from './ChoiceLoadoutSkillsV2';
import {ChoiceLoadoutExtrasV2} from './ChoiceLoadoutExtrasV2';
import {GameButton} from './GameButton';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {PassiveTreeV2Modal,type PassiveTreeCommandV2} from './PassiveTreeV2Modal';
import {useGameTheme} from '../theme/ThemeContext';
import type {ChoiceLoadoutRepositoryV2,LoadoutSlotV2,LoadoutViewV2,LoadoutActionV2} from '../core/choice-loadout-repository-v2';
type HostProps={repository:ChoiceLoadoutRepositoryV2;onClose:()=>void;saveOnly?:boolean;initialSection?:string};
export function ChoiceLoadoutV2Preview({repository,onClose,saveOnly=false,initialSection='builds'}:HostProps){
 // Remount the whole controller on session/character/repository changes.
 return <LoadoutHost key={repository.accountId+'|'+repository.characterId+'|'+repository.version} repository={repository} onClose={onClose} saveOnly={saveOnly} initialSection={initialSection}/>;
}
function LoadoutHost({repository,onClose,saveOnly=false,initialSection='builds'}:HostProps){
 const language=useGameLanguage();
 const C=useGameTheme(),s=styles(C),{width,height,fontScale}=useWindowDimensions(),compact=width<360||fontScale>1.2;
 const [loaded,setLoaded]=useState<{repository:ChoiceLoadoutRepositoryV2;view:LoadoutViewV2}|null>(null),[slot,setSlot]=useState<LoadoutSlotV2|null>(null),[visibleSlot,setVisibleSlot]=useState<LoadoutSlotV2>(0),[menu,setMenu]=useState<{slot:LoadoutSlotV2;x:number;y:number}|null>(null),[extrasSlot,setExtrasSlot]=useState<LoadoutSlotV2|null>(null),[extrasField,setExtrasField]=useState<'pet'|'companion'|null>(null),[skillsSlot,setSkillsSlot]=useState<LoadoutSlotV2|null>(null),[gearSlot,setGearSlot]=useState<LoadoutSlotV2|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[createSlot,setCreateSlot]=useState<LoadoutSlotV2|null>(null);
 const menuTarget=useRef<Record<number,{measureInWindow:(callback:(x:number,y:number,width:number,height:number)=>void)=>void}|null>>({});
 const firstRead=useRef(true);
 const view=loaded?.repository===repository?loaded.view:null;
 const pending=useRef(false),epoch=useRef(0);
 async function run(work:()=>Promise<LoadoutViewV2>){
  if(pending.current)throw Error('loadout_pending');
  const generation=epoch.current;pending.current=true;setBusy(true);setError('');
  try{const next=await work();if(epoch.current===generation){setLoaded({repository,view:next});if(firstRead.current){firstRead.current=false;const ready=next.slots.find(x=>x.allowed&&x.tree);setVisibleSlot(next.activeSlot??ready?.slot??0);if(ready&&initialSection==='stats')setSlot(ready.slot);if(ready&&(initialSection==='skills'||initialSection==='talents')&&ready.skills)setSkillsSlot(ready.slot);}setSlot(s=>s!==null&&next.slots.some(x=>x.slot===s&&x.tree)?s:null);setExtrasSlot(s=>s!==null&&next.extrasOptions&&next.slots.some(x=>x.slot===s&&x.tree)?s:null);setSkillsSlot(s=>s!==null&&next.skillOptions&&next.slots.some(x=>x.slot===s&&x.tree&&x.skills)?s:null);setGearSlot(s=>s!==null&&next.gearOptions&&next.slots.some(x=>x.slot===s&&x.tree&&x.gear)?s:null);} return next; }
  catch(e){if(epoch.current===generation)setError(e instanceof Error&&e.message==='feature_disabled'?'feature_disabled':e instanceof Error&&e.message?`Changes not confirmed: ${e.message}`:'Changes not confirmed. Refresh to continue.');throw e;}
  finally{if(epoch.current===generation){pending.current=false;setBusy(false);}}
 }
 const refresh=()=>run(()=>repository.refresh());
 const leave=()=>{void refresh().catch(()=>{}).finally(onClose);};
 useEffect(()=>{epoch.current++;pending.current=false;firstRead.current=true;setCreateSlot(null);setLoaded(null);setSlot(null);setMenu(null);setExtrasSlot(null);setSkillsSlot(null);setGearSlot(null);void refresh().catch(()=>{});return()=>{epoch.current++;};},[repository]);
 const execute=(request:LoadoutActionV2)=>run(()=>repository.execute(request));
 const saveAndActivate=async(request:LoadoutActionV2,loadoutSlot:LoadoutSlotV2)=>{
  const saved=await execute(request);
  if(saved.activeSlot===loadoutSlot)return saved;
  const row=saved.slots.find(item=>item.slot===loadoutSlot);
  if(!row?.activationAllowed)throw Error('loadout_activation_blocked');
  return execute({action:'activate',slot:loadoutSlot,expectedRevision:saved.revision});
 };
 const chosen=view?.slots.find(s=>s.slot===slot);
 const tree=chosen?.tree;
 const constellation=tree?.version===CONSTELLATION_POLICY_VERSION_V2;
 const picked=tree?.nodes.filter(n=>n.allocated).map(n=>n.id)??[];
 const matching=constellation&&tree&&Object.hasOwn(statTreeV2(tree.classId as ClassId),'byId')&&tree.nodes.length===statTreeV2(tree.classId as ClassId).nodes.length&&new Set(tree.nodes.map(n=>n.id)).size===tree.nodes.length&&tree.nodes.every(n=>statTreeV2(tree.classId as ClassId).byId.has(n.id));
 const changeConstellation=(next:readonly string[])=>{
  if(!tree||slot===null||!matching||!view||tree.busy||pending.current||error)return;
  const added=next.filter(id=>!picked.includes(id)),removed=picked.filter(id=>!next.includes(id));
  const common={slot,expectedRevision:tree.revision};
  const report=(reason:unknown)=>setError(gameErrorText(language,reason,'Stat allocation was not confirmed. Refresh and retry.'));
  if(added.length&&!removed.length)void saveAndActivate({...common,action:'tree_route',nodeIds:added},slot).catch(report);
  else if(!added.length&&removed.length===1)void saveAndActivate({...common,action:'tree',operation:{kind:'refund',nodeId:removed[0]}},slot).catch(report);
  else if(!next.length&&picked.length)void saveAndActivate({...common,action:'tree',operation:{kind:'reset'}},slot).catch(report);
 };
 const mutate=(command:PassiveTreeCommandV2)=>{
  if(slot===null||!tree||command.characterId!==tree.characterId||command.policyVersion!==tree.version||command.expectedRevision!==tree.revision)throw Error('loadout_tree_scope');
  return saveAndActivate({action:'tree',slot,expectedRevision:command.expectedRevision,operation:command.operation},slot).then(()=>undefined);
 };
 const openMenu=(loadoutSlot:LoadoutSlotV2)=>{
  if(menu?.slot===loadoutSlot){setMenu(null);return;}
  menuTarget.current[loadoutSlot]?.measureInWindow((x,y,w,h)=>setMenu({slot:loadoutSlot,x:Math.max(8,Math.min(width-188,x+w-180)),y:Math.max(8,Math.min(height-154,y+h+4))}));
 };
 const visible=view?.slots.find(item=>item.slot===visibleSlot);
 // An intentional server-side freeze is not an uncertain gameplay failure.
 // Keep any durable pending receipt for later reconciliation; do not retry on exit.
 if(error==='feature_disabled')return <View style={s.root}>
  <Text accessibilityRole="header" style={s.title}>{initialSection==='stats'?'Stat Tree':'Combat loadouts'}</Text>
  <View style={s.notice}><Text accessibilityLiveRegion="polite" style={s.body}>Stats and Skills are temporarily unavailable.</Text><Text style={s.muted}>Your saved builds are retained. You can continue playing normally.</Text></View>
  <GameButton title="Back" tone="secondary" onPress={onClose}/>
 </View>;
 if(initialSection==='stats')return <View style={s.root}>
  <View style={s.header}><Text accessibilityRole="header" style={s.title}>Stat Tree</Text><Text style={s.muted}>{tree?`${tree.pointsSpent}/${tree.pointsTotal} points`:''}</Text></View>
  {/* Stat editing remains available during combat; the editor state makes that
      clear through the enabled controls without adding another banner. */}
  {error?<View style={s.notice}><Text accessibilityLiveRegion="polite" style={s.body}>{error}</Text><GameButton compact title="Refresh" disabled={busy} onPress={()=>refresh().catch(()=>{})}/></View>:null}
  {tree&&slot!==null&&constellation&&matching?<StatTreeBoardV2 key={repository.characterId+'|'+slot} classId={tree.classId as ClassId} level={tree.level} taken={picked} blocked={busy||!!error||tree.busy} onChange={changeConstellation} onSave={()=>{if(view?.activeSlot!==slot)void execute({action:'activate',slot,expectedRevision:view?.revision??tree.revision}).catch(()=>{});}} confirmedTotals={confirmedTreeDisplayTotalsV2(tree.effects)} confirmedEffects={tree.effects}/>:!view&&!error?<Text style={s.muted}>Loading Stat Tree…</Text>:null}
 </View>;
 return <View style={s.root}>
  <View style={s.header}><Text accessibilityRole="header" style={s.title}>Combat loadouts</Text><Text style={s.muted}>{view?view.slots.filter(x=>x.name!==null).length+'/'+view.slots.length+' saved':''}</Text></View>
  {saveOnly?<Text style={s.warning}>Save-only preview · saved choices do not affect combat or equipped items yet.</Text>:null}
  {view?.busy?<Text style={{color:C.warning}}>Equipment and abilities stay locked during combat; stat points can still be saved.</Text>:null}
  {error?<View style={s.notice}><Text accessibilityLiveRegion="polite" style={s.body}>{error}</Text><GameButton compact title="Refresh" disabled={busy} onPress={()=>refresh().catch(()=>{})}/></View>:null}
  {!view&&!error?<Text style={{color:C.muted}}>Loading loadouts…</Text>:null}
  {view?<View accessibilityRole="tablist" style={s.tabs}>{view.slots.map(item=><View key={item.slot} style={[s.tab,visibleSlot===item.slot&&s.selectedTab]}>
   <Pressable accessibilityRole="tab" accessibilityLabel={item.name??`Loadout ${item.slot+1}`} accessibilityState={{selected:visibleSlot===item.slot}} style={s.tabChoice} onPress={()=>{setVisibleSlot(item.slot);setMenu(null);}}><Text numberOfLines={1} style={s.name}>{item.name??`Loadout ${item.slot+1}`}</Text><Text style={s.muted}>{!item.allowed?'Locked':view.activeSlot===item.slot?'Active':item.tree?'Saved':'Empty'}</Text></Pressable>
   {item.tree?<View ref={node=>{menuTarget.current[item.slot]=node;}} collapsable={false}><Pressable accessibilityRole="button" accessibilityLabel={`Options for ${item.name??`Loadout ${item.slot+1}`}`} style={s.dots} onPress={()=>openMenu(item.slot)}><Text style={s.dotsText}>⋮</Text></Pressable></View>:null}
  </View>)}</View>:null}
  {view&&visible?<View key={visible.slot} style={[s.card,view.activeSlot===visible.slot&&s.activeCard]}>
   {(() => {const item=visible;return <>
   <View style={s.header}>
    <Text style={[s.name,s.flex]}>{item.name??'Empty loadout'}</Text>
    <Text style={view.activeSlot===item.slot&&item.allowed?s.good:s.muted}>{!item.allowed?'Locked':view.activeSlot===item.slot?'Active':item.tree?'Saved':'Empty'}</Text>
   </View>
   {item.tree?<><View style={s.header}><Text style={s.muted}>{item.skillCount} skills</Text><Text style={s.body}>{item.tree.pointsSpent}/{item.tree.pointsTotal} points</Text></View>
    <View style={s.track} accessibilityRole="progressbar" accessibilityLabel={item.tree.pointsSpent+' of '+item.tree.pointsTotal+' passive points'} accessibilityValue={{min:0,max:100,now:Math.floor(Math.max(0,Math.min(100,item.tree.pointsTotal?100*item.tree.pointsSpent/item.tree.pointsTotal:0)))}}><View style={{height:4,backgroundColor:C.accent,width:`${Math.max(0,Math.min(100,item.tree.pointsTotal?100*item.tree.pointsSpent/item.tree.pointsTotal:0))}%` as `${number}%`}}/></View>
    {item.extrasIssue?<Text style={s.warning}>{item.extrasIssue==='extras_unresolved'?'Set up faith & companions.':'Review saved choices.'}</Text>:null}
    <View style={[s.actions,compact&&s.stack]}>
     {!saveOnly&&item.gear&&view.gearOptions?<GameButton compact tone="secondary" style={s.flex} title="Equipment" disabled={busy||!!error||view.busy||extrasSlot!==null||skillsSlot!==null||gearSlot!==null} onPress={()=>setGearSlot(item.slot)}/>:null}
     <GameButton compact tone="secondary" style={s.flex} title="Stats" accessibilityLabel="Open stat tree" disabled={busy||!!error||extrasSlot!==null||skillsSlot!==null||gearSlot!==null} onPress={()=>setSlot(item.slot)}/>
     {item.skills&&view.skillOptions?<GameButton compact tone="secondary" style={s.flex} title="Abilities" accessibilityLabel="Open ability choices" disabled={busy||!!error||view.busy||extrasSlot!==null||skillsSlot!==null||gearSlot!==null} onPress={()=>setSkillsSlot(item.slot)}/>:null}
    </View>
    {!saveOnly&&view.extrasOptions?<View style={s.extras}><Text style={s.muted}>Saved with this loadout</Text>
     <Pressable accessibilityRole="button" accessibilityLabel="Choose Faith" disabled={busy||view.busy||!!error} onPress={()=>{setExtrasField(null);setExtrasSlot(item.slot);}} style={s.extraRow}><Text style={s.body}>Faith</Text><Text numberOfLines={1} style={s.extraValue}>{item.extras?Object.keys(item.extras.faith).length+' selected':'Choose'}  ›</Text></Pressable>
     <Pressable accessibilityRole="button" accessibilityLabel="Choose pet" disabled={busy||view.busy||!!error} onPress={()=>{setExtrasField('pet');setExtrasSlot(item.slot);}} style={s.extraRow}><Text style={s.body}>Pet</Text><Text numberOfLines={1} style={s.extraValue}>{view.extrasOptions.pets.find(x=>x.id===item.extras?.petId)?.label??'None'}  ›</Text></Pressable>
     <Pressable accessibilityRole="button" accessibilityLabel="Choose companion" disabled={busy||view.busy||!!error} onPress={()=>{setExtrasField('companion');setExtrasSlot(item.slot);}} style={s.extraRow}><Text style={s.body}>Companion</Text><Text numberOfLines={1} style={s.extraValue}>{view.extrasOptions.companions.find(x=>x.id===item.extras?.companionId)?.label??'None'}  ›</Text></Pressable>
    </View>:null}
    {gearSlot===item.slot&&item.gear&&view.gearOptions?<ChoiceLoadoutGearV2 key={item.slot+'|'+view.revision} initial={item.gear} options={view.gearOptions} busy={busy} locked={view.busy} needsRecovery={!!error} onRecover={async()=>{try{await refresh();setGearSlot(null);}catch{/* keep recovery visible */}}} onCancel={()=>setGearSlot(null)} onSave={async selected=>{await saveAndActivate({action:'gear',slot:item.slot,expectedRevision:view.revision,selected},item.slot);setGearSlot(null);}}/>:null}
    {skillsSlot===item.slot&&item.skills&&view.skillOptions?<ChoiceLoadoutSkillsV2 key={item.slot+'|'+view.revision} initial={item.skills} options={view.skillOptions} busy={busy} locked={view.busy} initialTab={initialSection==='talents'?'talents':'skills'} needsRecovery={!!error} onRecover={async()=>{try{await refresh();setSkillsSlot(null);}catch{/* keep recovery visible */}}} onCancel={()=>setSkillsSlot(null)} onSave={async selected=>{await saveAndActivate({action:'skills',slot:item.slot,expectedRevision:view.revision,selected},item.slot);setSkillsSlot(null);}}/>:null}
    {extrasSlot===item.slot&&view.extrasOptions?<ChoiceLoadoutExtrasV2 key={item.slot+'|'+view.revision+'|'+extrasField} initialField={extrasField} initial={item.extras??null} options={view.extrasOptions} active={view.activeSlot===item.slot} busy={busy} locked={view.busy} needsRecovery={!!error} onRecover={async()=>{try{await refresh();setExtrasSlot(null);}catch{/* keep recovery visible */}}} onCancel={()=>setExtrasSlot(null)} onSave={async selected=>{await saveAndActivate({action:'extras',slot:item.slot,expectedRevision:view.revision,selected},item.slot);setExtrasSlot(null);}}/>:null}</>:<><Text style={s.muted}>{item.allowed?'No saved build.':'Build retained while locked.'}</Text>{item.allowed&&view.skillOptions?<GameButton compact title={saveOnly?'Create test build':'Create build'} disabled={busy||!!error||view.busy||createSlot!==null} onPress={()=>setCreateSlot(item.slot)}/>:null}</>}
   {createSlot===item.slot&&view.skillOptions&&!item.tree?<ChoiceLoadoutSkillsV2 key={'create-'+item.slot+'|'+view.revision} creating initial={{specializationId:null,capstoneId:null,activeSkills:[],talentRanks:{},signaturePassiveIds:[]}} options={view.skillOptions} busy={busy} locked={view.busy} needsRecovery={!!error} onCancel={()=>setCreateSlot(null)} onRecover={async()=>{try{await refresh();setCreateSlot(null);}catch{/* keep recovery visible */}}} onSave={async skills=>{try{await saveAndActivate({action:'create',slot:item.slot,expectedRevision:view.revision,name:'Combat',skills,gear:{}},item.slot);setCreateSlot(null);if(initialSection==='stats')setSlot(item.slot);if(initialSection==='skills'||initialSection==='talents')setSkillsSlot(item.slot);}catch{/* show recovery */}}}/>:null}
   </>})()}
  </View>:null}
  <Modal visible={!!menu} transparent animationType="fade" onRequestClose={()=>setMenu(null)}><Pressable style={s.menuBackdrop} accessibilityLabel="Close loadout options" onPress={()=>setMenu(null)}/>{menu&&view?<View style={[s.menu,{left:menu.x,top:menu.y}]}><Pressable accessibilityRole="button" style={s.menuAction} disabled={saveOnly||busy||view.busy||!view.slots.find(x=>x.slot===menu.slot)?.activationAllowed} onPress={()=>{const target=menu.slot;setMenu(null);void execute({action:'activate',slot:target,expectedRevision:view.revision}).catch(()=>{});}}><Text style={s.body}>Select as active</Text></Pressable><Pressable accessibilityRole="button" style={s.menuAction} onPress={()=>{setSlot(menu.slot);setMenu(null);}}><Text style={s.body}>Edit Stats</Text></Pressable><Pressable accessibilityRole="button" style={s.menuAction} disabled={busy||view.busy} onPress={()=>{setSkillsSlot(menu.slot);setMenu(null);}}><Text style={s.body}>Edit Skills</Text></Pressable></View>:null}</Modal>
  {!error?<GameButton compact title="Refresh" tone="secondary" disabled={busy||extrasSlot!==null||skillsSlot!==null||gearSlot!==null} onPress={()=>refresh().catch(()=>{})}/>:null}
  <GameButton title="Back" tone="secondary" disabled={busy||extrasSlot!==null||skillsSlot!==null||gearSlot!==null} onPress={leave}/>
  {tree&&slot!==null?(constellation?(matching?<View style={s.root}><GameButton compact tone="secondary" title="Close stats" disabled={busy} onPress={()=>{if(!pending.current){setSlot(null);void refresh().catch(()=>{});}}}/><StatTreeBoardV2 key={repository.characterId+'|'+slot} classId={tree.classId as ClassId} level={tree.level} taken={picked} blocked={busy||!!error||tree.busy} onChange={changeConstellation} onSave={()=>{if(view?.activeSlot!==slot)void execute({action:'activate',slot,expectedRevision:view?.revision??tree.revision}).catch(()=>{});}} confirmedTotals={confirmedTreeDisplayTotalsV2(tree.effects)} confirmedEffects={tree.effects}/></View>:<Text style={s.warning}>Stat tree version mismatch. Update the game before editing.</Text>):<PassiveTreeV2Modal key={slot} visible tree={tree} onClose={()=>{if(!pending.current){setSlot(null);void refresh().catch(()=>{});}}} onMutate={mutate} onRefresh={()=>refresh().then(()=>undefined)}/>):null}
 </View>;
}

const styles=(C:ThemeColors)=>StyleSheet.create({root:{padding:spacing.sm,gap:spacing.sm},header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:spacing.sm,flexWrap:'wrap'},title:{...typography.title,color:gameplayAccentV2(C,'combat')},name:{...typography.bodyStrong,color:C.text},body:{...typography.bodyStrong,color:C.text},muted:{...typography.caption,color:C.muted},good:{...typography.bodyStrong,color:C.good},warning:{...typography.caption,color:C.warning},tabs:{flexDirection:'row',gap:6},tab:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.stage},selectedTab:{borderColor:C.selectionLine,backgroundColor:C.selection},tabChoice:{flex:1,minWidth:0,minHeight:52,justifyContent:'center',paddingHorizontal:10},dots:{width:44,minHeight:48,alignItems:'center',justifyContent:'center'},dotsText:{fontSize:24,color:C.accent},menuBackdrop:{position:'absolute',top:0,bottom:0,left:0,right:0,backgroundColor:'transparent'},menu:{position:'absolute',width:180,padding:4,borderWidth:1,borderColor:C.lineStrong,borderRadius:radii.sm,backgroundColor:C.panel2,elevation:9,shadowColor:'#000',shadowOpacity:.5,shadowRadius:12},menuAction:{minHeight:44,justifyContent:'center',paddingHorizontal:12},card:{padding:spacing.md,gap:spacing.sm,borderBottomWidth:1,borderColor:C.line},activeCard:{borderLeftWidth:3,borderLeftColor:C.selectionLine,backgroundColor:C.panel},extras:{gap:2,padding:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:radii.sm},extraRow:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderTopWidth:1,borderTopColor:C.line},extraValue:{...typography.caption,color:C.muted,flexShrink:1,textAlign:'right'},flex:{flex:1,minWidth:0},track:{height:4,borderRadius:2,overflow:'hidden',backgroundColor:C.stage},actions:{flexDirection:'row',gap:spacing.sm},stack:{flexDirection:'column'},notice:{padding:spacing.sm,gap:spacing.xs,borderRadius:radii.sm,backgroundColor:C.warningSurface}});
