/** Inline stat tree board (constellation map, path views, node card, totals).
 *
 * Purely presentational over stat-tree-concept-v2: the caller owns the picks,
 * so the same board serves the combat build screen and the tester modal.
 * Nothing here is saved or sent to the server.
 */
import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {Pressable,Text,View,StyleSheet,useWindowDimensions} from 'react-native';
import type {ClassId} from '../core/types';
import {STAT_TREE_KIND_LABEL_V2,statTreeApplyV2,statTreeCanRefundV2,statTreeNodeStateV2,statTreePathSpentV2,statTreePointsV2,statTreeRouteV2,statTreeStatSumV2,statTreeTakeRouteV2,statTreeTotalsV2,statTreeV2,statTreeValueV2,statTreeLabelV2,statTreeMasteryMissingV2,STAT_TREE_MASTERY_MIN_PATH_POINTS,STAT_TREE_MASTERY_INVESTMENT_ENABLED,type StatTreeNodeV2} from '../core/stat-tree-concept-v2';
import {statTalentPreviewV2,statTalentCooldownLabelV2} from '../core/stat-tree-talent-preview-v2';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,touchTargetMin,typography,type ThemeColors} from '../theme/theme';
import {GameButton} from './GameButton';
import {ProgressLineV2} from './GameUiV2';
import {StatIcon,type StatIconKind} from './StatIcon';

const SIZE={small:18,notable:34,keystone:50} as const;
const MAP_SIZE={small:8,notable:12,keystone:17} as const;
/** The game's stat icon for each tree stat, drawn inside Majors and Keystones. */
const STAT_ICONS:Readonly<Record<string,StatIconKind>>={critDamageBps:'critDamage',penetrationBps:'penetration',defenseBps:'defense',accuracyBps:'accuracy',evasionBps:'haste',attackFlat:'attack',defenseFlat:'defense',maxHpFlat:'health',maxHpBps:'health',healingPowerFlat:'currentHealth',healingPowerBps:'currentHealth',accuracyFlat:'accuracy',evasionFlat:'evasion',hasteBps:'haste',critChanceBps:'critChance',damageReductionBps:'armor',retaliationBps:'retaliation',wardBps:'ward',shieldStrengthBps:'tenacity',physicalDamageBps:'physical',fireDamageBps:'fire',shadowDamageBps:'shadow',arcaneDamageBps:'arcane',natureDamageBps:'nature',arcaneResistanceBps:'resistance'};
export const statTreeIconV2=(stat:string):StatIconKind=>STAT_ICONS[stat]??'power';

