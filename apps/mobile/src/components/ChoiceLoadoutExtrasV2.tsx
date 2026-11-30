/** Private loadout-specific auxiliary choices. No local grants or stat changes. */
import React,{useState} from 'react';
import {ScrollView,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {useGameTheme} from '../theme/ThemeContext';
import type {LoadoutExtrasV2,LoadoutExtrasOptionsV2} from '../core/choice-loadout-repository-v2';
export function ChoiceLoadoutExtrasV2({initial,options,busy,onSave,onCancel}:{initial:LoadoutExtrasV2|null;options:LoadoutExtrasOptionsV2;busy:boolean;onSave:(selected:LoadoutExtrasV2)=>Promise<void>;onCancel:()=>void}){
 const C=useGameTheme();
 const [draft,setDraft]=useState<LoadoutExtrasV2>(()=>initial?{...initial,faith:{...initial.faith}}:{faith:{},petId:null,companionId:null});
 const [confirmed,setConfirmed]=useState(initial!==null);
 const categories=[...new Set([...options.faith.map(x=>x.category),...Object.keys(draft.faith)])].sort();
 const valid=Object.entries(draft.faith).every(([category,id])=>options.faith.some(x=>x.category===category&&x.id===id))&&(draft.petId===null||options.pets.some(x=>x.id===draft.petId))&&(draft.companionId===null||options.companions.some(x=>x.id===draft.companionId));
 const chooseFaith=(category:string,id:string|null)=>{setDraft(d=>{const faith={...d.faith};if(id===null)delete faith[category];else faith[category]=id;return {...d,faith};});};
 const row={flexDirection:'row' as const,flexWrap:'wrap' as const,gap:6};
 return <View style={{gap:8,padding:8,borderWidth:1,borderColor:C.lineStrong,borderRadius:8}}>
  <Text style={{color:C.text,fontWeight:'700'}}>Faith, pet & companion</Text>
  <Text style={{color:C.muted}}>Only selections are saved here. Ownership and progression remain shared.</Text>
  {!confirmed?<><Text style={{color:C.warning}}>This preset has no saved selections yet. Review the choices before saving. Nothing is changed until you confirm.</Text><GameButton compact tone="secondary" title="Confirm new selection" onPress={()=>setConfirmed(true)} disabled={busy}/></>:null}
  <ScrollView nestedScrollEnabled style={{maxHeight:320}} contentContainerStyle={{gap:10}}>
   {categories.map(category=><View key={category} style={{gap:5}}>
    <Text style={{color:C.text,fontWeight:'600'}}>{category}</Text>
    {draft.faith[category]&&!options.faith.some(x=>x.category===category&&x.id===draft.faith[category])?<Text style={{color:C.warning}}>Saved blessing unavailable. Select another or clear it.</Text>:null}
    <View style={row}><GameButton compact tone="secondary" selected={!draft.faith[category]} title="None" disabled={busy} onPress={()=>chooseFaith(category,null)}/>{options.faith.filter(x=>x.category===category).map(x=><GameButton key={x.id} compact tone="secondary" selected={draft.faith[category]===x.id} title={x.label} disabled={busy} onPress={()=>chooseFaith(category,x.id)}/>)}</View>
   </View>)}
   <Text style={{color:C.text,fontWeight:'600'}}>Pet</Text>
   {draft.petId&&!options.pets.some(x=>x.id===draft.petId)?<Text style={{color:C.warning}}>Saved pet unavailable.</Text>:null}
   <View style={row}><GameButton compact tone="secondary" title="None" selected={draft.petId===null} disabled={busy} onPress={()=>setDraft(d=>({...d,petId:null}))}/>{options.pets.map(x=><GameButton key={x.id} compact tone="secondary" title={x.label} selected={draft.petId===x.id} disabled={busy} onPress={()=>setDraft(d=>({...d,petId:x.id}))}/>)}</View>
   <Text style={{color:C.text,fontWeight:'600'}}>Companion</Text>
   {draft.companionId&&!options.companions.some(x=>x.id===draft.companionId)?<Text style={{color:C.warning}}>Saved companion unavailable.</Text>:null}
   <View style={row}><GameButton compact tone="secondary" title="None" selected={draft.companionId===null} disabled={busy} onPress={()=>setDraft(d=>({...d,companionId:null}))}/>{options.companions.map(x=><GameButton key={x.id} compact tone="secondary" title={x.label+(x.available?'':' · Busy')} selected={draft.companionId===x.id} disabled={busy} onPress={()=>setDraft(d=>({...d,companionId:x.id}))}/>)}</View>
   <Text style={{color:C.muted}}>A busy companion can remain saved in an inactive preset, but cannot be activated until available.</Text>
  </ScrollView>
  <GameButton title="Save selections" disabled={busy||!confirmed||!valid} onPress={()=>onSave(draft)}/>
  <GameButton compact tone="secondary" title="Cancel" disabled={busy} onPress={onCancel}/>
 </View>;
}
