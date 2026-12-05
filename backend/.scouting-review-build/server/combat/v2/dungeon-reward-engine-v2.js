"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DungeonRewardRuntimeV2 = exports.DUNGEON_REWARD_ENGINE_VERSION_V2 = exports.EXECUTABLE_DUNGEON_REWARDS_V2 = void 0;
exports.issueDungeonRewardEngineAuthorityV2 = issueDungeonRewardEngineAuthorityV2;
exports.authorizeDungeonRewardEngineV2 = authorizeDungeonRewardEngineV2;
const enemy_engine_authority_1 = require("./enemy-engine-authority");
const dungeon_rewards_v2_1 = require("./dungeon-rewards-v2");
exports.EXECUTABLE_DUNGEON_REWARDS_V2 = Object.freeze([
    'ROOM_BOON_BLOODTHIRST', 'ROOM_BOON_LAST_STAND', 'ROOM_BOON_CRIPPLING_BLOWS',
    'ROOM_BOON_BURST_WINDOW', 'RELIC_TEMPORAL_ECHO', 'RELIC_GLACIAL_CROWN',
]);
exports.DUNGEON_REWARD_ENGINE_VERSION_V2 = 'dungeon-reward-reactive-hidden-v1';
const recognized = new Set(exports.EXECUTABLE_DUNGEON_REWARDS_V2);
const fail = (what) => { throw Error('dungeon_v2_engine_' + what); };
const brand = Symbol('dungeon-v2-engine-authority');
const scopes = new WeakMap();
const eligible = (abilityId) => abilityId === 'BASIC' || (!abilityId.startsWith('V2_') && !abilityId.startsWith('GEM_') &&
    !abilityId.startsWith('COMPANION_'));
const legal = (n) => Number.isFinite(n) && n >= 0;
const round = (n) => Math.round(n * 1e6) / 1e6;
/** A ledger verifier must independently assert the stored run, owner, actor,
 * revision and room receipts. A fake callback in unit tests is NOT DB proof. */
