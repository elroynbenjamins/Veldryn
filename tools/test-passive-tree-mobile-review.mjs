import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FIT_TREE_CAMERA,treeRadius,treeDetailLabels,boundTreeCamera,treeScreenPoint,panTree,zoomTree,focusTree,nearestTreeNode,touchGeometry} from '../apps/mobile/src/core/passive-tree-camera-v2.ts';
import {CLASS_TREE_STYLES_V2,classTreeStyleV2,passiveStatFamilyV2,passiveStatStyleV2,passiveNodeShapeV2} from '../apps/mobile/src/core/passive-tree-style-v2.ts';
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
const policy=JSON.parse(readFileSync(new URL('./fixtures/passive-tree-graph-fixture.json',import.meta.url),'utf8'));
assert.deepEqual(Object.keys(CLASS_TREE_STYLES_V2).sort(),Object.keys(policy.classTrees).sort());
assert.equal(new Set(Object.values(CLASS_TREE_STYLES_V2).map(s=>s.crest)).size,9);
assert.equal(new Set(Object.values(CLASS_TREE_STYLES_V2).map(s=>s.tint.dark)).size,9);
assert.equal(new Set(Object.values(CLASS_TREE_STYLES_V2).map(s=>s.tint.light)).size,9);
assert.equal(classTreeStyleV2('constructor').crest,'PT');
const luminance=hex=>{const c=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722;};
const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
for(const c of Object.values(CLASS_TREE_STYLES_V2)){
 for(const bg of ['#0B0D0F','#211313'])assert.ok(contrast(c.tint.dark,bg)>=4.5);
 assert.ok(contrast(c.tint.light,'#FFFFFF')>=4.5);
}
const usedStats=new Set(policy.nodes.map(n=>n.stat));
for(const c of Object.values(policy.classTrees))for(const n of Object.values(c.overrides))usedStats.add(n.stat);
for(const stat of usedStats){
 const dark=passiveStatStyleV2(stat,true),light=passiveStatStyleV2(stat,false);
 assert.ok(dark.glyph.length<=5);
 assert.ok(contrast(dark.color,'#111417')>=4.5);
 assert.ok(contrast(light.color,'#E5F0EB')>=4.5);
 assert.equal(dark.family,light.family);
}
assert.equal(passiveStatFamilyV2('fireResistanceBps'),'fire');
assert.equal(passiveStatFamilyV2('hasteBps'),'tempo');
const sample={root:false,kind:'small',stat:'attackFlat',allocated:false,canAllocate:false,capped:false};
assert.equal(passiveNodeShapeV2(sample).shape,'circle');
assert.equal(passiveNodeShapeV2({...sample,root:true}).shape,'square');
assert.equal(passiveNodeShapeV2({...sample,stat:'hasteBps'}).shape,'diamond');
assert.equal(passiveNodeShapeV2({...sample,kind:'notable'}).shape,'diamond');
assert.equal(passiveNodeShapeV2({...sample,canAllocate:true,capped:true}).state,'capped');
assert.equal(passiveNodeShapeV2({...sample,allocated:true,capped:true}).state,'allocated');
assert.equal(passiveNodeShapeV2({...sample,capped:true}).state,'locked');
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
const preview=readFileSync(new URL('../apps/mobile/src/screens/StatTreeScreen.tsx',import.meta.url),'utf8');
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
assert.match(ui,/passiveNodeShapeV2\(n\)/);
assert.match(ui,/classTreeStyleV2\(tree\.classId\)/);
assert.match(ui,/fontScale>1\.2/);
assert.match(ui,/s\.legend/);
assert.match(ui,/requestAnimationFrame\(/);
assert.match(ui,/dragging\?\[\]:treeDetailLabels/);
assert.doesNotMatch(ui,/<Graph[^>]*focus=/);
// The scoped tree still needs a character and still rejects a tree belonging to
// another class or character. Asserted in two parts, since a self-loaded repo
// tree now follows as a fallback and the two halves are no longer adjacent.
assert.match(preview,/const scopedTree=characterId\?/);
assert.match(preview,/passiveTree\.characterId===characterId/);
assert.match(preview,/repoTree\.characterId===characterId/);
assert.match(preview,/\):undefined;/,'missing character must resolve to undefined, never a false string');
assert.match(preview,/passiveTree\?\.classId===classId&&passiveTree\.characterId===characterId/);
// A self-loaded repository tree is scoped the same way. The check moved off
// loadoutRepository and onto repoTree, the only path by which its data reaches
// the screen, so the guard sits on the tree that is actually rendered.
assert.match(preview,/repoTree\?\.classId===classId&&repoTree\.characterId===characterId/);
// The pan-and-zoom map is gone from the player-facing screen: the board is
// the only stat tree editor. The modal component survives for the hidden QA
// hosts, which App.tsx never mounts.
assert.doesNotMatch(preview,/<PassiveTreeV2Modal/);
assert.doesNotMatch(preview,/Open map view|Open stat tree/);
assert.match(live,/<StatTreeScreen classId=\{state\.character\.classId\}/);
assert.doesNotMatch(live,/PassiveTreeV2Modal|ChoiceLoadoutV2Preview|PassiveTreeV2ConnectedPreview/);
if(/loadoutRepository=\{choiceRepository\}/.test(live)){
 // The probe read was removed on purpose: since PR 2593 nothing used its answer, and it
 // sent one extra server read on every visit to Skills. Keep it out.
 assert.doesNotMatch(live,/probeAvailability/);
 // Gating the mount on it had raced hydration and dropped valid accounts onto the
 // local practice tree. The
 // repository's own read/refresh path is the authority, so staging takes
 // precedence and production stands behind it.
 assert.match(live,/const choiceRepository=stagingChoiceRepository\?\?productionChoiceRepository/);
}
// The inline preview board is the editor players asked to keep: it reads as a
// list of paths rather than a pan-and-zoom map. It used to be only the
// fallback for having no saved tree, so the moment saving started working the
// screen swapped itself to the map. Keep the board primary whenever the
// client's own constellation matches the saved one, with the map one tap away.
assert.match(preview,/const inlineBoard=selfLoad&&!!matching;/);
assert.match(preview,/\{scopedTree&&inlineBoard\s*\n?\s*\?<StatTreeBoardV2/);
// A saved tree this build cannot draw must say so and stay read-only, not
// fall back to a board describing a different node set.
assert.match(preview,/uses a newer layout than this version of the game can show/);
// The board must spend the server's point budget, not the level curve: stat
// points are earned from combined class combat skill XP, so the two disagree.
assert.match(preview,/pointsTotal=\{scopedTree\.pointsTotal\}/);

console.log('PASS: passive tree camera, focal pinch, hit selection, isolated swipe-back guard, inline preview board contract and preview-only mount.');
