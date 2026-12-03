/** Hidden 2.0 screen. No live navigation or client-side allocation authority. */
import React,{memo,useEffect,useMemo,useRef,useState} from 'react';
import {FlatList,Modal,Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions,type GestureResponderEvent} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {reviewMobileLayoutV2} from '../core/mobile-layout-v2-review';
import {GameButton} from './GameButton';
import {TabsV2} from './GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {FIT_TREE_CAMERA,treeRadius,treeDetailLabels,boundTreeCamera,focusTree,nearestTreeNode,panTree,touchGeometry,zoomTree,type TreeCamera,type TreePoint,type TreeViewport} from '../core/passive-tree-camera-v2';

import {classTreeStyleV2,passiveStatStyleV2,passiveNodeShapeV2} from '../core/passive-tree-style-v2';

import {buildPassiveRoutesV2,searchPassiveNodesV2} from '../core/passive-tree-inspection-v2';

import {previewPassiveRouteV2} from '../core/passive-tree-plan-v2';

import {alternativePassiveRoutesV2} from '../core/passive-tree-alternatives-v2';

type Display={label:string;value:number;unit:'flat'|'percent'|'percentage_points'};
export type PassiveTreeNodeUiV2={id:string;kind:string;stat:string;amount?:number;capAmount?:number;display:Display;x:number;y:number;root:boolean;allocated:boolean;canAllocate:boolean;canRefund:boolean;state:string;blockReason:string|null;effectiveDelta:Display|null;capped:boolean};
export type PassiveTreeUiV2={characterId:string;classId:string;version:string;revision:number;name:string;paths:readonly string[];level:number;pointsTotal:number;pointsSpent:number;pointsAvailable:number;busy:boolean;resetAllowed:boolean;nodes:readonly PassiveTreeNodeUiV2[];edges:readonly {from:string;to:string;active:boolean}[];effects:readonly (Display&{stat:string})[]};
export type PassiveTreeActionV2={kind:'allocate'|'refund';nodeId:string}|{kind:'reset'};
export type PassiveTreeCommandV2={characterId:string;policyVersion:string;expectedRevision:number;operation:PassiveTreeActionV2};
type Props={visible:boolean;tree:PassiveTreeUiV2;onClose:()=>void;onMutate?:(command:PassiveTreeCommandV2)=>Promise<void>;onRefresh?:()=>Promise<void>};
const value=(d:Display)=> (d.value>0?'+':'')+String(Math.round(d.value*100)/100)+(d.unit==='flat'?'':'%');
const reason=(r:string|null)=>r==='encounter_active'?'Finish the active encounter first.':r==='dependent_nodes'?'Refund dependent nodes first.':r==='no_points'?'No available points.':r==='not_connected'?'Connect a path to this node first.':'';
const nodeColor=(n:PassiveTreeNodeUiV2,C:ThemeColors)=>n.allocated?C.accent:n.capped?C.warning:n.canAllocate?C.good:C.disabled;
const classColor=(classId:string,C:ThemeColors)=>classTreeStyleV2(classId).tint[C.dark?'dark':'light'];

