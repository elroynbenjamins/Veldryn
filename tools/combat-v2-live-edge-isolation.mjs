/**
 * Release boundary for the current production gameplay and co-op Edge bundles.
 * Never ship the draft Classes/Skills/Enemies V2 runtime through a shared import.
 *
 * The private backend TypeScript tests still import the REAL engine and modules.
 * This plugin replaces only engine.ts's experimental imports while building the
 * legacy Edge entrypoints. No client or caller can enable V2 via request JSON.
 */
const ENGINE_SUFFIX='/backend/src/server/combat/engine.ts';
const experimentalSource=input=>{const clean=input.replaceAll(String.fromCharCode(92),'/');return clean.includes('src/server/combat/v2/')||clean.endsWith('src/server/combat/enemy-v2-status-rules.ts');};
const ALLOWED=new Set([
 './v2/resource-runtime',
 './v2/capstone-runtime',
 './v2/reactive-passive-runtime',
 './v2/enemy-engine-authority',
 './v2/equipment-trait-engine-authority',
 './v2/equipment-trait-engine-runtime',
 './v2/party-sync-authority',
 './v2/tactical-ai',
 './v2/equipment-private-hit-qa-v22',
 './v2/dungeon-reward-engine-v2',
 './v2/effect-gem-private-damage-authority',
 './v2/choice-progression-engine-authority',
 './enemy-v2-status-rules',
]);
// Keep neutral virtual module labels distinct from the private implementation
// paths. The actual engine imports still use the original allowlisted names.
// Raw-source leakage guards must continue to detect any real private import.
const SHIM_LABELS=new Map([
 ['./v2/choice-progression-engine-authority','legacy-blocked-choice-review'],
 ['./v2/equipment-private-hit-qa-v22','legacy-blocked-hit-review'],
 ['./v2/dungeon-reward-engine-v2','legacy-blocked-reward-review'],
]);
const SHIM_IMPORTS=new Map([...SHIM_LABELS].map(([source,label])=>[label,source]));
const DISABLED='throw Error("combat_v2_not_available_in_live_edge_bundle");';
// Only these two reviewed online adapters may reference the private compiler.
// Real implementations stay available to Node tests, not the live bundle.
const ONLINE_COMPILER_SHIMS=new Map([
 ['../src/server/combat/v2/build-contract','legacy-blocked-skill-validation'],
 ['../src/server/combat/v2/skill-catalog','legacy-blocked-skill-catalog'],
 ['../src/server/combat/v2/skill-effects','legacy-blocked-skill-compiler'],
 ['../src/server/combat/v2/skill-build-compiler','legacy-blocked-skill-compiler'],
]);
const ONLINE_COMPILER_NEUTRAL=new Map([
 ['legacy-blocked-skill-validation',`export function validateBuildV2(){ ${DISABLED} } export function completeUnlockedSkillSlotsV2(){ ${DISABLED} }`],
 ['legacy-blocked-skill-catalog',`export const CLASS_NAMES_V2=Object.freeze({}); export function serverBuildCatalogV2(){ ${DISABLED} }`],
 ['legacy-blocked-skill-compiler',`export function compileServerSkillBuildV2(){ ${DISABLED} } export function compactStaticTalentV2(){ ${DISABLED} }`],
]);
const neutral={
 './v2/resource-runtime':`
const blocked=()=>{ ${DISABLED} };
export function initCombatResourceV2(def){if(def.combatV2)blocked();return undefined;}
export function awardCombatResourceV2(state){if(state.combatV2)blocked();return undefined;}
export function spendCombatResourceV2(state,ability){if(state.combatV2)blocked();return {ability};}
export function consumeQueuedCombatBonusV2(state,ability){if(state.combatV2)blocked();return ability;}
`,
 './v2/capstone-runtime':`
export function triggerCapstoneV2(){ ${DISABLED} }
`,
 './v2/reactive-passive-runtime':`
const blocked=()=>{ ${DISABLED} };
export function triggerReactivePassiveV2(){blocked();}
export function defensiveReactiveTriggerV2(){blocked();}
export function outgoingReactiveMultiplierV2(){blocked();}
export function incomingReactiveMultiplierV2(){blocked();}
export function reactiveDamageFlatReductionV2(){blocked();}
export function reactiveHasteV2(){blocked();}
export function reactiveHealingMultiplierV2(){blocked();}
export function reactiveShieldMultiplierV2(){blocked();}
`,
 './v2/enemy-engine-authority':`
export function authorizeEnemyV2EngineExecution(input,authority){
 if(authority!==undefined||input?.players?.some(player=>player.combatV2))
   ${DISABLED}
 return false;
}
`,
 './v2/equipment-trait-engine-authority':`
function legacyEquipmentAuthorityDenied(input,authority){
 if(authority!==undefined||input?.players?.some(player=>player.combatV2)) ${DISABLED}
 return new Map();
}
export {legacyEquipmentAuthorityDenied as authorizeEquipmentV2TraitEngine};
`,
 './v2/party-sync-authority':`
export function authorizePartySyncV2(input,authority){
 if(authority!==undefined||input?.players?.some(player=>player.combatV2)) ${DISABLED}
 return new Map();
}
`,
 './v2/equipment-trait-engine-runtime':`
class LegacyEquipmentRuntimeDenied {
 constructor(){ ${DISABLED} }
}
export {LegacyEquipmentRuntimeDenied as EquipmentTraitRuntimeV2};
`,
 './v2/equipment-private-hit-qa-v22':`
export function authorizeEq2PrivateHitQaV22(input,authority){
 if(authority!==undefined||input?.players?.some(player=>player.combatV2)) ${DISABLED}
 return undefined;
}
`,
 './v2/dungeon-reward-engine-v2':`
export function authorizeDungeonRewardEngineV2(input,authority){
 if(authority!==undefined||input?.players?.some(player=>player.combatV2)) ${DISABLED}
 return undefined;
}
`,
 './v2/effect-gem-private-damage-authority':`
export function authorizePrivateDamageGemReviewV2(input,authority){
 if(authority!==undefined||input?.players?.some(player=>player.combatV2)) ${DISABLED}
 return undefined;
}
`,
 './v2/choice-progression-engine-authority':`
export function authorizeChoiceEngineV2(input,authority){
 if(authority!==undefined||input?.players?.some(player=>player.combatV2)) ${DISABLED}
 return new Map();
}
export function choiceDamageMultiplierV2(){ ${DISABLED} }
`,
 './v2/tactical-ai':`
export const CRITICAL_SUPPORT_HP_V2=.30;
export function supportV2(actor){if(actor?.combatV2) ${DISABLED} return false;}
export function tankV2(actor){if(actor?.combatV2) ${DISABLED} return false;}
export function damageV2(actor){if(actor?.combatV2) ${DISABLED} return false;}
export function emergencySupportRankV2(){ ${DISABLED} }
export function supportTargetsV2(){ ${DISABLED} }
export function incomingBossPressureV2(){ ${DISABLED} }
export function predictiveShieldTargetsV2(){ ${DISABLED} }
export function ordinaryHealSufficientV2(){ ${DISABLED} }
export function tankProtectionDecisionV2(){ ${DISABLED} }
export function damageTacticsV2(){ ${DISABLED} }
export function pureSingleHealV2(){ ${DISABLED} }
export function coordinatedHealV2(){ ${DISABLED} }
export function redundantPureShieldV2(){ ${DISABLED} }
export function sequenceDamageActionV2(){ ${DISABLED} }
`,
 './enemy-v2-status-rules':`
export function applyEnemyV2Periodic(){ ${DISABLED} }
export function applyEnemyV2Modifier(){ ${DISABLED} }
export function enemyV2AllowedShieldAmount(){ ${DISABLED} }
`,
};

