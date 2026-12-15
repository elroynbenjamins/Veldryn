/** Every constellation node must be allocatable.
 *
 * compileConstellationV2 rejects any stat that has no cap in the progression
 * policy, so a node awarding an uncapped stat can never be saved -- the editor
 * accepts the tap, the save is refused, and a stored selection containing one
 * makes every later read fail. accuracyBps and evasionBps were awarded by 147
 * nodes across all nine classes while being absent from policy.caps, and the
 * first WAYFINDER node is one of them, so a WAYFINDER could not spend a single
 * point. GAMEPLAY_TREE_CAPS_V2 had both, so combat would have applied them.
 */
import assert from 'node:assert/strict';
import {compileConstellationV2} from '../stat-tree-constellation-authority';
import {statTreeV2,statTreeSanitizeV2,statTreeTotalsV2,statTreeRouteV2} from '../stat-tree-constellation.generated';
import {CLASS_ROLES_V2} from '../build-contract';
import policy from '../choice-progression-policy.json';

const caps=policy.caps as Readonly<Record<string,number>>;
const classes=Object.keys(CLASS_ROLES_V2) as (keyof typeof CLASS_ROLES_V2)[];
assert.equal(classes.length,9);

const uncapped=new Map<string,string[]>();
let checked=0;
for(const classId of classes){
 const tree=statTreeV2(classId as never);
 assert.equal(tree.nodes.length,108,classId+' constellation size');
 for(const node of tree.nodes){
  for(const {stat} of statTreeTotalsV2(tree,[node.id])){
   if(Object.hasOwn(caps,stat))continue;
   if(!uncapped.has(stat))uncapped.set(stat,[]);
   uncapped.get(stat)!.push(classId+'/'+node.id);
  }
  // Allocate the node together with the connecting path it requires, at the
  // top level, so this measures the cap and not the point budget.
  const route=statTreeRouteV2(tree,new Set<string>(),node.id);
  assert.ok(route.includes(node.id)&&route.length<=59,'actual route '+node.id);
  compileConstellationV2(classId as never,60,route);
  checked++;
 }
}
assert.deepEqual([...uncapped.keys()].sort(),[],'Nodes award stats with no cap: '+JSON.stringify([...uncapped].map(([s,n])=>[s,n.length])));
assert.equal(checked,972);

// The first node of every class must be reachable from an empty tree.
for(const classId of classes){
 const tree=statTreeV2(classId as never);
 const root=tree.nodes.find(n=>n.root);
 assert.ok(root,classId+' has a root node');
 compileConstellationV2(classId as never,2,statTreeSanitizeV2(tree,[root.id],2));
}
console.log('PASS: all 972 constellation nodes across nine classes compile, and every awarded stat is capped.');
