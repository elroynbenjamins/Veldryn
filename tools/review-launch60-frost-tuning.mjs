/** Compare fixed story boss profiles across matched builds and seeds. No automatic balance activation. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const core=process.argv[2]==='--core';
const profiles=core?['baseline']:['baseline','hp80','attack80','hp85attack90','hp90attack85'];
const gearPolicy=core?'core-roll-v1':'synthetic-v1';
const seeds=[0,1,2,3,4],data=new Map();
for(const path of process.argv.slice(core?3:2)){
 const lines=readFileSync(path,'utf8').split(/\r?\n/).filter(l=>l.startsWith('REGIONAL_LAUNCH_PREPARATION '));
 assert.equal(lines.length,1,path);
 const d=JSON.parse(lines[0].slice('REGIONAL_LAUNCH_PREPARATION '.length));
 assert.equal(d.boss,'BOSS_003');assert.equal(d.pressureBps,10000);
 assert.equal(d.gearPolicy,gearPolicy);assert.equal(d.setEffectsEnabled,false);
 // Healing potions were retired from boss encounters. Reject historical
 // potion-assisted inputs rather than mixing them into the current review.
 assert.equal(d.potionProfile,'none');assert.equal(d.potionConfig,null);
 assert(profiles.includes(d.tuningProfile)&&seeds.includes(d.seedIndex));
 assert.equal(d.releaseBalanceApproved,false);assert.equal(d.rows.length,162);
 const key=d.tuningProfile+':'+d.seedIndex;assert(!data.has(key));data.set(key,d);
}
assert.equal(data.size,profiles.length*seeds.length);
const rowKey=r=>[r.classId,r.spec,r.role,r.quality,r.rarity,r.arm].join('|');
const base=data.get('baseline:0').rows;
const keys=base.map(rowKey).sort();assert.equal(new Set(keys).size,162);
for(const d of data.values()){
 assert.deepEqual(d.rows.map(rowKey).sort(),keys);
 assert(d.rows.every(r=>r.potionsUsed===0&&r.potionHealing===0),'no healing potions in any reviewed encounter');
}
const classes=[...new Set(base.map(r=>r.classId))];assert.equal(classes.length,9);
const summary=profiles.map(profile=>{
 const runs=seeds.map(seed=>new Map(data.get(profile+':'+seed).rows.map(r=>[rowKey(r),r])));
 const rows=base.filter(r=>r.quality===75&&r.rarity==='common').map(r=>{
  const results=runs.map(run=>run.get(rowKey(r))),wins=results.filter(r=>r.victory);
  return {classId:r.classId,spec:r.spec,role:r.role,arm:r.arm,wins:wins.length,
   wipes:results.filter(r=>r.reason==='wipe').length,timeouts:results.filter(r=>r.reason==='timeout').length,
   victoryTimesMs:wins.map(r=>r.durationMs),victoryHpPct:wins.map(r=>r.hpRemaining),
   remainingEnemyPct:results.map(r=>r.enemyRemaining),potionsUsed:results.map(r=>r.potionsUsed)};
 });
 assert.equal(rows.length,54);
 const byClass=classes.map(c=>{
  const builds=rows.filter(r=>r.classId===c);assert.equal(builds.length,6);
  return {classId:c,role:builds[0].role,robustBuilds:builds.filter(r=>r.wins>=4),maxWins:Math.max(...builds.map(r=>r.wins)),builds};
 });
 const damage=rows.filter(r=>r.role==='damage').flatMap(r=>r.victoryTimesMs).sort((a,b)=>a-b);
 return {profile,classesWithRobustBuild:byClass.filter(c=>c.robustBuilds.length>0).length,
  missing:byClass.filter(c=>!c.robustBuilds.length).map(c=>c.classId),
  totalWins:rows.reduce((s,r)=>s+r.wins,0),totalCases:rows.length*seeds.length,
  medianDamageVictoryMs:damage[Math.floor(damage.length/2)]??null,byClass};
});
console.log(JSON.stringify({status:'REVIEW_ONLY_NOT_APPROVED',releaseBalanceApproved:false,gearPolicy,setEffectsEnabled:false,potionProfile:'none',potionConfig:null,profiles,seedCount:5,
 allocatedCases:profiles.length*seeds.length*162,commonQ75Cases:profiles.length*seeds.length*54,
 robustDefinition:'Same fixed Q75 common specialization and path wins at least 4/5 deterministic seeds without healing potions.',
 summary,limits:'Synthetic role baselines, candidate gear, no live acquisition/roll authority; seed outcomes are not population probabilities. No automatic profile selection or boss stat changes.'},null,2));