/** Used solely in production Edge esbuild, NEVER in the private V2 test engine. */
export function liveEdgeCombatV2IsolationPlugin({compactSkillCompiler=false,coopSkillCompiler=false}={}){
 return {
  name:'live-edge-combat-v2-isolation',
  setup(build){
   build.onResolve({filter:/.*/},args=>{
    const importer=args.importer.replaceAll(String.fromCharCode(92),'/');
    const onlineTree=importer.endsWith('/backend/online/gameplay-tree-authority-v2.ts');
    const onlineRegional=importer.endsWith('/backend/online/regional-combat.ts');
    const onlineCoop=importer.endsWith('/backend/online/coop-loadout.ts');
    const compilerShim=ONLINE_COMPILER_SHIMS.get(args.path);
    // Explicit review-only gameplay build: allow just the pure compiler, its
    // catalogue and validation. Regional full-engine/co-op imports stay blocked.
    // Co-op reaches the saved selection through gameplay-tree-authority-v2's
    // readEncounterTreeV2, which calls completeUnlockedSkillSlotsV2 and
    // serverBuildCatalogV2 before the compiler ever runs. Allowing only the
    // compiler left those two shimmed, so co-op entry threw the disabled
    // message from the tree read, outside coop-loadout's catch, and answered
    // 503. The co-op bundle needs the same three pure modules gameplay does.
    if((compactSkillCompiler||coopSkillCompiler)&&onlineTree&&['../src/server/combat/v2/build-contract','../src/server/combat/v2/skill-catalog','../src/server/combat/v2/skill-build-compiler'].includes(args.path))return;
    // Co-op needs the same pure compiler to derive a saved build, and nothing
    // else: its entrypoint imports only skill-build-compiler, whose own inputs
    // are the reviewed COMPACT_COMPILER_INPUTS set. The encounter engine stays
    // shimmed for every importer, co-op included.
    if(coopSkillCompiler&&onlineCoop&&args.path==='../src/server/combat/v2/skill-build-compiler')return;
    if(compilerShim&&(onlineTree||(onlineRegional||onlineCoop)&&compilerShim==='legacy-blocked-skill-compiler'))
      return {path:compilerShim,namespace:'live-edge-v2-disabled'};
    if(!importer.endsWith(ENGINE_SUFFIX))return;
    if(!args.path.startsWith('./v2/')&&args.path!=='./enemy-v2-status-rules')return;
    if(!ALLOWED.has(args.path))throw Error('unexpected_combat_v2_legacy_shim:'+args.path);
    return {path:SHIM_LABELS.get(args.path)??args.path,namespace:'live-edge-v2-disabled'};
   });
   build.onLoad({filter:/.*/,namespace:'live-edge-v2-disabled'},args=>{
    const compiler=ONLINE_COMPILER_NEUTRAL.get(args.path);
    if(compiler!==undefined)return {contents:compiler,loader:'js'};
    const source=SHIM_IMPORTS.get(args.path)??args.path;
    if(!ALLOWED.has(source)||!Object.hasOwn(neutral,source)||
       (SHIM_LABELS.has(source)&&SHIM_LABELS.get(source)!==args.path))
     throw Error('unexpected_combat_v2_legacy_shim_load:'+args.path);
    return {contents:neutral[source],loader:'js'};
   });
  },
 };
}

