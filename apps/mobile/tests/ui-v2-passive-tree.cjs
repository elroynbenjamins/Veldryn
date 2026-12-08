const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const tree=read('src/components/PassiveTreeV2Modal.tsx'),skills=read('src/screens/SkillsV2PreviewScreen.tsx'),stats=read('src/screens/StatTreeScreen.tsx');
assert.match(tree,/<TabsV2<'map'\|'list'\|'stats'>/);
assert.match(tree,/<TabsV2<'all'\|'available'\|'allocated'>/);
assert.match(tree,/accessibilityRole="progressbar"/);
assert.match(tree,/accessibilityState=\{\{selected:focus===n.id\}\}/);
assert.match(tree,/onPress=\{\(\)=>setFocus\(n.id\)\}/);
assert.match(tree,/title="Show on tree" onPress=\{\(\)=>selectNode\(node\)\}/);
assert.match(tree,/accessibilityState=\{\{expanded:showLegend\}\}/);
assert.match(tree,/setShowLegend\(false\)/);
assert.match(tree,/footerCompact:\{maxHeight:'38%'\}/);
assert.match(tree,/allowSwipeDismissal=\{false\}/);
assert.match(tree,/expectedRevision:start.revision/);
assert.match(tree,/pendingRef.current\|\|tree.busy\|\|awaitingRevision!==null\|\|error/);
assert.match(tree,/node.allocated\?setConfirmation\(\{kind:'refund'/);
assert.match(tree,/tree.resetAllowed/);
assert.match(stats,/passiveTree.characterId===characterId/,'the stat tree screen owns the server tree scoping');
assert.match(skills,/level<30\?'Lv 30'/);
// SkillsV2PreviewScreen is routed live by Equipment 2.0; the modal stays out,
// and it now belongs to the stat tree screen rather than the build screen.
assert.doesNotMatch(read('App.tsx'),/PassiveTreeV2Modal/);
console.log('PASS: passive tree hierarchy, list inspection, responsive controls and existing mutation safeguards');
