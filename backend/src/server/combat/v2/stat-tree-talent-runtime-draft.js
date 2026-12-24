"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.eligibleTalentSourceDraft = eligibleTalentSourceDraft;
exports.distinctTalentIntentsDraft = distinctTalentIntentsDraft;
exports.talentGemHeadroomDraft = talentGemHeadroomDraft;
exports.restoreTalentRoomCheckpointDraft = restoreTalentRoomCheckpointDraft;
exports.exportTalentRoomCheckpointDraft = exportTalentRoomCheckpointDraft;
exports.createTalentRuntimeDraft = createTalentRuntimeDraft;
const stat_tree_talent_authority_draft_1 = require("./stat-tree-talent-authority-draft");
const class_resource_policy_v2_1 = require("./class-resource-policy-v2");
const stat_tree_mastery_math_draft_1 = require("./stat-tree-mastery-math-draft");
const stat_tree_talent_synergy_draft_1 = require("./stat-tree-talent-synergy-draft");
const stat_tree_talent_charge_draft_1 = require("./stat-tree-talent-charge-draft");
const empty = () => ({ readyAt: 0, lastAction: -1, queued: 0, expiresAt: 0, charge: {}, used: false });
const finite = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const integer = (v) => finite(v) && Number.isSafeInteger(v);
const validHealth = (v) => !!v && typeof v.id === 'string' && v.id.length > 0 && finite(v.hp) && finite(v.maxHp) && v.maxHp > 0 && v.hp <= v.maxHp;
const alive = (v) => validHealth(v) && v.hp > 0;
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const chargePolicy = (row) => ({ cap: row.cap, additive: row.action === 'queued_spender_damage' });
const queueActions = new Set(['queued_damage', 'queued_crit_damage', 'queued_spender_damage', 'queued_nature_damage', 'queued_heal_echo']);
/** Prefix guard is defense in depth; the origin/eligibility fields still must
 * be established by the authoritative event adapter. Never re-enter for plans.
 */
function eligibleTalentSourceDraft(event) {
    return event.eligible === true && event.origin === 'native' && typeof event.sourceId === 'string' && event.sourceId.length > 0 &&
        !/^(?:GEM[:_]|COMPANION_|V2_(?:MASTERY|PASSIVE|CAPSTONE|TOTEM|COUNTER|LIFESTEAL|EQUIPMENT|QA|DUNGEON_REWARD)|MASTERY_)/i.test(event.sourceId);
}
const channelFor = (action) => {
    switch (action) {
        case 'queued_damage':
        case 'queued_spender_damage':
        case 'missing_hp_damage_multiplier': return 'outgoing_damage';
        case 'queued_nature_damage': return 'nature_damage';
        case 'queued_crit_damage': return 'critical_damage';
        case 'self_shield_max_hp':
        case 'ally_shield_max_hp':
        case 'overheal_to_shield': return 'secondary_shield';
        case 'self_heal_max_hp':
        case 'self_heal_missing_hp':
        case 'queued_heal_echo': return 'secondary_heal';
        case 'cast_penetration':
        case 'armor_to_penetration': return 'penetration';
        case 'crit_rate_to_crit_damage': return 'critical_damage';
        default: return action;
    }
};
/** Preserve independent authored sources until the encounter adapter resolves
 * the complete channel, including earlier action phases and timed modifiers.
 * Repeated observations of the same source/recipient/ability cannot stack.
 */
function distinctTalentIntentsDraft(intents) {
    const best = new Map();
    for (const intent of intents) {
        const key = JSON.stringify([intent.channel, intent.targetId, intent.abilityId ?? null, intent.unit, intent.sourceId]);
        const prev = best.get(key);
        if (!prev || intent.amount > prev.amount)
            best.set(key, intent);
    }
    return [...best.values()].sort((a, b) => order(a.channel, b.channel) || order(a.targetId, b.targetId) || b.amount - a.amount || order(a.sourceId, b.sourceId));
}
/** Candidate budget for an additional positive talent fraction when the
 * engine already owns a verified gem contribution. No gem magnitude supplied
 * by an untrusted client. Existing gem contribution is never reduced here.
 */
