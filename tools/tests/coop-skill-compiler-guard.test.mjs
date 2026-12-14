/** The co-op bundle ships the isolation shim in place of the skill compiler.
 *
 * COOP_SKILL_TREE_AUTHORITY must not be able to arm against it: coop-loadout
 * turns the shim's throw into coop_saved_skills_unavailable (409), so arming
 * the flag would refuse co-op entry to every player who has saved skills.
 * Assert the probe refuses the shim, accepts a real compiler, and is the
 * thing the flag is actually wired through in the committed bundle. */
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
// And the shipped bundle must still be the shimmed one, so the flag stays inert.
assert.ok(bundle.includes('live-edge-v2-disabled:legacy-blocked-skill-compiler'),
 'Co-op still ships the shimmed compiler; revisit this test when it gains a real one');

console.log('PASS: the co-op skill flag cannot arm against the isolation shim.');
