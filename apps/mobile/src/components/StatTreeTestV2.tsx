/** Tester-only stat tree screen (constellation map).
 *
 * Local preview: picks stay in memory on this device, are never saved or sent
 * to the server and do not change the character. Never mount for regular players.
 */
import {useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {ClassId} from '../core/types';
import {statTreeApplyV2,statTreeCanRefundV2,statTreeNodeStateV2,statTreePathSpentV2,statTreePointsV2,statTreeSanitizeV2,statTreeTotalsV2,statTreeV2,statTreeValueV2,statTreeLabelV2,type StatTreeNodeV2} from '../core/stat-tree-concept-v2';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';

/** Lets a tester try the trees above the level the character has reached. */
export function TestLevelPicker({ownLevel,level,onChange}:{ownLevel:number;level:number;onChange:(level:number)=>void}){
 const C=useGameTheme();
 const levels=[ownLevel,...[10,30,50,100].filter(value=>value>ownLevel)];
 return <View accessibilityRole="radiogroup" accessibilityLabel="Preview level" style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6}}>
  <Text style={{fontSize:11,lineHeight:16,color:C.muted}}>Preview level</Text>
  {levels.map(value=>{const selected=value===level;return <Pressable key={value} accessibilityRole="radio" accessibilityState={{selected}} accessibilityLabel={'Preview level '+value} onPress={()=>onChange(value)}
   style={({pressed})=>({minWidth:44,minHeight:36,alignItems:'center',justifyContent:'center',paddingHorizontal:10,borderWidth:1,borderRadius:8,borderColor:selected?C.accent:C.line,backgroundColor:selected?C.accentSurface:C.panel,opacity:pressed?.72:1})}>
   <Text style={{fontSize:12,fontWeight:'800',color:selected?C.accent:C.text}}>{value===ownLevel?value+' (yours)':String(value)}</Text></Pressable>;})}
 </View>;
}

const picks=new Map<ClassId,readonly string[]>();
const SIZE={small:24,notable:32,keystone:42} as const;
const MAP_SIZE={small:8,notable:12,keystone:16} as const;

