"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CHOICE_POLICY_VERSION = void 0;
exports.prepareChoiceEncounterV2 = prepareChoiceEncounterV2;
exports.authorizeChoiceEngineV2 = authorizeChoiceEngineV2;
exports.choiceEffectFamiliesV2 = choiceEffectFamiliesV2;
exports.choiceDamageMultiplierV2 = choiceDamageMultiplierV2;
/** Private 2.0 choice progression. Nothing here mounts a route or verifies real DB ownership.
 *
 * One tree: the Stat Tree a player saves is the constellation in
 * stat-tree-constellation.generated.ts, and that is the only graph this
 * authority compiles. The earlier 216-node lattice is retired; a source naming
 * its policy version is refused rather than translated, because no conversion
 * of lattice node ids is permitted. */
const stat_tree_constellation_authority_1 = require("./stat-tree-constellation-authority");
const stat_tree_constellation_generated_1 = require("./stat-tree-constellation.generated");
const simplified_speed_policy_1 = require("./simplified-speed-policy");
const enemy_engine_authority_1 = require("./enemy-engine-authority");
const build_contract_1 = require("./build-contract");
const skill_catalog_1 = require("./skill-catalog");
const choice_elemental_equipment_1 = require("./choice-elemental-equipment");
/** The one accepted Stat Tree policy. Kept under its original name so every
 * caller that defaults to it now defaults to the live tree. */
exports.CHOICE_POLICY_VERSION = stat_tree_constellation_authority_1.CONSTELLATION_POLICY_VERSION_V2;
const channels = ['physical', 'fire', 'ice', 'shadow', 'arcane', 'nature'];
const fail = (reason) => { throw Error('combat_v2_choice_' + reason); };
const id = (v) => typeof v === 'string' && /^[A-Za-z0-9_:-]{1,128}$/.test(v) && !['constructor', 'prototype', '__proto__'].includes(v);
const NO_FAMILIES = Object.freeze([]);
const ordinaryIds = (a) => Object.freeze(['BASIC', ...a.abilities.map(x => x.id), ...(a.phases ?? []).map(x => x.id)]);
const brand = Symbol('choice-progression-private');
const issued = new WeakMap();
const get = (nodes, key) => nodes[key] ?? 0;
const mult = (nodes, key) => 1 + get(nodes, key) / 10000;
/** The constellation authors accuracy and evasion in basis points of hit
 * chance; the engine resolves both as ratings over an accuracy scale of 1400,
 * so 100 bps (one percentage point) is 14 rating. The Flat keys are the same
 * stats already in rating. */
const rating = (nodes, stat) => get(nodes, stat + 'Flat') + get(nodes, stat + 'Bps') * 1400 / 10000;
/** Keystones are authored with one penalty each (-2% Speed, -2 Armor, -200 bps
 * Shield Strength and so on). A penalty takes a stat to zero and no further:
 * a character with no Speed to lose simply has none, exactly as the hunt lane's
 * treeSpeedDeltaV2 floors it. Without the floor a legally saved keystone
 * drives the stat negative and the encounter's final-stat boundary refuses
 * the whole fight. */