/** Fail the build if any newly reachable private V2 source sneaks into Edge. */
const COMPACT_COMPILER_INPUTS=new Set(['build-contract.ts','skill-catalog.ts','skill-build-compiler.ts','choice-elemental-variants.ts','extra-active-skills.ts','passive-ability-rules.ts','specialization-styles.ts','class-resource-policy-v2.ts','reactive-passive-catalog.ts']);
function approvedCompactCompilerInput(input){
 const clean=input.replaceAll(String.fromCharCode(92),'/');
 const prefix='src/server/combat/v2/';
 const offset=clean.lastIndexOf(prefix);
 return offset>=0&&COMPACT_COMPILER_INPUTS.has(clean.slice(offset+prefix.length));
}
export function assertLegacyEdgeIsolation(result,outputName,{compactSkillCompiler=false}={}){
 if(!result?.metafile||!Array.isArray(result.outputFiles)||!result.outputFiles.length)
  throw Error('combat_v2_edge_isolation_missing_metafile:'+outputName);
 if(compactSkillCompiler&&outputName!=='gameplay'&&outputName!=='coop')throw Error('compact_skill_candidate_gameplay_or_coop_only');
 const inputs=Object.keys(result.metafile.inputs);
 const imported=inputs.filter(input=>experimentalSource(input)&&!(compactSkillCompiler&&approvedCompactCompilerInput(input))||compactSkillCompiler&&input.replaceAll(String.fromCharCode(92),'/').endsWith('/combat/engine-v2-review.ts'));
 if(imported.length)
  throw Error('combat_v2_edge_private_runtime_in_bundle:'+outputName+':'+imported.join(','));
 const js=result.outputFiles.filter(item=>item.path.endsWith('.js')||item.path.endsWith('.ts'))
  .map(item=>item.text).join(String.fromCharCode(10));
 for(const forbidden of [
  'combat_v2_enemy_authority_','combat_v2_solo_',
  'enemy-v2-prototype-1','issueEnemyV2EngineAuthority',
  'prepareSoloEnemyKitsV2','SoloEncounterPersistenceServiceV2',
  'issueEquipmentV2TraitAuthority','compileExactEquipmentTraitSourceV2','eq2-traits-hidden-engine-pass1',
  // These names are private implementation markers; disabled shims use
  // distinct local identifiers and virtual labels, not private names.
  'authorizeEquipmentV2TraitEngine','EquipmentTraitRuntimeV2',
  'equipment-private-hit-qa-v22','dungeon-reward-engine-v2','choice-progression-engine-authority',
  'issueDungeonRewardEngineAuthorityV2','dungeon-reward-reactive-hidden-v1',
  'issueEq2PrivateHitQaV22','eq2-v22-private-current-hit-qa',
  'issuePrivateDamageGemAuthorityV2','private-damage-gem-review-v2-20261126',
  'private_damage_gem_review_token_mismatch',
  'prepareChoiceEncounterV2','choice-progression-review-v1','choice-progression-review-v2-spiderweb','choice-progression-review-v3-class-webs','choice-progression-review-v4-tier-calibration','choice-progression-review-v5-elemental-polish','choice-progression-review-v6-equipment-elements','compileElementalGearV2','choice-elemental-equipment-v1','applyChoiceElementalVariantV2','choice_elemental_variant_identity',
  'issuePartySyncAuthorityV2','party_sync_authority_',
  'issuePersistedPartyEquipmentV2TraitAuthority','party-v2-run-binding-review-1',
  'issuePersistedPartyEnemyV2EngineAuthority','preparePartyEnemyKitsV2',
  'projectPartySynchronizationLobbyV2','previewPartySynchronizationCandidateV2',
 ]){
  if(compactSkillCompiler&&['applyChoiceElementalVariantV2','choice_elemental_variant_identity'].includes(forbidden))continue;
  if(js.includes(forbidden))
   throw Error('combat_v2_edge_private_token_in_bundle:'+outputName+':'+forbidden);
 }
 return {entry:outputName,inputs:Object.keys(result.metafile.inputs).length,
  outputBytes:result.outputFiles.reduce((sum,item)=>sum+item.contents.length,0)};
}

