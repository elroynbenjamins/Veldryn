import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
function auditCaps(d,g){
 const errors=[],check=(x,m)=>{if(!x)errors.push(m);};
 check(d.policy.releaseActivation===false&&d.policy.appliedToCombat===false&&d.policy.noApprovedCapChange&&d.policy.simulationRequired&&d.policy.earlierCurveRepurposedForCombinedGearOnlySensitivity,'scope');
 check(d.rows.length===5&&new Set(d.rows.map(x=>x.classId)).size===5,'coverage');
 const cap=(raw,k,h,s)=>Math.min(h,raw<=k?raw:k+Math.round((raw-k)*s));
 for(const x of d.rows){const q=g.projections.find(y=>y.classId===x.classId);
 check(q&&q.channel===x.channel&&q.rawGearBps===x.gearBps&&q.rawGemBps===x.gemBps&&q.rawCombinedBps===x.rawBps,'source '+x.classId);
 for(const c of [x.earlierCurve,x.specializationSensitivity]){
 check(c.kneeBps>0&&c.hardBps>=c.kneeBps&&c.slopeAfterKnee>0&&c.slopeAfterKnee<=1&&c.gearBps===cap(x.gearBps,c.kneeBps,c.hardBps,c.slopeAfterKnee)&&c.totalBps===cap(x.rawBps,c.kneeBps,c.hardBps,c.slopeAfterKnee)&&c.marginalGemBps===c.totalBps-c.gearBps&&c.marginalGemBps>=0&&c.marginalGemBps<=x.gemBps,'curve '+x.classId);
 }
 check(x.specializationSensitivity.totalBps>=x.earlierCurve.totalBps&&x.specializationSensitivity.marginalGemBps>x.earlierCurve.marginalGemBps,'specialization sensitivity '+x.classId);
 }
 return errors;
}
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const d=read('docs/equipment-2-0/t6-ashlands-cap-sensitivity-review-v1.json');
assert.deepEqual(auditCaps(d,read(d.pins[0].path)),[]);
console.log('PASS Ashlands cap sensitivity review');
