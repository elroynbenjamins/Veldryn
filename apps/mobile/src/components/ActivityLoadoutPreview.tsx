/** Local-only UI design QA. Never reads or changes a player save.
 * The existing pure route review determines the candidate at a simulated boundary. */
import {useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {reviewMobileLayoutV2,reviewGridCellWidthV2} from '../core/mobile-layout-v2-review';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography,touchTargetMin} from '../theme/theme';
import {ACTIVITY_LOADOUT_GEAR_SLOTS} from '../core/activity-loadout-editor-review';
import {reviewActivityLoadoutRoute,type ActivityLoadoutCategory} from '../core/activity-loadout-routing-review';
import {GatheringBonusReviewPanel} from './GatheringBonusReviewPanel';
import type {GatheringBonusDisplayInput} from '../core/gathering-bonus-display-review';
import {GameButton} from './GameButton';
import {GameModalSurface,GameModalHeader} from './GameModalSurface';
import {SectionV2,StatStripV2,TabsV2} from './GameUiV2';
const categories=['combat','mining','woodcutting','fishing','herbalism'] as const;
type Category=ActivityLoadoutCategory;
type Draft={category:Category|'manual';name:string;gear:Record<string,string>;pet:string;faith:Record<string,string>};
type EditTab='gear'|'extras';
type ActivePreview={category:Category;decision:ReturnType<typeof reviewActivityLoadoutRoute>['decision'];slotIndex:number|null;snapshot:Draft|null};
const label=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const groups=['Combat','Gathering','Production','Experience'];
const initial=():Draft[]=>categories.map(category=>({category,name:label(category),gear:{},pet:'None',faith:{}}));
const copy=(d:Draft):Draft=>({...d,gear:{...d.gear},faith:{...d.faith}});
const gearExamples=['None','Example Common','Example Epic'];
const faithExamples:Record<string,string[]>={Combat:['None','Ember Vow','Ward of Stone'],Gathering:['None','Verdant Whisper',"Nature's Covenant"],Production:['None',"Artisan's Prayer"],Experience:['None','Lantern of Wisdom']};
function gatheringDemo(draft:Draft|null):GatheringBonusDisplayInput|null{
 if(!draft||draft.category==='combat'||draft.category==='manual'||draft.category==='herbalism')return null;
 const pieces=Object.values(draft.gear).filter(value=>value==='Example Common'||value==='Example Epic');
 return {skill:draft.category,matchingSetPieces:pieces.length,gearRatingBps:pieces.reduce((sum,value)=>sum+(value==='Example Epic'?1500:1000),0)};
}
const presetId=(index:number)=>'preview-'+index;
function routeFor(drafts:readonly Draft[],slots:number,auto:boolean,category:Category){
 return reviewActivityLoadoutRoute({slotCount:slots,autoSwitch:auto,activity:category,
  bindings:drafts.flatMap((d,i)=>d.category==='manual'?[]:[{slotIndex:i,presetId:presetId(i),category:d.category}]),
  availablePresets:drafts.map((_,i)=>({id:presetId(i),slotIndex:i}))});
}
const gearCount=(d:Draft)=>Object.values(d.gear).filter(v=>v!=='None').length;
export function ActivityLoadoutPreview({hideHeading=false}:{hideHeading?:boolean}={}){
 const C=useGameTheme(),{width,height,fontScale}=useWindowDimensions();
 const layout=reviewMobileLayoutV2(width,height,fontScale);
 const [gearWidth,setGearWidth]=useState(0);
 const cellWidth=reviewGridCellWidthV2(gearWidth||Math.max(0,width-56),layout.gearColumns,spacing.xs);
 const [slots,setSlots]=useState(3),[auto,setAuto]=useState(true),[drafts,setDrafts]=useState(initial);
 const [active,setActive]=useState<ActivePreview|null>(null),[target,setTarget]=useState<Category>('mining'),[editing,setEditing]=useState<number|null>(null);
 const [draft,setDraft]=useState<Draft|null>(null),[picker,setPicker]=useState<string|null>(null),[tab,setTab]=useState<EditTab>('gear'),[discard,setDiscard]=useState(false);
 const route=routeFor(drafts,slots,auto,target);
 const dirty=editing!==null&&draft!==null&&JSON.stringify(draft)!==JSON.stringify(drafts[editing]);
 const clear=()=>{setEditing(null);setDraft(null);setPicker(null);setDiscard(false);};
 const edit=(index:number)=>{if(index>=slots)return;setDraft(copy(drafts[index]));setEditing(index);setPicker(null);setTab('gear');setDiscard(false);};
 const close=()=>{if(picker){setPicker(null);return;}if(dirty)setDiscard(true);else clear();};
 const save=()=>{if(editing===null||editing>=slots||!draft||!draft.name.trim()||draft.category!=='manual'&&drafts.some((d,i)=>i!==editing&&d.category===draft.category))return;setDrafts(old=>old.map((row,i)=>i===editing?{...copy(draft),name:draft.name.trim()}:row));clear();};
 const launch=()=>{const result=routeFor(drafts,slots,auto,target);if(result.decision==='locked'||result.decision==='missing')return;const index=result.presetId?drafts.findIndex((_,i)=>presetId(i)===result.presetId):-1;setActive({category:target,decision:result.decision,slotIndex:index>=0?index:null,snapshot:index>=0?copy(drafts[index]):null});};
 const options=picker==='category'?['manual',...categories.filter(category=>!drafts.some((row,i)=>i!==editing&&row.category===category))]:picker==='pet'?['None','Example gathering pet','Example combat pet']:picker?.startsWith('faith:')?faithExamples[picker.slice(6)]??[]:gearExamples;
 const choose=(value:string)=>{if(!draft||!picker)return;if(picker==='category')setDraft({...draft,category:value as Draft['category']});else if(picker==='pet')setDraft({...draft,pet:value});else if(picker.startsWith('faith:')){const faith={...draft.faith};if(value==='None')delete faith[picker.slice(6)];else faith[picker.slice(6)]=value;setDraft({...draft,faith});}else{const gear={...draft.gear};if(value==='None')delete gear[picker];else gear[picker]=value;setDraft({...draft,gear});}setPicker(null);};
 const activeBonuses=gatheringDemo(active?.snapshot??null),draftBonuses=gatheringDemo(draft);
 const routeLabel=route.decision==='candidate'?'Assigned loadout will apply':route.decision==='locked'?'Assigned slot is locked':route.decision==='missing'?'Assigned preset unavailable':route.decision==='manual'?'Automatic switching off':'No assigned loadout';
 const chip=(text:string,selected:boolean,onPress:()=>void)=><Pressable key={text} accessibilityRole="button" accessibilityState={{selected}} onPress={onPress} style={[s.chip,{borderColor:selected?C.selectionLine:C.line,backgroundColor:selected?C.selection:C.panel}]}><Text style={[typography.body,{color:selected?gameplayAccentV2(C,'inventory'):C.text}]}>{text}</Text></Pressable>;
 return <View style={s.root}>
  {!hideHeading?<Text accessibilityRole="header" style={[typography.hero,{color:gameplayAccentV2(C,'inventory')}]}>Activity loadouts</Text>:null}
  <Text style={[typography.caption,{color:C.muted}]}>Private fixture · no player save, equipment activation or rewards.</Text>
  <StatStripV2 domain="inventory" items={[{label:'Available slots',value:slots+'/5'},{label:'Automatic switching',value:auto?'On':'Off'}]}/>
  <SectionV2 title="Active activity" domain={active?.category==='combat'?'combat':'gathering'}>
   {active?<><View style={[s.active,{borderLeftColor:gameplayAccentV2(C,active.category==='combat'?'combat':'gathering'),backgroundColor:C.panel2}]}><Text style={[typography.bodyStrong,{color:C.text}]}>{label(active.category)} · {active.snapshot?.name??'Manual / unassigned setup'}</Text><Text style={[typography.caption,{color:C.muted}]}>{active.snapshot?gearCount(active.snapshot)+' equipment slots · '+active.snapshot.pet+' · '+Object.keys(active.snapshot.faith).length+' blessings':'No preview preset activated'}</Text><Text style={[typography.caption,{color:C.muted}]}>Frozen at simulated activity start. Saved edits do not change this setup.</Text></View>{activeBonuses?<GatheringBonusReviewPanel key={active.snapshot?.category} input={activeBonuses} title="Active equipment bonuses"/>:null}</>:<Text style={[typography.body,{color:C.muted}]}>No activity simulated yet.</Text>}
  </SectionV2>
  <SectionV2 title="Saved loadouts" domain="inventory">
   {drafts.map((row,index)=>{const isActive=active?.slotIndex===index,locked=index>=slots;return <Pressable key={index} accessibilityRole="button" accessibilityState={{disabled:locked}} disabled={locked} onPress={()=>edit(index)} style={[s.entry,{borderColor:C.line},isActive&&{borderLeftWidth:3,borderLeftColor:C.good,backgroundColor:C.panel2}]}><View style={s.flex}><Text style={[typography.bodyStrong,{color:locked?C.muted:C.text}]}>{row.name}</Text><Text style={[typography.caption,{color:C.muted}]}>{label(row.category)} · {gearCount(row)}/10 gear · {Object.keys(row.faith).length} blessings</Text>{isActive?<Text style={[typography.caption,{color:C.good}]}>Active snapshot{JSON.stringify(row)!==JSON.stringify(active?.snapshot)?' · saved changes pending next activity':''}</Text>:null}</View><Text style={[typography.bodyStrong,{color:locked?C.muted:gameplayAccentV2(C,'inventory')}]}>{locked?'Locked':'Edit ›'}</Text></Pressable>})}
   <Text style={[typography.caption,{color:C.muted}]}>Slot access is a fixture. Actual unlocks depend on verified account entitlements and regional progression.</Text>
  </SectionV2>
  <SectionV2 title="Next activity" domain="gathering">
   <View style={s.wrap}>{categories.map(c=>chip(label(c),target===c,()=>setTarget(c)))}</View>
   <Text accessibilityLiveRegion="polite" style={[typography.body,{color:route.decision==='locked'||route.decision==='missing'?C.warning:C.text}]}>{routeLabel}</Text>
   <GameButton title="Simulate activity start" disabled={route.decision==='locked'||route.decision==='missing'} onPress={launch}/>
   <View style={s.row}><Text style={[typography.body,s.flex,{color:C.text}]}>Automatic switching for next activity</Text><GameButton compact tone="secondary" title={auto?'On':'Off'} selected={auto} onPress={()=>setAuto(v=>!v)}/></View>
   <Text style={[typography.caption,{color:C.muted}]}>QA slot count</Text><View style={s.wrap}>{[1,2,3,4,5].map(n=>chip(String(n),slots===n,()=>setSlots(n)))}</View>
  </SectionV2>
  <GameModalSurface visible={draft!==null} presentation={layout.short||layout.largeText?'fullscreen':'sheet'} reduceMotion onClose={close} dismissOnBackdrop={false}>
   <GameModalHeader title={picker?'Choose '+picker.replace('faith:',''): 'Edit saved loadout'} onClose={close} titleColor={gameplayAccentV2(C,'inventory')}/>
   {draft?<><ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={{flex:1,minHeight:0}} contentContainerStyle={s.root} keyboardShouldPersistTaps="handled">
    {picker?<>{options.map(option=><GameButton key={option} tone="secondary" title={picker==='category'?label(option):option} onPress={()=>choose(option)}/>)}</>:<>
     <TextInput accessibilityLabel="Loadout name" value={draft.name} maxLength={28} onChangeText={name=>setDraft({...draft,name})} style={[s.input,{color:C.text,borderColor:C.line,backgroundColor:C.inputBg}]}/>
     <GameButton compact tone="secondary" title={'Assigned activity · '+label(draft.category)} onPress={()=>setPicker('category')}/>
     <TabsV2<EditTab> domain="inventory" active={tab} onChange={setTab} options={[{id:'gear',label:'Equipment',domain:'inventory'},{id:'extras',label:'Pet & Faith',domain:'magic'}]}/>
     {tab==='gear'?<><View style={s.wrap} onLayout={e=>setGearWidth(e.nativeEvent.layout.width)}>{ACTIVITY_LOADOUT_GEAR_SLOTS.map(slot=><Pressable key={slot} accessibilityRole="button" accessibilityLabel={label(slot)+', '+(draft.gear[slot]??'Empty')} onPress={()=>setPicker(slot)} style={[s.gear,{width:cellWidth,flexGrow:0,backgroundColor:C.panel2,borderColor:draft.gear[slot]?C.selectionLine:C.line}]}><Text style={[typography.bodyStrong,{color:C.text}]}>{label(slot)}</Text><Text style={[typography.caption,{color:C.muted}]}>{draft.gear[slot]??'Empty'}</Text></Pressable>)}</View>{draftBonuses?<GatheringBonusReviewPanel input={draftBonuses} title="Saved equipment preview"/>:draft.category==='herbalism'?<Text style={[typography.caption,{color:C.muted}]}>Herbalism equipment catalogue pending.</Text>:null}</>:<>
      <SectionV2 title="Pet" domain="companions"><GameButton tone="secondary" title={draft.pet} onPress={()=>setPicker('pet')}/></SectionV2>
      <SectionV2 title="Faith blessings" domain="magic" summary={Object.keys(draft.faith).length+'/4'}>{groups.map(group=><GameButton key={group} tone="secondary" title={group+' · '+(draft.faith[group]??'None')} onPress={()=>setPicker('faith:'+group)}/>)}</SectionV2>
     </>}
     <Text style={[typography.caption,{color:C.muted}]}>Illustrative choices only. Editing never equips a loadout.</Text>
    </>}
   </ScrollView>{!picker?<View style={[s.footer,{borderColor:C.line}]}>{discard?<><Text style={[typography.body,{color:C.text}]}>Discard unsaved preview changes?</Text><GameButton tone="secondary" title="Keep editing" onPress={()=>setDiscard(false)}/><GameButton tone="danger" title="Discard" onPress={clear}/></>:<GameButton title="Save preview loadout" disabled={!dirty||!draft.name.trim()} onPress={save}/>}</View>:null}</>:null}
  </GameModalSurface>
 </View>;
}
const s=StyleSheet.create({root:{gap:spacing.md},flex:{flex:1,minWidth:0},row:{flexDirection:'row',alignItems:'center',gap:spacing.sm,flexWrap:'wrap'},wrap:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},entry:{minHeight:touchTargetMin,padding:spacing.sm,borderBottomWidth:1,flexDirection:'row',alignItems:'center',gap:spacing.sm},active:{borderLeftWidth:3,padding:spacing.md,gap:spacing.xs},chip:{minHeight:touchTargetMin,borderWidth:1,borderRadius:6,padding:spacing.sm,justifyContent:'center'},input:{minHeight:touchTargetMin,borderWidth:1,borderRadius:6,padding:spacing.sm,fontSize:14},gear:{flexGrow:1,minHeight:64,borderWidth:1,borderRadius:6,padding:spacing.sm,gap:spacing.xs},footer:{gap:spacing.sm,paddingTop:spacing.sm,borderTopWidth:1}});
