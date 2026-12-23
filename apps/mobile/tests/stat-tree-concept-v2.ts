import {CLASSES} from '../src/content/classes';
import {STAT_TREE_CAPS_V2,statTreeV2,statTreeApplyV2,statTreeCanRefundV2,statTreeNodeStateV2,statTreePointsV2,statTreeSanitizeV2,statTreeTotalsV2,statTreeLabelV2,statTreeRouteV2,statTreeTakeRouteV2} from '../src/core/stat-tree-concept-v2';
import {confirmedTreeDisplayTotalsV2,treeCapNoticesV2,treeCappedDisplayTotalsV2,treeDisplayTotalsV2,treeReceiptRawEffectsV2} from '../src/core/stat-tree-display-v2';
import {projectConfirmedTreeEffectsV2} from '../src/core/stat-tree-stat-projection-v2';
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
for(const cls of CLASSES){
 const tree=statTreeV2(cls.id);
 ok(tree.paths.length===3&&tree.nodes.length===108,cls.id+' has three paths of 31 nodes plus three 5-node bridges');
 for(let path=0;path<3;path+=1){
  const nodes=tree.nodes.filter(node=>node.path===path&&!node.bridge);
  ok(nodes.filter(node=>node.root).length===1&&nodes.filter(node=>node.kind==='keystone').length===1&&nodes.filter(node=>node.kind==='notable').length===8,cls.id+' path '+path+' has one root, one mastery and eight notables');
  ok(nodes.every(node=>node.neighbors.every(id=>tree.byId.get(id)!.neighbors.includes(node.id)&&(tree.byId.get(id)!.path===path||tree.byId.get(id)!.bridge))),cls.id+' links are mutual and only bridges cross paths');
  const bridge=tree.nodes.filter(node=>node.bridge&&node.path===path);
  ok(bridge.length===5&&bridge.filter(node=>node.kind==='notable').length===1,cls.id+' bridge '+path+' has five nodes with one hybrid Major');
  const keystone=nodes.find(node=>node.kind==='keystone')!;
  ok((keystone.effects.length===3||keystone.effects.length===2&&keystone.stat==='hasteBps')&&keystone.effects.some(effect=>effect.amount<0),cls.id+' keystone '+path+' carries a trade-off');
  ok(nodes.filter(node=>node.kind==='notable').every(node=>node.effects.length===2&&node.effects[0].stat!==node.effects[1].stat||node.effects.length===1&&node.stat==='hasteBps'),cls.id+' Majors give two different stats, or one larger Speed bonus');
 }
 ok(tree.nodes.every(node=>node.effects.every(effect=>statTreeLabelV2(effect.stat)!==effect.stat)&&node.amount>0),cls.id+' every node has labelled stats');
 ok(new Set(tree.nodes.flatMap(node=>node.effects.map(effect=>effect.stat))).size>=9,cls.id+' offers at least nine different stats');
 const spots=new Set(tree.nodes.map(node=>Math.round(node.mapX*4)+':'+Math.round(node.mapY*4)));
 ok(spots.size===tree.nodes.length,cls.id+' no two nodes share a spot on the map');
}
const tree=statTreeV2('IRONWARDEN'),root=tree.nodes.find(node=>node.root&&node.path===0)!,second=tree.byId.get(root.neighbors.find(id=>id.endsWith(':t2'))!)!;
ok(statTreePointsV2(1)===0&&statTreePointsV2(50)===49&&statTreePointsV2(250)===99,'one point per level after the first');
ok(statTreeApplyV2(tree,[],1,{kind:'take',id:root.id}).length===0,'no points at level 1');
ok(statTreeApplyV2(tree,[],10,{kind:'take',id:second.id}).length===0,'a node needs a taken neighbour');
let taken=statTreeApplyV2(tree,[],10,{kind:'take',id:root.id});
taken=statTreeApplyV2(tree,taken,10,{kind:'take',id:second.id});
ok(taken.length===2&&statTreeNodeStateV2(tree,new Set(taken),second.id)==='taken','connected nodes can be taken');
ok(!statTreeCanRefundV2(tree,new Set(taken),root.id)&&statTreeCanRefundV2(tree,new Set(taken),second.id),'only the outermost node can be refunded');
ok(statTreeApplyV2(tree,taken,10,{kind:'refund',id:root.id})===taken,'refunding a node others depend on changes nothing');
ok(statTreeTotalsV2(tree,taken).reduce((sum,row)=>sum+row.amount,0)===root.amount+second.amount,'totals add the taken nodes');
ok(statTreeSanitizeV2(tree,taken,2).length===0&&statTreeSanitizeV2(tree,taken,10).length===2,'picks beyond the level budget are dropped');
ok(statTreeApplyV2(tree,taken,10,{kind:'reset'}).length===0,'reset clears the tree');
const bridgeMajor=tree.nodes.find(node=>node.bridge&&node.kind==='notable'&&node.path===0)!;
const bridgeRoute=statTreeRouteV2(tree,new Set(),bridgeMajor.id);
ok(bridgeRoute.length>0&&statTreeTakeRouteV2(tree,[],100,bridgeMajor.id).includes(bridgeMajor.id),'a bridge Major is reachable from a path origin');
ok(new Set(bridgeMajor.effects.map(effect=>effect.stat)).size===2,'a bridge Major mixes the two paths');
console.log('PASS: stat tree concept — three branching paths per class with bridges, connection, refund and budget rules');
const mastery=tree.nodes.find(node=>node.kind==='keystone'&&node.path===0)!;
ok(statTreeRouteV2(tree,new Set(),mastery.id).length===7&&statTreeRouteV2(tree,new Set(),mastery.id)[0]===root.id,'the route to a mastery starts at the path origin');
ok(statTreeRouteV2(tree,new Set(taken),mastery.id).length===5&&statTreeRouteV2(tree,new Set(taken),root.id).length===0,'taken nodes are not on the route');
ok(statTreeTakeRouteV2(tree,[],5,mastery.id).length===0&&statTreeTakeRouteV2(tree,[],8,mastery.id).length===7,'a route is taken whole or not at all');
console.log('PASS: stat tree routes');

 // Regression from production 2.0.4: two Speed tiles (7.5% and 12%).
 const confirmed=confirmedTreeDisplayTotalsV2([
  {stat:'evasionBps',label:'Speed',value:7.5},{stat:'hasteBps',label:'Speed',value:12},
  {stat:'healingPowerBps',label:'Ability Power',value:4},{stat:'shieldStrengthBps',label:'Shield Strength',value:2},
  {stat:'maxHpFlat',label:'Max HP',value:-10},{stat:'maxHpBps',label:'Max HP',value:5},
 ]);
 ok(confirmed.length===3,'one row per merged stat');
 ok(confirmed.find(r=>r.stat==='speedBps')?.value==='+19.5%','confirmed Speed combines both former stats');
 ok(confirmed.find(r=>r.stat==='abilityPowerBps')?.value==='+6%','confirmed Ability Power combines percentage aliases');
 ok(confirmed.find(r=>r.stat==='maxHpFlat')?.tone==='mixed','flat and percent HP retain separate units and signs');
 const historical={hasteBps:1200,evasionBps:750,evasionFlat:14,accuracyFlat:14,accuracyBps:100,healingPowerBps:400,shieldStrengthBps:200};
 const projection=projectConfirmedTreeEffectsV2(historical);
 const rows=treeDisplayTotalsV2(Object.entries(historical).map(([stat,amount])=>({stat,amount})));
 ok(Math.abs((rows.find(r=>r.stat==='speedBps')?.amount??0)/10000-projection.nominalSpeed)<1e-9,'display matches runtime nominal Speed including legacy rating');
 ok(Math.abs((rows.find(r=>r.stat==='abilityPowerBps')?.amount??0)/10000-projection.abilityPower)<1e-9,'display matches runtime Ability Power');
 ok(rows.find(r=>r.stat==='accuracyBps')?.value==='+2%','legacy Accuracy rating converted before adding');
 ok(treeDisplayTotalsV2([{stat:'hasteBps',amount:100},{stat:'evasionBps',amount:-100}]).length===0,'cancelled bonuses do not leave a duplicate or zero row');
 for(const cls of CLASSES){
  const tree=statTreeV2(cls.id);
  const rows=treeDisplayTotalsV2(statTreeTotalsV2(tree,tree.nodes.map(n=>n.id)));
  ok(new Set(rows.map(r=>r.label)).size===rows.length,cls.id+' has no duplicate visible stat labels');
 }
 console.log('PASS: merged stat tree display and runtime projection parity');

 // The loadout receipt's displayed percent is not the raw basis-point value.
 const receipt=treeReceiptRawEffectsV2([{stat:'evasionBps',value:7.5},{stat:'hasteBps',value:12}]);
 ok(receipt.evasionBps===750&&receipt.hasteBps===1200,'percent receipt decoded before projecting selected loadout');
 ok(Math.abs(projectConfirmedTreeEffectsV2(receipt).nominalSpeed-.195)<1e-9,'selected loadout keeps both Speed sources');
 let duplicateRejected=false;
 try{treeReceiptRawEffectsV2([{stat:'hasteBps',value:12},{stat:'hasteBps',value:12}]);}catch{duplicateRejected=true;}
 ok(duplicateRejected,'duplicate raw receipt keys rejected instead of silently overwritten');
