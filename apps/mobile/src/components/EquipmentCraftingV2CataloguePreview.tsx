import {useMemo,useState,type ReactNode} from 'react';
import {FlatList,Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import type {ClassId,GearSlot} from '../core/types';
import {EQUIPMENT_V2_CLASS_WEAPONS} from '../content/equipment-v2-catalog';
import type {EquipmentV2CraftablePiece} from '../content/equipment-v2-recipes';
import {defaultEquipmentBrowserFiltersV2,equipmentBrowserClassV2,equipmentBrowserItemsV2,equipmentBrowserRecipesV2,equipmentBrowserSelectedV2,equipmentBrowserSetsV2,equipmentBrowserTiersV2,type EquipmentBrowserFiltersV2} from '../core/equipment-browser-v2-preview';
import {reviewMobileLayoutV2} from '../core/mobile-layout-v2-review';
import {useGameTheme} from '../theme/ThemeContext';
import {MaterialRowV2,MaterialSourceInspectorV2} from './MaterialSourceInspectorV2';
import {GameModalSurface,GameModalHeader} from './GameModalSurface';
import type {ThemeColors} from '../theme/theme';

/** Detached internal preview only. No public route, item grant, purchase or craft command.
 * The caller may supply approved canonical-ID artwork; otherwise show a text slot marker.
 */
type Props={activeClass?:ClassId;profession?:'smithing'|'tailoring';textScale?:number;hideHeading?:boolean;
 renderArtwork?:(itemId:string,size:number)=>ReactNode;onInspect?:(id:string)=>void};
const slotNames:Record<GearSlot,string>={helmet:'Helmet',chest:'Chest',gloves:'Gloves',legs:'Legs',boots:'Boots',weapon:'Weapon',offhand:'Off-hand',cape:'Cape',amulet:'Amulet',ring:'Ring'};
const className=(id:string)=>id.toLowerCase().split('_').map(s=>s[0]?.toUpperCase()+s.slice(1)).join(' ');
type FilterKey='tier'|'classScope'|'slot'|'membership';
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
 const scoped=useMemo(()=>({...filters,profession:profession??'all',membership:mode==='sets'?'set':filters.membership} as EquipmentBrowserFiltersV2),[filters,profession,mode]);
 const items=useMemo(()=>equipmentBrowserItemsV2(scoped,activeClass),[scoped,activeClass]);
 const sets=useMemo(()=>equipmentBrowserSetsV2(items),[items]);
 const selected=equipmentBrowserSelectedV2(items,selectedId);
 const selectedSet=selected?.setId?sets.find(g=>g.set.id===selected.setId):undefined;
 const routes=useMemo(()=>selected?equipmentBrowserRecipesV2(selected.id,scoped.profession):[],[selected,scoped.profession]);
 const route=routes[0];
 const tiers=useMemo(()=>equipmentBrowserTiersV2(),[]);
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
 const artwork=(id:string,slot:GearSlot,size:number)=><View style={[s.art,{width:size,height:size}]}>{renderArtwork?.(id,size)??<Text style={s.slotPlaceholder}>{slotNames[slot]}</Text>}</View>;
 const classScope=filters.classScope;
 const showMembership=mode==='items';
 return <View style={s.root}>
  <FlatList showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} data={rows} keyExtractor={row=>row.kind==='item'?row.piece.id:row.group.set.id}
   initialNumToRender={10} maxToRenderPerBatch={8} windowSize={7} keyboardShouldPersistTaps="handled" contentContainerStyle={s.list}
   ListHeaderComponent={<View style={s.header}>{!hideHeading?<Text accessibilityRole="header" style={s.title}>{profession==='tailoring'?'Tailoring':profession==='smithing'?'Smithing':'Equipment'} 2.0</Text>:null}<Text style={s.note}>Internal preview · authored recipes only · no crafting enabled</Text>
   <TextInput value={filters.search} onChangeText={search=>setFilters(prev=>({...prev,search}))} accessibilityLabel="Search equipment" placeholder="Search equipment…" placeholderTextColor={C.muted} style={s.search}/>
   <View style={s.chips}>{chip('Items',mode==='items',()=>setMode('items'))}{chip('Sets',mode==='sets',()=>{setMode('sets');setExpandedFilter(null);setSetBonusesOpen(false);})}</View>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:filtersOpen}} onPress={()=>{setFiltersOpen(v=>!v);setExpandedFilter(null);}} style={s.fieldButton}><Text style={s.label}>{filtersOpen?'Hide filters':'Filters'} {filtersOpen?'−':'+'}</Text>{!filtersOpen?<Text style={s.note}>{filters.tier==='all'?'All tiers':'T'+filters.tier} · {classScope==='all'?'All classes':classScope==='compatible'?'Compatible':className(classScope)} · {filters.slot==='all'?'All types':slotNames[filters.slot]}{showMembership&&filters.membership!=='all'?' · '+filters.membership:''}</Text>:null}</Pressable>
   {filtersOpen?<View style={s.fields}>
    {field('tier','Tier',filters.tier==='all'?'All authored tiers':'T'+filters.tier,<>{chip('All',filters.tier==='all',()=>change('tier','all'))}{tiers.map(t=>chip('T'+t,filters.tier===t,()=>change('tier',t)))}</>)}
    {field('classScope','Class',classScope==='compatible'?(activeClass?className(activeClass)+' + universal':'Universal (no class selected)'):classScope==='all'?'All classes':className(classScope),<>{chip('My class + universal',classScope==='compatible',()=>change('classScope','compatible'))}{chip('All classes',classScope==='all',()=>change('classScope','all'))}{EQUIPMENT_V2_CLASS_WEAPONS.map(w=>chip(className(w.classId),classScope===w.classId,()=>change('classScope',w.classId),w.classId))}</>)}
    {field('slot','Equipment type',filters.slot==='all'?'All types':slotNames[filters.slot],<>{chip('All types',filters.slot==='all',()=>change('slot','all'))}{(Object.keys(slotNames) as GearSlot[]).map(slot=>chip(slotNames[slot],filters.slot===slot,()=>change('slot',slot)))}</>)}
    {showMembership?field('membership','Set membership',filters.membership==='all'?'All equipment':filters.membership==='set'?'Set pieces':'Standalone',<>{chip('All equipment',filters.membership==='all',()=>change('membership','all'))}{chip('Set pieces',filters.membership==='set',()=>change('membership','set'))}{chip('Standalone',filters.membership==='standalone',()=>change('membership','standalone'))}</>):null}
   </View>:null}
   <View style={s.line}><Text accessibilityLiveRegion="polite" style={s.note}>{rows.length} {mode==='sets'?'matching sets':'matching items'}</Text>{chip('Reset filters',false,reset)}</View>
  </View>}
   ListEmptyComponent={<Text style={s.note}>No matching equipment. Change the filters.</Text>}
   renderItem={({item:row})=>row.kind==='item'?<Pressable accessibilityRole="button" accessibilityState={{selected:selected?.id===row.piece.id}} onPress={()=>selectItem(row.piece.id)} style={[s.item,selected?.id===row.piece.id&&s.active]}>
    {artwork(row.piece.id,row.piece.slot,layout.compact?44:52)}<View style={s.copy}><Text style={s.label}>{row.piece.name}</Text><Text style={s.note}>T{row.piece.tier} · {slotNames[row.piece.slot]} · {equipmentBrowserClassV2(row.piece)?className(equipmentBrowserClassV2(row.piece)!):'Universal'}</Text><Text style={s.note}>{row.piece.setId?'Set piece':'Standalone'} · {row.piece.role}</Text></View><Text style={s.label}>›</Text>
   </Pressable>:<View style={s.panel}><Text style={s.label}>{row.group.set.name} · T{row.group.set.tier}</Text><Text style={s.note}>{row.group.set.pieces.length} actual pieces · {row.group.matchingIds.length} matching</Text><View style={s.chips}>{row.group.members.map(({piece,entry})=><Pressable key={piece.id} disabled={!entry||!row.group.matchingIds.includes(piece.id)} accessibilityRole="button" accessibilityState={{selected:selected?.id===piece.id,disabled:!entry||!row.group.matchingIds.includes(piece.id)}} onPress={()=>selectItem(piece.id)} style={[s.member,selected?.id===piece.id&&s.active,!row.group.matchingIds.includes(piece.id)&&s.unmatched]}>{artwork(piece.id,piece.slot,48)}<Text style={s.note}>{slotNames[piece.slot]}</Text></Pressable>)}</View></View>}
  />
  <GameModalSurface visible={inspectOpen&&!!selected} onClose={()=>{if(material){setMaterial(null);return;}setInspectOpen(false);}} presentation={layout.short||layout.largeText?'fullscreen':'sheet'} surfaceStyle={layout.short||layout.largeText?undefined:s.inspectSurface}>
   {selected?<><GameModalHeader title={selected.name} onClose={()=>{if(material){setMaterial(null);return;}setInspectOpen(false);}}/><ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={s.inspectScroll} contentContainerStyle={s.inspectContent} keyboardShouldPersistTaps="handled">{material?<MaterialSourceInspectorV2 key={material} itemId={material} returnLabel="Back to recipe" onClose={()=>setMaterial(null)}/>:<View style={s.panel}>
    <View style={s.item}>{artwork(selected.id,selected.slot,layout.compact?56:72)}<View style={s.copy}><Text style={s.label}>{slotNames[selected.slot]}</Text><Text style={s.note}>T{selected.tier} · {slotNames[selected.slot]} · {selected.role}</Text><Text style={s.note}>{equipmentBrowserClassV2(selected)?className(equipmentBrowserClassV2(selected)!):'Universal equipment'}</Text></View></View>

    {route?<View style={s.panel}><Text style={s.label}>Draft recipe · {className(route.profession)}</Text><Text style={s.note}>{route.gold} Gold · {route.xp} XP · {route.seconds}s · Lv {route.professionLevel} profession / Lv {route.characterLevel} character</Text>{route.inputs.map(input=><MaterialRowV2 key={input.itemId} itemId={input.itemId} quantity={input.quantity} onInspect={setMaterial}/>)}</View>:null}
    {selectedSet?<View style={s.panel}><Text style={s.label}>{selectedSet.set.name} · {selectedSet.set.pieces.length} pieces</Text><View style={s.chips}>{selectedSet.members.map(({piece})=><View key={piece.id} style={s.member}>{artwork(piece.id,piece.slot,48)}<Text style={s.note}>{slotNames[piece.slot]}</Text></View>)}</View><Pressable accessibilityRole="button" accessibilityState={{expanded:setBonusesOpen}} onPress={()=>setSetBonusesOpen(v=>!v)} style={s.fieldButton}><Text style={s.label}>Set bonuses {setBonusesOpen?'−':'+'}</Text></Pressable>{setBonusesOpen?selectedSet.set.bonuses.map((b,i)=><Text key={i} style={s.note}>{b.pieces} pieces · +{b.percent}% {b.affix}</Text>):null}</View>:null}
    {onInspect?<Pressable accessibilityRole="button" onPress={()=>{setInspectOpen(false);onInspect(selected.id);}} style={s.chip}><Text style={s.label}>Inspect draft item ›</Text></Pressable>:null}
    <Text style={s.note}>Preview only. Costs, stats and availability are not final release entitlements.</Text>
   </View>}</ScrollView></>:null}
  </GameModalSurface>
 </View>;
}
function style(C:ThemeColors){return StyleSheet.create({
 root:{flex:1,padding:10,gap:8,backgroundColor:C.panel},header:{gap:6,paddingBottom:8},inspectSurface:{maxHeight:'88%'},inspectScroll:{flexGrow:0,flexShrink:1},inspectContent:{paddingBottom:12},title:{fontSize:18,lineHeight:24,fontWeight:'800',color:C.text},note:{fontSize:12,lineHeight:17,color:C.muted,flexShrink:1},
 search:{minHeight:44,borderColor:C.line,borderWidth:1,borderRadius:8,paddingHorizontal:10,color:C.text,backgroundColor:C.panel2,fontSize:14},fields:{flexDirection:'row',flexWrap:'wrap',gap:6},field:{flexGrow:1,flexBasis:'45%',minWidth:0,gap:4},fullField:{flexBasis:'100%'},fieldButton:{minHeight:44,padding:8,borderColor:C.line,borderWidth:1,borderRadius:8,backgroundColor:C.panel2,justifyContent:'center',gap:2},chips:{flexDirection:'row',flexWrap:'wrap',gap:5},chip:{maxWidth:'100%',minHeight:44,paddingHorizontal:9,paddingVertical:6,justifyContent:'center',borderColor:C.line,borderWidth:1,borderRadius:8,backgroundColor:C.panel2},active:{borderColor:C.selectionLine,backgroundColor:C.selection},label:{fontSize:13,lineHeight:18,fontWeight:'700',color:C.text,flexShrink:1},line:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',gap:6},list:{gap:6,paddingBottom:24},item:{flexDirection:'row',alignItems:'center',gap:8,padding:8,borderWidth:1,borderColor:C.line,borderRadius:9,backgroundColor:C.panel2},copy:{flex:1,minWidth:0,gap:3},panel:{padding:8,gap:6,borderWidth:1,borderColor:C.line,borderRadius:9,backgroundColor:C.panel},member:{maxWidth:'100%',minHeight:64,alignItems:'center',justifyContent:'center',gap:2,padding:5,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel2},unmatched:{opacity:.5},slotPlaceholder:{fontSize:11,lineHeight:15,color:C.muted,textAlign:'center'},art:{alignItems:'center',justifyContent:'center',borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
});}
