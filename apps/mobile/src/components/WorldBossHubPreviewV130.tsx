/** Developer-only unified World Boss workbench. Keep preparation, recorded
 * combat and sample gear state mounted between tabs; don't mix fixtures into
 * authoritative account status. */
import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {WorldBossWarCampPreviewV127} from './WorldBossWarCampPanelV127';
import {WorldBossSeasonPreview} from './WorldBossSeasonPreview';
import {WorldBossGatheringCollectionPreviewV130} from './WorldBossGatheringCollectionPanelV130';
type Tab='preparation'|'raid'|'equipment';
export function WorldBossHubPreviewV130({reduceMotion=false}:{reduceMotion?:boolean}){
 const C=useGameTheme(),[tab,setTab]=useState<Tab>('preparation');
 if(!__DEV__)return null;
 return <View style={[s.card,{backgroundColor:C.panel,borderColor:C.line}]}>
  <Text style={{color:C.accent,fontSize:10,fontWeight:'800',letterSpacing:1}}>VELDRYN 2.2 · DEVELOPER PREVIEW</Text>
  <Text accessibilityRole="header" style={{color:C.text,fontSize:23,fontWeight:'800'}}>World Boss</Text>
  <View style={s.tabs} accessibilityRole="tablist">{([{id:'preparation',name:'War Camp'},{id:'raid',name:'Raid & loot'},{id:'equipment',name:'Gathering gear'}] as const).map(x=><Pressable key={x.id} accessibilityRole="tab" accessibilityState={{selected:tab===x.id}} onPress={()=>setTab(x.id)} style={[s.tab,{borderColor:tab===x.id?C.accent:C.line,backgroundColor:tab===x.id?C.selection:C.panel2}]}><Text style={{color:C.text,fontSize:12,fontWeight:'800'}}>{x.name}</Text></Pressable>)}</View>
  <Text style={{color:C.muted,fontSize:12}}>Sample preparation, recorded raids and example gathering gear are independent scenarios. Nothing is saved or granted.</Text>
  <View style={tab!=='preparation'?s.hidden:undefined} importantForAccessibility={tab==='preparation'?'auto':'no-hide-descendants'}><WorldBossWarCampPreviewV127/></View>
  <View style={tab!=='raid'?s.hidden:undefined} importantForAccessibility={tab==='raid'?'auto':'no-hide-descendants'}><WorldBossSeasonPreview reduceMotion={reduceMotion}/></View>
  <View style={tab!=='equipment'?s.hidden:undefined} importantForAccessibility={tab==='equipment'?'auto':'no-hide-descendants'}><WorldBossGatheringCollectionPreviewV130/></View>
 </View>;
}
const s=StyleSheet.create({card:{borderWidth:1,borderRadius:12,padding:10,gap:10},tabs:{flexDirection:'row',gap:5},tab:{flex:1,minHeight:46,borderWidth:1,borderRadius:8,alignItems:'center',justifyContent:'center',padding:4},hidden:{display:'none'}});
