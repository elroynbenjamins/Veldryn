import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FIT_TREE_CAMERA,treeRadius,treeDetailLabels,boundTreeCamera,treeScreenPoint,panTree,zoomTree,focusTree,nearestTreeNode,touchGeometry} from '../apps/mobile/src/core/passive-tree-camera-v2.ts';
const size={width:320,height:380};
const center={x:160,y:190},point={id:'a',x:.15,y:-.2};
assert.deepEqual(treeScreenPoint({x:0,y:0},FIT_TREE_CAMERA,size),center);
const anchor=treeScreenPoint(point,FIT_TREE_CAMERA,size);
const zoomed=zoomTree(FIT_TREE_CAMERA,3,anchor,size);
const moved=treeScreenPoint(point,zoomed,size);
assert.ok(Math.hypot(moved.x-anchor.x,moved.y-anchor.y)<1e-8);
const newCenter={x:anchor.x+20,y:anchor.y-10};
const pinched=zoomTree(FIT_TREE_CAMERA,3,anchor,size,newCenter);
const after=treeScreenPoint(point,pinched,size);
assert.ok(Math.hypot(after.x-newCenter.x,after.y-newCenter.y)<1e-8);
assert.equal(zoomTree(zoomed,100,center,size).zoom,7);
assert.equal(zoomTree(zoomed,.1,center,size).zoom,1);
const panned=panTree(zoomed,{x:10,y:-8},size);
assert.equal(panned.x,zoomed.x+10);assert.equal(panned.y,zoomed.y-8);
const far=panTree(zoomed,{x:100000,y:-100000},size);
assert.ok(Math.abs(far.x)<=treeRadius(size)*3);assert.ok(Math.abs(far.y)<=treeRadius(size)*3);
assert.deepEqual(boundTreeCamera({zoom:NaN,x:NaN,y:Infinity},size),FIT_TREE_CAMERA);
const focused=focusTree(point,4,size);
assert.deepEqual(treeScreenPoint(point,focused,size),center);
assert.equal(nearestTreeNode([point,{id:'b',x:-.5,y:.6}],center,focused,size)?.id,'a');
assert.equal(nearestTreeNode([point],{x:0,y:0},focused,size),undefined);
assert.deepEqual(touchGeometry([{x:0,y:0},{x:30,y:40}]),{center:{x:15,y:20},distance:50,count:2});
assert.equal(touchGeometry([]),null);
assert.deepEqual(panTree(FIT_TREE_CAMERA,{x:200,y:100},size),FIT_TREE_CAMERA);
assert.equal(zoomTree(zoomed,NaN,center,size).zoom,3);
for(const viewport of [{width:260,height:220},{width:320,height:380},{width:720,height:300}]){
 for(let spoke=0;spoke<36;spoke++){
  const a=spoke/36*Math.PI*2-Math.PI/2,outer={x:Math.cos(a),y:Math.sin(a)};
  const centered=treeScreenPoint(outer,focusTree(outer,3,viewport),viewport);
  assert.ok(Math.hypot(centered.x-viewport.width/2,centered.y-viewport.height/2)<1e-8);
 }
}
const policy=JSON.parse(readFileSync(new URL('../backend/src/server/combat/v2/choice-progression-policy.json',import.meta.url),'utf8'));
let labelCases=0;
for(const c of Object.values(policy.classTrees)){
 const nodes=policy.nodes.map(n=>{
  const angle=(n.spoke+c.rotationSpokes)%36/36*2*Math.PI-Math.PI/2;
  return {id:n.id,x:Math.cos(angle)*n.ring/6,y:Math.sin(angle)*n.ring/6,root:c.roots.includes(n.id),allocated:false,canAllocate:true};
 });
 const byId=new Map(nodes.map(n=>[n.id,n]));
 for(const n of policy.nodes){
  const neighbors=new Set(n.neighbors);
  for(const [a,b] of c.links){if(a===n.id)neighbors.add(b);if(b===n.id)neighbors.add(a);}
  const focus=byId.get(n.id),camera=focusTree(focus,4,size);
  const labels=treeDetailLabels(nodes,neighbors,n.id,camera,size);
  assert.ok(labels.length>=1&&labels.length<=6);
  assert.equal(labels[0].node.id,n.id);
  for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++)assert.ok(Math.abs(labels[i].x-labels[j].x)>=62||Math.abs(labels[i].y-labels[j].y)>=30);
  assert.ok(labels.every(l=>l.node.id===n.id||neighbors.has(l.node.id)));
  labelCases++;
 }
}
assert.equal(labelCases,1944);
assert.deepEqual(treeDetailLabels([],new Set(),null,FIT_TREE_CAMERA,size),[]);
const ui=readFileSync(new URL('../apps/mobile/src/components/PassiveTreeV2Modal.tsx',import.meta.url),'utf8');
const preview=readFileSync(new URL('../apps/mobile/src/screens/SkillsV2PreviewScreen.tsx',import.meta.url),'utf8');
const live=readFileSync(new URL('../apps/mobile/App.tsx',import.meta.url),'utf8');
assert.match(ui,/presentationStyle="fullScreen" allowSwipeDismissal=\{false\}/);
assert.match(ui,/onRequestClose=\{\(\)=>\{/);
assert.match(ui,/onResponderTerminationRequest=\{\(\)=>false\}/);
assert.match(ui,/title="‹ Back"[^\n]*onPress=\{onClose\}/);
assert.match(ui,/if\(!g\|\|g\.moved\|\|g\.start\.count!==1\)return/);
assert.match(ui,/expectedRevision:start\.revision/);
assert.match(ui,/pendingRef\.current/);
assert.match(ui,/awaitingRevision!==null/);
assert.match(ui,/latest\.current\.revision<=start\.revision/);
assert.match(ui,/Search passive stats/);
assert.match(ui,/requestAnimationFrame\(/);
assert.match(ui,/dragging\?\[\]:treeDetailLabels/);
assert.doesNotMatch(ui,/<Graph[^>]*focus=/);
assert.match(preview,/passiveTree\?\.classId===classId/);
assert.match(preview,/<PassiveTreeV2Modal/);
assert.doesNotMatch(live,/PassiveTreeV2Modal|SkillsV2PreviewScreen/);
console.log('PASS: passive tree camera, focal pinch, hit selection, isolated swipe-back guard and preview-only mount contract.');
