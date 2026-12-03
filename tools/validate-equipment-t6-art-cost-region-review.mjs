import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
function audit(art,cost,region,b,e,v,g,prof){
 const errors=[],check=(x,m)=>{if(!x)errors.push(m);};const unique=(xs,k)=>new Set(xs.map(x=>x[k])).size===xs.length;
 check(!art.policy.releaseActivation&&!cost.policy.releaseActivation&&!region.policy.releaseActivation&&region.policy.initialReleaseCombatCap===60,'authority');
 const expected=[...b.items,...v.items,...g.tools,...b.materials,...prof.resources,...prof.outputs];
 check(expected.length===196&&art.rows.length===196&&unique(art.rows,'id')&&expected.every(x=>art.rows.some(y=>y.id===x.id&&y.name===x.name)),'art coverage');
 check(art.rows.every(x=>x.master===null&&x.webp===null&&x.releaseApproved===false)&&art.policy.equipmentCanvas.join('x')==='192x192'&&art.policy.equipmentAlphaInsetPx===26&&!art.policy.referenceKitApproved&&art.policy.firstCalibrationBatchRequired,'art gates');
 check(art.rows.filter(x=>x.kind==='combat_equipment').length===149&&art.rows.filter(x=>x.kind==='gathering_tool').length===4&&art.rows.filter(x=>x.kind==='resource').length===28&&art.rows.filter(x=>x.kind==='profession_output').length===15,'art categories');
 const rs=[...e.equipmentRecipes,...v.items.map(x=>x.recipe)];check(cost.rows.length===120&&unique(cost.rows,'id')&&cost.rows.every(x=>x.proposed&&x.referenceT5Cost&&x.referenceT5Id),'cost coverage');
 for(const x of cost.rows){const q=rs.find(y=>y.outputId===x.id),t=x.referenceT5Cost,p=x.minimumReferenceMultiplier;check(q&&x.recipeId===q.id&&x.previous.gold===q.gold&&x.previous.seconds===q.seconds&&x.proposed.gold===Math.max(q.gold,Math.ceil(t.gold*p.gold/100)*100)&&x.proposed.seconds===Math.max(q.seconds,Math.ceil(t.seconds*p.time/10)*10)&&x.registered===false&&x.materialQuantitiesUnchanged&&x.xpUnchanged,'cost '+x.id);}
 check(cost.summary.matched===120&&cost.summary.goldIncreased===cost.rows.filter(x=>x.proposed.gold>x.previous.gold).length&&cost.summary.timeIncreased===cost.rows.filter(x=>x.proposed.seconds>x.previous.seconds).length,'cost summary');
 check(region.policy.futureCombatRange.join(',')==='60,75'&&region.policy.futureBossLevel===75&&region.policy.professionLevelRange===null&&region.policy.professionAccessIndependentOfCombat&&region.policy.legacyRuntimeUnchanged,'region policy');
 check(region.stages.length===4&&region.stages.every((x,i,a)=>x.levels[0]===(i?a[i-1].levels[1]+1:61)&&x.levels[1]>=x.levels[0])&&region.stages.at(-1).levels[1]===75,'region bands');
 check(region.encounters.length===6&&unique(region.encounters,'id')&&region.encounters.filter(x=>x.kind==='regional_boss').length===1&&region.encounters.find(x=>x.kind==='regional_boss').level===75&&region.encounters.every(x=>x.level>60&&x.level<=75&&x.stats===null&&x.xp===null&&x.gold===null&&x.dropProbability===null&&!x.registered&&(!x.rareDropCandidate||b.materials.some(y=>y.id===x.rareDropCandidate)))&&Object.values(region.sourceFence).every(x=>x===false),'encounters');
 return errors;
}
const load=p=>JSON.parse(readFileSync(new URL('../docs/equipment-2-0/'+p,import.meta.url),'utf8'));
assert.deepEqual(audit(...["t6-ashlands-art-manifest-review-v1.json","t6-ashlands-cost-calibration-review-v1.json","t6-ashlands-region-progression-review-v1.json","t6-catalogue-foundation-review-v1.json","t6-ashlands-economy-review-v1.json","t6-ashlands-specialized-variants-review-v1.json","t6-ashlands-gathering-review-v1.json","t6-ashlands-profession-expansion-review-v1.json"].map(load)),[]);
console.log('PASS Ashlands art, crafting cost and progression review');