function talentGemHeadroomDraft(talent, gem, combinedCap) {
    if (!finite(talent) || !finite(gem) || !finite(combinedCap))
        return 0;
    return Math.min(talent, Math.max(0, combinedCap - gem));
}
function makeIntent(row, targetId, amount, unit, durationMs = row.durationMs, abilityId) {
    if (!finite(amount) || amount <= 0 || !targetId)
        return;
    return Object.freeze({ sourceId: row.sourceId, nodeId: row.nodeId, action: row.action, channel: channelFor(row.action), targetId,
        amount, unit, durationMs, ...(abilityId ? { abilityId } : {}), secondary: true });
}
const roomCheckpoints = new WeakMap();
/** Only after trusted durable checkpoint validation. Never expose to clients. */
function restoreTalentRoomCheckpointDraft(token, rows) {
    const snapshot = (0, stat_tree_talent_authority_draft_1.readTalentAuthorityDraft)(token);
    if (rows.length !== snapshot.talents.length || new Set(rows.map(r => r.nodeId)).size !== rows.length)
        throw Error('stat_talent_room_checkpoint_node');
    for (const row of rows) {
        const t = snapshot.talents.find(t => t.nodeId === row.nodeId);
        if (!t || !integer(row.remainingMs) || row.remainingMs > t.cooldownMs || typeof row.used !== 'boolean' || row.used && t.action !== 'survive_at_one_hp')
            throw Error('stat_talent_room_checkpoint_node');
    }
    const checkpoint = Object.freeze({});
    roomCheckpoints.set(checkpoint, { token, rows: Object.freeze(rows.map(r => Object.freeze({ ...r }))) });
    return checkpoint;
}
function exportTalentRoomCheckpointDraft(token, checkpoint) {
    const state = roomCheckpoints.get(checkpoint);
    if (!state || state.token !== token)
        throw Error('stat_talent_room_checkpoint_identity');
    return state.rows.map(r => ({ ...r }));
}
/** Restored room cooldowns are relative by default. A private hunt adapter
 * can bind them to its absolute simulation clock without changing room callers. */
