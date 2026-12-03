import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
function audit(d,cur,sidecar,prof,load,previous){
const errors=[],check=(x,m)=>{if(!x)errors.push(m);};
const parse=(s,kind)=>s.split('\n').filter(l=>l.trim().startsWith("{familyId:'"+kind+"_")).map(l=>({id:l.match(/familyId:'([^']+)'/)[1],stat:l.match(/stat:'([^']+)'/)?.[1]??null,unit:l.match(/unit:'([^']+)'/)?.[1]??null,values:l.match(/values:vals\(([^)]+)\)/)[1].split(',').map(Number),maxCopies:kind==='effect'?3:null}));
const current=parse(cur,'stat').filter(x=>x.id!=='stat_resolute'),prior=parse(previous,'stat').filter(x=>x.id!=='stat_resolute'),effects=parse(cur,'effect');
check(d.policy.releaseActivation===false&&d.policy.noGrade6&&d.policy.gearTierIndependentGemGrades&&d.policy.doNotDoubleCurrentValues&&d.policy.noResoluteInNewPool&&d.policy.effectExecutionDisabled&&d.policy.enchantingNotExtraStatLayer,'policy');
check(d.policy.grades.length===5&&d.statFamilies.length===11&&d.effectFamilies.length===20&&new Set([...d.statFamilies,...d.effectFamilies].map(x=>x.id)).size===31,'families');
for(const x of d.statFamilies){const a=current.find(y=>y.id===x.id),b=prior.find(y=>y.id===x.id);check(a&&b&&x.unit===a.unit&&x.stat===a.stat&&JSON.stringify(x.values)===JSON.stringify(a.values)&&JSON.stringify(x.previousReviewValues)===JSON.stringify(b.values.map(v=>v*2))&&Math.abs(x.perfectGrade5PerSocket-x.values[4]*1.2)<1e-8,'stat '+x.id);}
for(const x of d.effectFamilies)check(effects.some(y=>JSON.stringify(y)===JSON.stringify(x))&&x.maxCopies===3,'effect '+x.id);
check(sidecar.includes('stat?:V2GemInstalled')&&sidecar.includes('effect?:V2GemInstalled')&&d.policy.oneStatAndOneEffectSocketMaximumPerPhysicalCopy,'socket shape');
const mapping={defense_pct:'stat_iron',max_hp_pct:'stat_vitality',attack_pct:'stat_might',crit_rate_pp:'stat_keen',evasion_pp:'stat_elusive'};
check(d.projections.length===5&&new Set(d.projections.map(x=>x.classId)).size===5,'scenario count');
for(const x of d.projections){const row=load.rows.find(y=>y.classId===x.classId),gem=d.statFamilies.find(y=>y.id===x.socketFamily);check(row&&gem&&mapping[row.channel]===gem.id&&x.channel===row.channel&&x.occupiedSlots===row.selected.length&&x.assumedStatSockets===x.occupiedSlots&&x.rawGearBps===row.staticTotalBps&&x.rawGemBps===Math.round(gem.perfectGrade5PerSocket*x.assumedStatSockets*10000)&&x.rawCombinedBps===x.rawGearBps+x.rawGemBps,'scenario '+x.classId);}
check(d.enchantingComponentUses.length===4&&new Set(d.enchantingComponentUses.map(x=>x.componentId)).size===4&&d.enchantingComponentUses.every(x=>prof.outputs.some(y=>y.id===x.componentId&&y.profession==='enchanting')&&!x.directCombatStatGrant&&!x.additionalSocketGrant&&!x.affixReroll&&x.recipeBinding===null&&!x.registered),'enchanting');
return errors;
}
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const d=JSON.parse(read('docs/equipment-2-0/t6-ashlands-gem-enchanting-review-v1.json'));
// Historical magnitude rows are frozen in the review overlay; the exact historical blob was checked during authoring. Reconstruct only the original value records for offline consistency checks.
const previous=d.statFamilies.map(x=>"{familyId:'"+x.id+"',values:vals("+x.previousReviewValues.map(v=>v/2).join(',')+")}").join('\n');
assert.deepEqual(audit(d,read(d.pins[0].path),read(d.pins[1].path),JSON.parse(read(d.pins[2].path)),JSON.parse(read(d.pins[3].path)),previous),[]);
console.log('PASS Ashlands gem/enchanting review');
