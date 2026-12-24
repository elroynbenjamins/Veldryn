"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.issuePartySyncAuthorityV2 = issuePartySyncAuthorityV2;
exports.issueSimplifiedPartySyncAuthorityQA = issueSimplifiedPartySyncAuthorityQA;
exports.authorizePartySyncV2 = authorizePartySyncV2;
const build_contract_1 = require("./build-contract");
const skill_catalog_1 = require("./skill-catalog");
const enemy_engine_authority_1 = require("./enemy-engine-authority");
const party_synchronization_1 = require("./party-synchronization");
const party_synchronization_simplified_review_1 = require("./party-synchronization-simplified-review");
const simplified_speed_policy_1 = require("./simplified-speed-policy");
const brand = Symbol('party-sync-v2');
const issued = new WeakMap();
const validId = (x) => typeof x === 'string' && /^[A-Za-z0-9:_-]{1,128}$/.test(x);
function reject(s) { throw Error('party_sync_authority_' + s); }
const modes = ['dungeon', 'party_contract', 'party_event', 'guild_pve'];
function issuePartySyncAuthorityV2(scope, input, verify) {
    return issueBoundPartySyncV2(scope, input, verify, false);
}
/** Explicit private-only entry. Does not widen the historical persisted scope. */
function issueSimplifiedPartySyncAuthorityQA(scope, input, verify) {
    return issueBoundPartySyncV2(scope, input, verify, true);
}
function issueBoundPartySyncV2(scope, input, verify, simplified) {
    if (!scope || scope.ruleset !== (simplified ? party_synchronization_simplified_review_1.SIMPLIFIED_SYNC_RULESET_V2 : party_synchronization_1.PARTY_SYNCHRONIZATION_RULESET_V2) ||
        !validId(scope.encounterId) || !validId(scope.partyId) || !Number.isSafeInteger(scope.revision) || scope.revision < 1 ||
        !modes.includes(scope.mode) || typeof scope.seed !== 'string' || !scope.seed.length || scope.seed.length > 256 ||
        !Array.isArray(scope.members) || scope.members.length < 2 || scope.members.length > 4 ||
        typeof verify !== 'function')
        reject('invalid_scope');
    const members = scope.members;
    const persisted = scope.persistedRun;
    if (simplified && (process.env.NODE_ENV === 'production' || persisted !== undefined || !scope.encounterId.startsWith('QA_') || !scope.partyId.startsWith('QA_')))
        reject('simplified_scope');
    if (persisted !== undefined && (scope.mode !== 'dungeon' || !validId(persisted.runId) || !validId(persisted.nodeId) ||
        !validId(persisted.readyCheckId) || !Number.isSafeInteger(persisted.rosterRevision) ||
        persisted.rosterRevision < 1 || !Number.isSafeInteger(persisted.stateRevision) ||
        persisted.stateRevision < 1 || !/^[0-9a-f]{64}$/.test(persisted.bindingDigest)))
        reject('invalid_persisted_scope');
    const carriedIds = Object.keys(input?.initialPlayerState ?? {}).sort();
    if (!input || input.seed !== scope.seed || input.players.length !== scope.members.length ||
        input.enemyDamageProfile !== undefined || (carriedIds.length > 0 && !persisted) ||
        !input.enemies.length || input.enemies.some(e => e.team !== 'enemies') ||
        new Set([...input.players, ...input.enemies].map(p => p.id)).size !== input.players.length + input.enemies.length)
        reject('input_mismatch');
    const actors = new Set(), characters = new Set();
    for (const [i, m] of members.entries()) {
        const a = input.players[i];
        if (!m || !validId(m.actorId) || !validId(m.characterId) || actors.has(m.actorId) || characters.has(m.characterId) ||
            !Object.prototype.hasOwnProperty.call(build_contract_1.CLASS_ROLES_V2, m.classId) ||
            a.id !== m.actorId || a.team !== 'players' || a.combatV2?.version !== 2 ||
            a.role !== build_contract_1.CLASS_ROLES_V2[m.classId] || a.classId !== skill_catalog_1.CLASS_NAMES_V2[m.classId])
            reject('member_mismatch');
        if (simplified) {
            const t = a.combatV2?.simplifiedStatTotalsQA, e = a.combatV2?.equipmentEffects;
            if (!a.id.startsWith('QA_PLAYER_') || !m.characterId.startsWith('QA_') || !a.tags?.includes(simplified_speed_policy_1.SIMPLIFIED_STAT_TAG_V2) || !a.tags.includes('combat-v2-affixes-applied') || !t || !e || !Number.isFinite(t.speed) || t.speed < 0 || t.speed > 1 || !Number.isFinite(t.abilityPower) || t.abilityPower < 0 || t.abilityPower > 1 ||
                e.evasionPp !== (0, simplified_speed_policy_1.simplifiedSpeedProjectionQA)(t.speed).evasionPp || e.abilityDamagePct !== t.abilityPower || e.forgeHealingPowerPct !== t.abilityPower || e.hexPotencyPct !== 0 || e.shieldStrengthPct !== 0 || (e.tenacityPp ?? 0) !== 0)
                reject('simplified_actor');
        }
        else if (a.tags?.includes(simplified_speed_policy_1.SIMPLIFIED_STAT_TAG_V2))
            reject('mixed_stat_policy');
        actors.add(m.actorId);
        characters.add(m.characterId);
    }
    if (carriedIds.length) {
        const expected = [...actors].sort();
        if (carriedIds.length !== expected.length || carriedIds.some((id, i) => id !== expected[i]))
            reject('persistent_state_roster_mismatch');
        for (const id of carriedIds) {
            const state = input.initialPlayerState[id];
            const actor = input.players.find(a => a.id === id);
            if (!state || !Number.isFinite(state.hp) || state.hp < 0 || state.hp > actor.stats.maxHp ||
                typeof state.downed !== 'boolean' || state.downed !== (state.hp === 0) ||
                !Number.isFinite(state.basicAttackRemainingMs) || state.basicAttackRemainingMs < 0 ||
                !state.cooldownRemainingMs || typeof state.cooldownRemainingMs !== 'object' ||
                Array.isArray(state.cooldownRemainingMs) ||
                Object.entries(state.cooldownRemainingMs).some(([key, v]) => !actor.abilities.some(ability => ability.id === key) || !Number.isFinite(v) || v < 0))
                reject('invalid_persistent_state');
        }
    }
    if (scope.mode === 'dungeon') {
        const roles = input.players.map(a => a.role);
        if (roles.length !== 4 || roles.filter(r => r === 'tank').length !== 1 || roles.filter(r => r === 'damage').length !== 2 ||
            roles.filter(r => r === 'support').length !== 1 ||
            new Set(members.filter(m => build_contract_1.CLASS_ROLES_V2[m.classId] === 'damage').map(m => m.classId)).size !== 2)
            reject('dungeon_roles');
    }
    const plan = simplified ? (0, party_synchronization_simplified_review_1.planSimplifiedPartySynchronizationQA)(scope.mode, members) : (0, party_synchronization_1.planPartySynchronizationV2)(scope.mode, members);
    const digest = (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(input);
    const frozen = Object.freeze({ ...scope,
        ...(persisted ? { persistedRun: Object.freeze({ ...persisted }) } : {}),
        members: Object.freeze(members.map(m => Object.freeze({ ...m }))) });
    let accepted = false;
    try {
        accepted = verify(frozen, digest) === true;
    }
    catch {
        accepted = false;
    }
    if (!accepted || (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(input) !== digest)
        reject('unverified_scope');
    const token = Object.freeze({ [brand]: true });
    issued.set(token, { digest, totals: Object.freeze({ ...plan.totalsBps }), actorIds: Object.freeze([...actors]) });
    return token;
}
function authorizePartySyncV2(input, token) {
    if (token === undefined)
        return new Map();
    const saved = issued.get(token);
    if (!saved)
        return reject('not_issued');
    if ((0, enemy_engine_authority_1.enemyV2SnapshotDigest)(input) !== saved.digest)
        return reject('input_mismatch');
    return new Map(saved.actorIds.map(id => [id, saved.totals]));
}