function createTalentRuntimeDraft(token, checkpoint, clockOriginMs = 0) {
    if (!integer(clockOriginMs) || clockOriginMs > Number.MAX_SAFE_INTEGER - 3600000 || clockOriginMs !== 0 && !checkpoint)
        throw Error('stat_talent_checkpoint_clock');
    const snapshot = (0, stat_tree_talent_authority_draft_1.readTalentAuthorityDraft)(token);
    const rows = [...snapshot.talents].sort((a, b) => order(a.nodeId, b.nodeId));
    const states = new Map(rows.map(row => [row.nodeId, empty()]));
    const coverage = new Map(rows.map(row => [row.nodeId, { projectionAvailable: false, acceptedTriggers: 0, chargesConsumed: 0, positiveIntents: 0 }]));
    if (checkpoint !== undefined) {
        const carry = roomCheckpoints.get(checkpoint);
        if (!carry || carry.token !== token)
            throw Error('stat_talent_room_checkpoint_identity');
        for (const entry of carry.rows) {
            const state = states.get(entry.nodeId);
            if (!state)
                throw Error('stat_talent_room_checkpoint_node');
            state.readyAt = clockOriginMs + entry.remainingMs;
            state.used = entry.used;
        }
    }
    const resourceCap = class_resource_policy_v2_1.RESOURCE_CAP_V2[class_resource_policy_v2_1.RESOURCE_BY_CLASS_V2[snapshot.classId]];
    // Bounded encounter-local periodic application identities; never evict a live ID
    // and accidentally permit an old tick to re-arm a proc. Reject further distinct
    // IDs if an adapter exceeds this conservative draft limit.
    const lastPeriodicTick = new Map();
    let lastSequence = -1, lastAt = clockOriginMs;
    const projection = (armor, critRate) => distinctTalentIntentsDraft(rows.flatMap(row => {
        const intent = makeIntent(row, snapshot.actorId, (0, stat_tree_mastery_math_draft_1.masteryProjectionBonusDraft)(row, armor, critRate), 'fraction', 0);
        if (intent)
            coverage.get(row.nodeId).projectionAvailable = true;
        return intent ? [intent] : [];
    }));
    function speedBonus(now) {
        if (!integer(now) || now < lastAt)
            return 0;
        return (0, stat_tree_talent_synergy_draft_1.talentSynergyTotalDraft)(rows.filter(row => row.action === 'stacking_speed').map(row => ({ sourceId: row.sourceId, amount: states.get(row.nodeId).expiresAt > now ? states.get(row.nodeId).queued : 0 })), stat_tree_talent_synergy_draft_1.TALENT_CHANNEL_CAPS.stacking_speed);
    }
    function dispatch(event) {
        if (event.encounterId !== snapshot.encounterId || event.actorId !== snapshot.actorId || !integer(event.sequence) || !integer(event.actionSequence) || !integer(event.now) ||
            event.sequence <= lastSequence || event.now < lastAt)
            return [];
        // The trusted adapter emits one increasing sequence per actor observation.
        // Ineligible observations still occupy a sequence to prevent replay.
        lastSequence = event.sequence;
        lastAt = event.now;
        if (!eligibleTalentSourceDraft(event))
            return [];
        const now = event.now, owner = alive(event.owner) && event.owner.id === snapshot.actorId ? event.owner : undefined;
        const target = validHealth(event.target) ? event.target : undefined;
        const spendValid = event.kind === 'resource_spend' && !!owner && !!event.abilityId && integer(event.spent) && event.spent > 0 &&
            integer(event.resourceBefore) && event.resourceBefore <= resourceCap && event.spent <= event.resourceBefore;
        const fullSpend = spendValid && event.resourceBefore === resourceCap && event.spent === resourceCap;
        const isDirect = event.kind === 'direct_hit' && event.successful === true && event.hostile === true;
        const healValid = event.kind === 'effective_heal' && !!owner && alive(target) &&
            (target.id === owner.id || event.allies?.some(a => a.id === target.id && a.hp === target.hp && a.maxHp === target.maxHp) === true) && finite(event.attemptedHeal) && finite(event.effectiveHeal) &&
            event.effectiveHeal <= event.attemptedHeal && event.effectiveHeal <= target.maxHp;
        const periodic = event.kind === 'periodic_hit' && event.successful === true && event.hostile === true && typeof event.effectId === 'string' && event.effectId.length > 0 && event.effectId.length <= 160 &&
            integer(event.tickIndex) && event.tickIndex >= 1;
        if (event.kind === 'periodic_hit') {
            if (!periodic || !owner)
                return [];
            const id = event.effectId, tick = event.tickIndex, prev = lastPeriodicTick.get(id);
            if ((prev !== undefined && tick <= prev) || (prev === undefined && lastPeriodicTick.size >= 4096))
                return [];
            lastPeriodicTick.set(id, tick);
        }
        const hostileLoss = event.kind === 'damage_taken' && event.hostile === true && finite(event.healthLoss) && event.healthLoss > 0 && !!owner;
        const nativeAbsorb = event.hostile === true && event.nativeShield === true && finite(event.absorbed) && event.absorbed > 0;
        const emit = [];
        const push = (row, id, amount, unit, duration = row.durationMs, abilityId) => {
            const intent = makeIntent(row, id, amount, unit, duration, abilityId);
            if (intent)
                emit.push(intent);
            return !!intent;
        };
        // Consume old queues before priming any new queue; same action cannot consume
        // its own proc, including a resource spend followed by hit in that action.
        for (const row of rows) {
            const s = states.get(row.nodeId);
            if (!queueActions.has(row.action)) {
                if (s.expiresAt <= now) {
                    s.queued = 0;
                    s.expiresAt = 0;
                }
                continue;
            }
            const policy = chargePolicy(row);
            (0, stat_tree_talent_charge_draft_1.advanceTalentChargeDraft)(s.charge, now, event.actionSequence, policy);
            if (!s.charge.active || s.charge.active.primedAction >= event.actionSequence)
                continue;
            let consume = false;
            switch (row.action) {
                case 'queued_damage':
                    consume = event.kind === 'offensive_cast' && !!owner && !!event.abilityId &&
                        (row.nodeId !== 'HEXWEAVER:0:k' || event.abilityId !== 'BASIC');
                    break;
                // Ordinary hits and misses preserve the charge until a qualifying crit or expiry.
                case 'queued_crit_damage':
                    consume = isDirect && !!owner && event.critical === true;
                    break;
                case 'queued_nature_damage':
                    consume = event.kind === 'offensive_cast' && event.element === 'nature' && !!owner && !!event.abilityId;
                    break;
                case 'queued_spender_damage':
                    consume = spendValid && event.offensive === true && !!owner && !!event.abilityId;
                    break;
                case 'queued_heal_echo':
                    consume = !!healValid && !!target && event.effectiveHeal > 0;
                    break;
            }
            if (!consume)
                continue;
            const amount = (0, stat_tree_talent_charge_draft_1.takeTalentChargeDraft)(s.charge, now, event.actionSequence, policy);
            if (amount > 0)
                coverage.get(row.nodeId).chargesConsumed++;
            if (row.action === 'queued_heal_echo' && target)
                push(row, target.id, Math.floor(Math.min(target.maxHp - target.hp, event.effectiveHeal * amount)), 'hp', 0);
            else
                push(row, snapshot.actorId, amount, 'fraction', 0, event.abilityId);
        }
        for (const row of rows) {
            const s = states.get(row.nodeId);
            const matches = row.trigger === 'full_resource_spend' ? fullSpend : row.trigger === 'resource_spend' ? spendValid : row.trigger === event.kind;
            if (!matches || now < s.readyAt)
                continue;
            // Direct/cast/shield and damage events may fan out across targets. Only
            // one proc per native action per talent; periodic ticks use event identity
            // and the adapter's canonical application/tick sequence.
            const everyResolution = row.action === 'ramping_periodic_damage' || row.action === 'missing_hp_damage_multiplier' || row.action === 'missing_hp_heal_multiplier' || row.action === 'cast_penetration';
            if (!everyResolution && event.kind !== 'periodic_hit' && event.actionSequence <= s.lastAction)
                continue;
            switch (event.kind) {
                case 'direct_hit':
                    if (!isDirect || !owner || ((row.nodeId === 'WAYFINDER:2:k' || row.nodeId === 'WAYFINDER:2:b0n') && event.element !== 'nature'))
                        continue;
                    break;
                case 'periodic_hit':
                    if (!periodic || !owner)
                        continue;
                    break;
                case 'damage_taken':
                    if (!hostileLoss)
                        continue;
                    break;
                case 'shield_absorb':
                    if (!nativeAbsorb || !owner)
                        continue;
                    break;
                case 'shield_depleted':
                    if (!nativeAbsorb || event.shieldRemaining !== 0 || !owner)
                        continue;
                    break;
                case 'native_debuff_apply':
                    if (event.successful !== true || event.hostile !== true || !owner || !alive(target) || target.id === snapshot.actorId)
                        continue;
                    break;
                case 'damage_dealt':
                    if (event.successful !== true || event.hostile !== true || !owner)
                        continue;
                    break;
                case 'heal_received':
                    if (!owner || !finite(event.beforeHp) || event.beforeHp > owner.maxHp)
                        continue;
                    break;
                case 'effective_heal':
                    if (!healValid)
                        continue;
                    break;
                case 'fatal_hit':
                    if (event.hostile !== true || event.scripted !== false || !validHealth(event.owner) || event.owner.id !== snapshot.actorId ||
                        !finite(event.beforeHp) || event.beforeHp <= 0 || event.beforeHp > event.owner.maxHp || event.afterHp !== 0 || event.owner.hp !== 0)
                        continue;
                    break;
                case 'ally_low_hp':
                    if (!alive(target) || !owner || target.id === owner.id || !finite(event.beforeHp) || event.beforeHp > target.maxHp ||
                        event.beforeHp / target.maxHp < .30 || target.hp / target.maxHp >= .30 ||
                        !event.allies?.some(a => a.id === target.id && a.hp === target.hp && a.maxHp === target.maxHp))
                        continue;
                    break;
            }
            const amount = row.trigger === 'resource_spend' ? (0, stat_tree_mastery_math_draft_1.masteryResourceMagnitudeDraft)(row, event.spent ?? 0, resourceCap) : Math.min(row.value, row.cap);
            let used = false;
            if (queueActions.has(row.action)) {
                used = (0, stat_tree_talent_charge_draft_1.primeTalentChargeDraft)(s.charge, now, event.actionSequence, amount, row.durationMs, chargePolicy(row));
            }
            else
                switch (row.action) {
                    case 'stacking_speed':
                        s.queued = Math.min(row.cap, s.queued + amount);
                        s.expiresAt = now + row.durationMs;
                        used = push(row, snapshot.actorId, s.queued, 'fraction');
                        break;
                    case 'damage_reduction':
                        used = !!owner && push(row, owner.id, amount, 'fraction');
                        break;
                    case 'enemy_damage_reduction':
                        used = !!target && push(row, target.id, amount, 'fraction');
                        break;
                    case 'self_shield_max_hp':
                        used = !!owner && push(row, owner.id, Math.floor(owner.maxHp * amount), 'hp');
                        break;
                    case 'self_heal_max_hp':
                        used = !!owner && push(row, owner.id, Math.floor(Math.min(owner.maxHp - owner.hp, owner.maxHp * amount)), 'hp', 0);
                        break;
                    case 'self_heal_missing_hp':
                        used = !!owner && push(row, owner.id, Math.floor((owner.maxHp - owner.hp) * amount), 'hp', 0);
                        break;
                    case 'ally_shield_max_hp': {
                        const ally = event.kind === 'ally_low_hp' ? target : [...(event.allies ?? [])].filter(a => alive(a) && a.id !== snapshot.actorId)
                            .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || order(a.id, b.id))[0];
                        used = !!ally && push(row, ally.id, Math.floor(ally.maxHp * amount), 'hp');
                        break;
                    }
                    case 'overheal_to_shield':
                        used = !!target && push(row, target.id, (0, stat_tree_mastery_math_draft_1.masteryOverhealShieldDraft)(row, event.attemptedHeal, event.effectiveHeal, target.maxHp), 'hp');
                        break;
                    case 'missing_hp_damage_multiplier':
                        used = !!owner && push(row, owner.id, (0, stat_tree_mastery_math_draft_1.masteryMissingHealthBonusDraft)(row, owner.hp, owner.maxHp), 'fraction', 0);
                        break;
                    case 'missing_hp_heal_multiplier':
                        used = !!owner && push(row, owner.id, (0, stat_tree_mastery_math_draft_1.masteryMissingHealthBonusDraft)(row, event.beforeHp, owner.maxHp), 'fraction', 0);
                        break;
                    case 'ramping_periodic_damage':
                        used = push(row, snapshot.actorId, Math.min(row.cap, row.value * Math.max(0, event.tickIndex - 1)), 'fraction', 0);
                        break;
                    case 'cast_penetration':
                        used = !!event.abilityId && push(row, snapshot.actorId, amount, 'fraction', 0, event.abilityId);
                        break;
                    case 'other_skill_cooldown_reduction': {
                        const other = [...(event.cooldowns ?? [])].filter(c => c.nativeOffensive === true && typeof c.abilityId === 'string' && c.abilityId !== event.abilityId &&
                            !/CAPSTONE/i.test(c.abilityId) && integer(c.remainingMs) && c.remainingMs > 0)
                            .sort((a, b) => b.remainingMs - a.remainingMs || order(a.abilityId, b.abilityId))[0];
                        used = !!other && push(row, snapshot.actorId, Math.floor(other.remainingMs * amount), 'milliseconds', 0, other.abilityId);
                        break;
                    }
                    case 'survive_at_one_hp':
                        if (!s.used) {
                            used = push(row, snapshot.actorId, 1, 'survival', 0);
                            if (used)
                                s.used = true;
                        }
                        break;
                }
            if (used) {
                s.readyAt = now + row.cooldownMs;
                s.lastAction = Math.max(s.lastAction, event.actionSequence);
                coverage.get(row.nodeId).acceptedTriggers++;
            }
        }
        const intents = distinctTalentIntentsDraft(emit);
        for (const intent of intents)
            coverage.get(intent.nodeId).positiveIntents++;
        return intents;
    }
    function checkpointRoom(endMs) {
        if (!integer(endMs) || endMs < lastAt)
            throw Error('stat_talent_room_boundary_time');
        const checkpoint = Object.freeze({});
        const carry = rows.map(row => {
            const s = states.get(row.nodeId);
            return Object.freeze({ nodeId: row.nodeId, remainingMs: Math.min(row.cooldownMs, Math.max(0, s.readyAt - endMs)), used: row.action === 'survive_at_one_hp' && s.used });
        });
        roomCheckpoints.set(checkpoint, { token, rows: Object.freeze(carry) });
        return checkpoint;
    }
    function coverageSnapshot() {
        return Object.freeze(rows.map(row => Object.freeze({ nodeId: row.nodeId, action: row.action, trigger: row.trigger, ...coverage.get(row.nodeId) })));
    }
    return Object.freeze({ encounterId: snapshot.encounterId, actorId: snapshot.actorId, revision: snapshot.revision, projection, speedBonus, dispatch, checkpointRoom, coverageSnapshot });
}