const floor = (n) => Math.max(0, n);
function applyStats(actor, nodes) {
    if (!Object.keys(nodes).length)
        return actor;
    const s = actor.stats;
    if (actor.tags?.includes(simplified_speed_policy_1.SIMPLIFIED_STAT_TAG_V2)) {
        const meta = actor.combatV2, t = meta?.simplifiedStatTotalsQA, e = meta?.equipmentEffects;
        if (process.env.NODE_ENV === 'production' || !actor.id.startsWith('QA_PLAYER_') || !meta || !t || !e)
            return fail('simplified_actor_scope');
        if (e.evasionPp !== (0, simplified_speed_policy_1.simplifiedSpeedProjectionQA)(t.speed).evasionPp || e.abilityDamagePct !== t.abilityPower || e.forgeHealingPowerPct !== t.abilityPower || e.shieldStrengthPct !== 0)
            return fail('simplified_actor_projection');
        // Existing authenticated selection and original per-channel ceilings
        // remain unchanged; each earned node contributes once. Conversion
        // matches the provisional permanent skill-tree ratio (14 rating = 1%).
        const round = (n) => Math.round(n * 100000) / 100000;
        const speed = round(floor(t.speed + get(nodes, 'hasteBps') / 10000 + rating(nodes, 'evasion') / 1400));
        const abilityPower = round(floor(t.abilityPower + (get(nodes, 'shieldStrengthBps') + get(nodes, 'healingPowerBps')) / 10000));
        if (abilityPower > 1)
            return fail('simplified_output_cap');
        const projected = (0, simplified_speed_policy_1.simplifiedSpeedProjectionQA)(speed), prior = (0, simplified_speed_policy_1.simplifiedSpeedProjectionQA)(t.speed);
        return { ...actor, stats: { ...s, maxHp: Math.max(1, (s.maxHp + get(nodes, 'maxHpFlat')) * mult(nodes, 'maxHpBps')), attackPower: floor(s.attackPower + get(nodes, 'attackFlat')),
                defense: floor(s.defense + get(nodes, 'defenseFlat')) * mult(nodes, 'defenseBps'), healingPower: floor(s.healingPower + get(nodes, 'healingPowerFlat')),
                accuracy: floor(s.accuracy + rating(nodes, 'accuracy')), critChance: get(nodes, 'critChanceBps') > 0 ? Math.min(.75, s.critChance + get(nodes, 'critChanceBps') / 10000) : s.critChance, critMultiplier: Math.max(1, s.critMultiplier + get(nodes, 'critDamageBps') / 10000),
                haste: round(floor(s.haste + projected.haste - prior.haste)) },
            combatV2: { ...meta, simplifiedStatTotalsQA: { speed, abilityPower }, equipmentEffects: { ...e,
                    wardPp: Math.min(1, floor(e.wardPp + get(nodes, 'wardBps') / 10000)), penetrationPp: Math.min(1, floor(e.penetrationPp + get(nodes, 'penetrationBps') / 10000)), evasionPp: projected.evasionPp, abilityDamagePct: abilityPower, forgeHealingPowerPct: abilityPower } } };
    }
    return { ...actor, stats: { ...s, maxHp: Math.max(1, (s.maxHp + get(nodes, 'maxHpFlat')) * mult(nodes, 'maxHpBps')), attackPower: floor(s.attackPower + get(nodes, 'attackFlat')), defense: floor(s.defense + get(nodes, 'defenseFlat')) * mult(nodes, 'defenseBps'), healingPower: floor(s.healingPower + get(nodes, 'healingPowerFlat')) * mult(nodes, 'healingPowerBps'), accuracy: floor(s.accuracy + rating(nodes, 'accuracy')), evasion: floor(s.evasion + rating(nodes, 'evasion')), critChance: get(nodes, 'critChanceBps') > 0 ? Math.min(.75, s.critChance + get(nodes, 'critChanceBps') / 10000) : s.critChance, critMultiplier: Math.max(1, s.critMultiplier + get(nodes, 'critDamageBps') / 10000), haste: floor(s.haste + get(nodes, 'hasteBps') / 10000) },
        // Ward and shield modifiers combine with the existing verified equipment
        // effects in the same channel, rather than installing a second Ward pass.
        combatV2: { ...actor.combatV2, equipmentEffects: {
                accuracyPp: 0, evasionPp: 0, hexPotencyPct: 0,
                ...actor.combatV2?.equipmentEffects,
                wardPp: Math.min(1, floor((actor.combatV2?.equipmentEffects?.wardPp ?? 0) + get(nodes, 'wardBps') / 10000)),
                penetrationPp: Math.min(1, floor((actor.combatV2?.equipmentEffects?.penetrationPp ?? 0) + get(nodes, 'penetrationBps') / 10000)),
                shieldStrengthPct: floor((actor.combatV2?.equipmentEffects?.shieldStrengthPct ?? 0) + get(nodes, 'shieldStrengthBps') / 10000),
            } } };
}
function prepareChoiceEncounterV2(input, players, enemies, verify, gear = []) {
    if (typeof verify !== 'function' || !input || !Array.isArray(input.players) || !Array.isArray(input.enemies) || !input.players.length || !input.enemies.length ||
        input.initialPlayerState && Object.keys(input.initialPlayerState).length > 0 || input.enemyDamageProfile !== undefined || !Array.isArray(players) || !Array.isArray(enemies) || players.length !== input.players.length || enemies.length !== input.enemies.length)
        fail('complete_new_encounter_required');
    const ids = [...input.players, ...input.enemies].map(a => a.id);
    if (ids.some(x => !id(x)) || new Set(ids).size !== ids.length)
        fail('actor_identity');
    const profiles = new Map(), characters = new Set();
    if (!Array.isArray(gear) || gear.some(g => !(0, choice_elemental_equipment_1.isCompiledElementalGearV2)(g)) || new Set(gear.map(g => g.actorId)).size !== gear.length || gear.some(g => !players.some(p => p.actorId === g.actorId && p.characterId === g.characterId)))
        fail('gear_identity');
    const compiled = input.players.map(a => {
        const matches = players.filter(p => p.actorId === a.id);
        const p = matches[0];
        if (matches.length !== 1 || !p || !id(p.accountId) || !id(p.characterId) || characters.has(p.characterId) || !Number.isSafeInteger(p.revision) || p.revision < 1 || a.team !== 'players' || a.combatV2?.version !== 2 ||
            !Object.hasOwn(build_contract_1.CLASS_ROLES_V2, p.classId) || a.role !== build_contract_1.CLASS_ROLES_V2[p.classId] || a.classId !== skill_catalog_1.CLASS_NAMES_V2[p.classId] && a.classId !== p.classId || a.level !== p.level)
            fail('player_source');
        characters.add(p.characterId);
        if (p.policyVersion !== exports.CHOICE_POLICY_VERSION)
            fail('policy_version');
        if (p.treeLevel !== undefined && (!Number.isSafeInteger(p.treeLevel) || p.treeLevel < 1))
            fail('player_source');
        const treeLevel = p.treeLevel ?? p.level;
        const nodes = (0, stat_tree_constellation_authority_1.compileConstellationV2)(p.classId, treeLevel, p.selectedNodeIds);
        // Same selection, compiled through the stat path first: a build the stat
        // compiler rejects has already thrown, so it can grant no family either.
        const effectFamilies = (0, stat_tree_constellation_authority_1.compileConstellationEffectFamiliesV2)(p.classId, treeLevel, p.selectedNodeIds);
        const outgoing = {}, resistance = {};
        const equipment = gear.find(g => g.actorId === a.id);
        for (const ch of channels) {
            outgoing[ch] = ch === 'physical' ? get(nodes, ch + 'DamageBps') : Math.min(choice_elemental_equipment_1.COMBINED_ELEMENTAL_DAMAGE_CAP_BPS, get(nodes, ch + 'DamageBps') + (equipment?.outgoing[ch] ?? 0));
            resistance[ch] = ch === 'physical' ? 0 : Math.min(choice_elemental_equipment_1.COMBINED_ELEMENTAL_RESISTANCE_CAP_BPS, get(nodes, ch + 'ResistanceBps') + (equipment?.resistance[ch] ?? 0));
        }
        profiles.set(a.id, Object.freeze({ outgoing: Object.freeze(outgoing), resistance: Object.freeze(resistance), damageReductionBps: get(nodes, 'damageReductionBps'), retaliationBps: get(nodes, 'retaliationBps'), ordinaryIds: ordinaryIds(a), effectFamilies, effectGrade: stat_tree_constellation_generated_1.KEYSTONE_EFFECT_GRADE_V2 }));
        return applyStats(a, nodes);
    });
    for (const a of input.enemies) {
        const matches = enemies.filter(e => e.actorId === a.id), e = matches[0];
        if (matches.length !== 1 || !e || a.team !== 'enemies' || !id(e.kitId) || !Number.isSafeInteger(e.revision) || e.revision < 1 || !e.resistanceBps || Object.entries(e.resistanceBps).some(([k, v]) => !channels.includes(k) || k === 'physical' || typeof v !== 'number' || !Number.isSafeInteger(v) || v < -2000 || v > 3000))
            fail('enemy_source');
        profiles.set(a.id, Object.freeze({ outgoing: Object.freeze({}), resistance: Object.freeze({ ...e.resistanceBps }), damageReductionBps: 0, retaliationBps: 0, ordinaryIds: ordinaryIds(a), effectFamilies: NO_FAMILIES, effectGrade: stat_tree_constellation_generated_1.KEYSTONE_EFFECT_GRADE_V2 }));
    }
    const final = { ...input, players: compiled }, digest = (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(final);
    const effectDigest = (0, enemy_engine_authority_1.enemyV2SnapshotDigest)({ version: exports.CHOICE_POLICY_VERSION, players, enemies, gear, profiles: [...profiles.entries()] });
    let verified = false;
    try {
        verified = verify(input, players, enemies, digest, gear, effectDigest) === true;
    }
    catch { }
    if (!verified)
        fail('unverified_source');
    // Scope freezes the compiled digest and derived values, not mutable client input.
    const token = Object.freeze({ [brand]: true });
    issued.set(token, Object.freeze({ digest, profiles }));
    return { input: final, authority: token };
}
function authorizeChoiceEngineV2(input, token) {
    if (token === undefined)
        return new Map();
    const scope = token && issued.get(token);
    if (!scope || scope.digest !== (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(input))
        return fail('invalid_authority');
    return new Map(scope.profiles);
}
/** Keystone effect families an authorized actor's build grants, sorted, each
 * one copy at KEYSTONE_EFFECT_GRADE_V2. Reads only the frozen token scope. */
function choiceEffectFamiliesV2(profiles, actorId) {
    return { families: profiles.get(actorId)?.effectFamilies ?? NO_FAMILIES, grade: stat_tree_constellation_generated_1.KEYSTONE_EFFECT_GRADE_V2 };
}
function choiceDamageMultiplierV2(profiles, sourceId, targetId, type, abilityId) {
    // Use exact original ability/phase IDs from the frozen source, not a broad
    // V2_ prefix: genuine enemy abilities may start V2_ENEMY_. Generated
    // counters, gems and other secondary effects never appear in this list.
    const profile = profiles.get(sourceId);
    if (!profile?.ordinaryIds.includes(abilityId) || abilityId.startsWith('V2_CAPSTONE') || abilityId.startsWith('V2_PASSIVE') || abilityId.startsWith('V2_COUNTER') || abilityId.startsWith('V2_EQUIPMENT') || abilityId.startsWith('GEM_') || abilityId.startsWith('COMPANION_'))
        return 1;
    // Untyped ordinary authored damage already uses physical mitigation and
    // bypasses Ward. Give it the same passive treatment as explicit physical.
    const resolved = type ?? 'physical';
    if (!channels.includes(resolved))
        return 1;
    const ch = resolved;
    return (1 + (profiles.get(sourceId)?.outgoing[ch] ?? 0) / 10000) * (1 - (profiles.get(targetId)?.resistance[ch] ?? 0) / 10000) * (1 - (profiles.get(targetId)?.damageReductionBps ?? 0) / 10000);
}
