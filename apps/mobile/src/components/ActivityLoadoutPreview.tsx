/** Local-only UI design QA. Never reads or changes a player save. */
import {useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {GameModalSurface,GameModalHeader} from './GameModalSurface';
import {reviewMobileLayoutV2,reviewGridCellWidthV2} from '../core/mobile-layout-v2-review';
import {useGameTheme} from '../theme/ThemeContext';
import {ACTIVITY_LOADOUT_GEAR_SLOTS} from '../core/activity-loadout-editor-review';
import {GatheringBonusReviewPanel} from './GatheringBonusReviewPanel';
import type {GatheringBonusDisplayInput} from '../core/gathering-bonus-display-review';
const categories=['Combat','Mining','Woodcutting','Fishing','Herbalism'] as const;
type Category=typeof categories[number];
type Draft={category:Category|'Manual';name:string;gear:Record<string,string>;pet:string;faith:Record<string,string>};
const groups=['Combat','Gathering','Production','Experience'];
const initial=():Draft[]=>categories.map(name=>({category:name,name,gear:{},pet:'None',faith:{}}));
const gearExamples=['None','Example Common','Example Epic'];
function gatheringDemo(draft:Draft|null):GatheringBonusDisplayInput|null{
 if(!draft||draft.category==='Combat'||draft.category==='Manual'||draft.category==='Herbalism')return null;
 const pieces=Object.values(draft.gear).filter(value=>value==='Example Common'||value==='Example Epic');
 return {skill:draft.category.toLowerCase() as GatheringBonusDisplayInput['skill'],matchingSetPieces:pieces.length,gearRatingBps:pieces.reduce((sum,value)=>sum+(value==='Example Epic'?1500:1000),0)};
}
const faithExamples:Record<string,string[]>={Combat:['None','Ember Vow','Ward of Stone'],Gathering:['None','Verdant Whisper',"Nature's Covenant"],Production:['None',"Artisan's Prayer"],Experience:['None','Lantern of Wisdom']};
export function ActivityLoadoutPreview(){
 const C=useGameTheme(),{width,height,fontScale}=useWindowDimensions();
 const layout=reviewMobileLayoutV2(width,height,fontScale);
 const [gearWidth,setGearWidth]=useState(0);
 const cellWidth=reviewGridCellWidthV2(gearWidth||Math.max(0,width-56),layout.gearColumns,5);
 const [slots,setSlots]=useState(3),[auto,setAuto]=useState(true),[drafts,setDrafts]=useState(initial);
 const [active,setActive]=useState<Category>('Mining'),[activeSnapshot,setActiveSnapshot]=useState<Draft|null>(null),[editing,setEditing]=useState<number|null>(null);
 const [draft,setDraft]=useState<Draft|null>(null),[picker,setPicker]=useState<string|null>(null);
 const button=(label:string,action:()=>void,selected=false)=><Pressable accessibilityRole="button" onPress={action} style={[s.button,{borderColor:selected?C.selectionLine:C.line,backgroundColor:selected?C.selection:C.panelRaised}]}><Text style={{color:C.text,fontWeight:'700',fontSize:12,textAlign:'center'}}>{label}</Text></Pressable>;
 const edit=(index:number)=>{setDraft({...drafts[index],gear:{...drafts[index].gear},faith:{...drafts[index].faith}});setEditing(index);setPicker(null);};
 const close=()=>{setEditing(null);setDraft(null);setPicker(null);};
 const save=()=>{if(editing===null||!draft||!draft.name.trim())return;setDrafts(old=>old.map((row,i)=>i===editing?{...draft,name:draft.name.trim()}:draft.category!=='Manual'&&row.category===draft.category?{...row,category:'Manual'}:row));close();};
 const activeDraft=activeSnapshot;
 const activeBonuses=gatheringDemo(activeDraft),draftBonuses=gatheringDemo(draft);
 const launch=(category:Category)=>{setActive(category);setActiveSnapshot(auto?(drafts.slice(0,slots).find(row=>row.category===category)??null):null);};
 const options=picker==='category'?['Manual',...categories.filter(category=>!drafts.some((row,i)=>i!==editing&&i<slots&&row.category===category))]:picker==='pet'?['None','Example gathering pet','Example combat pet']:picker?.startsWith('faith:')?faithExamples[picker.slice(6)]??[]:gearExamples;
 const choose=(value:string)=>{if(!draft||!picker)return;if(picker==='category')setDraft({...draft,category:value as Draft['category']});else if(picker==='pet')setDraft({...draft,pet:value});else if(picker.startsWith('faith:'))setDraft({...draft,faith:{...draft.faith,[picker.slice(6)]:value}});else setDraft({...draft,gear:{...draft.gear,[picker]:value}});setPicker(null);};
 return <View style={[s.panel,{backgroundColor:C.panel,borderColor:C.line}]}>
  <Text style={{color:C.warning,fontSize:10,fontWeight:'900'}}>DEVELOPER PREVIEW · NO PLAYER SAVE</Text>
  <View style={s.row}><Text style={[s.title,{color:C.text}]}>Activity loadouts</Text><Text style={{color:C.muted}}>{slots} / 5 slots</Text></View>
  <Text style={{color:C.muted,fontSize:11}}>Sample slot availability</Text>
  <View style={s.row}>{[1,2,3,4,5].map(n=><View key={n} style={{flex:1}}>{button(String(n),()=>{setSlots(n);setActiveSnapshot(null);},slots===n)}</View>)}</View>
  <View style={s.row}><Text style={{color:C.text,flex:1}}>Automatic switching</Text>{button(auto?'On':'Off',()=>{setAuto(v=>!v);setActiveSnapshot(null);},auto)}</View>
  {drafts.map((row,index)=><Pressable key={index} accessibilityRole="button" accessibilityState={{disabled:index>=slots}} disabled={index>=slots} onPress={()=>edit(index)} style={[s.entry,{borderColor:index<slots&&activeSnapshot?.category===row.category&&auto?C.good:C.line,backgroundColor:C.panelRaised}]}>
   <View style={{flex:1,minWidth:0}}><Text style={{color:C.text,fontWeight:'800'}}>{drafts[index].name}</Text><Text style={{color:C.muted,fontSize:11}}>{index>=slots?'Slot locked':row.category+' · '+row.pet}</Text></View>
   <Text style={{color:index>=slots?C.muted:C.accent,fontSize:12}}>{index>=slots?'Locked':activeSnapshot?.category===row.category&&auto?'Active · Edit':'Edit'}</Text>
  </Pressable>)}
  
  <Text style={{color:C.muted,fontSize:11}}>Simulate starting an activity</Text>
  <View style={s.wrap}>{categories.map(category=><View key={category} style={{flexGrow:1}}>{button(category,()=>launch(category),active===category)}</View>)}</View>
  <View style={[s.entry,{borderColor:C.line,backgroundColor:C.panel2}]}><View style={{flex:1}}><Text style={{color:C.text,fontWeight:'800'}}>{active}</Text><Text style={{color:auto&&activeDraft?C.good:C.muted,fontSize:11}}>{!auto?'Manual setup':activeDraft?activeDraft.name+' loadout active':'No assigned loadout'}</Text></View><Text style={{color:C.muted,fontSize:11}}>{auto&&activeDraft?activeDraft.pet:'—'}</Text></View>
  {activeBonuses?<GatheringBonusReviewPanel input={activeBonuses} title="Active equipment bonuses"/>:null}
  <GameModalSurface visible={draft!==null} onClose={close} reduceMotion dismissOnBackdrop={false} presentation={layout.short||layout.largeText?'fullscreen':'sheet'}>
    <GameModalHeader title="Edit loadout" onClose={close}/>
    {draft?<><ScrollView style={{flexShrink:1,minHeight:0}} contentContainerStyle={{gap:10,paddingBottom:12}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
     <TextInput accessibilityLabel="Loadout name" value={draft.name} maxLength={28} onChangeText={name=>setDraft({...draft,name})} style={[s.input,{color:C.text,borderColor:C.line,backgroundColor:C.inputBg}]}/>
     {button('Assigned activity · '+draft.category,()=>setPicker('category'))}
     <View style={s.wrap} onLayout={e=>setGearWidth(e.nativeEvent.layout.width)}>{ACTIVITY_LOADOUT_GEAR_SLOTS.map(slot=><Pressable key={slot} accessibilityRole="button" accessibilityLabel={'Edit '+slot} onPress={()=>setPicker(slot)} style={[s.gear,{width:cellWidth,backgroundColor:C.panelRaised,borderColor:C.line}]}><Text style={{color:C.text,fontWeight:'700',fontSize:11,textAlign:'center'}}>{slot}</Text><Text style={{color:C.muted,fontSize:10,textAlign:'center'}}>{draft.gear[slot]??'Empty'}</Text></Pressable>)}</View>
     {draftBonuses?<GatheringBonusReviewPanel input={draftBonuses} title="Saved equipment preview"/>:draft.category==='Herbalism'?<Text style={{color:C.muted,fontSize:11}}>Herbalism equipment catalogue pending.</Text>:null}
     {button('Active pet · '+draft.pet,()=>setPicker('pet'))}
     <Text style={{color:C.muted,fontSize:11,fontWeight:'800'}}>FAITH BLESSINGS</Text>
     {groups.map(group=><View key={group}>{button(group+' · '+(draft.faith[group]??'None'),()=>setPicker('faith:'+group))}</View>)}
     {picker?<View style={[s.panel,{borderColor:C.selectionLine,backgroundColor:C.panel2}]}><Text style={{color:C.text,fontWeight:'800'}}>Choose {picker.replace('faith:','')}</Text>{options.map(option=><View key={option}>{button(option,()=>choose(option))}</View>)}{button('Back',()=>setPicker(null))}</View>:null}
     <Text style={{color:C.muted,fontSize:11}}>Illustrative choices only. Editing never equips a loadout.</Text>
    </ScrollView>{button('Save preview loadout',save,true)}</>:null}
  </GameModalSurface>
 </View>;
}
const s=StyleSheet.create({panel:{padding:10,borderWidth:1,borderRadius:10,gap:8},title:{fontSize:16,fontWeight:'900',flex:1},row:{flexDirection:'row',alignItems:'center',gap:6},wrap:{flexDirection:'row',flexWrap:'wrap',gap:5},button:{minHeight:44,borderWidth:1,borderRadius:7,justifyContent:'center',alignItems:'center',paddingHorizontal:8,paddingVertical:6},entry:{flexDirection:'row',alignItems:'center',gap:8,borderWidth:1,borderRadius:8,padding:9,minHeight:48},input:{minHeight:44,borderWidth:1,borderRadius:7,paddingHorizontal:9,fontSize:15},gear:{minHeight:62,borderWidth:1,borderRadius:7,justifyContent:'center',padding:3,gap:3}});
