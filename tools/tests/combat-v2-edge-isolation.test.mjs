import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, dirname} from 'node:path';
import {createRequire} from 'node:module';
import {liveEdgeCombatV2IsolationPlugin,assertLegacyEdgeIsolation} from '../combat-v2-live-edge-isolation.mjs';

// Test the real build plugin without connecting it to a production endpoint.
let resolve,load;
liveEdgeCombatV2IsolationPlugin().setup({
 onResolve(_options,callback){resolve=callback;},
 onLoad(_options,callback){load=callback;},
});
const engine='/repo/backend/src/server/combat/engine.ts';
const unrelated='/repo/backend/online/coop.ts';
assert.equal(resolve({path:'./v2/resource-runtime',importer:unrelated}),undefined,
 'Unrelated modules must not be silently rewritten');
assert.equal(resolve({path:'./calculation',importer:engine}),undefined);
assert.equal(resolve({path:'../src/server/combat/skill-selection-contract',importer:'/repo/backend/online/gameplay-tree-authority-v2.ts'}),undefined,'pure structural parser may be shared; compiler stays blocked');
for(const [path,exportName] of [
 ['build-contract','validateBuildV2'],
 ['build-contract','completeUnlockedSkillSlotsV2'],
 ['skill-catalog','serverBuildCatalogV2'],
 ['skill-effects','compileServerSkillBuildV2'],
 ['skill-build-compiler','compileServerSkillBuildV2'],
 ['skill-build-compiler','compactStaticTalentV2'],
]){
 const imported='../src/server/combat/v2/'+path;
 const tree='/repo/backend/online/gameplay-tree-authority-v2.ts';
 const resolved=resolve({path:imported,importer:tree});
 assert.equal(resolved?.namespace,'live-edge-v2-disabled');
 const shim=load({path:resolved.path,namespace:resolved.namespace});
 const m=await import('data:text/javascript;base64,'+Buffer.from(shim.contents,'utf8').toString('base64'));
 assert.throws(()=>m[exportName]({}),/not_available_in_live/);
 assert.equal(resolve({path:imported,importer:unrelated}),undefined,'no general bypass for private modules');
 if(path==='skill-effects')for(const importer of ['/repo/backend/online/regional-combat.ts','/repo/backend/online/coop-loadout.ts'])
  assert.equal(resolve({path:imported,importer})?.namespace,'live-edge-v2-disabled');
}

// Formation target authority may only enter production as the same
// inert module at its two reviewed import sites.
const targetShim=resolve({path:'./v2/party-event-target-authority-v1',importer:engine});
assert.equal(targetShim?.path,'legacy-blocked-party-formation-target');
assert.deepEqual(resolve({path:'../combat/v2/party-event-target-authority-v1',importer:'/repo/backend/src/server/party/weekly-party-formation-v1.ts'}),targetShim);
assert.equal(resolve({path:'../combat/v2/party-event-target-authority-v1',importer:unrelated}),undefined);
const targetSource=load({path:targetShim.path,namespace:targetShim.namespace});
const targetModule=await import('data:text/javascript;base64,'+Buffer.from(targetSource.contents,'utf8').toString('base64'));
assert.equal(targetModule.isPartyEventTargetOrderV1('healers_first'),true);
assert.equal(targetModule.isPartyEventTargetOrderV1('anything_else'),false);
assert.equal(targetModule.authorizePartyEventTargetOrderV1({},undefined),undefined);
assert.equal(targetModule.readPartyEventMitigationV1(undefined),undefined);
assert.equal(targetModule.partyEventOrderedEnemyV1({},[],undefined),undefined);
assert.equal(targetModule.capturePartyEventHealthFrameV1(undefined),undefined);
for(const token of [{},null,false,0]){
 assert.throws(()=>targetModule.authorizePartyEventTargetOrderV1({},token),/not_available_in_live/);
 assert.throws(()=>targetModule.readPartyEventMitigationV1(token),/not_available_in_live/);
 assert.throws(()=>targetModule.partyEventOrderedEnemyV1({},[],token),/not_available_in_live/);
 assert.throws(()=>targetModule.capturePartyEventHealthFrameV1(token),/not_available_in_live/);
}
assert.throws(()=>targetModule.issuePartyEventTargetAuthorityV1({},'healers_first',{}),/not_available_in_live/);
assert.throws(()=>targetModule.readPartyEventHealthFramesV1({}),/not_available_in_live/);
assert.throws(()=>resolve({path:'./v2/unexpected-new-runtime',importer:engine}),
 /unexpected_combat_v2_legacy_shim/,'A new experimental hook must fail closed');
