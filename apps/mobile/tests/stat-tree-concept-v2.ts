import {CLASSES} from '../src/content/classes';
import {statTreeV2,statTreeApplyV2,statTreeCanRefundV2,statTreeNodeStateV2,statTreePointsV2,statTreeSanitizeV2,statTreeTotalsV2,statTreeLabelV2} from '../src/core/stat-tree-concept-v2';
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
for(const cls of CLASSES){
 const tree=statTreeV2(cls.id);
 ok(tree.paths.length===3&&tree.nodes.length===93,cls.id+' has three paths of 31 nodes');
 for(let path=0;path<3;path+=1){
  const nodes=tree.nodes.filter(node=>node.path===path);
  ok(nodes.filter(node=>node.root).length===1&&nodes.filter(node=>node.kind==='keystone').length===1&&nodes.filter(node=>node.kind==='notable').length===8,cls.id+' path '+path+' has one root, one mastery and eight notables');
  ok(nodes.every(node=>node.neighbors.every(id=>tree.byId.get(id)?.path===path&&tree.byId.get(id)!.neighbors.includes(node.id))),cls.id+' links stay inside a path and are mutual');
 }
 ok(tree.nodes.every(node=>statTreeLabelV2(node.stat)!==node.stat&&node.amount>0),cls.id+' every node has a labelled stat');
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
console.log('PASS: stat tree concept — three branching paths per class, connection, refund and budget rules');
import {statTreeRouteV2,statTreeTakeRouteV2} from '../src/core/stat-tree-concept-v2';
const mastery=tree.nodes.find(node=>node.kind==='keystone'&&node.path===0)!;
ok(statTreeRouteV2(tree,new Set(),mastery.id).length===7&&statTreeRouteV2(tree,new Set(),mastery.id)[0]===root.id,'the route to a mastery starts at the path origin');
ok(statTreeRouteV2(tree,new Set(taken),mastery.id).length===5&&statTreeRouteV2(tree,new Set(taken),root.id).length===0,'taken nodes are not on the route');
ok(statTreeTakeRouteV2(tree,[],5,mastery.id).length===0&&statTreeTakeRouteV2(tree,[],8,mastery.id).length===7,'a route is taken whole or not at all');
console.log('PASS: stat tree routes');
