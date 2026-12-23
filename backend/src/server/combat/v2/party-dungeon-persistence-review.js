"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PARTY_V2_RUN_BINDING_POLICY = exports.PARTY_V2_FULL_RANGE_BALANCE_REVIEW = void 0;
exports.reviewPartyV2RunBinding = reviewPartyV2RunBinding;
exports.partySyncScopeFromRunBindingV2 = partySyncScopeFromRunBindingV2;
const enemy_engine_authority_1 = require("./enemy-engine-authority");
const skill_catalog_1 = require("./skill-catalog");
const build_contract_1 = require("./build-contract");
const party_synchronization_1 = require("./party-synchronization");
/** Pinned hidden balance version. Never selected from public request JSON. */
exports.PARTY_V2_FULL_RANGE_BALANCE_REVIEW = 'balance_v2_action_stream_full_range_review_1';
exports.PARTY_V2_RUN_BINDING_POLICY = 'party-v2-run-binding-review-1';
const validId = (x) => typeof x === 'string' && /^[A-Za-z0-9:_-]{1,128}$/.test(x);
const reverseClass = new Map(Object.entries(skill_catalog_1.CLASS_NAMES_V2).flatMap(([id, name]) => [
    [id, id], [name.toUpperCase().replace(/ /g, '_'), id],
]));
const classId = (value) => reverseClass.get(value.trim().toUpperCase().replace(/ /g, '_'));
function fail(why) { throw Error('party_v2_run_binding_' + why); }
function reviewPartyV2RunBinding(input) {
    const { readyCheck: check, frozenRoster, actorCharacterIds, combatInput } = input;
    if (!validId(input.runId) || !validId(input.nodeId) ||
        !Number.isSafeInteger(input.encounterRevision) || input.encounterRevision < 1 ||
        !Number.isSafeInteger(input.stateRevision) || input.stateRevision < 1 ||
        !validId(input.contentVersion) || !validId(input.balanceVersion) ||
        typeof input.seed !== 'string' || !input.seed.length || input.seed.length > 256 ||
        !check || !validId(check.id) || !validId(check.partyId) ||
        !Number.isSafeInteger(check.rosterRevision) || check.rosterRevision < 1 ||
        check.status !== 'committed' || check.roster.length !== 4 ||
        !check.roster.every(member => check.accepts[member.accountId] === true) ||
        frozenRoster.length !== 4 || !actorCharacterIds || combatInput.seed !== input.seed ||
        combatInput.players.length !== 4 || !combatInput.enemies.length ||
        combatInput.enemyDamageProfile !== undefined)
        fail('invalid_scope');
    const accounts = new Set(), characters = new Set(), actors = new Set();
    const byCharacter = new Map(frozenRoster.map(row => [row.characterId, row]));
    const readyByCharacter = new Map(check.roster.map(row => [row.characterId, row]));
    if (byCharacter.size !== 4 || readyByCharacter.size !== 4 ||
        Object.keys(actorCharacterIds).length !== 4)
        fail('duplicate_or_incomplete_character_mapping');
    const members = [];
    for (const actor of combatInput.players) {
        const characterId = actorCharacterIds[actor.id];
        const ready = characterId ? readyByCharacter.get(characterId) : undefined;
        const frozen = characterId ? byCharacter.get(characterId) : undefined;
        if (!ready || !frozen || ready.accountId !== frozen.accountId ||
            ready.loadoutId !== frozen.loadoutId || ready.loadoutRevision !== frozen.revision ||
            ready.loadoutSnapshotHash !== frozen.snapshotHash ||
            !validId(ready.accountId) || !validId(ready.characterId) ||
            !validId(ready.loadoutId) || !/^[0-9a-f]{64}$/.test(ready.loadoutSnapshotHash) ||
            !Number.isSafeInteger(ready.loadoutRevision) || ready.loadoutRevision < 1 ||
            frozen.readiness?.role !== ready.role ||
            accounts.has(ready.accountId) || characters.has(ready.characterId) ||
            !validId(actor.id) || actors.has(actor.id) || actor.team !== 'players' ||
            actor.combatV2?.version !== 2 || ready.role !== actor.role)
            fail('roster_snapshot_mismatch');
        const canonical = classId(frozen.classId);
        if (!canonical || actor.classId !== skill_catalog_1.CLASS_NAMES_V2[canonical] ||
            actor.role !== build_contract_1.CLASS_ROLES_V2[canonical])
            fail('class_actor_mismatch');
        accounts.add(ready.accountId);
        characters.add(ready.characterId);
        actors.add(actor.id);
        members.push({ accountId: ready.accountId, characterId: ready.characterId,
            actorId: actor.id, classId: canonical, loadoutId: ready.loadoutId,
            loadoutRevision: ready.loadoutRevision, loadoutSnapshotHash: ready.loadoutSnapshotHash });
    }
    if (Object.entries(actorCharacterIds).some(([actorId, characterId]) => !actors.has(actorId) || !characters.has(characterId)))
        fail('foreign_actor_character_mapping');
    const roles = members.map(m => build_contract_1.CLASS_ROLES_V2[m.classId]);
    if (roles.filter(r => r === 'tank').length !== 1 || roles.filter(r => r === 'damage').length !== 2 ||
        roles.filter(r => r === 'support').length !== 1 ||
        new Set(members.filter(m => build_contract_1.CLASS_ROLES_V2[m.classId] === 'damage').map(m => m.classId)).size !== 2)
        fail('invalid_dungeon_roles');
    if (combatInput.initialPlayerState) {
        const stateIds = Object.keys(combatInput.initialPlayerState).sort();
        const expected = [...actors].sort();
        if (stateIds.length !== 4 || stateIds.some((id, i) => id !== expected[i]))
            fail('persistent_state_roster_mismatch');
        for (const actor of combatInput.players) {
            const state = combatInput.initialPlayerState[actor.id];
            if (!state || !Number.isFinite(state.hp) || state.hp < 0 || state.hp > actor.stats.maxHp ||
                typeof state.downed !== 'boolean' || state.downed !== (state.hp === 0) ||
                !Number.isFinite(state.basicAttackRemainingMs) || state.basicAttackRemainingMs < 0 ||
                !state.cooldownRemainingMs || typeof state.cooldownRemainingMs !== 'object' ||
                Array.isArray(state.cooldownRemainingMs) ||
                Object.entries(state.cooldownRemainingMs).some(([id, ms]) => !actor.abilities.some(ability => ability.id === id) || !Number.isFinite(ms) || ms < 0))
                fail('invalid_persistent_state');
        }
    }
    const binding = {
        source: 'server-persisted-party-v2-review', policy: exports.PARTY_V2_RUN_BINDING_POLICY,
        runId: input.runId, nodeId: input.nodeId, encounterRevision: input.encounterRevision,
        stateRevision: input.stateRevision, partyId: check.partyId, readyCheckId: check.id,
        rosterRevision: check.rosterRevision, contentVersion: input.contentVersion,
        balanceVersion: input.balanceVersion, seed: input.seed,
        members: Object.freeze(members.map(m => Object.freeze({ ...m }))),
        combatInputDigest: (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(combatInput),
    };
    return { binding: Object.freeze(binding), releaseEnabled: false, canAuthorizeCombat: false,
        canGrantRewards: false, canPersistState: false };
}
/** Derives a non-client Synchronization scope only from the reviewed committed
 * roster binding. The caller must still independently verify the persisted
 * binding/digest before issuePartySyncAuthorityV2 may issue an opaque token. */
function partySyncScopeFromRunBindingV2(result) {
    const b = result.binding;
    if (result.releaseEnabled || result.canAuthorizeCombat || result.canGrantRewards ||
        result.canPersistState || b.policy !== exports.PARTY_V2_RUN_BINDING_POLICY)
        fail('unsafe_binding_result');
    return {
        ruleset: party_synchronization_1.PARTY_SYNCHRONIZATION_RULESET_V2,
        encounterId: b.runId, partyId: b.partyId, revision: b.encounterRevision,
        seed: b.seed, mode: 'dungeon',
        persistedRun: { runId: b.runId, nodeId: b.nodeId, readyCheckId: b.readyCheckId,
            rosterRevision: b.rosterRevision, stateRevision: b.stateRevision,
            bindingDigest: (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(b) },
        members: b.members.map(m => ({ actorId: m.actorId, characterId: m.characterId, classId: m.classId })),
    };
}
