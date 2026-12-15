/** Opt-in private executable; default is one class, one scenario, one seed.
 * Full matrix is intentionally not part of ordinary CI/test scripts.
 */
import assert from 'node:assert/strict';
import {CLASS_ROLES_V2,type ClassIdV2} from '../build-contract';
import {masteryCombatMatrixDraft,compareMasteryCombatMatrixDraft,type MasteryScenarioDraft} from '../stat-tree-mastery-combat-matrix-draft';
const args=process.argv.slice(2);
const all=args.includes('--all'),replay=args.includes('--replay');
const endgame=args.includes('--endgame');
const legacyRng=args.includes('--legacy-rng');
const includeThreePath=endgame||args.includes('--three-path');
const requested=args.find(a=>a.startsWith('--class='))?.slice(8)??'IRONWARDEN';
const classIds=all?Object.keys(CLASS_ROLES_V2) as ClassIdV2[]:[requested as ClassIdV2];
if(classIds.some(c=>!Object.hasOwn(CLASS_ROLES_V2,c)))throw Error('unknown_review_class');
const scenarios:readonly MasteryScenarioDraft[]=all||args.includes('--party')?['solo_duel','party_pressure']:['solo_duel'];
const seedArg=args.find(a=>a.startsWith('--seeds='))?.slice(8);
const seeds=seedArg===undefined?[1]:seedArg.split(',').map(Number);
const report=masteryCombatMatrixDraft({classIds,scenarios,seeds,includeThreePath,pointBudget:endgame?'endgame':'partial',rngMode:legacyRng?'legacy':'matched',verifyReplay:replay,maxCases:2000});
const comparisons=compareMasteryCombatMatrixDraft(report);
const expectedCases=classIds.length*(endgame?12:includeThreePath?7:6)*2*scenarios.length*seeds.length;
assert.equal(report.plannedCases,expectedCases);
assert.equal(report.runCount,expectedCases*3);
assert.equal(comparisons.buildComparisons.length,expectedCases);
assert.equal(comparisons.hybridComparisons.length,endgame?0:classIds.length*3*2*scenarios.length*seeds.length*2);
assert.equal(comparisons.endgameComparisons.length,endgame?classIds.length*15*2*scenarios.length*seeds.length:0);
assert.ok(comparisons.endgameComparisons.every(c=>c.points===59));
for(const row of report.results){
 const o=row.metrics.outcome;
 assert.equal(o.reason,row.metrics.reason);
 assert.equal(o.durationMs,row.metrics.durationMs);
 assert.equal(o.teamSurvivors,row.metrics.teamSurvivors);
 assert.ok(o.teamHpFraction>=0&&o.teamHpFraction<=1&&o.enemyHpFraction>=0&&o.enemyHpFraction<=1);
 assert.ok(o.teamDamage+1e-3>=row.metrics.damage&&o.teamHealing+1e-3>=row.metrics.healed);
}
for(const comparison of comparisons.buildComparisons){
 for(const delta of [comparison.staticVsBaseline,comparison.conditionalVsStatic,comparison.fullVsBaseline]){
  const o=delta.outcome;
  assert.equal(o.killTimeDeltaMs,o.beforeReason==='victory'&&o.afterReason==='victory'?o.durationDeltaMs:null);
  assert.equal(o.wipeTimeDeltaMs,o.beforeReason==='wipe'&&o.afterReason==='wipe'?o.durationDeltaMs:null);
 }
}
assert.equal(comparisons.specializationTradeoffs.length,(comparisons.hybridComparisons.length+comparisons.endgameComparisons.length)/seeds.length);
for(const row of comparisons.specializationTradeoffs){
 assert.deepEqual(row.seeds,[...seeds].sort((a,b)=>a-b));
 assert.equal(Object.values(row.counts).reduce((a,b)=>a+b,0),seeds.length);
 assert.equal(row.points,endgame?59:30);
 if(seeds.length<3)assert.ok(!row.consistentAdvantage&&!row.consistentDisadvantage);
}
console.error('Consistent outcome-axis advantages (diagnostic, not statistical significance): '+comparisons.specializationTradeoffs.filter(r=>r.consistentAdvantage).length);
const baselineByCohort=new Map<string,string>();
for(const row of report.results.filter(r=>r.arm==='baseline')){
 const key=JSON.stringify([row.classId,row.specializationId,row.scenario,row.seed]);
 const metrics=JSON.stringify(row.metrics),prior=baselineByCohort.get(key);
 if(prior!==undefined)assert.equal(metrics,prior,'tree-free control must be identical across allocations: '+key);
 baselineByCohort.set(key,metrics);
}
for(const comparison of comparisons.hybridComparisons)assert.equal(comparison.points,30);
assert.equal(comparisons.talentCoverage.length,classIds.length*12);
assert.equal(comparisons.layoutCapLoss.length,classIds.length*(endgame?12:includeThreePath?7:6));
assert.ok(comparisons.talentCoverage.every(n=>n.allocatedRuns>0&&n.positiveRuns<=n.allocatedRuns&&n.projectionAvailableRuns<=n.allocatedRuns));
console.error('Unobserved talent nodes (scenario dependent): '+comparisons.unobservedTalentNodes.join(', '));
console.log(JSON.stringify({report,comparisons}));
console.error('PASS: '+report.runCount+' matched private review runs; not release balance evidence');