// Speed is one stat with one 40% ceiling, on every class.
for(const cls of CLASSES)ok(statTreeV2(cls.id).nodes.every(node=>node.effects.every(effect=>!effect.stat.startsWith('evasion')&&effect.stat!=='lightSpeed')&&new Set(node.effects.map(effect=>effect.stat)).size===node.effects.length),cls.id+' awards one kind of Speed, once per node');
ok(STAT_TREE_CAPS_V2.hasteBps===4000&&!Object.keys(STAT_TREE_CAPS_V2).some(stat=>stat.startsWith('evasion')),'Speed has one ceiling');
{
 const dancer=statTreeV2('KNIFE_DANCER'),speed=(ids:readonly string[])=>treeCappedDisplayTotalsV2(dancer,ids).find(row=>row.stat==='speedBps')?.value;
 const all=dancer.nodes.filter(node=>node.stat==='hasteBps'),pick=(target:number)=>{let sum=0;const ids:string[]=[];for(const node of all)if(sum+node.amount<=target){sum+=node.amount;ids.push(node.id);}ok(sum===target,'fixture reaches '+target);return ids;};
 ok(speed(pick(3200))==='+32%','Speed past the old 12% and 18% ceilings all counts');
 ok(treeCapNoticesV2(dancer,pick(4000),all[0].effects).length===0,'reaching the ceiling exactly wastes nothing');
 const over=pick(4200),notice=treeCapNoticesV2(dancer,over,all[0].effects);
 ok(speed(over)==='+40%','Speed stops at its ceiling');
 ok(notice.length===1&&notice[0].cap==='+40%'&&notice[0].total==='+42%'&&notice[0].over==='+2%','the uncounted part is reported');
}
