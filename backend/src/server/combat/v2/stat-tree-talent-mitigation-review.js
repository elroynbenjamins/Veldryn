"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.supportsTalentSoloReview = supportsTalentSoloReview;
exports.supportsTalentPartyReview = supportsTalentPartyReview;
exports.issueTalentMitigationReviewAuthority = issueTalentMitigationReviewAuthority;
exports.issueTalentPartyReviewAuthority = issueTalentPartyReviewAuthority;
exports.issueTalentNativeGemReviewAuthority = issueTalentNativeGemReviewAuthority;
exports.authorizeTalentNativeGemPair = authorizeTalentNativeGemPair;
exports.verifyTalentNativeGemEquipment = verifyTalentNativeGemEquipment;
exports.authorizeTalentMitigationReview = authorizeTalentMitigationReview;
const stat_tree_talent_authority_draft_1 = require("./stat-tree-talent-authority-draft");
const stat_tree_talent_runtime_draft_1 = require("./stat-tree-talent-runtime-draft");
const stat_tree_talent_synergy_draft_1 = require("./stat-tree-talent-synergy-draft");
const class_resource_policy_v2_1 = require("./class-resource-policy-v2");
const skill_catalog_1 = require("./skill-catalog");
const stat_tree_talent_barrier_draft_1 = require("./stat-tree-talent-barrier-draft");
const issued = new WeakMap();
const fail = (s) => { throw Error('talent_mitigation_review_' + s); };
const pairs = new Set([
    'damage_taken:damage_reduction', 'damage_taken:queued_damage', 'damage_taken:queued_crit_damage',
    'direct_hit:stacking_speed', 'direct_hit:queued_spender_damage',
    'damage_dealt:missing_hp_damage_multiplier', 'periodic_hit:ramping_periodic_damage',
    'native_debuff_apply:queued_damage', 'native_debuff_apply:queued_crit_damage', 'native_debuff_apply:enemy_damage_reduction',
    'heal_received:missing_hp_heal_multiplier',
    'resource_spend:queued_damage', 'resource_spend:queued_nature_damage', 'resource_spend:self_heal_missing_hp', 'resource_spend:damage_reduction',
    'full_resource_spend:queued_damage', 'full_resource_spend:queued_crit_damage', 'full_resource_spend:cast_penetration',
    'full_resource_spend:queued_nature_damage', 'full_resource_spend:other_skill_cooldown_reduction', 'full_resource_spend:damage_reduction',
    'full_resource_spend:queued_heal_echo',
    'shield_absorb:damage_reduction', 'shield_absorb:queued_crit_damage',
    'shield_depleted:damage_reduction', 'shield_depleted:self_heal_max_hp',
    'resource_spend:self_shield_max_hp', 'full_resource_spend:self_shield_max_hp', 'effective_heal:overheal_to_shield',
]);
function supportsTalentSoloReview(trigger, action) { return pairs.has(trigger + ':' + action); }
const partyPairs = new Set(['resource_spend:ally_shield_max_hp', 'ally_low_hp:ally_shield_max_hp']);
function supportsTalentPartyReview(trigger, action) { return supportsTalentSoloReview(trigger, action) || partyPairs.has(trigger + ':' + action); }
/** The talent runtime was fenced out of production outright while it was a
 * review slice. It is now reachable there only behind its own gate, so the
 * default stays dark and the maths below are untouched: a deployment that
 * does not set SOLO_TALENT_AUTHORITY behaves exactly as before. */
