import {CLASSES} from '../src/content/classes';
import {statTreeV2,statTreeMasteryMissingV2,statTreeMasteryInvestmentValidV2,STAT_TREE_MASTERY_INVESTMENT_ENABLED,statTreeApplyV2,statTreeCanRefundV2,statTreeNodeStateV2,statTreePointsV2,statTreeSanitizeV2,statTreeTotalsV2,statTreeLabelV2,statTreeRouteV2,statTreeTakeRouteV2} from '../src/core/stat-tree-concept-v2';
import {statTalentPreviewV2,statTalentCooldownLabelV2} from '../src/core/stat-tree-talent-preview-v2';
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
  ok(keystone.effects.filter(effect=>effect.amount>0).length===2,cls.id+' keystone '+path+' has two authored positive rewards');
  const deliberate=['IRONWARDEN:2:k','DREADGUARD:1:k','KNIFE_DANCER:0:k'].includes(keystone.id);
  ok(keystone.effects.filter(effect=>effect.amount<0).length===(deliberate?1:0),cls.id+' only deliberate offensive trade-offs');
  ok(nodes.filter(node=>node.kind==='notable').every(node=>node.effects.length===2&&node.effects[0].stat!==node.effects[1].stat),cls.id+' Majors give two different stats');
 }
 ok(tree.nodes.every(node=>node.effects.every(effect=>statTreeLabelV2(effect.stat)!==effect.stat)&&node.amount>0),cls.id+' every node has labelled stats');
 ok(new Set(tree.nodes.flatMap(node=>node.effects.map(effect=>effect.stat))).size>=10,cls.id+' offers at least ten different stats');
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

// Stat Tree 2.1 candidate: no repeated visible stats on the main route,
// no dominant primary stat, and preserved identities/geometry across classes.
for(const cls of CLASSES){
 const tree=statTreeV2(cls.id);
 for(let path=0;path<3;path++){
  const nodes=tree.nodes.filter(n=>n.path===path&&!n.bridge);
  const trunk=nodes.filter(n=>/:t[1-6]$/.test(n.id));
  ok(trunk.length===6&&new Set(trunk.map(n=>statTreeLabelV2(n.stat))).size===6,cls.id+' diverse trunk '+path);
  const counts=new Map<string,number>();
  for(const node of nodes){const label=statTreeLabelV2(node.stat);counts.set(label,(counts.get(label)??0)+1);}
  ok(Math.max(...counts.values())<=7,cls.id+' primary reward concentration '+path);
  const keystone=nodes.find(n=>n.kind==='keystone')!;
  ok(!keystone.name.endsWith(' Keystone'),cls.id+' named mastery '+path);
 }
}
console.log('PASS: diverse trunk rewards and bounded primary stat repetition');

// Candidate rule remains migration-gated; test explicitly without changing live policy.
ok(!STAT_TREE_MASTERY_INVESTMENT_ENABLED,'mastery investment release hold');
const uniqueMajors=new Set<string>();
for(const cls of CLASSES){
 const t=statTreeV2(cls.id);
 for(const n of t.nodes.filter(n=>n.kind==='notable')){
  ok(!uniqueMajors.has(n.name),'unique authored Major '+n.name);
  uniqueMajors.add(n.name);
 }
 for(let path=0;path<3;path++){
  const k=t.nodes.find(n=>n.path===path&&n.kind==='keystone')!;
  const trunk=statTreeRouteV2(t,new Set(),k.id,false).filter(id=>id!==k.id);
  ok(trunk.length===6,'six trunk points');
  ok(statTreeMasteryMissingV2(t,new Set(trunk),k.id)===5,'five additional path points required');
  ok(statTreeNodeStateV2(t,new Set(trunk),k.id,true)==='locked','mastery locked until investment');
  ok(statTreeTakeRouteV2(t,trunk,60,k.id,true)===trunk,'cannot bypass with route purchase');
  ok(statTreeApplyV2(t,trunk,60,{kind:'take',id:k.id},true)===trunk,'cannot bypass direct purchase');
  ok(statTreeSanitizeV2(t,[...trunk,k.id],60,true).length===0,'reject underinvested saved pick');
  const bridge=t.nodes.filter(n=>n.bridge&&n.path===path).map(n=>n.id);
  ok(statTreeMasteryMissingV2(t,new Set([...trunk,...bridge]),k.id)===5,'bridge points do not count');
  const selected=new Set(trunk);
  while(selected.size<11){
   const next=t.nodes.find(n=>n.path===path&&!n.bridge&&n.kind!=='keystone'&&statTreeNodeStateV2(t,selected,n.id,true)==='available');
   ok(!!next,'local branch remains reachable');selected.add(next!.id);
  }
  const eligible=[...selected];
  ok(statTreeNodeStateV2(t,selected,k.id,true)==='available','eleven path points unlock mastery');
  const invested=statTreeTakeRouteV2(t,eligible,60,k.id,true);
  ok(invested.length===12&&invested.includes(k.id),'twelfth point unlocks mastery');
  ok(statTreeMasteryInvestmentValidV2(t,new Set(invested)),'valid investment');
  const leaf=eligible.find(id=>statTreeCanRefundV2(t,new Set(invested),id,false));
  ok(!!leaf&&!statTreeCanRefundV2(t,new Set(invested),leaf!,true),'cannot refund below mastery threshold');
  ok(statTreeCanRefundV2(t,new Set(invested),k.id,true),'mastery may be refunded first');
  ok(statTreeSanitizeV2(t,invested,60,true).length===12,'valid allocation survives validation');
 }
}
ok(uniqueMajors.size===243,'216 unique path Majors + 27 unique bridge Majors');
console.log('PASS: mastery investment and all authored Major identities');

// Local preview content is keyed by the exact authored node, not by class name.
let previewCount=0,penalties=0;
for(const cls of CLASSES){
 const t=statTreeV2(cls.id);
 for(const n of t.nodes){
  const preview=statTalentPreviewV2(n.id);
  const expected=n.kind==='keystone'||(n.kind==='notable'&&(/:(b0n|b2m|x2)$/.test(n.id)));
  ok(!!preview===expected,n.id+' exact conditional preview coverage');
  if(preview){
   previewCount++;
   ok(preview.name===n.name&&preview.description.length>20,n.id+' matching descriptive copy');
   ok(preview.kind===(n.bridge?'bridge':n.kind==='keystone'?'keystone':'major'),n.id+' matching preview kind');
   ok(!!statTalentCooldownLabelV2(preview)===(preview.cooldownMs>0),n.id+' cooldown visibility');
  }
  if(n.kind==='keystone'&&n.effects.some(e=>e.amount<0))penalties++;
 }
}
ok(previewCount===108&&penalties===3,'108 previews and three deliberate Keystone trade-offs');
ok(statTalentPreviewV2('unknown:0:k')===undefined,'unknown IDs do not invent mechanics');
console.log('PASS: authored Keystone rewards and local candidate talent copy');