const Graph=memo(function Graph({tree,radius,C}:{tree:PassiveTreeUiV2;radius:number;C:ThemeColors}){
 const map=useMemo(()=>new Map(tree.nodes.map(n=>[n.id,n])),[tree.nodes]);
 const tint=classColor(tree.classId,C);
 return <View pointerEvents="none" style={{width:radius*2,height:radius*2}}>
  {tree.edges.map(e=>{const a=map.get(e.from),b=map.get(e.to);if(!a||!b)return null;
   const dx=(b.x-a.x)*radius,dy=(b.y-a.y)*radius,w=Math.hypot(dx,dy),h=e.active?1.8:.65;
   return <View key={e.from+'|'+e.to} style={{position:'absolute',width:w,height:h,left:radius*(1+(a.x+b.x)/2)-w/2,top:radius*(1+(a.y+b.y)/2)-h/2,backgroundColor:e.active?tint:C.lineStrong,opacity:e.active?1:.5,transform:[{rotate:Math.atan2(dy,dx)+'rad'}]}}/>;
  })}
  {tree.nodes.map(n=>{const {size,shape,state}=passiveNodeShapeV2(n),family=passiveStatStyleV2(n.stat,C.dark);
   const rim=state==='allocated'?tint:nodeColor(n,C);
   return <View key={n.id} style={{position:'absolute',left:radius*(1+n.x)-size/2,top:radius*(1+n.y)-size/2,width:size,height:size,borderRadius:shape==='circle'?size/2:shape==='square'?1:0.6,backgroundColor:state==='allocated'?tint:C.stage,borderColor:rim,borderWidth:state==='locked'?.6:1,transform:[{rotate:shape==='diamond'?'45deg':'0deg'}]}}>
    {state!=='locked'?<View style={{flex:1,borderRadius:1,backgroundColor:family.color,margin:1.2}}/>:null}
   </View>;
  })}
 </View>;
});
type Gesture={origin:TreePoint;camera:TreeCamera;start:NonNullable<ReturnType<typeof touchGeometry>>;last:TreePoint;moved:boolean};
export function PassiveTreeV2Modal({visible,tree,onClose,onMutate,onRefresh}:Props){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const {width:screenWidth,height:screenHeight,fontScale}=useWindowDimensions();
 const layout=reviewMobileLayoutV2(screenWidth,screenHeight,fontScale),compact=layout.compact||layout.short||fontScale>1.2;
 const identity=classTreeStyleV2(tree.classId),tint=classColor(tree.classId,C);
 const [size,setSize]=useState<TreeViewport>({width:0,height:0}),[camera,setCamera]=useState<TreeCamera>(FIT_TREE_CAMERA);
 const cameraRef=useRef(camera),gesture=useRef<Gesture|null>(null),pendingRef=useRef(false);
 const cameraFrame=useRef<number|null>(null);
 const [dragging,setDragging]=useState(false);
 const deferredFocus=useRef<PassiveTreeNodeUiV2|null>(null);
 const [focus,setFocus]=useState<string|null>(null),[mode,setMode]=useState<'map'|'list'|'stats'>('map'),[filter,setFilter]=useState<'all'|'available'|'allocated'>('all');
 const [search,setSearch]=useState('');
 const [showLegend,setShowLegend]=useState(false);
 const [notablesOnly,setNotablesOnly]=useState(false),[routeTarget,setRouteTarget]=useState<string|null>(null);
 const [routeOptionId,setRouteOptionId]=useState<string|null>(null);
 const [awaitingRevision,setAwaitingRevision]=useState<number|null>(null);
 const [pending,setPending]=useState(false),[error,setError]=useState(''),[confirmation,setConfirmation]=useState<PassiveTreeActionV2|null>(null);
 const scope=tree.characterId+'|'+tree.version;
 const currentScope=useRef(scope);currentScope.current=scope;
 const shown=useRef(visible);shown.current=visible;
 const latest=useRef(tree);latest.current=tree;
 const flushCamera=()=>{if(cameraFrame.current!==null){cancelAnimationFrame(cameraFrame.current);cameraFrame.current=null;}setCamera(cameraRef.current);};
 const changeCamera=(next:TreeCamera,coalesce=false)=>{cameraRef.current=next;if(!coalesce){flushCamera();return;}if(cameraFrame.current===null)cameraFrame.current=requestAnimationFrame(()=>{cameraFrame.current=null;setCamera(cameraRef.current);});};
 useEffect(()=>()=>{if(cameraFrame.current!==null)cancelAnimationFrame(cameraFrame.current);},[]);
 useEffect(()=>{setFocus(null);setMode('map');setFilter('all');setSearch('');setShowLegend(false);setNotablesOnly(false);setRouteTarget(null);setRouteOptionId(null);setAwaitingRevision(null);setError('');setConfirmation(null);gesture.current=null;setDragging(false);deferredFocus.current=null;changeCamera(FIT_TREE_CAMERA);},[scope,visible]);
 useEffect(()=>{changeCamera(boundTreeCamera(cameraRef.current,size));},[size.width,size.height]);
 useEffect(()=>{setConfirmation(null);},[tree.revision,focus,mode]);
 useEffect(()=>{if(awaitingRevision!==null&&tree.revision>awaitingRevision)setAwaitingRevision(null);},[tree.revision,awaitingRevision]);
 const node=tree.nodes.find(n=>n.id===focus);
 const routes=useMemo(()=>visible?buildPassiveRoutesV2(tree.nodes,tree.edges):buildPassiveRoutesV2([],[]),[visible,tree.nodes,tree.edges]);
 const destination=tree.nodes.find(n=>n.id===routeTarget)??node;
 const shortest=destination?routes.get(destination.id):undefined;
 const showRoute=routeTarget!==null;
 const options=useMemo(()=>visible&&showRoute&&destination&&shortest?alternativePassiveRoutesV2(tree.nodes,tree.edges,destination.id,shortest,2,routeOptionId?.split('|')??[]):[],[visible,tree.nodes,tree.edges,showRoute,destination,shortest,routeOptionId]);
 const activeOption=options.find(o=>o.id===routeOptionId)??(routeOptionId?options.find(o=>o.kind==='continued'):undefined)??options[0];
 const route=activeOption??shortest;
 useEffect(()=>{setRouteOptionId(null);},[scope,routeTarget]);
 useEffect(()=>{if(routeOptionId&&activeOption&&activeOption.id!==routeOptionId)setRouteOptionId(activeOption.id);},[routeOptionId,activeOption]);
 useEffect(()=>{if(routeTarget&&!tree.nodes.some(n=>n.id===routeTarget&&!n.allocated))setRouteTarget(null);},[tree.nodes,routeTarget]);
 const routeNodes=useMemo(()=>{const by=new Map(tree.nodes.map(n=>[n.id,n]));return (route?.steps??[]).map(id=>by.get(id)).filter((n):n is PassiveTreeNodeUiV2=>!!n);},[tree.nodes,route]);
 const nextStep=routeNodes[0];
 const plan=useMemo(()=>visible&&route?previewPassiveRouteV2(tree.nodes,tree.edges,route.steps,tree.pointsAvailable):null,[visible,tree.nodes,tree.edges,tree.pointsAvailable,route]);
 const comparisons=useMemo(()=>options.map(o=>({option:o,preview:previewPassiveRouteV2(tree.nodes,tree.edges,o.steps,tree.pointsAvailable)})),[options,tree.nodes,tree.edges,tree.pointsAvailable]);
 const totalEffect=node?tree.effects.find(e=>e.stat===node.stat)?.value??0:0;
 const localTouches=(e:GestureResponderEvent,origin:TreePoint)=>e.nativeEvent.touches.map(t=>({x:t.pageX-origin.x,y:t.pageY-origin.y}));
 const begin=(e:GestureResponderEvent)=>{
  const origin={x:e.nativeEvent.pageX-e.nativeEvent.locationX,y:e.nativeEvent.pageY-e.nativeEvent.locationY};
  const start=touchGeometry(localTouches(e,origin));if(!start)return;
  gesture.current={origin,camera:cameraRef.current,start,last:start.center,moved:start.count>1};if(start.count>1)setDragging(true);
 };
 const move=(e:GestureResponderEvent)=>{
  const g=gesture.current;if(!g)return;
  const next=touchGeometry(localTouches(e,g.origin));if(!next)return;
  if(next.count!==g.start.count){setDragging(true);g.camera=cameraRef.current;g.start=next;g.moved=true;g.last=next.center;return;}
  if(next.count>1){if(!g.moved)setDragging(true);g.moved=true;changeCamera(zoomTree(g.camera,g.camera.zoom*next.distance/g.start.distance,g.start.center,size,next.center),true);}
  else{
   const delta={x:next.center.x-g.start.center.x,y:next.center.y-g.start.center.y};
   if(Math.hypot(delta.x,delta.y)>6&&!g.moved){g.moved=true;setDragging(true);}
   if(g.moved)changeCamera(panTree(g.camera,delta,size),true);
  }
  g.last=next.center;
 };
 const release=(e:GestureResponderEvent)=>{
  const g=gesture.current;gesture.current=null;setDragging(false);flushCamera();if(!g||g.moved||g.start.count!==1)return;
  const end={x:e.nativeEvent.pageX-g.origin.x,y:e.nativeEvent.pageY-g.origin.y};
  if(Math.hypot(end.x-g.start.center.x,end.y-g.start.center.y)>6)return;
  const hit=nearestTreeNode(tree.nodes,end,cameraRef.current,size,16);if(!hit)return;
  setFocus(hit.id);
  if(cameraRef.current.zoom<3)changeCamera(focusTree(hit,3,size));
 };
 const request=async(action:PassiveTreeActionV2)=>{
  if(!onMutate||pendingRef.current||tree.busy||awaitingRevision!==null||error)return;
  const start=latest.current;
  if(start.busy||start.characterId+'|'+start.version!==scope)return;
  const legal=action.kind==='reset'?start.resetAllowed:start.nodes.some(n=>n.id===action.nodeId&&(action.kind==='allocate'?n.canAllocate:n.canRefund));
  if(!legal)return;
  pendingRef.current=true;setPending(true);setError('');setConfirmation(null);
  try{await onMutate({characterId:start.characterId,policyVersion:start.version,expectedRevision:start.revision,operation:action});
   if(currentScope.current===scope&&shown.current&&latest.current.revision<=start.revision)setAwaitingRevision(start.revision);
  }
  catch{if(currentScope.current===scope&&shown.current)setError('Save not confirmed. Refresh first.');}
  finally{pendingRef.current=false;setPending(false);}
 };
 const refresh=async()=>{if(!onRefresh||pendingRef.current)return;pendingRef.current=true;setPending(true);try{await onRefresh();if(currentScope.current===scope&&shown.current)setError('');}catch{if(currentScope.current===scope&&shown.current)setError('Could not refresh the tree.');}finally{pendingRef.current=false;setPending(false);}};
 const selectNode=(n:PassiveTreeNodeUiV2)=>{setFocus(n.id);if(mode!=='map'){deferredFocus.current=n;setMode('map');}else changeCamera(focusTree(n,Math.max(3,cameraRef.current.zoom),size));};
 const radius=treeRadius(size);
 const neighbors=useMemo(()=>new Set(tree.edges.flatMap(e=>e.from===focus?[e.to]:e.to===focus?[e.from]:[])),[tree.edges,focus]);
 const labels=useMemo(()=>!visible||mode!=='map'||dragging?[]:treeDetailLabels(tree.nodes,neighbors,focus,camera,size),[visible,mode,dragging,tree.nodes,neighbors,focus,camera,size]);
 const list=useMemo(()=>visible&&mode==='list'?searchPassiveNodesV2(tree.nodes,routes,search,filter,notablesOnly):[],[visible,mode,tree.nodes,routes,search,filter,notablesOnly]);
 const disabled=pending||tree.busy||!onMutate||!!error||awaitingRevision!==null;
 return <Modal visible={visible} presentationStyle="fullScreen" allowSwipeDismissal={false} animationType="none"
  onRequestClose={()=>{/* Native Android back and edge gestures must not dismiss this map. Use Back. */}}>
  <SafeAreaProvider style={{flex:1}}><SafeAreaView style={s.safe} edges={['top','bottom','left','right']} accessibilityViewIsModal>
   <View style={[s.header,compact&&s.headerCompact]}>
    <GameButton title="‹ Back" tone="secondary" compact disabled={pending} onPress={onClose}/>
    <View style={[s.crest,{borderColor:tint}]} accessibilityLabel={identity.name}><Text style={[s.crestText,{color:tint}]}>{identity.crest}</Text></View><View style={s.flex}><Text accessibilityRole="header" style={[s.title,{color:tint}]}>{tree.name}</Text><Text style={s.muted}>{identity.name} · Lv {tree.level}</Text></View>
    <View style={[s.points,layout.largeText&&{flexBasis:'100%',flexDirection:'row',alignItems:'center',justifyContent:'flex-end',gap:6}]}><Text style={s.point}>{tree.pointsAvailable}</Text><Text style={s.muted}>Points left / {tree.pointsTotal}</Text></View>
   </View>
   <View style={s.progressTrack} accessibilityRole="progressbar" accessibilityLabel={tree.pointsSpent+' of '+tree.pointsTotal+' passive points spent'} accessibilityValue={{min:0,max:100,now:Math.floor(Math.max(0,Math.min(100,tree.pointsTotal?100*tree.pointsSpent/tree.pointsTotal:0)))}}><View style={{width:`${Math.max(0,Math.min(100,(tree.pointsTotal?tree.pointsSpent/tree.pointsTotal:0)*100))}%` as `${number}%`,height:3,backgroundColor:tint}}/></View>
   <TabsV2<'map'|'list'|'stats'> domain="magic" active={mode} onChange={setMode} options={[{id:'map',label:'Tree'},{id:'list',label:'Nodes'},{id:'stats',label:'Stats'}]}/>
   {mode==='map'?<>
    {!compact?<Text style={s.pathNames}>{tree.paths.join(' · ')}</Text>:null}
    <View style={s.map} onLayout={e=>{const {width,height}=e.nativeEvent.layout;const nextSize={width,height};setSize(nextSize);if(deferredFocus.current){changeCamera(focusTree(deferredFocus.current,Math.max(3,cameraRef.current.zoom),nextSize));deferredFocus.current=null;}}}
      onStartShouldSetResponder={()=>true} onMoveShouldSetResponderCapture={()=>true}
      onResponderGrant={begin} onTouchStart={e=>{if(gesture.current&&e.nativeEvent.touches.length>1){gesture.current.moved=true;setDragging(true);}}} onResponderMove={move} onResponderRelease={release}
      onResponderTerminationRequest={()=>false} onResponderTerminate={()=>{gesture.current=null;setDragging(false);flushCamera();}}
      accessibilityLabel="Passive tree map. Drag to move, pinch to zoom. Use Nodes for accessible selection.">
      {size.width>0&&size.height>0?<View pointerEvents="none" style={{position:'absolute',left:size.width/2-radius,top:size.height/2-radius,width:radius*2,height:radius*2,transform:[{translateX:camera.x},{translateY:camera.y},{scale:camera.zoom}]}}>
       <Graph tree={tree} radius={radius} C={C}/>
       {showRoute?routeNodes.map((n,i)=>{const a=routeNodes[i-1];if(!a)return null;const dx=(n.x-a.x)*radius,dy=(n.y-a.y)*radius,w=Math.hypot(dx,dy);return <View key={'route-link:'+n.id} style={{position:'absolute',width:w,height:1.6,left:radius*(1+(n.x+a.x)/2)-w/2,top:radius*(1+(n.y+a.y)/2)-.8,backgroundColor:C.info,transform:[{rotate:Math.atan2(dy,dx)+'rad'}]}}/>;}):null}
       {showRoute?routeNodes.map(n=><View key={'route:'+n.id} style={{position:'absolute',left:radius*(1+n.x)-4,top:radius*(1+n.y)-4,width:8,height:8,borderRadius:4,borderColor:C.info,borderWidth:1}}/>):null} 
       {node?<View pointerEvents="none" style={{position:'absolute',left:radius*(1+node.x)-4.5,top:radius*(1+node.y)-4.5,width:9,height:9,borderRadius:5,borderWidth:1,borderColor:C.text}}/>:null}
      </View>:null}
      {labels.map(l=><View pointerEvents="none" key={l.node.id} style={[s.mapLabel,{left:l.x-30,top:l.y+10,borderColor:nodeColor(l.node,C)}]}><Text numberOfLines={1} style={s.mapLabelText}>{l.node.display.label}</Text><Text style={s.mapLabelValue}>{value(l.node.display)}</Text></View>)}
    </View>
    <View style={s.tools}>
     <GameButton compact tone="secondary" title="−" accessibilityLabel="Zoom out" disabled={camera.zoom<=1} onPress={()=>changeCamera(zoomTree(cameraRef.current,camera.zoom/1.35,{x:size.width/2,y:size.height/2},size))}/>
     <GameButton compact tone="secondary" title="+" accessibilityLabel="Zoom in" disabled={camera.zoom>=7} onPress={()=>changeCamera(zoomTree(cameraRef.current,camera.zoom*1.35,{x:size.width/2,y:size.height/2},size))}/>
     <GameButton compact tone="secondary" title="Fit" onPress={()=>changeCamera(FIT_TREE_CAMERA)}/>
     <GameButton compact tone="secondary" title="Origin" onPress={()=>{const root=tree.nodes.find(n=>n.root);if(root)selectNode(root);}}/>
     <Text style={s.muted}>{Math.round(camera.zoom*100)}%</Text>
    </View>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:showLegend}} onPress={()=>setShowLegend(v=>!v)} style={s.legendToggle}><Text style={s.muted}>{showLegend?'Hide map legend':'Map legend & help'}</Text><Text style={s.flexText}>{showLegend?'−':'+'}</Text></Pressable>
    {showLegend?<><View style={s.legend}>{[{label:'Spent',color:tint,filled:true},{label:'Available',color:C.good,filled:false},{label:'Locked',color:C.disabled,filled:false},{label:'Capped',color:C.warning,filled:false}].map(item=><View key={item.label} style={s.legendItem}><View style={[s.legendDot,{borderColor:item.color,backgroundColor:item.filled?item.color:'transparent'}]}/><Text style={s.legendText}>{item.label}</Text></View>)}</View><Text style={s.muted}>Drag to move, pinch to zoom. Select a node to inspect it, or use Nodes for an accessible list.</Text></>:null}
   </>:mode==='list'?<View style={s.flex}>
    <TabsV2<'all'|'available'|'allocated'> domain="magic" active={filter} onChange={setFilter} options={[{id:'all',label:'All'},{id:'available',label:'Available'},{id:'allocated',label:'Spent'}]}/>
    <View style={s.row}><Text style={[s.muted,s.flex]}>{list.length} nodes</Text><GameButton compact tone="secondary" selected={notablesOnly} title="Notables" onPress={()=>setNotablesOnly(v=>!v)}/></View>
    <TextInput accessibilityLabel="Search passive stats" placeholder="Search stats…" placeholderTextColor={C.muted} value={search} onChangeText={setSearch} autoCorrect={false} style={s.search}/>
    <FlatList showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" data={list} keyExtractor={n=>n.id} initialNumToRender={12} maxToRenderPerBatch={10} windowSize={7} renderItem={({item:n})=><Pressable accessibilityRole="button" accessibilityState={{selected:focus===n.id}} accessibilityLabel={n.display.label+', '+value(n.display)+', '+(n.allocated?'Spent':n.canAllocate?'Available':n.capped?'Capped':'Locked')} onPress={()=>setFocus(n.id)} style={[s.listRow,focus===n.id&&s.selectedRow]}><View style={[s.statGlyph,{borderColor:nodeColor(n,C)}]}><Text style={[s.glyphText,{color:passiveStatStyleV2(n.stat,C.dark).color}]}>{passiveStatStyleV2(n.stat,C.dark).glyph}</Text></View><View style={s.flex}><Text style={s.flexText}>{n.display.label}</Text>{n.root||n.kind==='notable'?<Text style={s.muted}>{n.root?'Class origin':'Notable'}</Text>:null}</View><Text style={s.stat}>{value(n.display)}</Text><Text style={s.muted}>{n.allocated?'Spent':n.canAllocate?'Available':routes.has(n.id)?routes.get(n.id)!.points+' pt path':'Locked'}</Text></Pressable>} ListEmptyComponent={<Text style={s.muted}>No nodes in this filter.</Text>}/>
   </View>:<ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={s.flex} contentContainerStyle={s.stats}>
    {showRoute&&destination&&plan?<View style={s.planPanel}><Text style={s.flexText}>Planned route · {destination.display.label}</Text><Text style={s.muted}>{plan.points} points · {plan.missingPoints?plan.missingPoints+' more needed':'Within current budget'} · Preview only</Text>{comparisons.length>1?<View style={{gap:4}}>{comparisons.map(({option:o,preview:p})=><Pressable key={o.id} accessibilityRole="button" accessibilityState={{selected:activeOption?.id===o.id}} onPress={()=>setRouteOptionId(o.id)} style={[s.optionRow,{borderColor:activeOption?.id===o.id?tint:C.line}]}><View style={s.flex}><Text style={s.flexText}>{o.kind==='shortest'?'Shortest path':o.kind==='continued'?'Continue selected path':o.kind==='focused'?'More target stat':'Alternative path'}</Text><Text style={s.muted}>{o.points} points{o.extraPoints>0?' · +'+o.extraPoints+' extra':''}{p?.missingPoints?' · need '+p.missingPoints+' more':''}</Text>{p?<Text style={s.muted} numberOfLines={2}>{p.rows.filter(r=>r.gain>0).map(r=>r.label+' '+value({...r,value:r.gain})).join(' · ')||'No additional effective stats'}</Text>:null}</View><Text style={{color:activeOption?.id===o.id?tint:C.muted}}>{activeOption?.id===o.id?'Selected':'View'}</Text></Pressable>)}</View>:null}{plan.rows.map(r=><View key={r.stat} style={s.planRow}><Text style={[s.flexText,s.flex]}>{r.label}</Text><View style={{alignItems:'flex-end'}}><Text style={s.stat}>{value({...r,value:r.current})} → {value({...r,value:r.projected})}</Text>{r.clipped>0?<Text style={s.warning}>{value({...r,value:r.clipped})} limited by cap</Text>:null}</View></View>)}<Text style={s.muted}>Passive bonuses only.</Text></View>:null}
    <Text style={s.flexText}>Current passive bonuses</Text>
    {tree.effects.length?tree.effects.map(e=><View key={e.stat} style={s.listRow}><View style={[s.statGlyph,{borderColor:C.lineStrong}]}><Text style={[s.glyphText,{color:passiveStatStyleV2(e.stat,C.dark).color}]}>{passiveStatStyleV2(e.stat,C.dark).glyph}</Text></View><Text style={[s.flexText,s.flex]}>{e.label}</Text><Text style={s.stat}>{value(e)}</Text></View>):<Text style={s.muted}>No passive stats allocated yet.</Text>}
   </ScrollView>}
   <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={[s.footerScroll,compact&&s.footerCompact,{maxHeight:layout.treeFooterMaxHeight}]} contentContainerStyle={s.footer} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
    {tree.busy?<Text style={s.warning}>Locked during combat.</Text>:null}
    {!onMutate?<Text style={s.muted}>Read-only preview.</Text>:null}
    {awaitingRevision!==null&&!error?<View style={s.row}><Text accessibilityLiveRegion="polite" style={[s.muted,s.flex]}>Updating tree…</Text>{onRefresh?<GameButton compact title="Refresh" disabled={pending} onPress={refresh}/>:null}</View>:null}
    {error?<View style={s.row}><Text accessibilityLiveRegion="polite" style={[s.warning,s.flex]}>{error}</Text>{onRefresh?<GameButton compact title="Refresh" disabled={pending} onPress={refresh}/>:null}</View>:null}
    {confirmation?<View style={s.confirm}><Text style={s.flexText}>{confirmation.kind==='reset'?'Refund all '+tree.pointsSpent+' points?':'Refund '+(tree.nodes.find(n=>n.id===confirmation.nodeId)?.display.label??'selected node')+'?'}</Text><View style={s.row}><GameButton compact tone="secondary" title="Cancel" onPress={()=>setConfirmation(null)}/><GameButton compact tone="danger" title="Confirm" disabled={disabled} onPress={()=>request(confirmation)}/></View></View>
     :node?<View style={s.row}><View style={[s.statGlyph,{borderColor:nodeColor(node,C)}]}><Text style={[s.glyphText,{color:passiveStatStyleV2(node.stat,C.dark).color}]}>{passiveStatStyleV2(node.stat,C.dark).glyph}</Text></View><View style={s.flex}><Text style={s.flexText}>{node.display.label} · {value(node.display)}</Text><Text style={s.muted}>{node.effectiveDelta?('Change: '+value(node.effectiveDelta)):reason(node.blockReason)||node.state}</Text>{node.effectiveDelta?<Text style={s.muted}>Passive total: {value({...node.effectiveDelta,value:totalEffect})} → {value({...node.effectiveDelta,value:totalEffect+node.effectiveDelta.value})}</Text>:null}{node.capped?<Text style={s.warning}>Stat cap reached</Text>:null}</View>
      <GameButton compact title={node.allocated?'Refund':'Allocate 1'} disabled={disabled||!(node.allocated?node.canRefund:node.canAllocate)} onPress={()=>node.allocated?setConfirmation({kind:'refund',nodeId:node.id}):request({kind:'allocate',nodeId:node.id})}/>
     </View>:<Text style={s.muted}>Select a node.</Text>}
    {!confirmation&&mode==='list'&&node?<GameButton compact tone="secondary" title="Show on tree" onPress={()=>selectNode(node)}/>:null}
    {!confirmation&&destination&&!destination.allocated&&route&&(route.points>1||showRoute)?<View style={s.row}><Text style={[s.muted,s.flex]}>{route.points} {route.points===1?'point':'points'} to {destination.display.label}{route.points>tree.pointsAvailable?' · need '+(route.points-tree.pointsAvailable)+' more':''}</Text><GameButton compact tone="secondary" title={showRoute?'Hide path':'Show path'} selected={showRoute} onPress={()=>{if(showRoute){setRouteTarget(null);setRouteOptionId(null);}else{setRouteTarget(destination.id);selectNode(destination);}}}/>{showRoute&&nextStep&&mode!=='stats'?<GameButton compact tone="secondary" title="Next step" onPress={()=>selectNode(nextStep)}/>:null}</View>:null}
    {!confirmation&&showRoute&&node&&!node.allocated&&node.id!==destination?.id&&node.id!==nextStep?.id?<GameButton compact tone="secondary" title="Plan selected node" onPress={()=>{setRouteOptionId(null);setRouteTarget(node.id);}}/>:null}
    {!confirmation&&destination&&!destination.allocated&&plan&&route&&showRoute?<GameButton compact tone="secondary" title={mode==='stats'?'Return to planned route':'Preview route gains'} onPress={()=>{if(mode==='stats')selectNode(destination);else{setRouteTarget(destination.id);setMode('stats');}}}/>:null}
    {mode==='stats'&&!confirmation?<GameButton compact tone="danger" title="Reset tree" disabled={disabled||!tree.resetAllowed} onPress={()=>setConfirmation({kind:'reset'})}/>:null}
   </ScrollView>
  </SafeAreaView></SafeAreaProvider>
 </Modal>;
}
const styles=(C:ThemeColors)=>StyleSheet.create({
 safe:{flex:1,backgroundColor:C.bg,paddingHorizontal:spacing.sm,gap:6},header:{flexDirection:'row',alignItems:'center',gap:8},headerCompact:{flexWrap:'wrap'},flex:{flex:1,minWidth:0},title:{...typography.title,color:C.text},muted:{...typography.caption,color:C.muted},points:{alignItems:'flex-end'},point:{...typography.hero,color:C.good},tabs:{flexDirection:'row',gap:5},map:{flex:1,minHeight:100,overflow:'hidden',backgroundColor:C.stage,borderColor:C.lineStrong,borderWidth:1,borderRadius:radii.md},tools:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,flexWrap:'wrap'},footerScroll:{flexGrow:0,flexShrink:1,maxHeight:'46%',borderTopWidth:1,borderColor:C.line,backgroundColor:C.panel},footerCompact:{maxHeight:'38%'},footer:{gap:6,padding:8},row:{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'},confirm:{gap:6},flexText:{...typography.bodyStrong,color:C.text,flexShrink:1},warning:{...typography.caption,color:C.warning},stat:{...typography.bodyStrong,color:C.accent},listRow:{minHeight:44,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:8,paddingVertical:6,flexWrap:'wrap',borderBottomWidth:1,borderColor:C.line},selectedRow:{borderLeftWidth:3,borderLeftColor:C.selectionLine,backgroundColor:C.selection},dot:{width:9,height:9,borderRadius:5},stats:{gap:4},planPanel:{padding:8,gap:6,borderRadius:radii.md,borderWidth:1,borderColor:C.info,backgroundColor:C.panel},optionRow:{minHeight:44,flexDirection:'row',alignItems:'center',gap:6,padding:7,borderWidth:1,borderRadius:radii.sm},planRow:{flexDirection:'row',alignItems:'center',gap:6,paddingVertical:4,borderBottomWidth:1,borderColor:C.line},crest:{width:30,height:30,borderWidth:1,borderRadius:5,alignItems:'center',justifyContent:'center',backgroundColor:C.panel2},crestText:{fontWeight:'800',fontSize:12},titleCompact:{fontSize:15,lineHeight:20},progressTrack:{height:3,backgroundColor:C.line,borderRadius:2,overflow:'hidden'},pathNames:{...typography.caption,color:C.muted,textAlign:'center'},legendToggle:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:spacing.sm},legend:{flexDirection:'row',justifyContent:'center',flexWrap:'wrap',gap:9},legendItem:{flexDirection:'row',alignItems:'center',gap:4},legendDot:{width:8,height:8,borderRadius:4,borderWidth:1},legendText:{...typography.caption,color:C.muted},statGlyph:{width:34,height:30,borderRadius:5,borderWidth:1,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center'},glyphText:{fontSize:10,fontWeight:'800'},search:{minHeight:44,color:C.text,backgroundColor:C.inputBg,borderColor:C.lineStrong,borderWidth:1,borderRadius:radii.sm,paddingHorizontal:10,marginVertical:6},mapLabel:{position:'absolute',width:60,backgroundColor:C.panel,borderWidth:1,borderRadius:4,paddingHorizontal:2,paddingVertical:1,alignItems:'center'},mapLabelText:{fontSize:10,color:C.muted},mapLabelValue:{fontSize:10,fontWeight:'700',color:C.text},
});