const talentAuthorityBlocked = () => process.env.NODE_ENV === 'production' && process.env.SOLO_TALENT_AUTHORITY !== 'true';
function issueReview(input, allocations, party) {
    if (talentAuthorityBlocked() || input.enemies.length !== 1 || input.initialPlayerState !== undefined || input.enemyDamageProfile !== undefined ||
        (party ? input.players.length < 2 || input.players.length > 4 : input.players.length !== 1))
        return fail('scope');
    const e = input.enemies[0], all = [...input.players, e];
    const duration = input.maxDurationMs ?? 180000, tick = input.tickMs ?? 100;
    if (!Number.isSafeInteger(duration) || duration < 1 || duration > 180000 || !Number.isSafeInteger(tick) || tick < 1 || tick > duration)
        return fail('scope');
    if (e.team !== 'enemies' || e.boss || (e.phases?.length ?? 0) > 0 ||
        new Set(all.map(a => a.id)).size !== all.length || all.some(a => !a.id || a.id.trim() !== a.id || (a.effectGems?.length ?? 0) > 0 || a.alchemyModifiers !== undefined) ||
        input.players.some(p => p.team !== 'players' || p.combatV2?.version !== 2))
        return fail('actor_or_gem_scope');
    if (allocations.length !== input.players.length || new Set(allocations.map(a => a.actorId)).size !== allocations.length ||
        new Set(allocations.map(a => a.characterId)).size !== allocations.length ||
        new Set(allocations.map(a => a.encounterId)).size !== 1)
        return fail('allocation_roster');
    const tokens = input.players.map(p => {
        const allocation = allocations.find(a => a.actorId === p.id);
        if (!allocation || (p.classId !== allocation.classId && p.classId !== skill_catalog_1.CLASS_NAMES_V2[allocation.classId]) || p.level !== allocation.level ||
            p.combatV2?.resource !== class_resource_policy_v2_1.RESOURCE_BY_CLASS_V2[allocation.classId])
            return fail('actor_or_gem_scope');
        const token = (0, stat_tree_talent_authority_draft_1.issueTalentAuthorityDraft)(allocation), snapshot = (0, stat_tree_talent_authority_draft_1.readTalentAuthorityDraft)(token);
        if (snapshot.selectedNodeIds.some(id => id.endsWith(':k')))
            return fail('keystone_requires_gem_review');
        if (snapshot.talents.some(t => !(party ? supportsTalentPartyReview : supportsTalentSoloReview)(t.trigger, t.action)))
            return fail('unsupported_selection');
        return token;
    });
    const authority = Object.freeze({});
    issued.set(authority, { input, fingerprint: JSON.stringify(input), tokens: Object.freeze(tokens) });
    return authority;
}
function issueTalentMitigationReviewAuthority(input, allocation) {
    return issueReview(input, [allocation], false);
}
/** Explicit private roster authority. Every player has one validated allocation,
 * even when empty. Account identity may be shared; character and actor IDs may not. */
function issueTalentPartyReviewAuthority(input, allocations) {
    return issueReview(input, allocations, true);
}
/** Exact opt-in for the existing verified four-player native Gem 2.0 QA.
 * The engine separately validates every opaque enemy, equipment and gem
 * token before touching state. No raw effectGems or Keystone substitutions. */
