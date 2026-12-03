import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
function audit(d,reg,acq){
const errors=[],check=(x,m)=>{if(!x)errors.push(m);};
check(d.policy.releaseActivation===false&&d.policy.initialReleaseCombatCap===60&&d.policy.referenceActualStats===null&&d.policy.actualCombatSimulation===false,"release");
check(d.encounters.length===6&&new Set(d.encounters.map(x=>x.id)).size===6,"encounters");
for(const x of d.encounters){const y=reg.encounters.find(z=>z.id===x.id);check(y&&x.level===y.level&&x.kind===y.kind&&x.rareDropCandidate===y.rareDropCandidate&&!x.registered&&x.actualStats===null&&x.actualXp===null&&x.actualGold===null,"identity "+x.id);check(Object.values(x.statIndices).every(n=>Number.isFinite(n)&&n>100),"index "+x.id);if(x.kind==="regional_boss")check(x.level===75&&x.repeatableRewardIndices===null&&x.targetCycleSeconds===null,"boss");else check(x.targetCycleSeconds>0&&x.repeatableRewardIndices.xpPerHour>100&&x.repeatableRewardIndices.goldPerHour>100,"normal "+x.id);}
for(const x of d.rareSourceSensitivity){const y=d.encounters.find(z=>z.id===x.id);check(y&&x.materialId===y.rareDropCandidate&&x.chance===y.rareDropProbabilityCandidate&&x.targetCycleSeconds===y.targetCycleSeconds&&Math.abs(x.expectedSecondsPerUnit-x.targetCycleSeconds/x.chance)<1e-8&&Math.abs(x.expectedUnitsPerHour-3600/x.expectedSecondsPerUnit)<1e-8&&!x.registered,"rare "+x.id);}
const source=new Set(d.rareSourceSensitivity.map(x=>x.materialId));check(acq.rows.every(x=>Object.keys(x.rareDemand).every(k=>source.has(k))),"rare coverage");
return errors;
}
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
assert.deepEqual(audit(...["docs/equipment-2-0/t6-ashlands-combat-pacing-review-v1.json","docs/equipment-2-0/t6-ashlands-region-progression-review-v1.json","docs/equipment-2-0/t6-ashlands-acquisition-training-review-v1.json"].map(read)),[]);
console.log('PASS Ashlands normalized combat pacing review');
