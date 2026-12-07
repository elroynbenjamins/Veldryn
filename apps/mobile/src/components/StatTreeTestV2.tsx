/** Tester-only stat tree screen (constellation map).
 *
 * Local preview: picks stay in memory on this device, are never saved or sent
 * to the server and do not change the character. Never mount for regular players.
 */
import {useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {ClassId} from '../core/types';
import {statTreeApplyV2,statTreeCanRefundV2,statTreeNodeStateV2,statTreePathSpentV2,statTreePointsV2,statTreeRouteV2,statTreeSanitizeV2,statTreeTakeRouteV2,statTreeTotalsV2,statTreeV2,statTreeValueV2,statTreeLabelV2,type StatTreeNodeV2} from '../core/stat-tree-concept-v2';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,touchTargetMin,typography,type ThemeColors} from '../theme/theme';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {ProgressLineV2,SectionV2} from './GameUiV2';
import {StatIcon,type StatIconKind} from './StatIcon';

/** Lets a tester try the trees above the level the character has reached. */
export function TestLevelPicker({ownLevel,level,onChange}:{ownLevel:number;level:number;onChange:(level:number)=>void}){
 const C=useGameTheme();
 const levels=[ownLevel,...[10,30,50,100].filter(value=>value>ownLevel)];
 return <View style={{gap:spacing.sm}}>
  <Text style={[typography.caption,{color:C.muted}]}>Try the tree at a higher level. Nothing here is saved or changes your character.</Text>
  <View accessibilityRole="radiogroup" accessibilityLabel="Preview level" style={{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm}}>
   {levels.map(value=>{const selected=value===level;return <Pressable key={value} accessibilityRole="radio" accessibilityState={{selected}} accessibilityLabel={'Preview level '+value} onPress={()=>onChange(value)}
    style={({pressed})=>({minWidth:56,minHeight:touchTargetMin,alignItems:'center',justifyContent:'center',paddingHorizontal:spacing.md,borderWidth:1,borderRadius:8,borderColor:selected?C.selectionLine:C.line,backgroundColor:selected?C.selection:C.panel2,opacity:pressed?.72:1})}>
    <Text style={[typography.bodyStrong,{color:selected?C.text:C.muted}]}>{value===ownLevel?'Lv '+value+' · yours':'Lv '+value}</Text></Pressable>;})}
  </View>
 </View>;
}