for(const path of [
 './v2/resource-runtime','./v2/capstone-runtime','./v2/reactive-passive-runtime',
 './v2/enemy-engine-authority','./v2/equipment-trait-engine-authority',
 './v2/equipment-trait-engine-runtime','./v2/party-sync-authority','./v2/tactical-ai',
 './v2/dungeon-reward-engine-v2','./v2/equipment-private-hit-qa-v22','./v2/effect-gem-private-damage-authority','./v2/choice-progression-engine-authority','./enemy-v2-status-rules',
]){
 const redirected=resolve({path,importer:engine});
 assert.equal(redirected?.namespace,'live-edge-v2-disabled');
 const expectedLabel=path==='./v2/equipment-private-hit-qa-v22'?'legacy-blocked-hit-review':
  path==='./v2/dungeon-reward-engine-v2'?'legacy-blocked-reward-review':
  path==='./v2/choice-progression-engine-authority'?'legacy-blocked-choice-review':path;
 assert.equal(redirected?.path,expectedLabel);
 const shim=load({path:redirected.path,namespace:redirected.namespace});
 assert.equal(shim.loader,'js');
 const m=await import('data:text/javascript;base64,'+
   Buffer.from(shim.contents,'utf8').toString('base64'));
 if(path==='./v2/resource-runtime'){
  assert.equal(m.initCombatResourceV2({team:'players'}),undefined);
  assert.equal(m.awardCombatResourceV2({}),undefined);
  assert.deepEqual(m.spendCombatResourceV2({}, {id:'legacy'}),{ability:{id:'legacy'}});
  assert.throws(()=>m.initCombatResourceV2({combatV2:{version:2}}),/not_available_in_live/);
  assert.throws(()=>m.awardCombatResourceV2({combatV2:{}}),/not_available_in_live/);
 }
 if(path==='./v2/enemy-engine-authority'){
  assert.equal(m.authorizeEnemyV2EngineExecution({players:[{}],enemies:[{}]}),false);
  assert.throws(()=>m.authorizeEnemyV2EngineExecution({players:[{}]},{}),/not_available_in_live/);
  assert.throws(()=>m.authorizeEnemyV2EngineExecution({
   players:[{combatV2:{version:2}}],
  }),/not_available_in_live/);
 }
 if(path==='./v2/equipment-trait-engine-authority'||path==='./v2/dungeon-reward-engine-v2'){
  const authorize=path.includes('equipment')?m.authorizeEquipmentV2TraitEngine:m.authorizeDungeonRewardEngineV2;
  const value=authorize({players:[{}],enemies:[{}]});
  if(path.includes('equipment'))assert.equal(value.size,0);else assert.equal(value,undefined);
  for(const token of [{},null,false,0])assert.throws(()=>authorize({players:[{}]},token),/not_available_in_live/);
  assert.throws(()=>authorize({players:[{combatV2:{version:2}}]}),/not_available_in_live/);
 }
 if(path==='./v2/equipment-private-hit-qa-v22'){
  assert.equal(m.authorizeEq2PrivateHitQaV22({players:[{}]}),undefined);
  for(const token of [{},null,false,0])assert.throws(()=>m.authorizeEq2PrivateHitQaV22({players:[{}]},token),/not_available_in_live/);
  assert.throws(()=>m.authorizeEq2PrivateHitQaV22({players:[{combatV2:{version:2}}]}),/not_available_in_live/);
 }
 if(path==='./v2/effect-gem-private-damage-authority'){
  assert.equal(m.authorizePrivateDamageGemReviewV2({players:[{}]},undefined,new Map()),undefined);
  for(const token of [{},null,false,0])assert.throws(()=>m.authorizePrivateDamageGemReviewV2({players:[{}]},token,new Map()),/not_available_in_live/);
  assert.throws(()=>m.authorizePrivateDamageGemReviewV2({players:[{combatV2:{version:2}}]},undefined,new Map()),/not_available_in_live/);
 }
 if(path==='./v2/choice-progression-engine-authority'){
  assert.equal(m.authorizeChoiceEngineV2({players:[{}]}).size,0);
  for(const token of [{},null,false,0])assert.throws(()=>m.authorizeChoiceEngineV2({players:[{}]},token),/not_available_in_live/);
  assert.throws(()=>m.authorizeChoiceEngineV2({players:[{combatV2:{version:2}}]}),/not_available_in_live/);
  assert.throws(()=>m.choiceDamageMultiplierV2(),/not_available_in_live/);
 }
 if(path==='./v2/party-sync-authority'){
  assert.equal(m.authorizePartySyncV2({players:[{}]}).size,0);
  for(const token of [{},null,false,0])assert.throws(()=>m.authorizePartySyncV2({players:[{}]},token),/not_available_in_live/);
  assert.throws(()=>m.authorizePartySyncV2({players:[{combatV2:{version:2}}]}),/not_available_in_live/);
 }
 if(path==='./v2/equipment-trait-engine-runtime')
  assert.throws(()=>new m.EquipmentTraitRuntimeV2(new Map()),/not_available_in_live/);
 if(path==='./v2/reactive-passive-runtime')
  assert.throws(()=>m.triggerReactivePassiveV2(),/not_available_in_live/);
 if(path==='./v2/capstone-runtime')
  assert.throws(()=>m.triggerCapstoneV2(),/not_available_in_live/);
 if(path==='./v2/tactical-ai'){
  for(const name of ['supportV2','tankV2','damageV2']){
   assert.equal(m[name]({}),false);
   assert.throws(()=>m[name]({combatV2:{}}),/not_available_in_live/);
  }
  assert.equal(m.CRITICAL_SUPPORT_HP_V2,.30);
  for(const name of ["emergencySupportRankV2","supportTargetsV2","incomingBossPressureV2","predictiveShieldTargetsV2","ordinaryHealSufficientV2","tankProtectionDecisionV2","damageTacticsV2","pureSingleHealV2","coordinatedHealV2","redundantPureShieldV2","sequenceDamageActionV2"])
   assert.throws(()=>m[name](),/not_available_in_live/);
 }
 if(path==='./enemy-v2-status-rules')
  assert.throws(()=>m.applyEnemyV2Periodic(),/not_available_in_live/);
}
assert.throws(()=>load({path:'./v2/equipment-private-hit-qa-v22',namespace:'live-edge-v2-disabled'}),/unexpected_combat_v2_legacy_shim_load/);
assert.throws(()=>load({path:'./v2/dungeon-reward-engine-v2',namespace:'live-edge-v2-disabled'}),/unexpected_combat_v2_legacy_shim_load/);
assert.throws(()=>load({path:'./v2/choice-progression-engine-authority',namespace:'live-edge-v2-disabled'}),/unexpected_combat_v2_legacy_shim_load/);
assert.throws(()=>load({path:'__proto__',namespace:'live-edge-v2-disabled'}),/unexpected_combat_v2_legacy_shim_load/);
const fake=(input,body='// only released engine')=>({
 metafile:{inputs:{[input]:{bytes:100}},outputs:{}},
 outputFiles:[{path:'/tmp/edge.ts',text:body,contents:Buffer.from(body)}],
});
assert.deepEqual(assertLegacyEdgeIsolation(fake('backend/src/server/combat/engine.ts'),'coop').entry,'coop');
for(const secret of [
 'backend/src/server/combat/v2/resource-runtime.ts',
 'backend/src/server/combat/v2/party-event-target-authority-v1.ts',
 'backend/src/server/combat/v2/equipment-trait-engine-authority.ts',
 'backend/src/server/combat/v2/equipment-trait-engine-runtime.ts',
 'backend/src/server/combat/v2/solo-encounter-persistence.ts',
 'backend/src/server/combat/v2/party-sync-authority.ts',
 'backend/src/server/combat/v2/tactical-ai.ts',
 'backend/src/server/combat/v2/dungeon-reward-engine-v2.ts',
 'backend/src/server/combat/v2/equipment-private-hit-qa-v22.ts',
 'backend/src/server/combat/v2/effect-gem-private-damage-authority.ts',
 'backend/src/server/combat/v2/choice-progression-engine-authority.ts',
 'backend/src/server/combat/enemy-v2-status-rules.ts',
]){
 assert.throws(()=>assertLegacyEdgeIsolation(fake(secret),'gameplay'),
  /private_runtime_in_bundle/);
}
for(const leak of ['party_event_formation_invalid_target_authority','party_event_formation_frame_limit','PartyEventTargetAuthorityV1','issueEnemyV2EngineAuthority','combat_v2_solo_test',
 'enemy-v2-prototype-1','SoloEncounterPersistenceServiceV2',
 'issueEquipmentV2TraitAuthority','compileExactEquipmentTraitSourceV2','issuePartySyncAuthorityV2','party_sync_authority_',
 'issuePersistedPartyEquipmentV2TraitAuthority','party-v2-run-binding-review-1',
 'issuePersistedPartyEnemyV2EngineAuthority','preparePartyEnemyKitsV2',
 'projectPartySynchronizationLobbyV2','previewPartySynchronizationCandidateV2',
 'eq2-traits-hidden-engine-pass1','issueDungeonRewardEngineAuthorityV2','dungeon-reward-reactive-hidden-v1',
 'authorizeEquipmentV2TraitEngine','EquipmentTraitRuntimeV2','equipment-private-hit-qa-v22','dungeon-reward-engine-v2','choice-progression-engine-authority',
 'issueEq2PrivateHitQaV22','eq2-v22-private-current-hit-qa',
 'issuePrivateDamageGemAuthorityV2','private-damage-gem-review-v2-20261126','private_damage_gem_review_token_mismatch','prepareChoiceEncounterV2','choice-progression-review-v1','choice-progression-review-v2-spiderweb','choice-progression-review-v3-class-webs','choice-progression-review-v4-tier-calibration','choice-progression-review-v5-elemental-polish','choice-progression-review-v6-equipment-elements','compileElementalGearV2','choice-elemental-equipment-v1','applyChoiceElementalVariantV2','choice_elemental_variant_identity']){
 assert.throws(()=>assertLegacyEdgeIsolation(fake('backend/online/edge.ts',leak),'gameplay'),
 /private_token_in_bundle/);
}
assert.throws(()=>assertLegacyEdgeIsolation({},'gameplay'),/missing_metafile/);
// The opt-in compiler candidate is not the full private encounter runtime.
let compactResolve;
liveEdgeCombatV2IsolationPlugin({compactSkillCompiler:true}).setup({
 onResolve(_options,callback){compactResolve=callback;},onLoad(){},
});
const onlineTree='/repo/backend/online/gameplay-tree-authority-v2.ts';
for(const p of ['build-contract','skill-catalog','skill-build-compiler'])
 assert.equal(compactResolve({path:'../src/server/combat/v2/'+p,importer:onlineTree}),undefined);
