import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MAGIC_CHANNELS,reviewElementalDamage} from './combat-v2-choice-progression-review.mjs';
for(const channel of MAGIC_CHANNELS){
 const damage=reviewElementalDamage({channel,postMitigationDamage:100,outgoingBps:1000,resistanceBps:2000});
 assert.equal(damage.candidateDamage,88);assert.equal(damage.mayAffectCombat,false);
 assert.equal(reviewElementalDamage({channel,postMitigationDamage:100,resistanceBps:-1000}).candidateDamage,110);
 assert.equal(reviewElementalDamage({channel,postMitigationDamage:0,outgoingBps:1500}).candidateDamage,0);
}
for(const channel of ['physical','true'])assert.equal(reviewElementalDamage({channel,postMitigationDamage:100,outgoingBps:1000,resistanceBps:2000}).candidateDamage,100);
assert.equal(reviewElementalDamage({channel:'lightning',postMitigationDamage:100}).reason,'invalid_damage_inputs');
assert.equal(reviewElementalDamage({channel:'fire',postMitigationDamage:100,outgoingBps:1501}).reason,'invalid_damage_inputs');
assert.equal(reviewElementalDamage({channel:'ice',postMitigationDamage:100,resistanceBps:3001}).reason,'invalid_damage_inputs');
// One cap table. Saving and combat used to keep a copy each, and they drifted:
// accuracyBps and evasionBps were awarded by 147 nodes across all nine classes
// but were missing from the saving copy, so those nodes could never be saved --
// and the very first WAYFINDER node is one of them, which left a WAYFINDER
// unable to spend a single stat point. Combat would have applied them happily.
// There is now one table, and nothing second to edit.
{
 const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
 // Authored once, beside the tree itself; the server reads a generated mirror
 // that CI checks with generate-stat-tree-mirror --check.
 const literal=path=>read(path).match(/STAT_TREE_CAPS_V2[^=]*=\s*Object\.freeze\((\{.*?\})\);/s);
 const table=literal('../apps/mobile/src/core/stat-tree-concept-v2.ts'),mirrored=literal('../backend/src/server/combat/v2/stat-tree-constellation.generated.ts');
 assert.ok(table&&mirrored,'STAT_TREE_CAPS_V2 must stay a single frozen literal');
 assert.equal(mirrored[1],table[1],'The server mirror must carry the same cap table');
 const caps=JSON.parse(table[1]);
 assert.equal(Object.keys(caps).length,28);
 for(const [stat,value] of Object.entries(caps))assert.ok(Number.isSafeInteger(value)&&value>0,'Cap must be a positive integer: '+stat);
 assert.ok(Object.hasOwn(caps,'accuracyBps'),'Regression guard: accuracyBps must stay capped');
 // Speed is one stat: the retired second key must not come back with its own ceiling.
 assert.equal(caps.hasteBps,4000);assert.equal(Object.hasOwn(caps,'evasionBps')||Object.hasOwn(caps,'evasionFlat'),false,'Speed must keep a single ceiling');
 // Both authorities read that table and neither declares one of its own.
 const saving=read('../backend/src/server/combat/v2/stat-tree-constellation-authority.ts');
 const combat=read('../backend/online/gameplay-tree-authority-v2.ts');
 assert.ok(/import \{[^}]*STAT_TREE_CAPS_V2 as caps[^}]*\} from '\.\/stat-tree-constellation\.generated';/.test(saving),'Saving must cap against the shared table');
 assert.ok(/import \{[^}]*STAT_TREE_CAPS_V2[^}]*\} from '\.\.\/\.\.\/apps\/mobile\/src\/core\/stat-tree-concept-v2';/.test(combat)&&combat.includes('export const GAMEPLAY_TREE_CAPS_V2=STAT_TREE_CAPS_V2;'),'Combat must cap against the shared table');
 for(const [name,source] of [['saving',saving],['combat',combat]])assert.equal(/"(physicalDamageBps|critChanceBps|retaliationBps)"\s*:\s*\d+/.test(source),false,name+' must not carry a second cap literal');
 // Every stat a live node awards is capped: asserted against the real
 // generated tree in backend stat-tree-constellation-caps, node by node.
 // The retired lattice is gone from the backend source tree.
 assert.throws(()=>read('../backend/src/server/combat/v2/choice-progression-policy.json'),/ENOENT/);
 const authority=read('../backend/src/server/combat/v2/choice-progression-engine-authority.ts');
 for(const retired of ['classChoiceTreeV2','compileChoiceNodesV2','policy.nodes','policy.classTrees'])assert.equal(authority.includes(retired),false,'Retired lattice symbol is back: '+retired);
 assert.ok(authority.includes('export const CHOICE_POLICY_VERSION=CONSTELLATION_POLICY_VERSION_V2;'),'The engine must accept exactly the live Stat Tree policy');
}
console.log('Five authored magic-channel review checks, one shared saving/combat cap table and a single Stat Tree policy passed.');
