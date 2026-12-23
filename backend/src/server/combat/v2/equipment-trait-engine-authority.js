"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXECUTABLE_EQUIPMENT_TRAITS_V2 = exports.EQUIPMENT_V2_TRAIT_ENGINE_POLICY = void 0;
exports.issueEquipmentV2TraitAuthority = issueEquipmentV2TraitAuthority;
exports.authorizeEquipmentV2TraitEngine = authorizeEquipmentV2TraitEngine;
exports.issuePersistedPartyEquipmentV2TraitAuthority = issuePersistedPartyEquipmentV2TraitAuthority;
const enemy_engine_authority_1 = require("./enemy-engine-authority");
const party_dungeon_persistence_review_1 = require("./party-dungeon-persistence-review");
const brand = Symbol('equipment-v2-trait-engine-snapshot');
exports.EQUIPMENT_V2_TRAIT_ENGINE_POLICY = 'eq2-traits-hidden-engine-pass1';
exports.EXECUTABLE_EQUIPMENT_TRAITS_V2 = [
    'thornbound_riposte', 'sword_dance', 'echoing_strike', 'mending_echo', 'restorative_bloom',
];
const scoped = new WeakMap();
const validId = (x) => typeof x === 'string' && x.length > 0 && x.length <= 128 &&
    /^[A-Za-z0-9:_-]+$/.test(x);
const validPct = (x, max) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= max;
function fail(why) { throw Error('combat_v2_equipment_trait_' + why); }
const allowed = new Set(exports.EXECUTABLE_EQUIPMENT_TRAITS_V2);
const frozen = (x) => JSON.parse(JSON.stringify(x));
/** Keep the readonly element type after Array.isArray runtime guards. */
const freezeSources = (sources) => Object.freeze(sources.map(row => Object.freeze({
    ...frozen(row), ownedEquippedInstanceIds: Object.freeze([...row.ownedEquippedInstanceIds]),
    traits: Object.freeze(row.traits.map(trait => Object.freeze({ ...trait }))),
})));
function validate(source) {
    if (!source || source.source !== 'server-persisted-equipment-v2' ||
        source.policy !== exports.EQUIPMENT_V2_TRAIT_ENGINE_POLICY ||
        !Number.isSafeInteger(source.revision) || source.revision < 1 ||
        !validId(source.accountId) || !validId(source.characterId) || !validId(source.actorId) ||
        !/^[0-9a-f]{64}$/.test(source.equipmentReceiptDigest) ||
        !Array.isArray(source.ownedEquippedInstanceIds) ||
        source.ownedEquippedInstanceIds.length > 10 ||
        source.ownedEquippedInstanceIds.some(id => !validId(id)) ||
        new Set(source.ownedEquippedInstanceIds).size !== source.ownedEquippedInstanceIds.length ||
        !validPct(source.basicAttackDamagePct, 19) || !validPct(source.abilityDamagePct, 22) ||
        !validPct(source.reflectDamagePct, 8) || !Array.isArray(source.traits) ||
        source.traits.length > 2)
        fail('invalid_persisted_source');
    const selected = new Set(), traits = new Set();
    for (const trait of source.traits) {
        if (!trait || !validId(trait.instanceId) || !allowed.has(trait.traitId) ||
            !source.ownedEquippedInstanceIds.includes(trait.instanceId) ||
            selected.has(trait.instanceId) || traits.has(trait.traitId))
            fail('trait_not_owned_selected_or_supported');
        selected.add(trait.instanceId);
        traits.add(trait.traitId);
    }
}
/** The divergent original-Forge compiler has a fractional abilityDamagePct
 * channel; this sidecar has a percent-valued channel of the same meaning.
 * Do not multiply them together or silently discard an earned roll. Until a
 * versioned combined source/cap policy exists, mixed nonzero channels fail
 * closed. This also guards any later branch reconciliation of those types. */
function rejectUnreconciledAbilityDamage(input, source) {
    const effects = input.players.find(p => p.id === source.actorId)?.combatV2?.equipmentEffects;
    if (source.abilityDamagePct > 0 && effects && 'abilityDamagePct' in effects &&
        effects.abilityDamagePct !== undefined && effects.abilityDamagePct !== 0)
        fail('unreconciled_ability_damage_channels');
}
/** In the hidden server adapter, verifyPersisted MUST read actual ownership,
 * equipped item receipts, revision, selected trait IDs and a frozen digest.
 * Issuing a token is never proof the DB implementation is present in production. */
