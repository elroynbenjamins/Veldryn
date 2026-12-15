import assert from 'node:assert/strict';
import {masteryBuildFixturesDraft,masteryEndgameBuildFixturesDraft} from '../stat-tree-mastery-build-fixtures';
import {statTreeV2,statTreeMasteryInvestmentValidV2,statTreeTotalsV2} from '../stat-tree-constellation.generated';
const rows=masteryBuildFixturesDraft();
assert.equal(rows.length,63);
assert.equal(new Set(rows.map(r=>r.id)).size,63);
assert.equal(rows.filter(r=>r.kind==='specialized').length,27);
assert.equal(rows.filter(r=>r.kind==='hybrid').length,27);
assert.equal(rows.filter(r=>r.kind==='three_path').length,9);
for(const row of rows){
 const tree=statTreeV2(row.classId),nodes=row.selectedNodeIds.map(id=>tree.byId.get(id)!);
 assert.equal(nodes.length,row.level-1,row.id+' equal point investment');
 assert.ok(statTreeMasteryInvestmentValidV2(tree,new Set(row.selectedNodeIds)));
 assert.equal(nodes.filter(n=>n.kind==='keystone').length,row.paths.length);
 assert.equal(row.talentNodeIds.length,row.kind==='specialized'?3:row.kind==='hybrid'?6:6);
 assert.equal(nodes.filter(n=>n.bridge).length,row.kind==='hybrid'?3:0);
 if(row.kind==='hybrid')assert.equal(nodes.filter(n=>n.bridge&&n.kind==='notable').length,1);
 if(row.kind==='specialized')assert.ok(nodes.every(n=>n.path===row.paths[0]&&!n.bridge));
 for(const amount of Object.values(row.staticStats))assert.ok(Number.isSafeInteger(amount));
}
assert.deepEqual(masteryBuildFixturesDraft(),rows,'fixtures deterministic');
console.log('PASS: 63 validated mastery allocations, equal-point specialization/hybrid comparisons and three-path coverage');

const endgame=masteryEndgameBuildFixturesDraft();
assert.equal(endgame.length,108);
assert.equal(new Set(endgame.map(r=>r.id)).size,108);
for(const row of endgame){
 const tree=statTreeV2(row.classId),nodes=row.selectedNodeIds.map(id=>tree.byId.get(id)!);
 assert.equal(row.level,60);assert.equal(nodes.length,59);
 assert.ok(nodes.every(Boolean));assert.ok(statTreeMasteryInvestmentValidV2(tree,new Set(row.selectedNodeIds)));
 assert.equal(row.talentNodeIds.length,row.kind==='endgame_three_path'?11:7);
 assert.equal(nodes.filter(n=>n.bridge).length,row.kind==='endgame_three_path'?6:5);
 assert.equal(nodes.filter(n=>n.kind==='keystone').length,row.paths.length);
}
assert.deepEqual(masteryEndgameBuildFixturesDraft(),endgame);
console.log('PASS: 108 actual graph/authority endgame fixtures');

for(const row of [...rows,...endgame]){
 const raw=statTreeTotalsV2(statTreeV2(row.classId),row.selectedNodeIds);
 const expected=raw.filter(t=>t.amount>row.staticStats[t.stat]).map(t=>({stat:t.stat,raw:t.amount,effective:row.staticStats[t.stat],lost:t.amount-row.staticStats[t.stat]})).sort((a,b)=>a.stat<b.stat?-1:a.stat>b.stat?1:0);
 assert.deepEqual(row.staticCapLoss,expected);
 assert.ok(row.staticCapLoss.every(t=>t.lost>0&&t.raw-t.effective===t.lost));
 assert.ok(Object.isFrozen(row.staticCapLoss));
}
assert.ok(endgame.some(r=>r.classId==='BASTION'&&r.staticCapLoss.some(t=>t.stat==='wardBps'&&t.effective===720&&t.raw>t.effective)));
console.log('PASS: allocation raw/effective cap loss is measured per stat, not summed across heterogeneous units');
