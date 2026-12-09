import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditChoiceEquipmentSourcesV2} from './choice-equipment-source-review.mjs';
const source=JSON.parse(readFileSync(new URL('../docs/2-0/choice-equipment-source-review-v1.json',import.meta.url),'utf8'));
const report=auditChoiceEquipmentSourcesV2(source);
assert.deepEqual(report.byTier.map(t=>[t.review,t.original,t.fullOriginalClassLoadouts]),[[70,19,0],[100,22,0],[75,22,0],[109,31,0],[125,0,0]]);
assert.equal(report.coverage.length,45);
// The pinned Forge subset no longer supplies complete loadouts after armor retirement.
assert.equal(report.coverage.filter(c=>c.tier<=4&&c.missingOriginal.length===0).length,0);
assert.equal(report.coverage.filter(c=>c.missingRoleTaggedReview.length>0).length,33);
assert.equal(report.oldCombatCraftGates,188);
// Independently require every class/tier slot in the retained launch catalogue.
const text=readFileSync(new URL('../apps/mobile/src/content/equipment-v2-launch-preview.generated.ts',import.meta.url),'utf8');
const block=text.match(/LAUNCH_PIECES_V2:[^=]+=\s*(\[[\s\S]*?\n\]);/);
assert.ok(block);
const launch=JSON.parse(block[1].replace(/,\s*\]$/,']'));
assert.equal(launch.length,423);
assert.equal(new Set(launch.map(r=>r[0])).size,423);
assert.ok(launch.every(r=>!/^EQ2_(EXP_|SOLO_|ALT_(?!WEAPON))/.test(r[0])));
for(const c of report.coverage){
 for(const {slot} of c.candidates){
  assert.ok(launch.some(r=>r[2]===c.tier&&r[3]===slot&&(r[4]===c.role||r[4]==='all')&&(!r[5]||r[5]===c.classId)&&r[10]),'Missing craft candidate '+c.classId+' T'+c.tier+' '+slot);
 }
}

assert.equal(report.bossOnly,79);assert.equal(report.missingBlueprint,6);assert.equal(report.t5MissingAlternate,10);
for(const c of report.coverage){
 assert.ok(c.requiredSlots===9||c.requiredSlots===10);
 if(c.tier===5)assert.equal(c.sourceBackedSlots,0);
}
for(const alter of [
 s=>s.releaseActivation=true,
 s=>s.entries[0].mayEquip=true,
 s=>s.entries[0].combatEnabled=true,
 s=>s.entries[1].id=s.entries[0].id,
 s=>s.retired[0]=s.entries[0].id,
 s=>s.forge[0].slot='ring',
 s=>s.recipes[0].pieceId='UNKNOWN',
 s=>s.sets[0].members.push(s.sets[0].members[0]),
 s=>s.sets[0].combatEnabled=true,
]){const bad=structuredClone(source);alter(bad);assert.throws(()=>auditChoiceEquipmentSourcesV2(bad));}
console.log('PASS: 479 hidden review identities, 95 sets, 195 thresholds, 94 pinned Forge templates, 188 draft recipe routes, 45 complete retained launch craft coverage rows; pinned Forge gaps explicitly reported.');
console.log('CHOICE_EQUIPMENT_SOURCE_REVIEW '+JSON.stringify({byTier:report.byTier,oldCombatCraftGates:report.oldCombatCraftGates,bossOnly:report.bossOnly,missingBlueprint:report.missingBlueprint,t5MissingAlternate:report.t5MissingAlternate,releaseActivation:false}));
