/** COOP_SKILL_TREE_AUTHORITY may only arm against a real skill compiler.
 *
 * coop-loadout turns the isolation shim's throw into
 * coop_saved_skills_unavailable (409), so arming the flag against a shimmed
 * bundle would refuse co-op entry to every player who has saved skills.
 * Assert the probe refuses the shim, accepts a real compiler, is the thing the
 * flag is wired through in the committed bundle, and that the committed bundle
 * now carries the authored compiler rather than the stub. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const SHIM_MESSAGE='combat_v2_not_available_in_live_edge_bundle';

// The probe, reproduced exactly as coop-loadout.ts defines it.
const available=compile=>{
 try{compile(true,undefined);}
 catch(error){return !(error instanceof Error&&error.message===SHIM_MESSAGE);}
 return true;
};
assert.equal(available(()=>{throw Error(SHIM_MESSAGE);}),false,'Probe must refuse the isolation shim');
assert.equal(available(()=>{throw new TypeError("Cannot read properties of undefined");}),true,'A real compiler rejecting bad input is still a real compiler');
assert.equal(available(()=>({abilities:[],stats:{}})),true,'A compiler that returns is available');

const source=readFileSync(path.join(root,'backend/online/coop-loadout.ts'),'utf8');
assert.ok(source.includes("error.message==='"+SHIM_MESSAGE+"'"),'coop-loadout must still recognise the shim message');

const bundle=readFileSync(path.join(root,'backend/supabase/functions/coop/index.ts'),'utf8');
assert.ok(bundle.includes('COOP_SKILL_TREE_AUTHORITY") === "true" && coopSavedSkillCompilerAvailableV2()'),
 'The committed co-op bundle must gate the skill flag on the compiler probe');
// The shim label is still an input, because regional-combat.ts keeps its own
// shimmed import, so its presence proves nothing either way. What proves the
// co-op path is the definition the bundle actually carries.
const {assertSavedSkillPathUsable}=await import('../combat-v2-live-edge-isolation.mjs');
const path2=assertSavedSkillPathUsable(bundle,'coop-committed');
// Every function readEncounterTreeV2 runs before the compiler must be real too:
// their throw lands outside coop-loadout's catch and answers 503.
for(const part of ['compiler','slots','catalogue'])assert.ok(path2[part].parameters>1,'The committed co-op '+part+' must take the real argument list');
// The encounter engine stays out: co-op imports skill-build-compiler directly,
// never skill-effects, which also pulls engine-v2-review.
assert.ok(!source.includes("combat/v2/skill-effects"),'coop-loadout must not import the engine wrapper');
assert.ok(!bundle.includes('simulateCombatWithServerAuthoritiesV2'),'The co-op bundle must not carry the draft encounter engine');

console.log('PASS: the co-op skill flag arms only against the real compiler, with no draft engine in the bundle.');
