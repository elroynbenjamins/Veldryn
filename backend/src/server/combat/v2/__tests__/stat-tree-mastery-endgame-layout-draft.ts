import assert from 'node:assert/strict';
import {endgameMasteryLayoutsDraft} from '../stat-tree-mastery-endgame-layout-draft';
const classes=['IRONWARDEN','BASTION','DREADGUARD','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER','DAWNKEEPER','STONECALLER'];
for(const cls of classes){
 const rows=endgameMasteryLayoutsDraft(cls);
 assert.equal(rows.length,12);
 assert.equal(rows.filter(r=>r.kind==='endgame_focused').length,6);
 assert.equal(rows.filter(r=>r.kind==='endgame_hybrid').length,3);
 assert.equal(rows.filter(r=>r.kind==='endgame_three_path').length,3);
 assert.equal(new Set(rows.map(r=>r.kind+':'+r.paths.join('-'))).size,12);
 assert.deepEqual(endgameMasteryLayoutsDraft(cls),rows);
 for(const row of rows){
  assert.equal(row.selectedNodeIds.length,59);assert.equal(new Set(row.selectedNodeIds).size,59);
  const spend=[0,1,2].map(p=>row.selectedNodeIds.filter(id=>id.startsWith(cls+':'+p+':')&&!id.split(':')[2].startsWith('x')).length);
  assert.deepEqual(spend.filter(n=>n>0).sort((a,b)=>b-a),row.kind==='endgame_focused'?[31,23]:row.kind==='endgame_hybrid'?[27,27]:[18,18,17]);
  assert.equal(row.selectedNodeIds.filter(id=>id.endsWith(':k')).length,row.paths.length);
  assert.equal(row.selectedNodeIds.filter(id=>id.endsWith(':x2')).length,row.kind==='endgame_three_path'?2:1);
  assert.ok(row.paths.every(p=>spend[p]>=12));
  assert.ok(Object.isFrozen(row.selectedNodeIds));
 }
}
console.log('PASS: 108 endgame layout recipes, exact budgets, focused orientations and all three paths');