function issueEquipmentV2TraitAuthority(input, sources, verifyPersisted) {
    if (typeof verifyPersisted !== 'function' || !Array.isArray(sources) ||
        sources.length !== input?.players?.length || sources.length < 1 || sources.length > 4 ||
        typeof input.seed !== 'string' || !input.seed)
        fail('verified_storage_required');
    if (input.initialPlayerState && Object.keys(input.initialPlayerState).length > 0 ||
        input.enemyDamageProfile !== undefined || !Array.isArray(input.enemies) || !input.enemies.length ||
        input.players.some(p => p.team !== 'players' || p.combatV2?.version !== 2) ||
        input.enemies.some(e => e.team !== 'enemies'))
        fail('no_legacy_or_inflight_encounter');
    const ids = new Set(), characters = new Set(), copies = new Set();
    for (const source of sources) {
        validate(source);
        rejectUnreconciledAbilityDamage(input, source);
        if (ids.has(source.actorId) || !input.players.some(p => p.id === source.actorId) ||
            characters.has(source.characterId))
            fail('source_actor_or_owner_mismatch');
        for (const copy of source.ownedEquippedInstanceIds) {
            if (copies.has(copy))
                fail('duplicate_encounter_equipment_copy');
            copies.add(copy);
        }
        ids.add(source.actorId);
        characters.add(source.characterId);
    }
    const digest = (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(input);
    const verifiedSources = freezeSources(sources);
    const sourceDigest = (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(verifiedSources);
    let accepted = false;
    try {
        accepted = verifyPersisted(verifiedSources, digest) === true;
    }
    catch {
        accepted = false;
    }
    if (!accepted || (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(input) !== digest ||
        (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(sources) !== sourceDigest)
        fail('persisted_ledger_not_verified');
    const token = Object.freeze({ [brand]: true });
    scoped.set(token, Object.freeze({ inputDigest: digest, inputSeed: input.seed,
        allowPersistedState: false, actors: verifiedSources,
    }));
    return token;
}
/** Called at engine entry, every run. No token => precise preexisting behavior. */
function authorizeEquipmentV2TraitEngine(input, authority) {
    if (authority === undefined)
        return new Map();
    if (!authority || typeof authority !== 'object' || !scoped.has(authority))
        fail('not_server_issued');
    const scope = scoped.get(authority);
    if (scope.inputSeed !== input.seed || scope.inputDigest !== (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(input) ||
        (!scope.allowPersistedState && input.initialPlayerState && Object.keys(input.initialPlayerState).length > 0) ||
        input.enemyDamageProfile !== undefined ||
        input.players.length !== scope.actors.length ||
        input.players.some(p => p.team !== 'players' || p.combatV2?.version !== 2 ||
            !scope.actors.some(actor => actor.actorId === p.id)))
        fail('not_matching_compiled_encounter');
    return new Map(scope.actors.map(source => [source.actorId, source]));
}
/** Separate issuer for a committed four-player dungeon node. It never falls
 * back to the fresh/solo verifier and requires the full reviewed run binding. */
function issuePersistedPartyEquipmentV2TraitAuthority(input, sources, binding, verifyPersisted) {
    if (typeof verifyPersisted !== 'function' || !binding ||
        binding.source !== 'server-persisted-party-v2-review' ||
        binding.policy !== party_dungeon_persistence_review_1.PARTY_V2_RUN_BINDING_POLICY ||
        !Array.isArray(sources) || sources.length !== 4 || input.players.length !== 4 ||
        input.enemyDamageProfile !== undefined || binding.seed !== input.seed ||
        binding.combatInputDigest !== (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(input) ||
        binding.members.length !== 4)
        fail('party_persisted_scope_required');
    const ids = new Set(), characters = new Set(), accounts = new Set(), copies = new Set();
    for (const [i, source] of sources.entries()) {
        validate(source);
        rejectUnreconciledAbilityDamage(input, source);
        const member = binding.members[i], actor = input.players[i];
        if (!member || !actor || source.actorId !== member.actorId ||
            source.characterId !== member.characterId || source.accountId !== member.accountId ||
            actor.id !== member.actorId || ids.has(source.actorId) ||
            characters.has(source.characterId) || accounts.has(source.accountId))
            fail('party_source_binding_mismatch');
        for (const copy of source.ownedEquippedInstanceIds) {
            if (copies.has(copy))
                fail('duplicate_party_equipment_copy');
            copies.add(copy);
        }
        ids.add(source.actorId);
        characters.add(source.characterId);
        accounts.add(source.accountId);
    }
    const carried = Object.keys(input.initialPlayerState ?? {}).sort();
    if (carried.length) {
        const expected = [...ids].sort();
        if (carried.length !== 4 || carried.some((id, i) => id !== expected[i]))
            fail('party_persistent_state_mismatch');
    }
    const digest = (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(input);
    const verifiedSources = freezeSources(sources);
    const sourceDigest = (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(verifiedSources);
    const bindingDigest = (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(binding);
    let accepted = false;
    try {
        accepted = verifyPersisted(binding, verifiedSources, digest) === true;
    }
    catch {
        accepted = false;
    }
    if (!accepted || (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(input) !== digest ||
        (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(sources) !== sourceDigest ||
        (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(binding) !== bindingDigest)
        fail('party_persisted_ledger_not_verified');
    const token = Object.freeze({ [brand]: true });
    scoped.set(token, Object.freeze({ inputDigest: digest, inputSeed: input.seed,
        allowPersistedState: true, actors: verifiedSources,
    }));
    return token;
}
