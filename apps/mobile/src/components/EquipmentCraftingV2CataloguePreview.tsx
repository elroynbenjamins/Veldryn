import {useMemo,useState,type ReactNode} from 'react';
import {FlatList,Image,Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import type {ClassId,GearSlot} from '../core/types';
import {EQUIPMENT_V2_CLASS_WEAPONS,EQUIPMENT_V2_SETS} from '../content/equipment-v2-catalog';
import {defaultLaunchPreviewFiltersV2 as defaultEquipmentBrowserFiltersV2,launchPreviewClassV2 as equipmentBrowserClassV2,launchPreviewItemsV2 as equipmentBrowserItemsV2,launchPreviewRecipesV2 as equipmentBrowserRecipesV2,launchPreviewSelectedV2 as equipmentBrowserSelectedV2,launchPreviewSetsV2 as equipmentBrowserSetsV2,launchPreviewTiersV2 as equipmentBrowserTiersV2,type LaunchPreviewFiltersV2 as EquipmentBrowserFiltersV2,type LaunchPreviewPieceV2 as EquipmentV2CraftablePiece} from '../core/equipment-launch-preview-v2';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {GameModalSurface,GameModalHeader} from './GameModalSurface';
import {MaterialRowV2,MaterialSourceInspectorV2} from './MaterialSourceInspectorV2';
import {ItemIdentityV2} from './ItemIdentityV2';
import {equipmentV2RuntimeArtworkById} from '../theme/equipment-v2-runtime-art.generated';
import {reviewMobileLayoutV2} from '../core/mobile-layout-v2-review';
import type {ThemeColors} from '../theme/theme';

/** Detached internal preview only. No public route, item grant, purchase or craft command.
 * The caller may supply approved canonical-ID artwork; otherwise show a text slot marker.
 */
type Props={activeClass?:ClassId;profession?:'smithing'|'tailoring';textScale?:number;hideHeading?:boolean;
 renderArtwork?:(itemId:string,size:number)=>ReactNode;onInspect?:(id:string)=>void};
const slotNames:Record<GearSlot,string>={helmet:'Helmet',chest:'Chest',gloves:'Gloves',legs:'Legs',boots:'Boots',weapon:'Weapon',offhand:'Off-hand',cape:'Cape',amulet:'Amulet',ring:'Ring'};
const className=(id:string)=>id.toLowerCase().split('_').map(s=>s[0]?.toUpperCase()+s.slice(1)).join(' ');
type FilterKey='tier'|'classScope'|'slot'|'membership'|'profession';
type Row={kind:'item';piece:EquipmentV2CraftablePiece}|{kind:'set';group:ReturnType<typeof equipmentBrowserSetsV2>[number]};
export function EquipmentCraftingV2CataloguePreview({activeClass,profession,textScale=1,hideHeading=false,renderArtwork,onInspect}:Props){
 const C=useGameTheme(),s=useMemo(()=>style(C),[C]),{width,height,fontScale}=useWindowDimensions();
 const layout=reviewMobileLayoutV2(width,height,Math.max(fontScale,textScale));
 const stacked=layout.stackFields;
 const [filters,setFilters]=useState<EquipmentBrowserFiltersV2>(defaultEquipmentBrowserFiltersV2);
 const [mode,setMode]=useState<'items'|'sets'>('items');
 const [filtersOpen,setFiltersOpen]=useState(false);
 const [expandedFilter,setExpandedFilter]=useState<FilterKey|null>(null);
 const [selectedId,setSelectedId]=useState<string>();
 const [inspectOpen,setInspectOpen]=useState(false);
 const [material,setMaterial]=useState<string|null>(null);
 const [setBonusesOpen,setSetBonusesOpen]=useState(false);
 const scoped=useMemo(()=>({...filters,profession:profession??(filters.acquisition==='dungeon'?'all':filters.profession),acquisition:profession?'craft':filters.acquisition,membership:mode==='sets'?'set':filters.membership} as EquipmentBrowserFiltersV2),[filters,profession,mode]);
 const items=useMemo(()=>equipmentBrowserItemsV2(scoped,activeClass),[scoped,activeClass]);
 const sets=useMemo(()=>equipmentBrowserSetsV2(items),[items]);
 const selected=inspectOpen?items.find(p=>p.id===selectedId):equipmentBrowserSelectedV2(items,selectedId);
 const selectedSet=selected?.setId?sets.find(g=>g.set.id===selected.setId):undefined;
 const historicalSet=selectedSet&&EQUIPMENT_V2_SETS.find(s=>s.id===selectedSet.set.id&&s.pieces.length===selectedSet.set.pieces.length&&s.pieces.every(p=>selectedSet.set.pieces.some(m=>m.id===p.id)));
 const routes=useMemo(()=>selected?equipmentBrowserRecipesV2(selected.id,scoped.profession):[],[selected,scoped.profession]);
 const route=routes[0];
 const tiers=useMemo(()=>equipmentBrowserTiersV2(),[]);
 const switchAcquisition=(acquisition:EquipmentBrowserFiltersV2['acquisition'])=>{setFilters(prev=>({...prev,acquisition,tier:'all'}));setSelectedId(undefined);setInspectOpen(false);setMaterial(null);setExpandedFilter(null);setSetBonusesOpen(false);};
 const rows=useMemo<Row[]>(()=>mode==='sets'?sets.map(group=>({kind:'set',group})):items.map(piece=>({kind:'item',piece})),[mode,sets,items]);
 const selectItem=(id:string)=>{setSelectedId(id);setMaterial(null);setInspectOpen(true);setSetBonusesOpen(false);};
 const reset=()=>{setFilters(defaultEquipmentBrowserFiltersV2);setMode('items');setFiltersOpen(false);setExpandedFilter(null);setSelectedId(undefined);setMaterial(null);setInspectOpen(false);setSetBonusesOpen(false);};
 const change=<K extends FilterKey>(key:K,value:EquipmentBrowserFiltersV2[K])=>{
  setFilters(prev=>({...prev,[key]:value}));setExpandedFilter(null);setSetBonusesOpen(false);
 };
 const chip=(label:string,active:boolean,onPress:()=>void,key=label)=><Pressable key={key} accessibilityRole="button" accessibilityState={{selected:active}} onPress={onPress} style={[s.chip,active&&s.active]}><Text style={s.label}>{label}</Text></Pressable>;
 const field=(key:FilterKey,label:string,value:string,choices:ReactNode)=><View key={key} style={[s.field,stacked&&s.fullField]}>
  <Pressable accessibilityRole="button" accessibilityLabel={label+': '+value} accessibilityState={{expanded:expandedFilter===key}} onPress={()=>setExpandedFilter(old=>old===key?null:key)} style={s.fieldButton}><Text style={s.note}>{label}</Text><Text style={s.label}>{value} {expandedFilter===key?'⌃':'⌄'}</Text></Pressable>
  {expandedFilter===key?<View style={s.chips}>{choices}</View>:null}
 </View>;
 const artwork=(id:string,slot:GearSlot,size:number)=>{const source=Object.prototype.hasOwnProperty.call(equipmentV2RuntimeArtworkById,id)?equipmentV2RuntimeArtworkById[id]:undefined;return <View style={[s.art,{width:size,height:size}]}>{source?<Image source={source} resizeMode="contain" fadeDuration={0} style={{width:size,height:size}}/>:renderArtwork?.(id,size)??<Text style={s.slotPlaceholder}>{slotNames[slot]}</Text>}</View>;};
 const classScope=filters.classScope;
 const showMembership=mode==='items';
 return <View style={s.root}>
  <FlatList showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} data={rows} keyExtractor={row=>row.kind==='item'?row.piece.id:row.group.set.id}
   initialNumToRender={10} maxToRenderPerBatch={8} windowSize={7} keyboardShouldPersistTaps="handled" contentContainerStyle={s.list}
   ListHeaderComponent={<View style={s.header}>{!hideHeading?<Text accessibilityRole="header" style={s.title}>{profession==='tailoring'?'Tailoring':profession==='smithing'?'Smithing':'Equipment'} 2.0</Text>:null}<Text style={s.note}>Internal preview · T1–T5 proposed catalogue · no crafting enabled</Text>
   <TextInput value={filters.search} onChangeText={search=>setFilters(prev=>({...prev,search}))} accessibilityLabel="Search equipment" placeholder="Search equipment…" placeholderTextColor={C.muted} style={s.search}/>
   {!profession?<View style={s.chips}>{chip('Crafting designs',scoped.acquisition==='craft',()=>switchAcquisition('craft'))}{chip('Dungeon drops',scoped.acquisition==='dungeon',()=>switchAcquisition('dungeon'))}</View>:null}
   <View style={s.chips}>{chip('Items',mode==='items',()=>setMode('items'))}{chip('Sets',mode==='sets',()=>{setMode('sets');setExpandedFilter(null);setSetBonusesOpen(false);})}</View>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:filtersOpen}} onPress={()=>{setFiltersOpen(v=>!v);setExpandedFilter(null);}} style={s.fieldButton}><Text style={s.label}>{filtersOpen?'Hide filters':'Filters'} {filtersOpen?'−':'+'}</Text>{!filtersOpen?<Text style={s.note}>{filters.tier==='all'?'All tiers':'T'+filters.tier} · {classScope==='all'?'All classes':classScope==='compatible'?'Compatible':className(classScope)} · {filters.slot==='all'?'All types':slotNames[filters.slot]}{showMembership&&filters.membership!=='all'?' · '+filters.membership:''}</Text>:null}</Pressable>
   {filtersOpen?<View style={s.fields}>
    {field('tier','Tier',filters.tier==='all'?'All authored tiers':'T'+filters.tier,<>{chip('All',filters.tier==='all',()=>change('tier','all'))}{tiers.filter(t=>scoped.acquisition!=='dungeon'||t===5).map(t=>chip('T'+t,filters.tier===t,()=>change('tier',t)))}</>)}
    {field('classScope','Class',classScope==='compatible'?(activeClass?className(activeClass)+' + universal':'Universal (no class selected)'):classScope==='all'?'All classes':className(classScope),<>{chip('My class + universal',classScope==='compatible',()=>change('classScope','compatible'))}{chip('All classes',classScope==='all',()=>change('classScope','all'))}{EQUIPMENT_V2_CLASS_WEAPONS.map(w=>chip(className(w.classId),classScope===w.classId,()=>change('classScope',w.classId),w.classId))}</>)}
    {field('slot','Equipment type',filters.slot==='all'?'All types':slotNames[filters.slot],<>{chip('All types',filters.slot==='all',()=>change('slot','all'))}{(Object.keys(slotNames) as GearSlot[]).map(slot=>chip(slotNames[slot],filters.slot===slot,()=>change('slot',slot)))}</>)}
    {!profession&&scoped.acquisition==='craft'?field('profession','Profession',filters.profession==='all'?'All professions':className(filters.profession),<>{chip('All professions',filters.profession==='all',()=>change('profession','all'))}{chip('Smithing',filters.profession==='smithing',()=>change('profession','smithing'))}{chip('Tailoring',filters.profession==='tailoring',()=>change('profession','tailoring'))}</>):null}
    {showMembership?field('membership','Set membership',filters.membership==='all'?'All equipment':filters.membership==='set'?'Set pieces':'Standalone',<>{chip('All equipment',filters.membership==='all',()=>change('membership','all'))}{chip('Set pieces',filters.membership==='set',()=>change('membership','set'))}{chip('Standalone',filters.membership==='standalone',()=>change('membership','standalone'))}</>):null}
   </View>:null}
   <View style={s.line}><Text accessibilityLiveRegion="polite" style={s.note}>{rows.length} {mode==='sets'?'matching sets':'matching items'}</Text>{chip('Reset filters',false,reset)}</View>
  </View>}
   ListEmptyComponent={<Text style={s.note}>No matching equipment. Change the filters.</Text>}
   renderItem={({item:row})=>row.kind==='item'?<Pressable accessibilityRole="button" accessibilityState={{selected:selected?.id===row.piece.id}} onPress={()=>selectItem(row.piece.id)} style={[s.item,selected?.id===row.piece.id&&s.active]}>
    <ItemIdentityV2 name={row.piece.name} tier={row.piece.tier} details={[slotNames[row.piece.slot],equipmentBrowserClassV2(row.piece)?className(equipmentBrowserClassV2(row.piece)!):'Universal',row.piece.setId?'Set piece':'Standalone',row.piece.role,row.piece.acquisition==='rare_blueprint_craft_candidate'?'Blueprint required':row.piece.acquisition==='dungeon_drop_candidate'?'Dungeon only':'']} artwork={artwork(row.piece.id,row.piece.slot,layout.compact?44:52)}/><Text style={s.label}>›</Text>
   </Pressable>:<View style={s.panel}><Text style={s.label}>{row.group.set.name} · T{row.group.set.tier}</Text><Text style={s.note}>{row.group.set.pieces.length} actual pieces · {row.group.matchingIds.length} matching</Text><View style={s.chips}>{row.group.members.map(({piece,entry})=><Pressable key={piece.id} disabled={!entry||!row.group.matchingIds.includes(piece.id)} accessibilityRole="button" accessibilityState={{selected:selected?.id===piece.id,disabled:!entry||!row.group.matchingIds.includes(piece.id)}} onPress={()=>selectItem(piece.id)} style={[s.member,selected?.id===piece.id&&s.active,!row.group.matchingIds.includes(piece.id)&&s.unmatched]}>{artwork(piece.id,piece.slot,48)}<Text style={s.note}>{slotNames[piece.slot]}</Text></Pressable>)}</View></View>}
  />
  <GameModalSurface visible={inspectOpen&&!!selected} onClose={()=>{if(material){setMaterial(null);return;}setInspectOpen(false)}} presentation={layout.short||layout.largeText?'fullscreen':'sheet'} surfaceStyle={layout.short||layout.largeText?undefined:s.inspectSurface}>
   {selected?<><GameModalHeader title={selected.name} onClose={()=>{if(material){setMaterial(null);return;}setInspectOpen(false);}}/><ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={s.inspectScroll} contentContainerStyle={s.inspectContent} keyboardShouldPersistTaps="handled">{material?<MaterialSourceInspectorV2 key={material} itemId={material} launchCandidate returnLabel="Back to recipe" onClose={()=>setMaterial(null)}/>:<View style={s.panel}>
    <View style={s.item}><ItemIdentityV2 name={slotNames[selected.slot]} tier={selected.tier} details={[selected.role,equipmentBrowserClassV2(selected)?className(equipmentBrowserClassV2(selected)!):'Universal equipment']} artwork={artwork(selected.id,selected.slot,layout.compact?56:64)}/></View>
    {route?<View style={s.panel}><Text style={s.label}>Proposed recipe · {className(route.profession)}</Text><Text style={s.note}>{route.gold.toLocaleString()} Gold · {route.xp} XP · {route.seconds}s · Lv {route.professionLevel} profession</Text>{selected.wearLevel!==null?<Text style={s.note}>Wear level {selected.wearLevel} · separate from crafting</Text>:null}{route.blueprintId?<Text style={s.note}>Master blueprint required: {className(route.blueprintId.replace(/^EQ2_BP_RARE_T5_/,''))} · acquisition unverified</Text>:null}{route.inputs.map(input=><MaterialRowV2 key={input.itemId} itemId={input.itemId} quantity={input.quantity} launchCandidate onInspect={setMaterial}/>)}</View>:<Text style={s.note}>Dungeon-only design · no crafting recipe or confirmed drop entitlement.</Text>}
    {selectedSet?<View style={s.panel}><Text style={s.label}>{selectedSet.set.name} · {selectedSet.set.pieces.length} pieces</Text><View style={s.chips}>{selectedSet.members.map(({piece})=><View key={piece.id} style={s.member}>{artwork(piece.id,piece.slot,48)}<Text style={s.note}>{slotNames[piece.slot]}</Text></View>)}</View><Pressable accessibilityRole="button" accessibilityState={{expanded:setBonusesOpen}} onPress={()=>setSetBonusesOpen(v=>!v)} style={s.fieldButton}><Text style={s.label}>Set bonuses {setBonusesOpen?'−':'+'}</Text></Pressable>{setBonusesOpen?<>{historicalSet?<><Text style={s.note}>Historical draft bonuses (not final 2.0 effects)</Text>{historicalSet.bonuses.map((b,i)=><Text key={i} style={s.note}>{b.pieces} pieces · +{b.percent}% {b.affix}</Text>)}</>:null}<Text style={s.note}>Exact set membership shown. Final effects are pending versioned combat authority and balance review.</Text></>:null}</View>:null}
    {onInspect&&route?<Pressable accessibilityRole="button" onPress={()=>{setInspectOpen(false);onInspect(selected.id);}} style={s.chip}><Text style={s.label}>Inspect draft item ›</Text></Pressable>:null}
    <Text style={s.note}>Preview only. Costs, stats and availability are not final release entitlements.</Text>
   </View>}</ScrollView></>:null}
  </GameModalSurface>
 </View>;
}
function style(C:ThemeColors){return StyleSheet.create({
 root:{flex:1,padding:10,gap:8,backgroundColor:C.panel},header:{gap:8,paddingBottom:12},inspectSurface:{maxHeight:'88%'},inspectScroll:{flexGrow:0,flexShrink:1},inspectContent:{paddingBottom:12},title:{fontSize:19,lineHeight:25,fontWeight:'700',color:gameplayAccentV2(C,'crafting')},note:{fontSize:12,lineHeight:17,color:C.muted,flexShrink:1},
 search:{minHeight:44,borderColor:C.line,borderWidth:1,borderRadius:8,paddingHorizontal:10,color:C.text,backgroundColor:C.panel2,fontSize:14},fields:{flexDirection:'row',flexWrap:'wrap',gap:6},field:{flexGrow:1,flexBasis:'45%',minWidth:0,gap:4},fullField:{flexBasis:'100%'},fieldButton:{minHeight:44,padding:8,borderColor:C.line,borderWidth:1,borderRadius:8,backgroundColor:C.panel2,justifyContent:'center',gap:2},chips:{flexDirection:'row',flexWrap:'wrap',gap:5},chip:{maxWidth:'100%',minHeight:44,paddingHorizontal:9,paddingVertical:6,justifyContent:'center',borderColor:C.line,borderWidth:1,borderRadius:8,backgroundColor:C.panel2},active:{borderColor:C.selectionLine,backgroundColor:C.selection},label:{fontSize:13,lineHeight:18,fontWeight:'700',color:C.text,flexShrink:1},line:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',gap:6},list:{gap:6,paddingBottom:24},item:{flexDirection:'row',alignItems:'center',gap:8,padding:8,borderWidth:1,borderColor:C.line,borderRadius:9,backgroundColor:C.panel2},copy:{flex:1,minWidth:0,gap:3},panel:{padding:8,gap:6,borderWidth:1,borderColor:C.line,borderRadius:9,backgroundColor:C.panel},member:{maxWidth:'100%',minHeight:64,alignItems:'center',justifyContent:'center',gap:2,padding:5,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel2},unmatched:{opacity:.5},slotPlaceholder:{fontSize:11,lineHeight:15,color:C.muted,textAlign:'center'},art:{alignItems:'center',justifyContent:'center',borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
});}