function issueTalentNativeGemReviewAuthority(input, allocations, pair) {
    if (input.players.length !== 4 || !pair?.gem || !pair.enemy || !pair.equipment)
        return fail('mixed_gem_scope');
    const authority = issueReview(input, allocations, true);
    issued.get(authority).gemPair = Object.freeze({ ...pair });
    return authority;
}
function authorizeTalentNativeGemPair(input, authority, gem, enemy, equipment) {
    if (authority === undefined)
        return false;
    const s = issued.get(authority);
    if (!s || s.input !== input || s.fingerprint !== JSON.stringify(input))
        return fail('identity');
    if (!s.gemPair)
        return false;
    if (talentAuthorityBlocked() || s.gemPair.gem !== gem || s.gemPair.enemy !== enemy || s.gemPair.equipment !== equipment)
        return fail('mixed_gem_identity');
    return true;
}
function verifyTalentNativeGemEquipment(authority, gear) {
    const s = issued.get(authority);
    if (!s?.gemPair || gear.size !== 4)
        return fail('mixed_gem_scope');
    for (const token of s.tokens) {
        const a = (0, stat_tree_talent_authority_draft_1.readTalentAuthorityDraft)(token), g = gear.get(a.actorId);
        if (!g || g.accountId !== a.accountId || g.characterId !== a.characterId || g.revision !== a.revision)
            return fail('mixed_gem_build_identity');
    }
}
const hp = (a) => ({ id: a.definition.id, hp: a.hp, maxHp: a.definition.stats.maxHp });
const native = (a, id) => a.alive && (id === 'BASIC' || a.definition.abilities.some(x => x.id === id)) && (0, stat_tree_talent_runtime_draft_1.eligibleTalentSourceDraft)({ sourceId: id, origin: 'native', eligible: true });
const direct = (a) => a.effects.some(e => e.kind === 'damage' && e.damageType !== 'true');
const contributions = (rows, channel) => rows.filter(r => r.channel === channel && r.unit === 'fraction').map(r => ({ sourceId: r.sourceId, amount: r.amount }));
function authorizeTalentMitigationReview(input, authority) {
    if (authority === undefined)
        return undefined;
    const scope = issued.get(authority);
    if (talentAuthorityBlocked() || !scope || scope.input !== input || scope.fingerprint !== JSON.stringify(input))
        return fail('identity');
    const roster = new Map(scope.tokens.map(token => { const snapshot = (0, stat_tree_talent_authority_draft_1.readTalentAuthorityDraft)(token); const lane = { snapshot, runtime: (0, stat_tree_talent_runtime_draft_1.createTalentRuntimeDraft)(token), sequence: 0 }; return [snapshot.actorId, lane]; }));
    let action = 0, periodicId = 0, active;
    const windows = new Map(), enemyWindows = new Map();
    const bound = new Map();
    const definitions = new Map([...input.players, ...input.enemies].map(a => [a.id, a]));
    // The engine binds its freshly initialized state roster once. Solo manual QA
    // can lazily bind the exact definition objects; party must bind all at once.
    function bindActors(actors) {
        if (bound.size || actors.length !== definitions.size || new Set(actors.map(a => a.definition.id)).size !== actors.length ||
            actors.some(a => definitions.get(a.definition.id) !== a.definition))
            return fail('state_roster');
        for (const a of actors)
            bound.set(a.definition.id, a);
    }
    function known(a) {
        const id = a.definition.id;
        if (definitions.get(id) !== a.definition)
            return false;
        if (!bound.has(id) && input.players.length === 1)
            bound.set(id, a);
        return bound.get(id) === a;
    }
    const allies = () => input.players.map(p => bound.get(p.id)).filter((p) => !!p && p.alive && p.hp > 0);
    const periodic = new WeakMap();
    const nativePools = new Map();
    const barrierEvents = [];
    const barriers = (0, stat_tree_talent_barrier_draft_1.createTalentBarrierLedgerDraft)(e => barrierEvents.push(e));
    let gemSecondaryHp;
    function bindGemProtection(read) {
        if (!scope.gemPair || gemSecondaryHp)
            return fail('mixed_gem_protection_scope');
        gemSecondaryHp = read;
    }
    function secondaryCapacity(now, target) {
        const occupied = gemSecondaryHp?.(now, target) ?? 0;
        if (!Number.isFinite(occupied) || occupied < 0)
            return fail('mixed_gem_protection_amount');
        return Math.max(0, target.definition.stats.maxHp * stat_tree_talent_synergy_draft_1.TALENT_CHANNEL_CAPS.secondary_shield - occupied);
    }
    function reconcileBarrierCapacity(now, target, events) {
        if (gemSecondaryHp && hero(target)) {
            barriers.limitCapacity(now, target.definition.id, secondaryCapacity(now, target));
            flushBarriers(events);
        }
    }
    const hasTalentEffects = [...roster.values()].some(({ snapshot }) => snapshot.talents.length > 0);
    const hasShieldTalents = [...roster.values()].some(({ snapshot }) => snapshot.talents.some(t => t.trigger === 'shield_absorb' || t.trigger === 'shield_depleted' || t.action === 'self_shield_max_hp' || t.action === 'ally_shield_max_hp' || t.action === 'overheal_to_shield'));
    function flushBarriers(events) {
        for (const e of barrierEvents.splice(0))
            events.push({ atMs: e.atMs, type: e.kind === 'granted' ? 'shield' : 'passive_trigger', actorId: e.ownerId, targetId: e.targetId, abilityId: e.sourceId, amount: e.amount, expiresAtMs: e.expiresAt, detail: 'private_qa_mastery:barrier:' + e.kind + ':' + e.remaining });
    }
    const hero = (a) => a.definition.team === 'players' && roster.has(a.definition.id) && known(a);
    const enemy = (a) => a.definition.team === 'enemies' && known(a);
    const current = (a, id) => known(a) && active?.actor === a && active.abilityId === id && native(a, id);
    const hostile = (s, t, id) => current(s, id) && t.alive && ((hero(s) && enemy(t)) || (enemy(s) && hero(t)));
    function observe(now, owner, source, id, kind, extra = {}, explicit) {
        if (!hero(owner) || !known(source) || !native(source, id) || (explicit === undefined && !current(source, id)))
            return [];
        const lane = roster.get(owner.definition.id);
        return lane.runtime.dispatch({ encounterId: lane.snapshot.encounterId, actorId: lane.snapshot.actorId, sourceId: id, origin: 'native', kind,
            sequence: ++lane.sequence, actionSequence: explicit ?? active.id, now, eligible: true, successful: true, owner: hp(owner), abilityId: id, allies: allies().map(hp), ...extra });
    }
    function trace(now, owner, row, amount, events, type = 'passive_trigger') {
        events.push({ atMs: now, type, actorId: owner.definition.id, targetId: row.targetId, abilityId: row.sourceId, amount,
            ...(row.durationMs > 0 ? { expiresAtMs: now + row.durationMs } : {}), detail: 'private_qa_talent:' + row.action });
    }
    function secondary(now, owner, rows, events) {
        const ownerId = owner.definition.id;
        for (const row of rows) {
            if ((row.action === 'damage_reduction' && row.targetId === ownerId) || (row.action === 'enemy_damage_reduction' && row.targetId === input.enemies[0].id)) {
                let map = enemyWindows;
                if (row.action === 'damage_reduction') {
                    map = windows.get(ownerId) ?? new Map();
                    windows.set(ownerId, map);
                }
                map.set(JSON.stringify([ownerId, row.sourceId]), { amount: row.amount, expiresAt: now + row.durationMs, primedAction: active.id });
                trace(now, owner, row, row.amount, events);
            }
            else if (row.action === 'stacking_speed')
                trace(now, owner, row, row.amount, events);
        }
        // Secondary protection lives outside the native pool; never feeds shield resources, reflection or shield-depletion procs.
        const shields = rows.filter(r => r.channel === 'secondary_shield' && r.unit === 'hp');
        const heals = rows.filter(r => r.channel === 'secondary_heal' && r.unit === 'hp');
        if (owner.alive && owner.hp > 0) {
            for (const targetId of new Set([...shields, ...heals].map(r => r.targetId))) {
                const dest = bound.get(targetId);
                if (!dest || !hero(dest) || !dest.alive || dest.hp <= 0)
                    continue;
                const shieldGroup = shields.filter(r => r.targetId === targetId), cap = secondaryCapacity(now, dest);
                for (const effective of (0, stat_tree_talent_synergy_draft_1.talentSynergyBreakdownDraft)(shieldGroup, cap).contributions) {
                    const row = shieldGroup.find(r => r.sourceId === effective.sourceId);
                    barriers.grant(now, ownerId, targetId, row.sourceId, Math.floor(effective.amount), row.durationMs, cap);
                }
                const healGroup = heals.filter(r => r.targetId === targetId);
                for (const effective of (0, stat_tree_talent_synergy_draft_1.talentSynergyBreakdownDraft)(healGroup, dest.definition.stats.maxHp * stat_tree_talent_synergy_draft_1.TALENT_CHANNEL_CAPS.secondary_heal).contributions) {
                    const row = healGroup.find(r => r.sourceId === effective.sourceId);
                    const actual = Math.min(Math.floor(effective.amount), Math.max(0, dest.definition.stats.maxHp - dest.hp));
                    if (actual > 0) {
                        dest.hp += actual;
                        owner.healingDone += actual;
                        trace(now, owner, row, actual, events, 'heal');
                    }
                }
            }
            flushBarriers(events);
        }
        // Use one diminishing budget per actual remaining authored cooldown.
        const cooldowns = rows.filter(r => r.action === 'other_skill_cooldown_reduction' && r.targetId === ownerId && r.unit === 'milliseconds' && r.abilityId);
        for (const id of new Set(cooldowns.map(r => r.abilityId))) {
            const ready = owner.cooldownReadyAt[id] ?? now, remaining = Math.max(0, ready - now);
            const group = cooldowns.filter(r => r.abilityId === id);
            let used = 0;
            for (const effective of (0, stat_tree_talent_synergy_draft_1.talentSynergyBreakdownDraft)(group, remaining * stat_tree_talent_synergy_draft_1.TALENT_CHANNEL_CAPS.other_skill_cooldown_reduction).contributions) {
                const row = group.find(r => r.sourceId === effective.sourceId);
                const actual = Math.min(Math.floor(effective.amount), remaining - used);
                if (actual > 0) {
                    used += actual;
                    trace(now, owner, row, actual, events);
                }
            }
            if (used > 0)
                owner.cooldownReadyAt[id] = ready - used;
        }
    }
    function begin(now, actor, id, events) {
        active = undefined;
        if (!known(actor) || !native(actor, id))
            return;
        active = { actor, abilityId: id, id: ++action, damage: [], nature: [], penetration: [] };
        const ability = actor.definition.abilities.find(a => a.id === id);
        if (!hero(actor) || id !== 'BASIC' && (!ability || !direct(ability)))
            return;
        const rows = observe(now, actor, actor, id, 'offensive_cast', { element: ability?.effects.some(e => e.kind === 'damage' && e.damageType === 'nature') ? 'nature' : undefined });
        active.damage = contributions(rows, 'outgoing_damage');
        active.nature = contributions(rows, 'nature_damage');
        for (const row of rows)
            trace(now, actor, row, row.amount, events);
    }
    function finish(actor, id) { if (active?.actor === actor && active.abilityId === id)
        active = undefined; }
    function spend(now, actor, ability, spent, before, events) {
        if (!hero(actor) || !current(actor, ability.id))
            return;
        const rows = observe(now, actor, actor, ability.id, 'resource_spend', { spent, resourceBefore: before, offensive: direct(ability),
            cooldowns: actor.definition.abilities.map(a => ({ abilityId: a.id, nativeOffensive: native(actor, a.id) && direct(a), remainingMs: Math.max(0, (actor.cooldownReadyAt[a.id] ?? now) - now) })) });
        active.penetration = contributions(rows, 'penetration');
        active.damage.push(...contributions(rows, 'outgoing_damage'));
        for (const row of rows.filter(r => r.channel === 'penetration' || r.channel === 'outgoing_damage'))
            trace(now, actor, row, row.amount, events);
        secondary(now, actor, rows, events);
    }
    function penetration(source, target, id) {
        return hero(source) && hostile(source, target, id) ? (0, stat_tree_talent_synergy_draft_1.talentSynergyTotalDraft)(active.penetration, stat_tree_talent_synergy_draft_1.TALENT_CHANNEL_CAPS.penetration) : 0;
    }
    function hit(now, source, target, id, critical, element, events) {
        if (!hero(source) || !hostile(source, target, id) || element === 'true')
            return { damage: 0, crit: 0 };
        const rows = observe(now, source, source, id, 'direct_hit', { target: hp(target), critical, hostile: true, element });
        const low = observe(now, source, source, id, 'damage_dealt', { target: hp(target), hostile: true, element });
        secondary(now, source, rows, events);
        for (const row of [...rows, ...low].filter(r => r.channel === 'critical_damage' || r.channel === 'outgoing_damage'))
            trace(now, source, row, row.amount, events);
        return { damage: (0, stat_tree_talent_synergy_draft_1.talentSynergyTotalDraft)([...active.damage, ...(element === 'nature' ? active.nature : []), ...contributions(low, 'outgoing_damage')], stat_tree_talent_synergy_draft_1.TALENT_CHANNEL_CAPS.outgoing_damage),
            crit: (0, stat_tree_talent_synergy_draft_1.talentSynergyTotalDraft)(contributions(rows, 'critical_damage'), stat_tree_talent_synergy_draft_1.TALENT_CHANNEL_CAPS.critical_damage) };
    }
    function before(now, source, target, id) {
        if (!enemy(source) || !hostile(source, target, id))
            return 0;
        const rows = [];
        for (const map of [windows.get(target.definition.id), enemyWindows])
            for (const [sourceId, w] of map ?? []) {
                if (w.expiresAt <= now) {
                    map.delete(sourceId);
                    continue;
                }
                if (w.primedAction < active.id)
                    rows.push({ sourceId, amount: w.amount });
            }
        return (0, stat_tree_talent_synergy_draft_1.talentSynergyTotalDraft)(rows, stat_tree_talent_synergy_draft_1.TALENT_CHANNEL_CAPS.damage_reduction);
    }
    function after(now, source, target, id, healthLoss, events) {
        if (!enemy(source) || !hostile(source, target, id) || !Number.isFinite(healthLoss) || healthLoss <= 0 || target.hp <= 0)
            return;
        const beforeHp = Math.min(target.definition.stats.maxHp, target.hp + healthLoss);
        // Capture the original HP transition before any secondary effects. Only a
        // surviving hostile direct hit that actually crosses 30% may alert allies.
        const crossed = beforeHp / target.definition.stats.maxHp >= .30 && target.hp / target.definition.stats.maxHp < .30;
        secondary(now, target, observe(now, target, source, id, 'damage_taken', { healthLoss, hostile: true, target: hp(source) }), events);
        if (crossed)
            for (const owner of allies())
                if (owner !== target)
                    secondary(now, owner, observe(now, owner, source, id, 'ally_low_hp', { target: hp(target), beforeHp, hostile: true }), events);
    }
    function speed(actor, now) { return hero(actor) && actor.alive ? roster.get(actor.definition.id).runtime.speedBonus(now) : 0; }
    function debuff(now, source, target, id, events) {
        if (hero(source) && hostile(source, target, id) && source.definition.abilities.some(a => a.id === id && a.effects.some(e => e.kind === 'debuff')))
            secondary(now, source, observe(now, source, source, id, 'native_debuff_apply', { target: hp(target), hostile: true }), events);
    }
    const nativeHeal = (source, target, id) => hero(source) && hero(target) && target.alive && current(source, id) && source.definition.abilities.some(a => a.id === id && a.effects.some(e => e.kind === 'heal'));
    function healReceived(now, source, target, id, events) {
        if (!nativeHeal(source, target, id))
            return 0;
        const rows = observe(now, target, source, id, 'heal_received', { beforeHp: target.hp });
        for (const row of rows)
            trace(now, target, row, row.amount, events);
        return (0, stat_tree_talent_synergy_draft_1.talentSynergyTotalDraft)(contributions(rows, 'missing_hp_heal_multiplier'), stat_tree_talent_synergy_draft_1.TALENT_CHANNEL_CAPS.missing_hp_heal_multiplier);
    }
    function healed(now, source, target, id, attemptedHeal, effectiveHeal, events) {
        if (nativeHeal(source, target, id))
            secondary(now, source, observe(now, source, source, id, 'effective_heal', { target: hp(target), attemptedHeal, effectiveHeal }), events);
    }
    function registerPeriodic(source, target, p) {
        if (periodic.has(p) || !hero(source) || !hostile(source, target, p.effectId) || p.kind !== 'dot' || p.damageType === 'true' ||
            !source.definition.abilities.some(a => a.id === p.effectId && a.effects.some(e => e.kind === 'dot' && e.damageType !== 'true')))
            return;
        periodic.set(p, { source, target, id: 'talent-dot-' + (++periodicId), tick: 0, lastDue: -1 });
    }
    function periodicHit(now, source, target, p, successful, events) {
        const entry = periodic.get(p);
        if (!entry || entry.source !== source || entry.target !== target || !native(source, p.effectId) || !target.alive || p.nextTickAt <= entry.lastDue)
            return 0;
        entry.lastDue = p.nextTickAt;
        entry.tick++;
        if (!successful)
            return 0; // elapsed missed ticks count, but never activate a proc
        const rows = observe(now, source, source, p.effectId, 'periodic_hit', { target: hp(target), hostile: true, effectId: entry.id, tickIndex: entry.tick, element: p.damageType }, ++action);
        for (const row of rows)
            trace(now, source, row, row.amount, events);
        return (0, stat_tree_talent_synergy_draft_1.talentSynergyTotalDraft)(contributions(rows, 'ramping_periodic_damage'), stat_tree_talent_synergy_draft_1.TALENT_CHANNEL_CAPS.ramping_periodic_damage);
    }
    // Track the original aggregate pool conservatively. Any unobserved mutation
    // invalidates existing native provenance instead of inventing an eligible grant.
    function reconcileNative(nativeBarriers, poolBefore) {
        if (!Number.isFinite(poolBefore) || poolBefore < 0) {
            nativeBarriers.length = 0;
            return false;
        }
        const tracked = nativeBarriers.reduce((sum, row) => sum + row.remaining, 0);
        if (Math.abs(tracked - poolBefore) > 1e-6) {
            nativeBarriers.length = 0;
            if (poolBefore > 0)
                nativeBarriers.push({ remaining: poolBefore, native: false });
        }
        return true;
    }
    function nativeGrant(source, target, id, amount, poolBefore) {
        if (!hero(target) || !Number.isFinite(amount) || amount <= 0)
            return;
        const nativeBarriers = nativePools.get(target.definition.id) ?? [];
        nativePools.set(target.definition.id, nativeBarriers);
        if (!reconcileNative(nativeBarriers, poolBefore))
            return;
        const eligible = hero(source) && current(source, id) && source.definition.abilities.some(a => a.id === id && a.effects.some(e => e.kind === 'shield'));
        nativeBarriers.push({ remaining: amount, native: eligible });
    }
    function nativeAbsorbed(now, source, target, id, amount, poolBefore, originalDirect, events, ownedNative) {
        if (ownedNative !== undefined && !gemSecondaryHp)
            return fail('mixed_gem_protection_scope');
        const owned = ownedNative?.amount ?? 0;
        if (!hero(target) || !Number.isFinite(amount) || amount < 0 || !Number.isFinite(owned) || owned < 0 || amount + owned <= 0)
            return;
        const nativeBarriers = nativePools.get(target.definition.id) ?? [];
        nativePools.set(target.definition.id, nativeBarriers);
        if (!reconcileNative(nativeBarriers, poolBefore))
            return;
        // A mismatch or over-absorption is a provenance failure, never an eligible proc.
        if (amount > poolBefore + 1e-6) {
            nativeBarriers.length = 0;
            return;
        }
        let left = amount, nativeAmount = owned, depleted = ownedNative?.depleted === true && owned > 0;
        for (const row of nativeBarriers) {
            const used = Math.min(left, row.remaining);
            row.remaining -= used;
            left -= used;
            if (row.native && used > 0) {
                nativeAmount += used;
                if (row.remaining <= 1e-7)
                    depleted = true;
            }
        }
        for (let i = nativeBarriers.length - 1; i >= 0; i--)
            if (nativeBarriers[i].remaining <= 1e-7)
                nativeBarriers.splice(i, 1);
        if (!originalDirect || !enemy(source) || !hostile(source, target, id) || target.hp <= 0 || nativeAmount <= 0 || left > 1e-6)
            return;
        secondary(now, target, observe(now, target, source, id, 'shield_absorb', { target: hp(source), hostile: true, nativeShield: true, absorbed: nativeAmount }), events);
        if (depleted)
            secondary(now, target, observe(now, target, source, id, 'shield_depleted', { target: hp(source), hostile: true, nativeShield: true, absorbed: nativeAmount, shieldRemaining: 0 }), events);
    }
    function absorbTalent(now, target, amount, events) {
        if (!hero(target) || !target.alive || target.hp <= 0)
            return 0;
        const absorbed = barriers.absorb(now, target.definition.id, amount);
        flushBarriers(events);
        return absorbed;
    }
    function tick(now, actor, events) {
        if (!hero(actor))
            return;
        barriers.expire(now, id => { const p = bound.get(id); return !!p && p.alive && p.hp > 0; });
        flushBarriers(events);
    }
    function availableShield(now, actor, through = now) { return hero(actor) && actor.alive && actor.hp > 0 ? barriers.available(actor.definition.id, now, through) : 0; }
    return { bindActors, bindGemProtection, reconcileBarrierCapacity, begin, finish, spend, penetration, hit, before, after, speed, debuff, healReceived, healed, registerPeriodic, periodicHit, nativeGrant, nativeAbsorbed, absorbTalent, tick, availableShield, hasShieldTalents, hasTalentEffects, coverage: () => [...roster.values()].flatMap(r => r.runtime.coverageSnapshot()) };
}
