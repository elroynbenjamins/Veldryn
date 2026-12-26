/**
 * Release boundary for the current production gameplay and co-op Edge bundles.
 * Never ship the draft Classes/Skills/Enemies V2 runtime through a shared import.
 *
 * The private backend TypeScript tests still import the REAL engine and modules.
 * This plugin replaces only engine.ts's experimental imports while building the
 * legacy Edge entrypoints. No client or caller can enable V2 via request JSON.
 */
const ENGINE_SUFFIX='/backend/src/server/combat/engine.ts';
// The regional lane issues the saved build's keystone grant through the same
// authority the engine uses. It may reach that module and nothing else in v2;
// in the live bundle it gets the same inert stub, so the grant stays dark.
// The same for the co-op/expedition lane, which issues one grant per party
// member. Both files may reach that module and nothing else in v2.
const GRANT_ISSUER_SUFFIXES=['/backend/src/server/combat/regional-combat-runtime-v1.ts',
 '/backend/src/server/combat/expedition-combat-service.ts'];
const REGIONAL_ALLOWED=new Set(['./v2/effect-gem-private-damage-authority']);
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
 './v2/secondary-offense',
 './v2/simplified-speed-policy',
 './v2/visual-state-frames-review',
 './v2/solo-potion-review',
 './v2/stat-tree-talent-mitigation-review',
 './v2/stat-tree-gem-synergy-draft',
 './v2/party-event-target-authority-v1',
 './enemy-v2-status-rules',
]);
// Keep neutral virtual module labels distinct from the private implementation
// paths. The actual engine imports still use the original allowlisted names.
// Raw-source leakage guards must continue to detect any real private import.
const SHIM_LABELS=new Map([
 ['./v2/choice-progression-engine-authority','legacy-blocked-choice-review'],
 ['./v2/equipment-private-hit-qa-v22','legacy-blocked-hit-review'],
 ['./v2/dungeon-reward-engine-v2','legacy-blocked-reward-review'],
 ['./v2/party-event-target-authority-v1','legacy-blocked-party-formation-target'],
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
// The 2.0.6 ordinary-hunt talent adapter is imported by the gameplay
// entrypoint alone. Any build that has not been approved for the talent
// closure gets an inert factory instead, so a legacy-skills gameplay bundle
// and every other function stay exactly as dark as before.
const SOLO_TALENT_ADAPTER="./solo-hunt-talent-authority-v2";
const SOLO_TALENT_SHIM="legacy-blocked-solo-talent-adapter";
const SOLO_TALENT_NEUTRAL=`export function soloTalentAuthorityActiveV2(){return false;} export function frozenSoloHuntTalentScopeV2(){return undefined;} export function soloHuntTalentRuntimeFactoryV2(){return undefined;}`;
const ONLINE_COMPILER_NEUTRAL=new Map([
 ['legacy-blocked-skill-validation',`export function validateBuildV2(){ ${DISABLED} } export function completeUnlockedSkillSlotsV2(){ ${DISABLED} }`],
 ['legacy-blocked-skill-catalog',`export const CLASS_NAMES_V2=Object.freeze({}); export function serverBuildCatalogV2(){ ${DISABLED} }`],
 ['legacy-blocked-skill-compiler',`export function compileServerSkillBuildV2(){ ${DISABLED} } export function compactStaticTalentV2(){ ${DISABLED} }`],
]);
const neutral={
 // Party Event B is intentionally not an available combat authority in the
 // default Edge bundle. Pure descriptor/version checks may be shared by the
 // gated read surface; issuing, consuming or observing a B run is denied.
 './v2/party-event-target-authority-v1':`
export const PARTY_EVENT_FORMATION_VERSION='party-event-formation-v1';
export const PARTY_EVENT_TARGET_ORDERS=Object.freeze(['healers_first','buffers_first','damage_first','boss_first']);
export const PARTY_EVENT_DEFAULT_TARGET_ORDER='healers_first';
export const PARTY_EVENT_FORMATION_ENEMY_IDS=Object.freeze(['PARTY_EVENT_BOSS','PARTY_EVENT_GUARD_1','PARTY_EVENT_GUARD_2']);
export function isPartyEventTargetOrderV1(value){return typeof value==='string'&&PARTY_EVENT_TARGET_ORDERS.includes(value);}
function legacyPartyFormationIssueDenied(){ ${DISABLED} }
function legacyPartyFormationAuthorize(input,authority){if(authority!==undefined) ${DISABLED} return undefined;}
function legacyPartyFormationAuthorizeMitigation(authority){if(authority!==undefined) ${DISABLED} return undefined;}
function legacyPartyFormationSelect(actor,enemies,order){if(order!==undefined) ${DISABLED} return undefined;}
function legacyPartyFormationCapture(authority){if(authority!==undefined) ${DISABLED}}
function legacyPartyFormationReadDenied(){ ${DISABLED} }
export {legacyPartyFormationIssueDenied as issuePartyEventTargetAuthorityV1,
 legacyPartyFormationAuthorize as authorizePartyEventTargetOrderV1,
 legacyPartyFormationAuthorizeMitigation as readPartyEventMitigationV1,
 legacyPartyFormationSelect as partyEventOrderedEnemyV1,
 legacyPartyFormationCapture as capturePartyEventHealthFrameV1,
 legacyPartyFormationReadDenied as readPartyEventHealthFramesV1};
`,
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
export function assertNativeTalentGemScopeV2(){ ${DISABLED} }
export function isStatTreeEffectGemAuthorityV2(authority){
 if(authority!==undefined) ${DISABLED}
 return false;
}
export function statTreeEffectGemAuthorityEnabledV2(){return false;}
export function statTreeGrantActorIdsV2(){return [];}
export function combineStatTreeGrantsV2(){ ${DISABLED} }
export function issueFrozenStatTreeGrantV2(){ ${DISABLED} }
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
 // The engine reads this tag to decide whether an actor opts in to secondary
 // offense; the legacy role formula stays in ./calculations, so no untagged
 // actor can reach the conversion and the legacy lane needs no copy of it.
 './v2/secondary-offense':`
export const SECONDARY_OFFENSE_TAG_V2='combat-v2-secondary-offense-v1';
export function secondaryOffenseAttackPowerV2(){ ${DISABLED} }
`,
 // nominalSpeed() returns undefined for every untagged actor, and the
 // projection is only consulted once a nominal Speed exists.
 './v2/simplified-speed-policy':`
export const SIMPLIFIED_STAT_TAG_V2='combat-v2-core-simplified-stats-v2';
export function temporarySpeedProjectionQA(){ ${DISABLED} }
`,
 './v2/visual-state-frames-review':`
export function captureVisualStateFrameV2(){ ${DISABLED} }
`,
 './v2/solo-potion-review':`
export function soloPotionReviewPlanV2(input,config){
 if(config!==undefined) ${DISABLED}
 return undefined;
}
`,
 './v2/stat-tree-talent-mitigation-review':`
export function authorizeTalentMitigationReview(input,authority){
 if(authority!==undefined) ${DISABLED}
 return undefined;
}
export function authorizeTalentNativeGemPair(input,authority){
 if(authority!==undefined) ${DISABLED}
 return false;
}
export function verifyTalentNativeGemEquipment(){ ${DISABLED} }
`,
 // Every reconciliation runs only inside the mixed talent/gem scope, which
 // cannot be entered without the talent authority above.
 './v2/stat-tree-gem-synergy-draft':`
const blocked=()=>{ ${DISABLED} };
export function reconcileGemTalentDamageDraft(){blocked();}
export function reconcileGemTalentPositiveDraft(){blocked();}
export function reconcileGemTalentReductionDraft(){blocked();}
export function resolvedGemAdditiveDraft(){blocked();}
export function resolvedGemReductionDraft(){blocked();}
export function resolvedGemSupportDraft(){blocked();}
`,
};

/** Used solely in production Edge esbuild, NEVER in the private V2 test engine. */
export function liveEdgeCombatV2IsolationPlugin({compactSkillCompiler=false,soloTalentAuthority=false}={}){
 return {
  name:'live-edge-combat-v2-isolation',
  setup(build){
   build.onResolve({filter:/.*/},args=>{
    const importer=args.importer.replaceAll(String.fromCharCode(92),'/');
    const onlineTree=importer.endsWith('/backend/online/gameplay-tree-authority-v2.ts');
    const onlineRegional=importer.endsWith('/backend/online/regional-combat.ts');
    const onlineCoop=importer.endsWith('/backend/online/coop-loadout.ts');
    const compilerShim=ONLINE_COMPILER_SHIMS.get(args.path);
    // Only the gameplay entrypoint may reach the talent adapter, and only in a
    // build approved for it; otherwise it resolves to the inert factory.
    if(args.path===SOLO_TALENT_ADAPTER&&importer.endsWith("/backend/online/edge.ts"))
     return soloTalentAuthority?undefined:{path:SOLO_TALENT_SHIM,namespace:"live-edge-v2-disabled"};
    // Explicit review-only gameplay build: allow just the pure compiler, its
    // catalogue and validation. Regional full-engine/co-op imports stay blocked.
    if(compactSkillCompiler&&onlineTree&&['../src/server/combat/v2/build-contract','../src/server/combat/v2/skill-catalog','../src/server/combat/v2/skill-build-compiler'].includes(args.path))return;
    if(compilerShim&&(onlineTree||(onlineRegional||onlineCoop)&&compilerShim==='legacy-blocked-skill-compiler'))
      return {path:compilerShim,namespace:'live-edge-v2-disabled'};
    if(GRANT_ISSUER_SUFFIXES.some(suffix=>importer.endsWith(suffix))&&args.path.startsWith('./v2/')){
     if(!REGIONAL_ALLOWED.has(args.path))throw Error('unexpected_combat_v2_legacy_shim:'+args.path);
     return {path:args.path,namespace:'live-edge-v2-disabled'};
    }
    // The party formation descriptor module imports the same authority as the
    // combat engine. The default bundle must resolve both sites to ONE inert
    // module, not accidentally carry the real issuer through a second path.
    if(importer.endsWith('/backend/src/server/party/weekly-party-formation-v1.ts')&&args.path==='../combat/v2/party-event-target-authority-v1')
     return {path:'legacy-blocked-party-formation-target',namespace:'live-edge-v2-disabled'};
    if(!importer.endsWith(ENGINE_SUFFIX))return;
    if(!args.path.startsWith('./v2/')&&args.path!=='./enemy-v2-status-rules')return;
    if(!ALLOWED.has(args.path))throw Error('unexpected_combat_v2_legacy_shim:'+args.path);
    return {path:SHIM_LABELS.get(args.path)??args.path,namespace:'live-edge-v2-disabled'};
   });
   build.onLoad({filter:/.*/,namespace:'live-edge-v2-disabled'},args=>{
    if(args.path===SOLO_TALENT_SHIM)return {contents:SOLO_TALENT_NEUTRAL,loader:"js"};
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
// The exact 2.0.5/2.0.6 ordinary-hunt talent closure, and nothing else.
// This list is deliberately enumerated rather than a prefix match: the party
// engine, enemy kits, the equipment runtime and the general encounter engine
// must keep failing the isolation check if anything ever imports them from
// the gameplay lane. Adding a file here is a release decision.
const SOLO_TALENT_INPUTS=new Set(['stat-tree-talent-authority-draft.ts','stat-tree-talent-runtime-draft.ts',
 'stat-tree-talent-barrier-draft.ts','stat-tree-talent-synergy-draft.ts','stat-tree-talent-charge-draft.ts',
 'stat-tree-gem-synergy-draft.ts','stat-tree-mastery-math-draft.ts',
 'stat-tree-major-talent-draft.ts','stat-tree-constellation-authority.ts','stat-tree-constellation.generated.ts',
 'choice-progression-policy.json']);
// Deliberately absent: stat-tree-mastery-draft.ts holds the 27 proposed
// Keystone replacements, which are design candidates and must not reach a
// player. It is only ever imported for its types, so it is erased; listing it
// here would let a future value import ship them without review.
const COMPACT_COMPILER_INPUTS=new Set(['build-contract.ts','skill-catalog.ts','skill-build-compiler.ts','choice-elemental-variants.ts','extra-active-skills.ts','passive-ability-rules.ts','specialization-styles.ts','class-resource-policy-v2.ts','reactive-passive-catalog.ts']);
function approvedV2Input(input,allowed){
 const clean=input.replaceAll(String.fromCharCode(92),'/');
 const prefix='src/server/combat/v2/';
 const offset=clean.lastIndexOf(prefix);
 return offset>=0&&allowed.has(clean.slice(offset+prefix.length));
}
function approvedCompactCompilerInput(input){return approvedV2Input(input,COMPACT_COMPILER_INPUTS);}
function approvedSoloTalentInput(input){return approvedV2Input(input,SOLO_TALENT_INPUTS);}
export function assertLegacyEdgeIsolation(result,outputName,{compactSkillCompiler=false,soloTalentAuthority=false}={}){
 if(!result?.metafile||!Array.isArray(result.outputFiles)||!result.outputFiles.length)
  throw Error('combat_v2_edge_isolation_missing_metafile:'+outputName);
 if(compactSkillCompiler&&outputName!=='gameplay')throw Error('compact_skill_candidate_gameplay_only');
 // The talent closure rides the same reviewed gameplay build, and needs the
 // compiler lane it depends on. It is never permitted in co-op or elsewhere.
 if(soloTalentAuthority&&(outputName!=='gameplay'||!compactSkillCompiler))throw Error('solo_talent_candidate_gameplay_only');
 const inputs=Object.keys(result.metafile.inputs);
 const imported=inputs.filter(input=>experimentalSource(input)&&!(compactSkillCompiler&&approvedCompactCompilerInput(input))&&!(soloTalentAuthority&&approvedSoloTalentInput(input)));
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
  'party_event_formation_invalid_target_authority','party_event_formation_frame_limit','party_event_formation_frame_order','PartyEventTargetAuthorityV1',
 ]){
  if(compactSkillCompiler&&['applyChoiceElementalVariantV2','choice_elemental_variant_identity'].includes(forbidden))continue;
  if(js.includes(forbidden))
   throw Error('combat_v2_edge_private_token_in_bundle:'+outputName+':'+forbidden);
 }
 return {entry:outputName,inputs:Object.keys(result.metafile.inputs).length,
  outputBytes:result.outputFiles.reduce((sum,item)=>sum+item.contents.length,0)};
}
