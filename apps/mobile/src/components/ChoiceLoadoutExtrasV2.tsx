/** Private, compact loadout-specific auxiliary editor. No local grants. */
import React,{useMemo,useState} from 'react';
import {FlatList,Modal,Pressable,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {GameButton} from './GameButton';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {StatStripV2} from './GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,spacing,typography,touchTargetMin,type ThemeColors} from '../theme/theme';
import type {LoadoutExtrasV2,LoadoutExtrasOptionsV2} from '../core/choice-loadout-repository-v2';
type Field={kind:'faith';category:string}|{kind:'pet'}|{kind:'companion'};
type Option={id:string|null;label:string;available:boolean};
const equal=(a:LoadoutExtrasV2,b:LoadoutExtrasV2)=>a.petId===b.petId&&a.companionId===b.companionId&&Object.keys(a.faith).length===Object.keys(b.faith).length&&Object.entries(a.faith).every(([k,v])=>b.faith[k]===v);
const empty:LoadoutExtrasV2={faith:{},petId:null,companionId:null};
export function ChoiceLoadoutExtrasV2({initial,options,busy,onSave,onCancel,onRecover,needsRecovery=false,active=false,locked=false,initialField=null}:{initial:LoadoutExtrasV2|null;options:LoadoutExtrasOptionsV2;busy:boolean;onSave:(selected:LoadoutExtrasV2)=>Promise<void>;onCancel:()=>void;onRecover?:()=>Promise<void>;needsRecovery?:boolean;active?:boolean;locked?:boolean;initialField?:'pet'|'companion'|null}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{width,fontScale}=useWindowDimensions();
 const compact=width<360||fontScale>1.2;
 const [draft,setDraft]=useState<LoadoutExtrasV2>(()=>initial?{...initial,faith:{...initial.faith}}:{...empty,faith:{}});
 const [field,setField]=useState<Field|null>(initialField?{kind:initialField}:null),[search,setSearch]=useState(''),[discard,setDiscard]=useState(false),[confirmNew,setConfirmNew]=useState(false);
 const categories=[...new Set([...options.faith.map(x=>x.category),...Object.keys(draft.faith)])].sort();
 const faithCount=categories.filter(category=>!!draft.faith[category]&&options.faith.some(o=>o.category===category&&o.id===draft.faith[category])).length;
 const fields:Field[]=[...categories.map(category=>({kind:'faith' as const,category})),{kind:'pet'},{kind:'companion'}];
 const choices=(f:Field):Option[]=>[{id:null,label:'None',available:true},...(f.kind==='faith'?options.faith.filter(x=>x.category===f.category).map(x=>({...x,available:true})):f.kind==='pet'?options.pets.map(x=>({...x,available:true})):options.companions)];
 const selected=(f:Field)=>f.kind==='faith'?draft.faith[f.category]??null:f.kind==='pet'?draft.petId:draft.companionId;
 const label=(f:Field)=>f.kind==='faith'?f.category.replace(/_/g,' '):f.kind==='pet'?'Pet':'Companion';
 const invalid=fields.some(f=>!choices(f).some(o=>o.id===selected(f)&&(o.available||!active)));
 const dirty=!equal(draft,initial??empty),blocked=busy||needsRecovery||locked;
 const requestClose=()=>{if(busy)return;if(field){setField(null);setSearch('');return;}if(dirty)setDiscard(true);else onCancel();};
 const choose=(f:Field,id:string|null)=>{setDraft(d=>{if(f.kind==='faith'){const faith={...d.faith};if(id===null)delete faith[f.category];else faith[f.category]=id;return {...d,faith};}return f.kind==='pet'?{...d,petId:id}:{...d,companionId:id};});setField(null);setSearch('');};
 const filtered=field?choices(field).filter(o=>o.id===null||o.id===selected(field)||o.label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())):[];
 return <Modal visible presentationStyle="fullScreen" allowSwipeDismissal={false} onRequestClose={requestClose}>
  <SafeAreaView style={s.safe} edges={['top','bottom','left','right']} accessibilityViewIsModal>
   <View style={s.header}><GameButton compact tone="secondary" title="Back" disabled={busy} onPress={requestClose}/><Text accessibilityRole="header" style={[s.title,s.flex]}>{field?label(field):'Faith, pets & companions'}</Text></View>
   {locked?<Text style={s.warning}>Changes locked during combat.</Text>:null}
   {needsRecovery?<View style={s.notice}><Text style={s.body} accessibilityLiveRegion="polite">Save not confirmed. Refresh saved choices.</Text>{onRecover?<GameButton compact title="Recover" disabled={busy} onPress={onRecover}/>:null}</View>:null}
   {!field?<StatStripV2 domain="magic" items={[{label:'Blessings selected',value:faithCount+'/'+categories.length},{label:'Pet',value:draft.petId?'Selected':'None'},{label:'Companion',value:draft.companionId?'Selected':'None'}]}/>:null}
   {field?<><TextInput accessibilityLabel="Search choices" placeholder="Search…" placeholderTextColor={C.muted} value={search} onChangeText={setSearch} autoCorrect={false} style={s.search}/><FlatList showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" data={filtered} keyExtractor={o=>o.id===null?'none':'id:'+o.id} renderItem={({item:o})=>{
    const checked=o.id===selected(field),disabled=blocked||active&&!o.available;
    return <Pressable accessibilityRole="radio" accessibilityState={{checked,disabled}} accessibilityLabel={o.label+(o.available?'':', busy')} disabled={disabled} onPress={()=>choose(field,o.id)} style={[s.option,checked&&s.selected,disabled&&{opacity:.55}]}><Text style={[s.body,s.flex]}>{o.label}</Text>{!o.available?<Text style={s.warning}>Busy</Text>:null}<Text style={checked?s.good:s.muted}>{checked?'✓':'○'}</Text></Pressable>;
   }} ListEmptyComponent={<Text style={s.muted}>No matching choices.</Text>}/></>:
   <FlatList showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} data={fields} keyExtractor={f=>f.kind==='faith'?'faith:'+f.category:f.kind} keyboardShouldPersistTaps="handled" ListHeaderComponent={<Text style={s.muted}>One blessing per available category. These selections belong to this loadout.{!initial?' Choose or leave each category empty.':''}</Text>} renderItem={({item:f,index})=>{
    const value=choices(f).find(o=>o.id===selected(f)),issue=!value||active&&!value.available;
    return <View style={{gap:4}}>{(index===0||f.kind!=='faith')?<Text accessibilityRole="header" style={[s.section,{color:gameplayAccentV2(C,f.kind==='faith'?'magic':'companions')}]}>{f.kind==='faith'?'Faith':f.kind==='pet'?'Pet':'Companion'}</Text>:null}<Pressable accessibilityRole="button" accessibilityLabel={label(f)+', '+(value?.label??'Unavailable')} accessibilityState={{disabled:blocked}} disabled={blocked} onPress={()=>{setField(f);setSearch('');}} style={[s.option,compact&&{flexWrap:'wrap'}]}><View style={s.flex}><Text style={s.body}>{f.kind==='faith'?label(f):value?.label??'Unavailable'}</Text>{f.kind==='faith'?<Text style={issue?s.warning:s.muted}>{value?.label??'Unavailable'}</Text>:null}</View>{issue?<Text style={s.warning}>Review</Text>:value&&!value.available?<Text style={s.warning}>Busy</Text>:null}<Text style={s.muted}>›</Text></Pressable></View>;
   }} contentContainerStyle={{gap:6,paddingBottom:8}}/>}
   {!field?<View style={s.footer}>
    {invalid?<Text style={s.warning}>Review unavailable choices.</Text>:null}
    {discard?<><Text style={s.body}>Discard unsaved choices?</Text><View style={s.actions}><GameButton compact tone="secondary" title="Keep editing" style={s.flex} onPress={()=>setDiscard(false)}/><GameButton compact tone="danger" title="Discard" style={s.flex} onPress={onCancel}/></View></>:confirmNew?<><Text style={s.body}>Save these choices, including None?</Text><View style={s.actions}><GameButton compact tone="secondary" title="Cancel" style={s.flex} disabled={busy} onPress={()=>setConfirmNew(false)}/><GameButton title="Confirm" style={s.flex} disabled={blocked||invalid} onPress={()=>onSave(draft)}/></View></>:<GameButton title="Save choices" disabled={blocked||invalid||!!initial&&!dirty} onPress={()=>initial?onSave(draft):setConfirmNew(true)}/>}
   </View>:null}
  </SafeAreaView>
 </Modal>;
}
const styles=(C:ThemeColors)=>StyleSheet.create({safe:{flex:1,backgroundColor:C.bg,paddingHorizontal:spacing.md,gap:spacing.sm},header:{flexDirection:'row',alignItems:'center',gap:spacing.sm},title:{...typography.title,color:C.text},flex:{flex:1,minWidth:0},body:{...typography.bodyStrong,color:C.text},muted:{...typography.caption,color:C.muted},warning:{...typography.caption,color:C.warning},good:{...typography.bodyStrong,color:C.good},section:{...typography.bodyStrong,marginTop:spacing.sm},option:{minHeight:touchTargetMin,padding:spacing.sm,borderBottomWidth:1,borderColor:C.line,flexDirection:'row',alignItems:'center',gap:spacing.sm},selected:{borderLeftWidth:3,borderLeftColor:C.selectionLine,backgroundColor:C.selection},search:{minHeight:touchTargetMin,...typography.body,color:C.text,backgroundColor:C.inputBg,borderColor:C.lineStrong,borderWidth:1,borderRadius:radii.sm,paddingHorizontal:spacing.md},footer:{gap:spacing.sm,paddingVertical:spacing.sm,borderTopWidth:1,borderColor:C.line},actions:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm},notice:{gap:spacing.xs,padding:spacing.sm,backgroundColor:C.warningSurface,borderRadius:radii.sm}});
