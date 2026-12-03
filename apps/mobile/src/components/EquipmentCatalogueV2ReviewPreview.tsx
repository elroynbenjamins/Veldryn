/** Hidden Equipment 2.0 information-architecture review.
 * No craft/equip/drop/market action is exposed from this component.
 */
import {useMemo,useState} from 'react';
import {FlatList,Pressable,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import type {ClassId,GearSlot} from '../core/types';
import {CLASSES} from '../content/classes';
import {
 defaultEquipmentCatalogueFiltersV2,equipmentCatalogueItemsV2,equipmentCatalogueSummaryV2,equipmentCatalogueTiersV2,
 type EquipmentCatalogueFiltersV2,type EquipmentCatalogueRoleV2,
} from '../core/equipment-catalogue-v2-review';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';

const slots:readonly GearSlot[]=['helmet','chest','gloves','legs','boots','weapon','offhand','cape','amulet','ring'];
const slotLabel=(slot:GearSlot)=>slot==='offhand'?'Off-hand':slot[0].toUpperCase()+slot.slice(1);
const classLabel=(id:ClassId)=>CLASSES.find(row=>row.id===id)?.name??id;
const sourceLabel=(source:string)=>source==='t5_dungeon_drop_candidate'?'Dungeon drop review'
 :source==='t5_rare_blueprint_candidate'?'Rare blueprint review'
 :source==='t5_craft_candidate'?'T5 craft review':'T1–T4 craft preview';

export function EquipmentCatalogueV2ReviewPreview({initialClass}:{initialClass?:ClassId}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{width}=useWindowDimensions();
 const compact=width<390;
 const [filters,setFilters]=useState<EquipmentCatalogueFiltersV2>({...defaultEquipmentCatalogueFiltersV2,classScope:initialClass??'all'});
 const rows=useMemo(()=>equipmentCatalogueItemsV2(filters),[filters]);
 const summary=useMemo(()=>equipmentCatalogueSummaryV2(rows),[rows]);
 const update=<K extends keyof EquipmentCatalogueFiltersV2>(key:K,value:EquipmentCatalogueFiltersV2[K])=>setFilters(old=>({...old,[key]:value}));
 const chip=(label:string,active:boolean,onPress:()=>void,key=label)=><Pressable key={key} accessibilityRole="button" accessibilityState={{selected:active}} onPress={onPress} style={[s.chip,active&&s.chipActive]}><Text numberOfLines={1} style={[s.chipText,active&&s.chipTextActive]}>{label}</Text></Pressable>;
 const roleOptions:readonly EquipmentCatalogueRoleV2[]=['all','tank','damage','support'];
 return <View style={s.root}>
  <View style={s.header}>
   <View style={{flex:1,minWidth:0}}>
    <Text style={s.eyebrow}>EQUIPMENT 2.0 · HIDDEN REVIEW</Text>
    <Text style={s.title}>Item & Set Catalogue</Text>
    <Text style={s.body}>{summary.total} matching items · {summary.sets} sets</Text>
   </View>
   <View style={s.guard}><Text style={s.guardText}>NO LIVE ACTIONS</Text></View>
  </View>

  <TextInput value={filters.search} onChangeText={value=>update('search',value)} placeholder="Search item, set, slot or source" placeholderTextColor={C.muted} style={s.search}/>

  <View style={s.filterGroup}>
   <Text style={s.filterLabel}>Tier</Text>
   <View style={s.chips}>{chip('All',filters.tier==='all',()=>update('tier','all'))}{equipmentCatalogueTiersV2().map(tier=>chip('T'+tier,filters.tier===tier,()=>update('tier',tier),'tier-'+tier))}</View>
  </View>

  <View style={s.filterGroup}>
   <Text style={s.filterLabel}>Class</Text>
   <FlatList horizontal data={['all',...CLASSES.map(row=>row.id)] as const} keyExtractor={String} showsHorizontalScrollIndicator={false}
    renderItem={({item})=>chip(item==='all'?'All':classLabel(item as ClassId),filters.classScope===item,()=>update('classScope',item as ClassId|'all'),'class-'+item)}/>
  </View>

  <View style={s.filterRow}>
   <View style={s.filterGrow}><Text style={s.filterLabel}>Role</Text><View style={s.chips}>{roleOptions.map(role=>chip(role==='all'?'All':role[0].toUpperCase()+role.slice(1),filters.role===role,()=>update('role',role),'role-'+role))}</View></View>
   <View style={s.filterGrow}><Text style={s.filterLabel}>Source</Text><View style={s.chips}>
    {chip('All',filters.source==='all',()=>update('source','all'),'src-all')}
    {chip('Craft',filters.source==='craft',()=>update('source','craft'),'src-craft')}
    {chip('Drop',filters.source==='drop',()=>update('source','drop'),'src-drop')}
   </View></View>
  </View>

  <View style={s.filterGroup}>
   <Text style={s.filterLabel}>Equipment type</Text>
   <FlatList horizontal data={['all',...slots] as const} keyExtractor={String} showsHorizontalScrollIndicator={false}
    renderItem={({item})=>chip(item==='all'?'All':slotLabel(item as GearSlot),filters.slot===item,()=>update('slot',item as GearSlot|'all'),'slot-'+item)}/>
  </View>

  <View style={s.chips}>
   {chip('All items',filters.membership==='all',()=>update('membership','all'),'mem-all')}
   {chip('Set pieces',filters.membership==='set',()=>update('membership','set'),'mem-set')}
   {chip('Standalone',filters.membership==='standalone',()=>update('membership','standalone'),'mem-standalone')}
  </View>

  <FlatList data={rows} keyExtractor={row=>row.id} contentContainerStyle={s.list} initialNumToRender={12} maxToRenderPerBatch={10}
   renderItem={({item})=><View style={s.card}>
    <View style={s.cardTop}>
     <View style={{flex:1,minWidth:0}}><Text style={s.itemName}>{item.name}</Text><Text style={s.meta}>T{item.tier} · {slotLabel(item.slot)} · {item.role==='all'?'Flexible':item.role}</Text></View>
     <View style={[s.sourceBadge,item.tier===5&&s.t5Badge]}><Text style={s.sourceText}>{item.tier===5?'T5 REVIEW':'PREVIEW'}</Text></View>
    </View>
    {item.setName?<Text style={s.setName}>{item.setName}</Text>:<Text style={s.body}>Standalone item</Text>}
    <Text style={s.body}>{sourceLabel(item.source)}{item.classRestriction?' · '+classLabel(item.classRestriction):''}</Text>
    {item.tier===5?<Text style={s.warning}>Candidate only · cannot craft, drop, equip or trade from this catalogue.</Text>:<Text style={s.body}>Hidden craft preview · no player action is authorized here.</Text>}
   </View>}
   ListEmptyComponent={<View style={s.empty}><Text style={s.body}>No equipment matches these filters.</Text></View>}
  />
  {compact?<Text style={s.footer}>Compact layout · filters scroll horizontally.</Text>:null}
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:10,padding:12},header:{flexDirection:'row',alignItems:'flex-start',gap:8},eyebrow:{fontSize:10,fontWeight:'800',letterSpacing:.7,color:C.muted},title:{fontSize:20,fontWeight:'900',color:C.text},body:{fontSize:12,lineHeight:17,color:C.muted},
 guard:{borderWidth:1,borderColor:C.warning,borderRadius:8,paddingHorizontal:7,paddingVertical:5},guardText:{fontSize:9,fontWeight:'900',color:C.warning},
 search:{minHeight:44,borderWidth:1,borderColor:C.line,borderRadius:9,paddingHorizontal:10,color:C.text,backgroundColor:C.panel},
 filterGroup:{gap:5},filterRow:{flexDirection:'row',flexWrap:'wrap',gap:8},filterGrow:{flexGrow:1,flexBasis:160,gap:5},filterLabel:{fontSize:10,fontWeight:'800',color:C.muted,textTransform:'uppercase',letterSpacing:.5},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:5},chip:{minHeight:34,justifyContent:'center',paddingHorizontal:9,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},chipActive:{borderColor:C.accent,backgroundColor:C.selection},chipText:{fontSize:11,fontWeight:'700',color:C.muted},chipTextActive:{color:C.text},
 list:{gap:7,paddingBottom:20},card:{gap:4,padding:10,borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel},cardTop:{flexDirection:'row',alignItems:'flex-start',gap:8},itemName:{fontSize:14,fontWeight:'800',color:C.text},meta:{fontSize:11,color:C.muted},setName:{fontSize:12,fontWeight:'700',color:C.info},
 sourceBadge:{borderWidth:1,borderColor:C.line,borderRadius:7,paddingHorizontal:6,paddingVertical:3},t5Badge:{borderColor:C.warning},sourceText:{fontSize:9,fontWeight:'900',color:C.muted},warning:{fontSize:11,lineHeight:15,color:C.warning},
 empty:{padding:18,alignItems:'center'},footer:{fontSize:10,color:C.muted,textAlign:'center'},
});}