export function StatTreeTestV2({visible,classId,ownLevel,reduceMotion,onClose}:{visible:boolean;classId:ClassId;ownLevel:number;reduceMotion?:boolean;onClose:()=>void}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {width:screen}=useWindowDimensions();
 // The modal can be narrower than the window, so the map follows the measured width.
 const [measured,setMeasured]=useState(0),width=Math.min(measured||screen,560);
 const tree=useMemo(()=>statTreeV2(classId),[classId]);
 const pathColors=[C.info,C.warning,C.special];
 const [level,setLevel]=useState(ownLevel);
 const [taken,setTaken]=useState<readonly string[]>(()=>picks.get(classId)??[]);
 const [view,setView]=useState<number|'all'>('all');
 const [selectedId,setSelectedId]=useState<string|null>(null);
 useEffect(()=>{setLevel(ownLevel);setTaken(picks.get(classId)??[]);setSelectedId(null);setView('all');},[classId,ownLevel]);
 useEffect(()=>{setTaken(current=>statTreeSanitizeV2(tree,current,level));},[tree,level]);
 useEffect(()=>{picks.set(classId,taken);},[classId,taken]);
 const takenSet=useMemo(()=>new Set(taken),[taken]);
 const total=statTreePointsV2(level),left=total-taken.length;
 const spent=statTreePathSpentV2(tree,taken),totals=statTreeTotalsV2(tree,taken);
 const selected=selectedId?tree.byId.get(selectedId):undefined;
 const selectedState=selected?statTreeNodeStateV2(tree,takenSet,selected.id):'locked';
 const canRefund=selected?statTreeCanRefundV2(tree,takenSet,selected.id):false;
 const before=selected?taken.reduce((sum,id)=>{const node=tree.byId.get(id)!;return node.stat===selected.stat?sum+node.amount:sum;},0):0;
 const move=(next:Parameters<typeof statTreeApplyV2>[3])=>setTaken(current=>statTreeApplyV2(tree,current,level,next));

 const all=view==='all';
 const unit=all?(width-32)/15.6:Math.min((width-44)/6.8,64);
 const height=all?width-8:unit*7.75+44;
 const position=(node:StatTreeNodeV2)=>all?{x:width/2+node.mapX*unit,y:height/2+node.mapY*unit}:{x:width/2+node.x*unit,y:height-26-node.y*unit};
 const shown=all?tree.nodes:tree.nodes.filter(node=>node.path===view);
 const origin=all?{x:width/2,y:height/2}:{x:width/2,y:height-26};
 const line=(key:string,from:{x:number;y:number},to:{x:number;y:number},active:boolean,color:string)=>{
  const dx=to.x-from.x,dy=to.y-from.y,length=Math.sqrt(dx*dx+dy*dy),thick=active?(all?2:3):(all?1:1.5);
  return <View key={key} pointerEvents="none" style={{position:'absolute',left:(from.x+to.x)/2-length/2,top:(from.y+to.y)/2-thick/2,width:length,height:thick,borderRadius:thick,backgroundColor:active?color:C.lineStrong,transform:[{rotate:Math.atan2(dy,dx)+'rad'}]}}/>;
 };
 const edges=shown.flatMap(node=>{
  const from=position(node),color=pathColors[node.path];
  const own=node.neighbors.filter(id=>node.id<id).map(id=>line(node.id+'>'+id,from,position(tree.byId.get(id)!),takenSet.has(node.id)&&takenSet.has(id),color));
  return node.root?[line('o>'+node.id,origin,from,takenSet.has(node.id),color),...own]:own;
 });
 const dots=shown.map(node=>{
  const at=position(node),reach=statTreeNodeStateV2(tree,takenSet,node.id),state=reach==='available'&&left<=0?'locked':reach,color=pathColors[node.path];
  const size=(all?MAP_SIZE:SIZE)[node.kind],hit=all?Math.max(size,22):Math.max(size,40),isSelected=node.id===selectedId;
  const label=node.name+', '+statTreeValueV2(node.stat,node.amount)+' '+statTreeLabelV2(node.stat)+', '+(state==='taken'?'taken':state==='available'?'available':'locked');
  return <Pressable key={node.id} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:isSelected}} testID={'stat-node-'+node.id}
   onPress={()=>{setSelectedId(node.id);if(all)setView(node.path);}}
   style={{position:'absolute',left:at.x-hit/2,top:at.y-hit/2,width:hit,height:hit,alignItems:'center',justifyContent:'center'}}>
   <View style={{width:size,height:size,borderRadius:node.kind==='small'?size/2:node.kind==='notable'?4:8,transform:node.kind==='notable'?[{rotate:'45deg'}]:undefined,
    backgroundColor:state==='taken'?color:state==='available'?C.goodSurface:C.bg,
    borderWidth:isSelected?3:state==='available'?2.5:1.5,borderColor:isSelected?C.text:state==='taken'?color:state==='available'?C.good:C.lineStrong}}/>
  </Pressable>;
 });
 const pathLabels=all?tree.paths.map((name,path)=>{
  const left=path===0?width/2-60:path===1?width-126:6,top=path===0?0:height-42;
  return <Pressable key={name} accessibilityRole="button" accessibilityLabel={'Open '+name} onPress={()=>setView(path)} style={{position:'absolute',left,top,width:120,minHeight:40,alignItems:'center',justifyContent:'center'}}>
   <Text numberOfLines={1} style={{fontSize:12,fontWeight:'800',color:pathColors[path]}}>{name}</Text><Text style={s.small}>{spent[path]} / 31</Text>
  </Pressable>;
 }):null;

 return <GameModalSurface visible={visible} presentation="fullscreen" reduceMotion={reduceMotion} onClose={onClose}>
  <GameModalHeader eyebrow="2.0 TEST · STAT TREE" title={tree.name} onClose={onClose}/>
  <ScrollView style={{flex:1}} onLayout={event=>setMeasured(event.nativeEvent.layout.width)} contentContainerStyle={[s.body,{width}]} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <View style={s.pad}>
    <View style={s.between}>
     <View style={[s.pill,left>0&&{borderColor:C.good,backgroundColor:C.goodSurface}]}><Text style={[s.pillText,left>0&&{color:C.good}]}>{left} {left===1?'point':'points'} to spend</Text></View>
     <Text style={s.small}>{taken.length} / {total} spent</Text>
     <Pressable accessibilityRole="button" accessibilityLabel="Reset stat tree" accessibilityState={{disabled:!taken.length}} disabled={!taken.length} onPress={()=>{move({kind:'reset'});setSelectedId(null);}} style={({pressed})=>[s.reset,{opacity:!taken.length?.45:pressed?.72:1}]}><Text style={s.resetText}>Reset</Text></Pressable>
    </View>
    <TestLevelPicker ownLevel={ownLevel} level={level} onChange={setLevel}/>
    <View style={s.chips}>{totals.length?totals.map(row=><View key={row.stat} style={s.chip}><Text style={s.chipLabel}>{row.label}</Text><Text style={s.chipValue}>{row.value}</Text></View>):<Text style={s.small}>No stats chosen yet. Start at the centre of any path.</Text>}</View>
    <View accessibilityRole="tablist" style={s.tabs}>
     {[{id:'all' as const,label:'All',color:C.accent,count:''},...tree.paths.map((name,path)=>({id:path,label:name,color:pathColors[path],count:String(spent[path])}))].map(tab=>{const active=view===tab.id;return <Pressable key={String(tab.id)} accessibilityRole="tab" accessibilityState={{selected:active}} accessibilityLabel={tab.label} onPress={()=>setView(tab.id)}
      style={({pressed})=>[s.tab,active&&{borderColor:tab.color,backgroundColor:C.panel2},pressed&&{opacity:.72}]}>
      <Text numberOfLines={1} style={[s.tabText,{color:active?tab.color:C.muted}]}>{tab.label}</Text>{tab.count?<Text style={s.small}>{tab.count} / 31</Text>:null}</Pressable>;})}
    </View>
   </View>
   <View style={[s.canvas,{width,height}]}>
    {edges}
    <View pointerEvents="none" style={{position:'absolute',left:origin.x-(all?7:11),top:origin.y-(all?7:11),width:all?14:22,height:all?14:22,borderRadius:11,backgroundColor:C.accent}}/>
    {dots}{pathLabels}
   </View>
   <View style={s.pad}><Text style={s.small}>{all?'Tap a path to open it. ':''}Round = small bonus · diamond = notable · square = path mastery. Green ring = can take now.</Text></View>
  </ScrollView>
  <View style={s.card}>
   {selected?<>
    <View style={s.between}><Text style={[s.cardTitle,{color:pathColors[selected.path]}]}>{selected.name}</Text><Text style={s.small}>{tree.paths[selected.path]} · {selected.kind==='keystone'?'mastery':selected.kind}</Text></View>
    <Text style={s.cardBody}>{statTreeLabelV2(selected.stat)} {statTreeValueV2(selected.stat,selected.amount)} · total {statTreeValueV2(selected.stat,before)||'0'} → {statTreeValueV2(selected.stat,selectedState==='taken'?before-selected.amount:before+selected.amount)||'0'}</Text>
    {selectedState==='taken'
     ?<GameButton compact tone="secondary" title={canRefund?'Refund point':'Refund the nodes beyond it first'} disabled={!canRefund} testID="stat-node-refund" onPress={()=>move({kind:'refund',id:selected.id})}/>
     :<GameButton compact title={selectedState==='locked'?'Take a connected node first':left<=0?'No points left':'Spend 1 point'} disabled={selectedState!=='available'||left<=0} testID="stat-node-spend" onPress={()=>move({kind:'take',id:selected.id})}/>}
   </>:<Text style={s.cardBody}>Select a node to see what it gives.</Text>}
  </View>
 </GameModalSurface>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 body:{alignSelf:'center',paddingBottom:16},
 pad:{paddingHorizontal:12,paddingVertical:6,gap:8},
 between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 pill:{paddingHorizontal:10,paddingVertical:5,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel},
 pillText:{fontSize:13,lineHeight:18,fontWeight:'800',color:C.muted},
 small:{fontSize:11,lineHeight:16,color:C.muted},
 reset:{minHeight:36,minWidth:56,alignItems:'center',justifyContent:'center',paddingHorizontal:10,borderWidth:1,borderColor:C.lineStrong,borderRadius:8},
 resetText:{fontSize:12,fontWeight:'800',color:C.text},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:6},
 chip:{flexDirection:'row',gap:5,paddingHorizontal:8,paddingVertical:4,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel},
 chipLabel:{fontSize:11,lineHeight:16,color:C.muted},
 chipValue:{fontSize:11,lineHeight:16,fontWeight:'800',color:C.good},
 tabs:{flexDirection:'row',gap:6},
 tab:{flex:1,minWidth:0,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:4,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel},
 tabText:{fontSize:11,lineHeight:15,fontWeight:'800'},
 canvas:{backgroundColor:C.stage,borderTopWidth:1,borderBottomWidth:1,borderColor:C.line,overflow:'hidden'},
 card:{gap:6,paddingHorizontal:12,paddingTop:10,paddingBottom:14,borderTopWidth:1,borderTopColor:C.lineStrong,backgroundColor:C.panel,width:'100%',maxWidth:560,alignSelf:'center'},
 cardTitle:{flex:1,fontSize:15,lineHeight:20,fontWeight:'800'},
 cardBody:{fontSize:13,lineHeight:19,color:C.text},
});}
