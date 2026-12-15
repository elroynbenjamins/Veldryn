import assert from 'node:assert/strict';
import {masteryBuildFixturesDraft,masteryEndgameBuildFixturesDraft} from '../stat-tree-mastery-build-fixtures';
import {statTreeV2,statTreeMasteryInvestmentValidV2,statTreeTotalsV2,statTreeNodeStateV2,statTreeApplyV2,statTreeCanRefundV2} from '../stat-tree-constellation.generated';
import {issueTalentAuthorityDraft,readTalentAuthorityDraft} from '../stat-tree-talent-authority-draft';
import {CANDIDATE_MASTERY_POLICY} from '../stat-tree-mastery-migration-draft';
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
// Ward saturation pass: fixed full-budget cohort keeps all current caps.
assert.equal(endgame.filter(r=>r.staticCapLoss.some(t=>t.stat==='wardBps')).length,0);
assert.equal(rows.filter(r=>r.staticCapLoss.length>0).length,0);
const residual=endgame.filter(r=>r.staticCapLoss.length>0);
assert.equal(residual.length,3);
assert.ok(residual.every(r=>r.classId==='BASTION'&&r.staticCapLoss.every(t=>t.stat==='damageReductionBps')));
for(const row of [...rows,...endgame]){
 // Also respect the stricter private combat projection ceilings, not just
 // the saved allocation caps. These checks cover tree-only stat totals.
 assert.ok((row.staticStats.retaliationBps??0)<=1200);
 for(const ch of ['physical','fire','ice','shadow','arcane','nature']){
  assert.ok((row.staticStats[ch+'DamageBps']??0)<=1500);
  assert.ok((row.staticStats[ch+'ResistanceBps']??0)<=1200);
 }
 assert.ok((row.staticStats.accuracyBps??0)<=720);
}
for(const [cls,local,stat] of [
 ['WAYFINDER','1:t4','critChanceBps'],['KNIFE_DANCER','1:t3','maxHpFlat'],
 ['KNIFE_DANCER','1:t4','penetrationBps'],['HEXWEAVER','1:t5','maxHpFlat'],
 ['HEXWEAVER','1:t6','maxHpBps'],['DREADGUARD','0:t6','maxHpBps'],
 ['DREADGUARD','2:t5','critChanceBps'],['BASTION','0:t6','maxHpFlat'],
 ['RAVAGER','1:t6','maxHpFlat'],['STONECALLER','0:t6','defenseBps']
] as const)assert.equal(statTreeV2(cls).byId.get(cls+':'+local)?.stat,stat);
assert.ok([...rows,...endgame].every(r=>(r.staticStats.arcaneResistanceBps??0)<=1200),'sample fits actual resistance projection ceiling');
for(const [cls,path] of [['BASTION',2],['DAWNKEEPER',2],['HEXWEAVER',2]] as const){
 const tree=statTreeV2(cls),keystone=tree.byId.get(cls+':'+path+':k')!;
 assert.ok(keystone.effects.some(e=>e.stat==='wardBps'&&e.amount>0));
}
for(const [cls,local,stat] of [
 ['BASTION','0:t4','defenseBps'],['BASTION','1:t5','maxHpFlat'],
 ['BASTION','2:t4','arcaneResistanceBps'],['DAWNKEEPER','1:t4','healingPowerBps'],
 ['STONECALLER','1:t4','healingPowerBps']
] as const)assert.equal(statTreeV2(cls).byId.get(cls+':'+local)?.stat,stat);
console.log('PASS: allocation raw/effective cap loss is measured per stat, not summed across heterogeneous units');

// Every legal fixture must be achievable through individual UI-style purchases,
// not just accepted as a final set. Reverse the actual purchase sequence to
// establish that free refunds cannot strand a player behind the mastery gate.
let purchases=0,refunds=0;
for(const row of [...rows,...endgame]){
 const tree=statTreeV2(row.classId);
 const remaining=new Set([...row.selectedNodeIds].sort());
 let selected:readonly string[]=[];
 while(remaining.size){
  const taken=new Set(selected);
  const next=[...remaining].find(id=>statTreeNodeStateV2(tree,taken,id,true)==='available');
  if(next===undefined)throw Error('mastery_purchase_route_blocked:'+row.id);
  const purchased=statTreeApplyV2(tree,selected,row.level,{kind:'take',id:next},true);
  assert.equal(purchased.length,selected.length+1,row.id+' purchase');
  assert.ok(statTreeMasteryInvestmentValidV2(tree,new Set(purchased)));
  selected=purchased;remaining.delete(next);purchases++;
 }
 assert.deepEqual([...selected].sort(),[...row.selectedNodeIds].sort());
 const allocation={encounterId:'qa:'+row.id,actorId:'hero',accountId:'qa-account',characterId:'qa-character',
  classId:row.classId,level:row.level,revision:1,policyVersion:CANDIDATE_MASTERY_POLICY,selectedNodeIds:selected};
 const issued=issueTalentAuthorityDraft(allocation),snapshot=readTalentAuthorityDraft(issued);
 assert.deepEqual(snapshot.selectedNodeIds,[...selected].sort());
 assert.deepEqual(snapshot.talents.map(t=>t.nodeId).sort(),[...row.talentNodeIds].sort());
 assert.ok(Object.isFrozen(snapshot)&&Object.isFrozen(snapshot.selectedNodeIds)&&Object.isFrozen(snapshot.talents));
 assert.throws(()=>issueTalentAuthorityDraft({...allocation,selectedNodeIds:[...selected.slice(0,-1),selected[0]]}),/node_identity/);
 assert.throws(()=>issueTalentAuthorityDraft({...allocation,revision:0}),/identity_or_revision/);
 assert.throws(()=>issueTalentAuthorityDraft({...allocation,policyVersion:'unknown'}),/identity_or_revision/);
 while(selected.length){
  const last=selected[selected.length-1];
  assert.ok(statTreeCanRefundV2(tree,new Set(selected),last,true),row.id+' refund route');
  const refunded=statTreeApplyV2(tree,selected,row.level,{kind:'refund',id:last},true);
  assert.equal(refunded.length,selected.length-1,row.id+' refund');
  selected=refunded;refunds++;
 }
 // Issued frozen combat snapshot must not follow later UI selection changes.
 assert.equal(readTalentAuthorityDraft(issued).selectedNodeIds.length,row.level-1);
 assert.deepEqual(statTreeApplyV2(tree,row.selectedNodeIds,row.level,{kind:'reset'},true),[]);
}
assert.equal(purchases,8316);assert.equal(refunds,purchases);
console.log('PASS: '+purchases+' individual purchases and '+refunds+' reverse refunds, 171 frozen authorities and invalid-allocation rejection');