for(const importer of ['/repo/backend/online/regional-combat.ts','/repo/backend/online/coop-loadout.ts'])
 assert.equal(compactResolve({path:'../src/server/combat/v2/skill-effects',importer})?.namespace,'live-edge-v2-disabled');
const pure=fake('backend/src/server/combat/v2/skill-build-compiler.ts','applyChoiceElementalVariantV2');
assert.equal(assertLegacyEdgeIsolation(pure,'gameplay',{compactSkillCompiler:true}).entry,'gameplay');
assert.throws(()=>assertLegacyEdgeIsolation(pure,'coop',{compactSkillCompiler:true}),/gameplay_only/);
assert.throws(()=>assertLegacyEdgeIsolation(pure,'gameplay'),/private_runtime_in_bundle/);
for(const p of ['party-sync-authority.ts','resource-runtime.ts','reactive-passive-runtime.ts','dungeon-reward-engine-v2.ts'])
 assert.throws(()=>assertLegacyEdgeIsolation(fake('backend/src/server/combat/v2/'+p),'gameplay',{compactSkillCompiler:true}),/private_runtime_in_bundle/);
assert.throws(()=>assertLegacyEdgeIsolation(fake('backend/src/server/combat/v2/skill-build-compiler.ts','issuePartySyncAuthorityV2'),'gameplay',{compactSkillCompiler:true}),/private_token_in_bundle/);
// Exercise actual esbuild output, not merely the resolve/load callbacks.
// No real private files are needed, and no production entrypoint is invoked.
const require=createRequire(new URL('../../backend/package.json',import.meta.url));
const dir=await mkdtemp(join(tmpdir(),'veldryn-edge-shim-'));
try{
 const enginePath=join(dir,'backend/src/server/combat/engine.ts');
 await mkdir(dirname(enginePath),{recursive:true});
 await writeFile(enginePath,`
  import {authorizeEquipmentV2TraitEngine} from './v2/equipment-trait-engine-authority';
  import {EquipmentTraitRuntimeV2} from './v2/equipment-trait-engine-runtime';
  import {authorizeEq2PrivateHitQaV22} from './v2/equipment-private-hit-qa-v22';
  import {authorizeDungeonRewardEngineV2} from './v2/dungeon-reward-engine-v2';
  export function verifyLegacy(input,token){
   return [authorizeEquipmentV2TraitEngine(input,token).size,
    authorizeEq2PrivateHitQaV22(input,token),authorizeDungeonRewardEngineV2(input,token)];
  }
  export function forbiddenRuntime(){return new EquipmentTraitRuntimeV2(new Map());}
 `);
 const result=await require('esbuild').build({
  absWorkingDir:dir,entryPoints:[enginePath],outfile:join(dir,'fixture.js'),
  bundle:true,format:'esm',platform:'neutral',write:false,metafile:true,
  plugins:[liveEdgeCombatV2IsolationPlugin()],
 });
 assertLegacyEdgeIsolation(result,'fixture');
 const emitted=result.outputFiles[0].text;
 for(const forbidden of ['authorizeEquipmentV2TraitEngine','EquipmentTraitRuntimeV2',
  'equipment-private-hit-qa-v22','dungeon-reward-engine-v2','choice-progression-engine-authority'])
  assert.ok(!emitted.includes(forbidden),'private marker in generated shim: '+forbidden);
 const fixture=await import('data:text/javascript;base64,'+Buffer.from(emitted).toString('base64'));
 assert.deepEqual(fixture.verifyLegacy({players:[{}]}),[0,undefined,undefined]);
 for(const token of [{},null,false,0])
  assert.throws(()=>fixture.verifyLegacy({players:[{}]},token),/not_available_in_live/);
 assert.throws(()=>fixture.verifyLegacy({players:[{combatV2:{}}]}),/not_available_in_live/);
 assert.throws(()=>fixture.forbiddenRuntime(),/not_available_in_live/);
}finally{await rm(dir,{recursive:true,force:true});}
console.log('PASS: legacy Edge isolation, fail-closed forged V2 hooks, private source and payload leakage guards, real esbuild output');