function issueDungeonRewardEngineAuthorityV2(input, snapshot, verifyPersisted) {
    (0, dungeon_rewards_v2_1.assertVerifiedDungeonRewardSnapshotV2)(input, snapshot, verifyPersisted);
    const counts = {};
    for (const receipt of snapshot.receipts) {
        const id = receipt.id;
        if (recognized.has(id))
            counts[id] = (counts[id] ?? 0) + 1;
        else if (id.startsWith('ROOM_BOON_') || id.startsWith('RELIC_')) {
            // Stat-only and utility rewards are validated by the snapshot compiler;
            // unsupported reactive rewards are specifically rejected there.
        }
    }
    const token = Object.freeze({ [brand]: true });
    scopes.set(token, Object.freeze({ inputDigest: (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(input),
        seed: input.seed, actorId: snapshot.actorId, counts: Object.freeze({ ...counts }) }));
    return token;
}
function authorizeDungeonRewardEngineV2(input, token) {
    if (token === undefined)
        return undefined;
    if (typeof token !== 'object' || !scopes.has(token))
        fail('not_server_issued');
    const scope = scopes.get(token);
    if (scope.inputDigest !== (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(input) || scope.seed !== input.seed ||
        input.players.length !== 1 || input.players[0].id !== scope.actorId ||
        input.players[0].combatV2?.version !== 2 ||
        (input.initialPlayerState && Object.keys(input.initialPlayerState).length > 0) ||
        input.enemyDamageProfile !== undefined)
        fail('compiled_encounter_mismatch');
    return new DungeonRewardRuntimeV2(scope.actorId, scope.counts);
}
class DungeonRewardRuntimeV2 {
    actorId;
    counts;
    cooldown = new Map();
    lastStandUsed = new Set();
    constructor(actorId, counts) {
        this.actorId = actorId;
        this.counts = counts;
    }
    has(id) { return (this.counts[id] ?? 0) > 0; }
    ready(id, now, ms, target) {
        const key = id + ':' + (target ?? this.actorId), previous = this.cooldown.get(key) ?? -Infinity;
        if (now - previous < ms)
            return false;
        this.cooldown.set(key, now);
        return true;
    }
    /** ORIGINAL effective direct player damage to a living enemy ONLY.
     * The caller must attest original ability provenance and exclude generated
     * trait, gem, passive, reflect, DoT or reward events. */
    afterOriginalDirectHit(args) {
        const { now, sourceId, targetId, abilityId, critical, actualHpDamage, attackPower, targetMaxHp, boss } = args;
        if (sourceId !== this.actorId || !Number.isSafeInteger(now) || now < 0 ||
            !legal(actualHpDamage) || actualHpDamage === 0 || !legal(attackPower) ||
            !legal(targetMaxHp) || targetMaxHp === 0 || !eligible(abilityId))
            return [];
        const acts = [];
        const skill = abilityId !== 'BASIC';
        if (critical && this.has('ROOM_BOON_BLOODTHIRST') &&
            this.ready('ROOM_BOON_BLOODTHIRST', now, 12000, targetId)) {
            const tick = round(Math.min(attackPower * .04, targetMaxHp * (boss ? .0003 : .001)));
            if (tick > 0)
                acts.push({ rewardId: 'ROOM_BOON_BLOODTHIRST', kind: 'bleed',
                    target: 'enemy', amount: tick, durationMs: 3000, tickMs: 1000 });
        }
        if (this.has('ROOM_BOON_CRIPPLING_BLOWS') &&
            this.ready('ROOM_BOON_CRIPPLING_BLOWS', now, 18000, targetId))
            acts.push({ rewardId: 'ROOM_BOON_CRIPPLING_BLOWS', kind: 'debuff',
                target: 'enemy', tag: 'defense_pct', amount: boss ? -.025 : -.04, durationMs: 5000 });
        if (this.has('RELIC_GLACIAL_CROWN') &&
            this.ready('RELIC_GLACIAL_CROWN', now, 20000, targetId))
            acts.push({ rewardId: 'RELIC_GLACIAL_CROWN', kind: 'debuff', target: 'enemy',
                tag: 'haste', amount: boss ? -.02 : -.04, durationMs: 4000 });
        if (skill && this.has('ROOM_BOON_BURST_WINDOW') &&
            this.ready('ROOM_BOON_BURST_WINDOW', now, 25000))
            acts.push({ rewardId: 'ROOM_BOON_BURST_WINDOW', kind: 'buff', target: 'self',
                tag: 'damage_done', amount: .05, durationMs: 5000 });
        if (skill && this.has('RELIC_TEMPORAL_ECHO') &&
            this.ready('RELIC_TEMPORAL_ECHO', now, 30000)) {
            const stacks = this.counts.RELIC_TEMPORAL_ECHO ?? 1;
            const bonus = round(Math.min(actualHpDamage * (stacks === 2 ? .06 : .04), attackPower * .12, targetMaxHp * (boss ? .0005 : .002)));
            if (bonus > 0)
                acts.push({ rewardId: 'RELIC_TEMPORAL_ECHO',
                    kind: 'secondary_damage', target: 'enemy', amount: bonus });
        }
        return acts;
    }
    /** After enemy-origin direct HP loss crosses 30%, once per combat.
     * Boss phase hits/telegraphs are explicitly never qualifying inputs. */
    afterOriginalEnemyHit(args) {
        const { now, sourceId, targetId, abilityId, hpBeforePct, hpAfterPct, actualHpDamage, boss } = args;
        if (targetId !== this.actorId || sourceId === targetId ||
            !this.has('ROOM_BOON_LAST_STAND') || this.lastStandUsed.has(targetId) ||
            !Number.isSafeInteger(now) || now < 0 || !legal(actualHpDamage) ||
            actualHpDamage === 0 || !legal(hpBeforePct) || !legal(hpAfterPct) ||
            hpBeforePct <= .30 || hpAfterPct > .30 || hpAfterPct <= 0 ||
            !eligible(abilityId) || (boss && abilityId !== 'BASIC'))
            return [];
        this.lastStandUsed.add(targetId);
        return [
            { rewardId: 'ROOM_BOON_LAST_STAND', kind: 'buff', target: 'self',
                tag: 'defense_pct', amount: .10, durationMs: 6000 },
            { rewardId: 'ROOM_BOON_LAST_STAND', kind: 'buff', target: 'self',
                tag: 'healing_received', amount: .10, durationMs: 6000 },
        ];
    }
}
exports.DungeonRewardRuntimeV2 = DungeonRewardRuntimeV2;
