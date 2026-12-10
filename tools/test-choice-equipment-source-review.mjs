import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditChoiceEquipmentSourcesV2} from './choice-equipment-source-review.mjs';
const source=JSON.parse(readFileSync(new URL('../docs/2-0/choice-equipment-source-review-v1.json',import.meta.url),'utf8'));
const report=auditChoiceEquipmentSourcesV2(source);
assert.deepEqual(report.byTier.map(t=>[t.review,t.original,t.fullOriginalClassLoadouts]),[[70,19,0],[100,22,0],[75,22,0],[109,31,0],[125,0,0]]);
assert.equal(report.coverage.length,45);
// Do not pretend the old pinned Forge catalogue still supplies full loadouts.
 // Keep the gaps visible until the newer set catalogue has authoritative coverage.
 assert.deepEqual([1,2,3,4,5].map(t=>report.coverage.filter(c=>c.tier===t).reduce((n,c)=>n+c.missingOriginal.length,0)),[54,45,45,18,85]);
 assert.deepEqual([1,2,3,4,5].map(t=>report.coverage.filter(c=>c.tier===t).reduce((n,c)=>n+c.missingRoleTaggedReview.length,0)),[54,25,43,10,0]);
 assert.equal(report.oldCombatCraftGates,188);
assert.equal(report.bossOnly,79);assert.equal(report.missingBlueprint,6);assert.equal(report.t5MissingAlternate,10);
for(const c of report.coverage){
 assert.ok(c.requiredSlots===9||c.requiredSlots===10);
 if(c.tier===5)assert.equal(c.sourceBackedSlots,0);
}
for(const alter of [
 s=>s.releaseActivation=true,
 s=>s.entries[0].id='EQ2_EXP_RETIRED_REGRESSION',
 s=>s.forge[0].id='EQ2_SOLO_RETIRED_REGRESSION',
 s=>s.entries[0].mayEquip=true,
 s=>s.entries[0].combatEnabled=true,
 s=>s.entries[1].id=s.entries[0].id,
 s=>s.retired[0]=s.entries[0].id,
 s=>s.forge[0].slot='ring',
 s=>s.recipes[0].pieceId='UNKNOWN',
 s=>s.sets[0].members.push(s.sets[0].members[0]),
 s=>s.sets[0].combatEnabled=true,
]){const bad=structuredClone(source);alter(bad);assert.throws(()=>auditChoiceEquipmentSourcesV2(bad));}
console.log('PASS: 479 current hidden review identities, 95 sets, 195 thresholds, 94 retained Forge templates, 188 draft recipe routes, 45 class/tier coverage rows; retired standalone armor excluded and coverage gaps reported.');
console.log('CHOICE_EQUIPMENT_SOURCE_REVIEW '+JSON.stringify({byTier:report.byTier,oldCombatCraftGates:report.oldCombatCraftGates,bossOnly:report.bossOnly,missingBlueprint:report.missingBlueprint,t5MissingAlternate:report.t5MissingAlternate,releaseActivation:false}));
