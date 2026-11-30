/** Hidden host, injected authenticated repository only. No live navigation. */
import React,{useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import {ChoiceLoadoutExtrasV2} from './ChoiceLoadoutExtrasV2';
import {GameButton} from './GameButton';
import {PassiveTreeV2Modal,type PassiveTreeCommandV2} from './PassiveTreeV2Modal';
import {useGameTheme} from '../theme/ThemeContext';
import type {ChoiceLoadoutRepositoryV2,LoadoutSlotV2,LoadoutViewV2,LoadoutActionV2} from '../core/choice-loadout-repository-v2';
export function ChoiceLoadoutV2Preview({repository,onClose}:{repository:ChoiceLoadoutRepositoryV2;onClose:()=>void}){
 // Remount the whole controller on session/character/repository changes.
 return <LoadoutHost key={repository.accountId+'|'+repository.characterId+'|'+repository.version} repository={repository} onClose={onClose}/>;
}
function LoadoutHost({repository,onClose}:{repository:ChoiceLoadoutRepositoryV2;onClose:()=>void}){
 const C=useGameTheme(),[loaded,setLoaded]=useState<{repository:ChoiceLoadoutRepositoryV2;view:LoadoutViewV2}|null>(null),[slot,setSlot]=useState<LoadoutSlotV2|null>(null),[extrasSlot,setExtrasSlot]=useState<LoadoutSlotV2|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const view=loaded?.repository===repository?loaded.view:null;
 const pending=useRef(false),epoch=useRef(0);
 async function run(work:()=>Promise<LoadoutViewV2>){
  if(pending.current)throw Error('loadout_pending');
  const generation=epoch.current;pending.current=true;setBusy(true);setError('');
  try{const next=await work();if(epoch.current===generation){setLoaded({repository,view:next});setSlot(s=>s!==null&&next.slots.some(x=>x.slot===s&&x.tree)?s:null);setExtrasSlot(s=>s!==null&&next.extrasOptions&&next.slots.some(x=>x.slot===s&&x.tree)?s:null);} }
  catch(e){if(epoch.current===generation)setError('Loadout unavailable. Refresh to recover or review pending changes.');throw e;}
  finally{if(epoch.current===generation){pending.current=false;setBusy(false);}}
 }
 const refresh=()=>run(()=>repository.refresh());
 useEffect(()=>{epoch.current++;pending.current=false;setLoaded(null);setSlot(null);setExtrasSlot(null);void refresh().catch(()=>{});return()=>{epoch.current++;};},[repository]);
 const execute=(request:LoadoutActionV2)=>run(()=>repository.execute(request));
 const chosen=view?.slots.find(s=>s.slot===slot);
 const tree=chosen?.tree;
 const mutate=(command:PassiveTreeCommandV2)=>{
  if(slot===null||!tree||command.characterId!==tree.characterId||command.policyVersion!==tree.version||command.expectedRevision!==tree.revision)throw Error('loadout_tree_scope');
  return execute({action:'tree',slot,expectedRevision:command.expectedRevision,operation:command.operation});
 };
 return <View style={{padding:12,gap:8}}>
  <Text style={{color:C.text,fontSize:18,fontWeight:'700'}}>Combat loadouts</Text>
  <Text style={{color:C.muted}}>Each preset has its own skill choices and passive points. Only the active build affects combat.</Text>
  {view?.busy?<Text style={{color:C.warning}}>Finish the active encounter before changing your build.</Text>:null}
  {error?<Text style={{color:C.warning}}>{error}</Text>:null}
  {!view&&!error?<Text style={{color:C.muted}}>Loading loadouts…</Text>:null}
  {view?.slots.map(s=><View key={s.slot} style={{padding:10,borderWidth:1,borderColor:view.activeSlot===s.slot?C.accent:C.lineStrong,borderRadius:8,gap:6}}>
   <View style={{flexDirection:'row',justifyContent:'space-between',gap:6}}>
    <Text style={{color:C.text,fontWeight:'700',flex:1}} numberOfLines={1}>{s.name??'Empty loadout'}</Text>
    <Text style={{color:view.activeSlot===s.slot?C.accent:C.muted}}>{!s.allowed?'Locked':view.activeSlot===s.slot?'Active':'Saved'}</Text>
   </View>
   {s.tree?<><Text style={{color:C.muted}}>{s.skillCount} skills · {s.tree.pointsSpent}/{s.tree.pointsTotal} passive points</Text>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
     <GameButton compact tone="secondary" title="Inspect tree" disabled={busy||!!error||extrasSlot!==null} onPress={()=>setSlot(s.slot)}/>
     {view.extrasOptions?<GameButton compact tone="secondary" title="Faith, pet & companion" disabled={busy||!!error||view.busy||extrasSlot!==null} onPress={()=>setExtrasSlot(s.slot)}/>:null}
     {view.activeSlot!==s.slot?<GameButton compact title="Activate" disabled={busy||!!error||extrasSlot!==null||!s.activationAllowed} onPress={()=>execute({action:'activate',slot:s.slot,expectedRevision:view.revision}).catch(()=>{})}/>:null}
    </View>{s.extrasIssue?<Text style={{color:C.warning}}>{s.extrasIssue==='extras_unresolved'?'Review faith, pet and companion before activating.':'Saved auxiliary selection needs review.'}</Text>:null}
    {extrasSlot===s.slot&&view.extrasOptions?<ChoiceLoadoutExtrasV2 key={s.slot+'|'+view.revision} initial={s.extras??null} options={view.extrasOptions} busy={busy||view.busy||!!error} onCancel={()=>setExtrasSlot(null)} onSave={async selected=>{await execute({action:'extras',slot:s.slot,expectedRevision:view.revision,selected});setExtrasSlot(null);}}/>:null}</>:<Text style={{color:C.muted}}>{s.allowed?'Save a build before editing its tree.':'Saved choices remain intact while locked.'}</Text>}
  </View>)}
  <GameButton title="Refresh" tone="secondary" disabled={busy} onPress={()=>refresh().catch(()=>{})}/>
  <GameButton title="Back" tone="secondary" disabled={busy||extrasSlot!==null} onPress={onClose}/>
  {tree&&slot!==null?<PassiveTreeV2Modal key={slot} visible tree={tree} onClose={()=>{if(!pending.current)setSlot(null);}} onMutate={mutate} onRefresh={refresh}/>:null}
 </View>;
}
