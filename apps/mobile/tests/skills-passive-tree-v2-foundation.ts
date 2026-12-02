import assert from 'node:assert/strict';
import {SKILLS_V2_PUBLIC_ENABLED,SKILLS_V2_CLASS_NAMES,skillsV2PreviewFor} from '../src/content/skills-v2-preview';
import {buildPassiveRoutesV2,searchPassiveNodesV2,type InspectNode} from '../src/core/passive-tree-inspection-v2';
import {previewPassiveRouteV2} from '../src/core/passive-tree-plan-v2';
import {alternativePassiveRoutesV2} from '../src/core/passive-tree-alternatives-v2';
import {boundTreeCamera,focusTree,nearestTreeNode,TREE_ZOOM_MAX} from '../src/core/passive-tree-camera-v2';
import {classTreeStyleV2,passiveStatStyleV2,passiveNodeShapeV2} from '../src/core/passive-tree-style-v2';
import type {ClassId} from '../src/core/types';

const classes=Object.keys(SKILLS_V2_CLASS_NAMES) as ClassId[];
assert.equal(classes.length,9);
for(const classId of classes){
 const model=skillsV2PreviewFor(classId);
 assert.ok(model.name.trim());
 assert.ok(['Tank','Damage','Support'].includes(model.role));
 assert.equal(model.specializations.length,2,classId+' specialization count');
 assert.equal(model.skills.length,6,classId+' active skill count');
 assert.equal(model.branches.length,3,classId+' passive branch count');
 assert.ok(model.skills.every(skill=>skill.description.trim()&&skill.variants.length===3&&skill.variantEffects.length===3),classId+' skill copy/variants');
 assert.ok(model.specializations.every(spec=>spec.theme.trim()&&spec.capstone.trim()&&spec.capstoneDescription.trim()),classId+' specialization copy');
 assert.ok(model.branches.every(branch=>branch.nodes.length===3&&branch.nodeDescriptions.length===3),classId+' passive branch copy');
 assert.ok(classTreeStyleV2(classId).name.trim());
}
assert.equal(SKILLS_V2_PUBLIC_ENABLED,false);

const nodes:InspectNode[]=[
 {id:'root',root:true,allocated:false,canAllocate:true,canRefund:false,stat:'defenseBps',kind:'minor',capped:false,display:{label:'Guard',value:1}},
 {id:'ward',root:false,allocated:false,canAllocate:false,canRefund:false,stat:'wardBps',kind:'minor',capped:false,display:{label:'Ward',value:1}},
 {id:'notable',root:false,allocated:false,canAllocate:false,canRefund:false,stat:'maxHpBps',kind:'notable',capped:false,display:{label:'Stone Heart',value:2}},
];
const edges=[{from:'root',to:'ward'},{from:'ward',to:'notable'}];
const routes=buildPassiveRoutesV2(nodes,edges);
assert.deepEqual(routes.get('root'),{steps:['root'],points:1});
assert.deepEqual(routes.get('ward'),{steps:['root','ward'],points:2});
assert.deepEqual(routes.get('notable'),{steps:['root','ward','notable'],points:3});
assert.deepEqual(searchPassiveNodesV2(nodes,routes,'stone','all',true).map(row=>row.id),['notable']);

const planNodes=[
 {id:'root',root:true,allocated:false,stat:'defenseBps',amount:100,capAmount:250,display:{label:'Defense',value:1,unit:'percent' as const}},
 {id:'ward',root:false,allocated:false,stat:'defenseBps',amount:100,capAmount:250,display:{label:'Defense',value:1,unit:'percent' as const}},
 {id:'notable',root:false,allocated:false,stat:'defenseBps',amount:100,capAmount:250,display:{label:'Defense',value:1,unit:'percent' as const}},
];
const plan=previewPassiveRouteV2(planNodes,edges,['root','ward','notable'],1);
assert.ok(plan);
assert.equal(plan!.points,3);
assert.equal(plan!.missingPoints,2);
assert.equal(plan!.rows[0].projected,2.5);
assert.equal(plan!.rows[0].clipped,.5);
assert.equal(plan!.hasCappedGain,true);

const alternatives=alternativePassiveRoutesV2(
 nodes.map((node,index)=>({...node,amount:100,capAmount:500,stat:index===2?'maxHpBps':'defenseBps'})),
 edges,'notable',routes.get('notable')!,2,[],
);
assert.equal(alternatives[0].kind,'shortest');
assert.deepEqual(alternatives[0].steps,['root','ward','notable']);

const bounded=boundTreeCamera({zoom:99,x:99999,y:-99999},{width:360,height:720});
assert.equal(bounded.zoom,TREE_ZOOM_MAX);
const focused=focusTree({x:.5,y:-.25},4,{width:360,height:720});
assert.equal(focused.zoom,4);
const nearest=nearestTreeNode([{id:'center',x:0,y:0}],{x:180,y:360},{zoom:1,x:0,y:0},{width:360,height:720},20);
assert.equal(nearest?.id,'center');

assert.equal(passiveStatStyleV2('defenseBps',true).family,'defense');
assert.ok(passiveNodeShapeV2({root:false,kind:'notable',stat:'defenseBps',allocated:false,canAllocate:false,capped:false}).size>passiveNodeShapeV2({root:false,kind:'minor',stat:'attackFlat',allocated:false,canAllocate:false,capped:false}).size);
console.log('PASS Skills 2.0 catalogue and passive-tree planning remain complete, bounded and presentation-only');