/**
 * Prove the bundle carries the authored compiler, not the disabled stub.
 *
 * Neither the module specifier nor a metafile input settles this: the shim is
 * served under the real module's own path, which is how an earlier co-op
 * candidate passed an input check while still shipping a stub. Searching the
 * output for the disabled message does not settle it either, because the
 * encounter-engine shims legitimately carry that same message.
 *
 * What does settle it is the definition itself. The stub is authored as
 * `compileServerSkillBuildV2(){ throw ... }` with no parameters, while the real
 * one takes (serverEnabled, input, ...). So require exactly one definition in
 * the bundle, and require it to declare parameters.
 */
export function assertRealCompilerDefinition(js,outputName){
 return assertSavedSkillPathUsable(js,outputName).compiler;
}

/**
 * The whole saved-skill path, not just the compiler.
 *
 * A co-op candidate once passed a compiler-only check and still answered 503,
 * because the saved selection is read through readEncounterTreeV2, which calls
 * completeUnlockedSkillSlotsV2 and serverBuildCatalogV2 first. Those were still
 * shimmed, and their throw happens outside coop-loadout's catch. So check every
 * function the path runs, and the catalogue it reads.
 */
export function assertSavedSkillPathUsable(js,outputName){
 const real=name=>{
  const found=[...js.matchAll(new RegExp('function ('+name+'[A-Za-z0-9_$]*)\\(([^)]*)\\)','g'))];
  if(found.length!==1)throw Error('saved_skill_definition_count:'+outputName+':'+name+':'+found.length+':'+found.map(m=>m[1]).join(','));
  if(!found[0][2].trim())throw Error('saved_skill_path_still_shimmed:'+outputName+':'+found[0][1]);
  return {name:found[0][1],parameters:found[0][2].split(',').length};
 };
 // The disabled catalogue is an empty frozen object, so a bundle carrying it
 // can name every class and still score nothing.
 if(/CLASS_NAMES_V2 = Object\.freeze\(\{\s*\}\)/.test(js))throw Error('saved_skill_catalogue_still_shimmed:'+outputName);
 return {entry:outputName,
  compiler:real('compileServerSkillBuildV2'),
  slots:real('completeUnlockedSkillSlotsV2'),
  catalogue:real('serverBuildCatalogV2')};
}