export function StatTreeBoardV2({classId,level,taken,onChange,onSave,footer,blocked=false,confirmedTotals,pointsTotal,showTalentDraftPreview=false}:{classId:ClassId;level:number;taken:readonly string[];onChange:(next:readonly string[])=>void;onSave?:()=>void;footer?:ReactNode;blocked?:boolean;confirmedTotals?:readonly {stat:string;amount:number;label:string;value:string}[];pointsTotal?:number;/** Local tester only: never enable on a saved/server-confirmed tree. */showTalentDraftPreview?:boolean}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {width:screen}=useWindowDimensions();
 const [measured,setMeasured]=useState(0),width=Math.min(measured||screen-24,560);
 const tree=useMemo(()=>statTreeV2(classId),[classId]);
 const pathColors=[C.info,C.warning,C.special];
 const [view,setView]=useState<number|'all'>('all');
 const [selectedId,setSelectedId]=useState<string|null>(null);
 useEffect(()=>{setSelectedId(null);setView('all');},[classId]);
 const takenSet=useMemo(()=>new Set(taken),[taken]);
 const draftPreview=showTalentDraftPreview&&confirmedTotals===undefined;
 const enforceMastery=STAT_TREE_MASTERY_INVESTMENT_ENABLED||draftPreview;
 /** The local curve earns stat points from character level; the server earns
  * them from combined class combat skill XP, so the two disagree. Trust the
  * server's budget whenever the caller has it, or the board offers points the
  * save will refuse (or hides points the character has really earned). */
 const total=pointsTotal??statTreePointsV2(level),left=total-taken.length;
 const spent=statTreePathSpentV2(tree,taken),totals=confirmedTotals??statTreeTotalsV2(tree,taken);
 const selected=selectedId?tree.byId.get(selectedId):undefined;
 const selectedTaken=selected?takenSet.has(selected.id):false;
 const canRefund=selected?statTreeCanRefundV2(tree,takenSet,selected.id,enforceMastery):false;
 const route=useMemo(()=>selected?statTreeRouteV2(tree,takenSet,selected.id,enforceMastery):[],[tree,takenSet,selected,enforceMastery]);
 const talentPreview=draftPreview&&selected?statTalentPreviewV2(selected.id):undefined;
 const masteryMissing=selected&&enforceMastery&&!selectedTaken&&selected.kind==='keystone'&&route.length===0?statTreeMasteryMissingV2(tree,new Set([...taken,...statTreeRouteV2(tree,takenSet,selected.id,false)]),selected.id):0;
 const refundBlockedByMastery=!!selected&&selectedTaken&&!canRefund&&enforceMastery&&statTreeCanRefundV2(tree,takenSet,selected.id,false);
 const routeSet=useMemo(()=>new Set(route),[route]);
 const colorOf=(node:StatTreeNodeV2)=>node.bridge?C.good:pathColors[node.path];

 const all=view==='all';
 const unit=all?(width-24)/15.4:Math.min((width-60)/6.8,64);
 // Room above the map for the top path label, so it never covers that path's Keystone.
 const height=all?width+60:unit*7.75+56;
 const base=all?height/2+26:height-30;
 const position=(node:StatTreeNodeV2)=>all?{x:width/2+node.mapX*unit,y:base+node.mapY*unit}:{x:width/2+node.x*unit,y:base-node.y*unit};
 // A path view shows its own nodes; bridges live on the whole map, where they connect two paths.
 const shown=all?tree.nodes:tree.nodes.filter(node=>node.path===view&&!node.bridge);
 const shownSet=new Set(shown.map(node=>node.id));
 const origin={x:width/2,y:base};
 const line=(key:string,from:{x:number;y:number},to:{x:number;y:number},mode:'taken'|'route'|'idle',color:string)=>{
  const dx=to.x-from.x,dy=to.y-from.y,length=Math.sqrt(dx*dx+dy*dy),bridgeIdle=mode==='idle'&&color===C.good,tone=mode==='taken'?color:mode==='route'||bridgeIdle?C.good:C.lineStrong;
  const bar=(suffix:string,thick:number,background:string,opacity:number)=><View key={key+suffix} pointerEvents="none" style={{position:'absolute',left:(from.x+to.x)/2-length/2,top:(from.y+to.y)/2-thick/2,width:length,height:thick,borderRadius:thick,backgroundColor:background,opacity,transform:[{rotate:Math.atan2(dy,dx)+'rad'}]}}/>;
  // A lit link is a thin bright core over a soft halo; an unlit one is a hairline.
  return mode==='idle'?[bar('',all?1:1.5,tone,bridgeIdle?.45:.7)]:[bar('h',all?4:8,tone,.22),bar('',all?1.5:2.5,tone,1)];
 };
 const lit=(id:string|null)=>id===null||takenSet.has(id);
 const linkMode=(a:string|null,b:string)=>{
  if(lit(a)&&lit(b))return 'taken' as const;
  const onRoute=(id:string|null)=>id!==null&&routeSet.has(id);
  return (lit(a)||onRoute(a))&&(lit(b)||onRoute(b))?'route' as const:'idle' as const;
 };
 const edges=shown.flatMap(node=>{
  const from=position(node),color=colorOf(node);
  const own=node.neighbors.filter(id=>node.id<id&&shownSet.has(id)).map(id=>{const other=tree.byId.get(id)!;return line(node.id+'>'+id,from,position(other),linkMode(node.id,id),node.bridge||other.bridge?C.good:color);});
  return node.root?[line('o>'+node.id,origin,from,linkMode(null,node.id),color),...own]:own;
 });
 const dots=shown.map(node=>{
  const at=position(node),reach=statTreeNodeStateV2(tree,takenSet,node.id,enforceMastery),state=reach==='available'&&left<=0?'locked':reach,color=colorOf(node);
  const isSelected=node.id===selectedId,onRoute=routeSet.has(node.id),open=state==='available'||onRoute,on=state==='taken';
  const size=(all?MAP_SIZE:SIZE)[node.kind],hit=all?Math.max(size,22):Math.max(size,touchTargetMin-4);
  const tone=on?color:open?C.good:C.lineStrong,turn=node.kind==='notable'?[{rotate:'45deg'}]:undefined;
  const corner=(box:number)=>node.kind==='small'?box/2:node.kind==='notable'?Math.max(2,box*.16):Math.max(3,box*.24);
  const label=node.name+', '+STAT_TREE_KIND_LABEL_V2[node.kind]+', '+node.effects.map(effect=>statTreeValueV2(effect.stat,effect.amount)+' '+statTreeLabelV2(effect.stat)).join(', ')+', '+(on?'taken':state==='available'?'available':'locked');
  const halo=size+(all?6:12),core=node.kind==='small'?size*.42:size*.5;
  return <Pressable key={node.id} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:isSelected}} testID={'stat-node-'+node.id}
   onPress={()=>{setSelectedId(node.id);if(all&&!node.bridge)setView(node.path);}}
   style={{position:'absolute',left:at.x-hit/2,top:at.y-hit/2,width:hit,height:hit,alignItems:'center',justifyContent:'center'}}>
   {on||open?<View pointerEvents="none" style={{position:'absolute',width:halo,height:halo,borderRadius:corner(halo),backgroundColor:tone,opacity:on?.2:.12,transform:turn}}/>:null}
   {isSelected?<View pointerEvents="none" style={{position:'absolute',width:halo+4,height:halo+4,borderRadius:corner(halo+4),borderWidth:1.5,borderColor:C.text,transform:turn}}/>:null}
   <View style={{width:size,height:size,alignItems:'center',justifyContent:'center',borderRadius:corner(size),transform:turn,backgroundColor:C.bg,borderWidth:all?1:on||open?2:1.5,borderColor:tone}}>
    {all||node.kind==='small'
     ?<View style={{width:core,height:core,borderRadius:core,backgroundColor:on?color:open?C.good:'transparent',opacity:on?1:.55}}/>
     :<View style={{transform:node.kind==='notable'?[{rotate:'-45deg'}]:undefined}}><StatIcon kind={statTreeIconV2(node.stat)} size={node.kind==='keystone'?26:18} color={on?color:open?C.good:C.muted}/></View>}
   </View>
  </Pressable>;
 });
 const rings=all?[2.6,5,7.3].map(radius=><View key={radius} pointerEvents="none" style={{position:'absolute',left:origin.x-radius*unit,top:origin.y-radius*unit,width:radius*unit*2,height:radius*unit*2,borderRadius:radius*unit,borderWidth:1,borderColor:C.line,opacity:.5}}/>):null;
 const tabs=[{id:'all' as const,label:'All',color:C.accent,count:taken.length},...tree.paths.map((name,path)=>({id:path,label:name,color:pathColors[path],count:spent[path]}))];
 const takeLabel=masteryMissing>0?'Invest '+masteryMissing+' more path '+(masteryMissing===1?'point':'points'):route.length===0?'Not available':left<route.length?(left<=0?'No points left':'Needs '+route.length+' points · you have '+left):route.length===1?'Spend 1 point':'Take route · '+route.length+' points';
 const change=(next:readonly string[])=>{if(!blocked)onChange(next);};
 const take=(id:string)=>change(statTreeTakeRouteV2(tree,taken,level,id,enforceMastery));

 return <View style={s.root} onLayout={event=>setMeasured(event.nativeEvent.layout.width)}>
  <View style={s.summary}>
   <View style={s.points}><Text style={[typography.hero,{color:left>0?C.good:C.muted,fontVariant:['tabular-nums']}]}>{left}</Text><Text style={[typography.caption,{color:C.muted}]}>{left===1?'point':'points'} left</Text></View>
   <View style={{flex:1,gap:spacing.xs}}>
    <View style={s.between}><Text style={[typography.caption,{color:C.muted,flexShrink:1}]}>{tree.name} · {taken.length} of {total} spent</Text>
     <View style={s.headerActions}>
      {onSave?<GameButton compact tone="secondary" title="Save & Activate" disabled={blocked} onPress={onSave}/>:null}
      <Pressable accessibilityRole="button" accessibilityLabel="Reset stat tree" accessibilityState={{disabled:blocked||!taken.length}} disabled={blocked||!taken.length} onPress={()=>{change(statTreeApplyV2(tree,taken,level,{kind:'reset'},enforceMastery));setSelectedId(null);}} hitSlop={12} style={({pressed})=>({opacity:blocked||!taken.length?.4:pressed?.72:1})}><Text style={[typography.bodyStrong,{color:C.bad}]}>Reset</Text></Pressable>
     </View></View>
    <ProgressLineV2 label="Stat points spent" current={taken.length} max={Math.max(1,total)} domain="magic"/>
   </View>
  </View>
  <View accessibilityRole="tablist" style={s.tabs}>
   {tabs.map(tab=>{const active=view===tab.id;return <Pressable key={String(tab.id)} accessibilityRole="tab" accessibilityState={{selected:active}} accessibilityLabel={tab.label+', '+tab.count+' taken'} onPress={()=>{setView(tab.id);if(tab.id!=='all'&&selected&&(selected.bridge||selected.path!==tab.id))setSelectedId(null);}}
    style={({pressed})=>[s.tab,{borderBottomColor:active?tab.color:'transparent',backgroundColor:active?C.selection:'transparent'},pressed&&{opacity:.72}]}>
    <Text numberOfLines={1} style={[typography.caption,{fontWeight:'700',color:active?tab.color:C.muted}]}>{tab.label}</Text>
    <Text style={[typography.caption,{color:active?C.text:C.muted,fontVariant:['tabular-nums']}]}>{tab.count}</Text></Pressable>;})}
  </View>
  <View style={[s.canvas,{width,height}]}>
   {rings}{edges}
   <View pointerEvents="none" style={{position:'absolute',left:origin.x-(all?9:15),top:origin.y-(all?9:15),width:all?18:30,height:all?18:30,borderRadius:15,alignItems:'center',justifyContent:'center',backgroundColor:C.bg,borderWidth:all?1.5:2,borderColor:C.accent}}><View style={{width:all?6:10,height:all?6:10,borderRadius:5,backgroundColor:C.accent}}/></View>
   {dots}
   {all?tree.paths.map((name,path)=>{
    const x=path===0?width/2-70:path===1?width-142:2,y=path===0?2:height-46;
    return <Pressable key={name} accessibilityRole="button" accessibilityLabel={'Open '+name+', '+spent[path]+' taken'} onPress={()=>setView(path)} style={({pressed})=>({position:'absolute',left:x,top:y,width:140,minHeight:touchTargetMin,alignItems:'center',justifyContent:'center',opacity:pressed?.72:1})}>
     <Text numberOfLines={1} style={[typography.bodyStrong,{color:pathColors[path]}]}>{name} ›</Text><Text style={[typography.caption,{color:C.muted}]}>{spent[path]} taken</Text>
    </Pressable>;
   }):<View pointerEvents="none" style={s.canvasTitle}><Text style={[typography.title,{color:pathColors[view as number]}]}>{tree.paths[view as number]}</Text><Text style={[typography.caption,{color:C.muted}]}>Bridges to other paths are on the All map</Text></View>}
  </View>
  <View style={s.legend}>
   {[{label:'Minor',shape:{borderRadius:7,transform:[{scale:.75}]}},{label:'Major',shape:{borderRadius:3,transform:[{rotate:'45deg'}]}},{label:'Keystone',shape:{borderRadius:4}}].map(item=><View key={item.label} style={s.legendItem}><View style={[{width:14,height:14,borderWidth:1.5,borderColor:C.lineStrong},item.shape]}/><Text style={[typography.caption,{color:C.muted}]}>{item.label}</Text></View>)}
   <View style={s.legendItem}><View style={{width:14,height:3,borderRadius:2,backgroundColor:C.good}}/><Text style={[typography.caption,{color:C.muted}]}>Bridge</Text></View>
  </View>
  <View style={s.card}>
   {selected?<>
    <View style={s.between}>
     <Text numberOfLines={2} style={[typography.title,{flex:1,color:colorOf(selected)}]}>{selected.name}</Text>
     <View style={[s.badge,{borderColor:colorOf(selected)}]}><Text style={[typography.caption,{color:colorOf(selected),fontWeight:'700'}]}>{selected.bridge?'Bridge · ':''}{STAT_TREE_KIND_LABEL_V2[selected.kind]}</Text></View>
    </View>
    {talentPreview?<View style={{gap:4,paddingVertical:spacing.xs}} testID="stat-talent-draft-preview">
     <Text style={[typography.caption,{color:C.warning,fontWeight:'700'}]}>2.0.5 TALENT PREVIEW · NOT ACTIVE</Text>
     <Text style={[typography.body,{color:C.text}]}>{talentPreview.description}</Text>
     {statTalentCooldownLabelV2(talentPreview)?<Text style={[typography.caption,{color:C.muted}]}>{statTalentCooldownLabelV2(talentPreview)}</Text>:null}
     <Text style={[typography.caption,{color:C.muted}]}>Preview synergy: strongest overlapping talent at full strength, additional distinct talents at half strength, within shared limits.</Text>
    </View>:null}
    {enforceMastery&&selected.kind==='keystone'?<Text style={[typography.caption,{color:masteryMissing>0?C.warning:C.muted}]}>Requires {STAT_TREE_MASTERY_MIN_PATH_POINTS-1} other points in this path before purchase. Bridges do not count.</Text>:null}
    {confirmedTotals?<Text style={[typography.caption,{color:C.muted}]}>Raw route preview · confirmed bonuses below include server caps.</Text>:null}
    {selected.effects.map((effect,index)=>{
     const before=statTreeStatSumV2(tree,taken,effect.stat),after=selectedTaken?before-effect.amount:before+statTreeStatSumV2(tree,route,effect.stat);
     return <View key={effect.stat+'-'+index} style={s.between}>
      <View style={s.effect}><StatIcon kind={statTreeIconV2(effect.stat)} size={18}/><Text style={[typography.body,{color:C.text,flexShrink:1}]}>{statTreeLabelV2(effect.stat)} <Text style={{color:effect.amount<0?C.bad:C.good,fontWeight:'700'}}>{statTreeValueV2(effect.stat,effect.amount)}</Text></Text></View>
      <Text style={[typography.caption,{color:C.muted,fontVariant:['tabular-nums']}]}>{statTreeValueV2(effect.stat,before)||'0'} → <Text style={{color:C.text,fontWeight:'700'}}>{statTreeValueV2(effect.stat,after)||'0'}</Text></Text>
     </View>;
    })}
    {selectedTaken
     ?<GameButton compact tone="secondary" title={canRefund?'Refund point':refundBlockedByMastery?'Refund Keystone first':'Refund the nodes beyond it first'} disabled={blocked||!canRefund} testID="stat-node-refund" onPress={()=>change(statTreeApplyV2(tree,taken,level,{kind:'refund',id:selected.id},enforceMastery))}/>
     :<GameButton compact title={takeLabel} disabled={blocked||left<route.length||route.length===0} testID="stat-node-spend" onPress={()=>take(selected.id)}/>}
   </>:<Text style={[typography.body,{color:C.muted}]}>{all?'Tap a path to open it, or tap a green bridge node to mix two paths.':'Tap any node. Far nodes can be taken in one go with their route.'}</Text>}
  </View>
  <View style={s.bonusBlock}>
   <Text style={[typography.caption,{color:C.muted,fontWeight:'700',letterSpacing:.6}]}>{confirmedTotals?'CONFIRMED STAT TREE BONUSES':'YOUR STAT TREE BONUSES'}</Text>
   {totals.length?<View style={s.bonusGrid}>{totals.map(row=><View key={row.stat} style={[s.bonus,{borderLeftColor:row.amount<0?C.bad:C.good}]}><View style={{flexDirection:'row',alignItems:'center',gap:6}}><StatIcon kind={statTreeIconV2(row.stat)} size={16}/><Text numberOfLines={1} style={[typography.caption,{flex:1,color:C.muted}]}>{row.label}</Text></View><Text style={[typography.bodyStrong,{color:row.amount<0?C.bad:C.good,fontVariant:['tabular-nums']}]}>{row.value}</Text></View>)}</View>
    :<Text style={[typography.body,{color:C.muted}]}>Nothing yet. Every path starts at the centre; open one and take its first node.</Text>}
  </View>
  {footer}
 </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{gap:spacing.sm},
 between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:spacing.sm},headerActions:{flexDirection:'row',alignItems:'center',gap:spacing.sm},
 summary:{flexDirection:'row',alignItems:'center',gap:spacing.md,padding:spacing.md,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel},
 points:{alignItems:'center',minWidth:64},
 tabs:{flexDirection:'row',borderBottomWidth:1,borderBottomColor:C.line},
 tab:{flex:1,minWidth:0,minHeight:touchTargetMin+4,alignItems:'center',justifyContent:'center',gap:2,paddingHorizontal:2,borderBottomWidth:3},
 canvas:{alignSelf:'center',backgroundColor:C.stage,borderRadius:12,borderWidth:1,borderColor:C.line,overflow:'hidden'},
 canvasTitle:{position:'absolute',left:spacing.md,bottom:spacing.sm},
 legend:{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:spacing.md,paddingVertical:spacing.xs},
 legendItem:{flexDirection:'row',alignItems:'center',gap:6},
 card:{gap:spacing.sm,padding:spacing.md,borderWidth:1,borderColor:C.lineStrong,borderRadius:12,backgroundColor:C.panelRaised},
 effect:{flexDirection:'row',alignItems:'center',gap:6,flexShrink:1},
 badge:{paddingHorizontal:spacing.sm,paddingVertical:2,borderWidth:1,borderRadius:6},
 bonusBlock:{gap:spacing.sm,paddingTop:spacing.xs},
 bonusGrid:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm},
 bonus:{flexGrow:1,flexBasis:'30%',minWidth:96,gap:2,paddingHorizontal:spacing.sm,paddingVertical:6,borderLeftWidth:2,backgroundColor:C.panel,borderRadius:4},
});}