const picks=new Map<ClassId,readonly string[]>();
const SIZE={small:18,notable:36,keystone:52} as const;
/** The game's stat icon for each tree stat, drawn inside notables and masteries. */
const STAT_ICONS:Readonly<Record<string,StatIconKind>>={attackFlat:'attack',defenseFlat:'defense',maxHpFlat:'health',maxHpBps:'health',healingPowerFlat:'currentHealth',healingPowerBps:'currentHealth',accuracyFlat:'accuracy',evasionFlat:'evasion',hasteBps:'haste',critChanceBps:'critChance',damageReductionBps:'armor',retaliationBps:'retaliation',wardBps:'ward',shieldStrengthBps:'tenacity',physicalDamageBps:'physical',fireDamageBps:'fire',shadowDamageBps:'shadow',arcaneDamageBps:'arcane',natureDamageBps:'nature',arcaneResistanceBps:'resistance'};
const statIcon=(stat:string):StatIconKind=>STAT_ICONS[stat]??'power';
const MAP_SIZE={small:8,notable:11,keystone:16} as const;
const PATH_NODES=31;
const KIND_LABEL={small:'Small bonus',notable:'Notable',keystone:'Path mastery'} as const;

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
 const selectedTaken=selected?takenSet.has(selected.id):false;
 const canRefund=selected?statTreeCanRefundV2(tree,takenSet,selected.id):false;
 const route=useMemo(()=>selected?statTreeRouteV2(tree,takenSet,selected.id):[],[tree,takenSet,selected]);
 const routeSet=useMemo(()=>new Set(route),[route]);
 const before=selected?taken.reduce((sum,id)=>{const node=tree.byId.get(id)!;return node.stat===selected.stat?sum+node.amount:sum;},0):0;
 const routeGain=selected?route.reduce((sum,id)=>{const node=tree.byId.get(id)!;return node.stat===selected.stat?sum+node.amount:sum;},0):0;

 const all=view==='all';
 const unit=all?(width-32)/15.6:Math.min((width-60)/6.8,64);
 const height=all?width+40:unit*7.75+56;
 const base=all?height/2+18:height-30;
 const position=(node:StatTreeNodeV2)=>all?{x:width/2+node.mapX*unit,y:base+node.mapY*unit}:{x:width/2+node.x*unit,y:base-node.y*unit};
 const shown=all?tree.nodes:tree.nodes.filter(node=>node.path===view);
 const origin={x:width/2,y:base};
 const line=(key:string,from:{x:number;y:number},to:{x:number;y:number},mode:'taken'|'route'|'idle',color:string)=>{
  const dx=to.x-from.x,dy=to.y-from.y,length=Math.sqrt(dx*dx+dy*dy),tone=mode==='taken'?color:mode==='route'?C.good:C.lineStrong;
  const bar=(suffix:string,thick:number,background:string,opacity:number)=><View key={key+suffix} pointerEvents="none" style={{position:'absolute',left:(from.x+to.x)/2-length/2,top:(from.y+to.y)/2-thick/2,width:length,height:thick,borderRadius:thick,backgroundColor:background,opacity,transform:[{rotate:Math.atan2(dy,dx)+'rad'}]}}/>;
  // A lit link is a thin bright core over a soft halo; an unlit one is a hairline.
  return mode==='idle'?[bar('',all?1:1.5,tone,.7)]:[bar('h',all?4:8,tone,.22),bar('',all?1.5:2.5,tone,1)];
 };
 const lit=(id:string|null)=>id===null||takenSet.has(id);
 const linkMode=(a:string|null,b:string)=>{
  if(lit(a)&&lit(b))return 'taken' as const;
  const onRoute=(id:string|null)=>id!==null&&routeSet.has(id);
  return (lit(a)||onRoute(a))&&(lit(b)||onRoute(b))?'route' as const:'idle' as const;
 };
 const edges=shown.flatMap(node=>{
  const from=position(node),color=pathColors[node.path];
  const own=node.neighbors.filter(id=>node.id<id).map(id=>line(node.id+'>'+id,from,position(tree.byId.get(id)!),linkMode(node.id,id),color));
  return node.root?[line('o>'+node.id,origin,from,linkMode(null,node.id),color),...own]:own;
 });
 const dots=shown.map(node=>{
  const at=position(node),reach=statTreeNodeStateV2(tree,takenSet,node.id),state=reach==='available'&&left<=0?'locked':reach,color=pathColors[node.path];
  const isSelected=node.id===selectedId,onRoute=routeSet.has(node.id),open=state==='available'||onRoute,on=state==='taken';
  const sameStat=!selected||selected.stat===node.stat||on||onRoute;
  const size=(all?MAP_SIZE:SIZE)[node.kind],hit=all?Math.max(size,22):Math.max(size,touchTargetMin-4);
  const tone=on?color:open?C.good:C.lineStrong,turn=node.kind==='notable'?[{rotate:'45deg'}]:undefined;
  const corner=(box:number)=>node.kind==='small'?box/2:node.kind==='notable'?Math.max(2,box*.16):Math.max(3,box*.24);
  const label=node.name+', '+statTreeValueV2(node.stat,node.amount)+' '+statTreeLabelV2(node.stat)+', '+(on?'taken':state==='available'?'available':'locked');
  const halo=size+(all?6:12),core=node.kind==='small'?size*.42:size*.5;
  return <Pressable key={node.id} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:isSelected}} testID={'stat-node-'+node.id}
   onPress={()=>{setSelectedId(node.id);if(all)setView(node.path);}}
   style={{position:'absolute',left:at.x-hit/2,top:at.y-hit/2,width:hit,height:hit,alignItems:'center',justifyContent:'center',opacity:all||sameStat?1:.4}}>
   {on||open?<View pointerEvents="none" style={{position:'absolute',width:halo,height:halo,borderRadius:corner(halo),backgroundColor:tone,opacity:on?.2:.12,transform:turn}}/>:null}
   {isSelected&&!all?<View pointerEvents="none" style={{position:'absolute',width:halo+4,height:halo+4,borderRadius:corner(halo+4),borderWidth:1.5,borderColor:C.text,transform:turn}}/>:null}
   <View style={{width:size,height:size,alignItems:'center',justifyContent:'center',borderRadius:corner(size),transform:turn,backgroundColor:C.bg,borderWidth:all?1:on||open?2:1.5,borderColor:tone}}>
    {all||node.kind==='small'
     ?<View style={{width:core,height:core,borderRadius:core,backgroundColor:on?color:open?C.good:'transparent',opacity:on?1:.55}}/>
     :<View style={{transform:node.kind==='notable'?[{rotate:'-45deg'}]:undefined}}><StatIcon kind={statIcon(node.stat)} size={node.kind==='keystone'?28:20} color={on?color:open?C.good:C.muted}/></View>}
   </View>
  </Pressable>;
 });
 const rings=all?[2.6,5,7.3].map(radius=><View key={radius} pointerEvents="none" style={{position:'absolute',left:origin.x-radius*unit,top:origin.y-radius*unit,width:radius*unit*2,height:radius*unit*2,borderRadius:radius*unit,borderWidth:1,borderColor:C.line,opacity:.5}}/>):null;
 const pathLabels=all?tree.paths.map((name,path)=>{
  const x=path===0?width/2-70:path===1?width-146:6,y=path===0?4:height-48;
  return <Pressable key={name} accessibilityRole="button" accessibilityLabel={'Open '+name+', '+spent[path]+' of '+PATH_NODES+' taken'} onPress={()=>setView(path)} style={({pressed})=>({position:'absolute',left:x,top:y,width:140,minHeight:touchTargetMin,alignItems:'center',justifyContent:'center',opacity:pressed?.72:1})}>
   <Text numberOfLines={1} style={[typography.bodyStrong,{color:pathColors[path]}]}>{name} ›</Text><Text style={[typography.caption,{color:C.muted}]}>{spent[path]} / {PATH_NODES}</Text>
  </Pressable>;
 }):null;
 const tabs=[{id:'all' as const,label:'All paths',color:C.accent,count:taken.length},...tree.paths.map((name,path)=>({id:path,label:name,color:pathColors[path],count:spent[path]}))];
 const takeLabel=route.length===0?'':left<route.length?(left<=0?'No points left':'Needs '+route.length+' points · you have '+left):route.length===1?'Spend 1 point':'Take route · '+route.length+' points';

 return <GameModalSurface visible={visible} presentation="fullscreen" reduceMotion={reduceMotion} onClose={onClose}>
  <GameModalHeader eyebrow="2.0 TEST · STAT TREE" title={tree.name} onClose={onClose}/>
  <ScrollView style={{flex:1}} onLayout={event=>setMeasured(event.nativeEvent.layout.width)} contentContainerStyle={[s.body,{width}]} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <View style={s.pad}>
    <View style={s.summary}>
     <View style={s.points}><Text style={[typography.hero,{color:left>0?C.good:C.muted,fontVariant:['tabular-nums']}]}>{left}</Text><Text style={[typography.caption,{color:C.muted}]}>{left===1?'point':'points'} to spend</Text></View>
     <View style={{flex:1,gap:spacing.xs}}>
      <View style={s.between}><Text style={[typography.caption,{color:C.muted}]}>Level {level} · {taken.length} of {total} spent</Text>
       <Pressable accessibilityRole="button" accessibilityLabel="Reset stat tree" accessibilityState={{disabled:!taken.length}} disabled={!taken.length} onPress={()=>{setTaken(current=>statTreeApplyV2(tree,current,level,{kind:'reset'}));setSelectedId(null);}} hitSlop={12} style={({pressed})=>({opacity:!taken.length?.4:pressed?.72:1})}><Text style={[typography.bodyStrong,{color:C.bad}]}>Reset</Text></Pressable></View>
      <ProgressLineV2 label="Points spent" current={taken.length} max={Math.max(1,total)} domain="magic"/>
     </View>
    </View>
    <View accessibilityRole="tablist" style={s.tabs}>
     {tabs.map(tab=>{const active=view===tab.id;return <Pressable key={String(tab.id)} accessibilityRole="tab" accessibilityState={{selected:active}} accessibilityLabel={tab.label+', '+tab.count+' taken'} onPress={()=>setView(tab.id)}
      style={({pressed})=>[s.tab,{borderBottomColor:active?tab.color:'transparent',backgroundColor:active?C.selection:'transparent'},pressed&&{opacity:.72}]}>
      <Text numberOfLines={1} style={[typography.caption,{fontWeight:'700',color:active?tab.color:C.muted}]}>{tab.label}</Text>
      <Text style={[typography.caption,{color:active?C.text:C.muted,fontVariant:['tabular-nums']}]}>{tab.count}</Text></Pressable>;})}
    </View>
   </View>
   <View style={[s.canvas,{width,height}]}>
    {rings}{edges}
    <View pointerEvents="none" style={{position:'absolute',left:origin.x-(all?9:15),top:origin.y-(all?9:15),width:all?18:30,height:all?18:30,borderRadius:15,alignItems:'center',justifyContent:'center',backgroundColor:C.bg,borderWidth:all?1.5:2,borderColor:C.accent}}><View style={{width:all?6:10,height:all?6:10,borderRadius:5,backgroundColor:C.accent}}/></View>
    {dots}{pathLabels}
    {!all?<View pointerEvents="none" style={s.canvasTitle}><Text style={[typography.title,{color:pathColors[view as number]}]}>{tree.paths[view as number]}</Text><Text style={[typography.caption,{color:C.muted}]}>{spent[view as number]} of {PATH_NODES} taken</Text></View>:null}
   </View>
   <View style={s.legend}>
    {[{label:'Small',shape:{borderRadius:7,transform:[{scale:.75}]}},{label:'Notable',shape:{borderRadius:3,transform:[{rotate:'45deg'}]}},{label:'Mastery',shape:{borderRadius:4}}].map(item=><View key={item.label} style={s.legendItem}><View style={[{width:14,height:14,borderWidth:1.5,borderColor:C.lineStrong},item.shape]}/><Text style={[typography.caption,{color:C.muted}]}>{item.label}</Text></View>)}
    <View style={s.legendItem}><View style={{width:14,height:14,borderRadius:7,borderWidth:2,borderColor:C.good,backgroundColor:C.goodSurface}}/><Text style={[typography.caption,{color:C.muted}]}>Can take</Text></View>
   </View>
   <View style={s.pad}>
    <SectionV2 title="Your bonuses" domain="magic" summary={totals.length?taken.length+' nodes':undefined}>
     {totals.length?<View style={s.bonusGrid}>{totals.map(row=><View key={row.stat} style={s.bonus}><View style={{flexDirection:'row',alignItems:'center',gap:6}}><StatIcon kind={statIcon(row.stat)} size={16}/><Text numberOfLines={1} style={[typography.caption,{flex:1,color:C.muted}]}>{row.label}</Text></View><Text style={[typography.bodyStrong,{color:C.good,fontVariant:['tabular-nums']}]}>{row.value}</Text></View>)}</View>
      :<Text style={[typography.body,{color:C.muted}]}>Nothing yet. Every path starts at the centre; open one and take its first node.</Text>}
    </SectionV2>
    <SectionV2 title="Tester tools" domain="quests"><TestLevelPicker ownLevel={ownLevel} level={level} onChange={setLevel}/></SectionV2>
   </View>
  </ScrollView>
  <View style={s.card}>
   {selected?<>
    <View style={s.between}>
     <Text numberOfLines={1} style={[typography.title,{flex:1,color:pathColors[selected.path]}]}>{selected.name}</Text>
     <View style={[s.badge,{borderColor:pathColors[selected.path]}]}><Text style={[typography.caption,{color:pathColors[selected.path],fontWeight:'700'}]}>{KIND_LABEL[selected.kind]}</Text></View>
    </View>
    <View style={s.between}>
     <View style={{flexDirection:'row',alignItems:'center',gap:6,flexShrink:1}}><StatIcon kind={statIcon(selected.stat)} size={18}/><Text style={[typography.body,{color:C.text,flexShrink:1}]}>{statTreeLabelV2(selected.stat)} <Text style={{color:C.good,fontWeight:'700'}}>{statTreeValueV2(selected.stat,selected.amount)}</Text></Text></View>
     <Text style={[typography.caption,{color:C.muted,fontVariant:['tabular-nums']}]}>Total {statTreeValueV2(selected.stat,before)||'0'} → <Text style={{color:C.text,fontWeight:'700'}}>{statTreeValueV2(selected.stat,selectedTaken?before-selected.amount:before+routeGain)||'0'}</Text></Text>
    </View>
    {selectedTaken
     ?<GameButton compact tone="secondary" title={canRefund?'Refund point':'Refund the nodes beyond it first'} disabled={!canRefund} testID="stat-node-refund" onPress={()=>setTaken(current=>statTreeApplyV2(tree,current,level,{kind:'refund',id:selected.id}))}/>
     :<GameButton compact title={takeLabel} disabled={left<route.length||route.length===0} testID="stat-node-spend" onPress={()=>setTaken(current=>statTreeTakeRouteV2(tree,current,level,selected.id))}/>}
   </>:<Text style={[typography.body,{color:C.muted}]}>{all?'Open a path, then tap a node to see what it gives.':'Tap any node. Far nodes can be taken in one go with their route.'}</Text>}
  </View>
 </GameModalSurface>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 body:{alignSelf:'center',paddingBottom:spacing.lg},
 pad:{paddingHorizontal:spacing.md,paddingTop:spacing.sm,gap:spacing.sm},
 between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:spacing.sm},
 summary:{flexDirection:'row',alignItems:'center',gap:spacing.md,padding:spacing.md,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel},
 points:{alignItems:'center',minWidth:72},
 tabs:{flexDirection:'row',borderBottomWidth:1,borderBottomColor:C.line},
 tab:{flex:1,minWidth:0,minHeight:touchTargetMin+4,alignItems:'center',justifyContent:'center',gap:2,paddingHorizontal:2,borderBottomWidth:3},
 canvas:{backgroundColor:C.stage,borderBottomWidth:1,borderColor:C.line,overflow:'hidden'},
 canvasTitle:{position:'absolute',left:spacing.md,bottom:spacing.sm},
 legend:{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:spacing.md,paddingHorizontal:spacing.md,paddingVertical:spacing.sm},
 legendItem:{flexDirection:'row',alignItems:'center',gap:6},
 bonusGrid:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm},
 bonus:{flexGrow:1,flexBasis:'30%',minWidth:96,gap:2,paddingHorizontal:spacing.sm,paddingVertical:6,borderLeftWidth:2,borderLeftColor:C.good,backgroundColor:C.panel},
 badge:{paddingHorizontal:spacing.sm,paddingVertical:2,borderWidth:1,borderRadius:6},
 card:{gap:spacing.sm,paddingHorizontal:spacing.md,paddingTop:spacing.md,paddingBottom:spacing.lg,borderTopWidth:1,borderTopColor:C.lineStrong,backgroundColor:C.panelRaised,width:'100%',maxWidth:560,alignSelf:'center'},
});}
