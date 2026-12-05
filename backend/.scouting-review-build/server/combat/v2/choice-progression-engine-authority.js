"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CHOICE_POLICY_VERSION = void 0;
exports.classChoiceTreeV2 = classChoiceTreeV2;
exports.compileChoiceNodesV2 = compileChoiceNodesV2;
exports.prepareChoiceEncounterV2 = prepareChoiceEncounterV2;
exports.authorizeChoiceEngineV2 = authorizeChoiceEngineV2;
exports.choiceDamageMultiplierV2 = choiceDamageMultiplierV2;
/** Private 2.0 choice progression. Nothing here mounts a route or verifies real DB ownership. */
const choice_progression_policy_json_1 = __importDefault(require("./choice-progression-policy.json"));
const enemy_engine_authority_1 = require("./enemy-engine-authority");
const build_contract_1 = require("./build-contract");
const skill_catalog_1 = require("./skill-catalog");
const choice_elemental_equipment_1 = require("./choice-elemental-equipment");
exports.CHOICE_POLICY_VERSION = choice_progression_policy_json_1.default.version;
const channels = ['physical', 'fire', 'ice', 'shadow', 'arcane', 'nature'];
const caps = Object.freeze({ ...choice_progression_policy_json_1.default.caps });
const fail = (reason) => { throw Error('combat_v2_choice_' + reason); };
const id = (v) => typeof v === 'string' && /^[A-Za-z0-9_:-]{1,128}$/.test(v) && !['constructor', 'prototype', '__proto__'].includes(v);
const profiles = choice_progression_policy_json_1.default.classTrees;
const scopedId = (cls, localId) => cls + ':' + localId;
/** One immutable, class-owned graph. Common lattice is content reuse, not a shared player tree. */
function classChoiceTreeV2(classId) {
    if (!Object.hasOwn(build_contract_1.CLASS_ROLES_V2, classId))
        return fail('budget_or_class');
    const profile = profiles[classId], local = new Map(choice_progression_policy_json_1.default.nodes.map(n => [n.id, { ...n, ...profile.overrides[n.id], neighbors: [...n.neighbors] }]));
    for (const [a, b] of profile.links) {
        const one = local.get(a), two = local.get(b);
        if (!one || !two || a === b || one.neighbors.includes(b) || two.neighbors.includes(a))
            return fail('invalid_class_tree');
        one.neighbors.push(b);
        two.neighbors.push(a);
    }
    const nodes = Object.freeze([...local.values()].map(n => Object.freeze({ ...n, id: scopedId(classId, n.id), spoke: (n.spoke + profile.rotationSpokes) % 36, neighbors: Object.freeze(n.neighbors.map(v => scopedId(classId, v))) })));
    return Object.freeze({ classId, version: exports.CHOICE_POLICY_VERSION, name: profile.name, paths: Object.freeze([...profile.paths]), roots: Object.freeze(profile.roots.map(v => scopedId(classId, v))), nodes });
}
const classTrees = new Map(Object.keys(build_contract_1.CLASS_ROLES_V2).map(cls => {
    const tree = classChoiceTreeV2(cls);
    return [cls, { tree, map: new Map(tree.nodes.map(n => [n.id, n])) }];
}));
function compileChoiceNodesV2(classId, level, selected) {
    if (!Object.hasOwn(build_contract_1.CLASS_ROLES_V2, classId) || !Number.isSafeInteger(level) || level < 1 || level > 100 || !Array.isArray(selected) || selected.length > level - 1)
        fail('budget_or_class');
    const { tree, map } = classTrees.get(classId);
    const ids = new Set(selected);
    if (ids.size !== selected.length || selected.some(n => typeof n !== 'string' || !map.has(n)))
        fail('node_identity');
    const reached = new Set(), pending = tree.roots.filter(n => ids.has(n));
    while (pending.length) {
        const n = pending.pop();
        if (reached.has(n))
            continue;
        reached.add(n);
        for (const other of map.get(n).neighbors)
            if (ids.has(other) && !reached.has(other))
                pending.push(other);
    }
    if (reached.size !== ids.size)
        fail('disconnected_nodes');
    const result = Object.create(null);
    for (const n of ids) {
        const row = map.get(n);
        result[row.stat] = Math.min(caps[row.stat], (result[row.stat] ?? 0) + row.amount);
    }
    return Object.freeze(result);
}
const ordinaryIds = (a) => Object.freeze(['BASIC', ...a.abilities.map(x => x.id), ...(a.phases ?? []).map(x => x.id)]);
const brand = Symbol('choice-progression-private');
const issued = new WeakMap();
const get = (nodes, key) => nodes[key] ?? 0;
const mult = (nodes, key) => 1 + get(nodes, key) / 10000;
function applyStats(actor, nodes) {
    if (!Object.keys(nodes).length)
        return actor;
    const s = actor.stats;
    return { ...actor, stats: { ...s, maxHp: (s.maxHp + get(nodes, 'maxHpFlat')) * mult(nodes, 'maxHpBps'), attackPower: s.attackPower + get(nodes, 'attackFlat'), defense: (s.defense + get(nodes, 'defenseFlat')) * mult(nodes, 'defenseBps'), healingPower: (s.healingPower + get(nodes, 'healingPowerFlat')) * mult(nodes, 'healingPowerBps'), accuracy: s.accuracy + get(nodes, 'accuracyFlat'), evasion: s.evasion + get(nodes, 'evasionFlat'), critChance: get(nodes, 'critChanceBps') > 0 ? Math.min(.75, s.critChance + get(nodes, 'critChanceBps') / 10000) : s.critChance, haste: s.haste + get(nodes, 'hasteBps') / 10000 },
        // Ward and shield modifiers combine with the existing verified equipment
        // effects in the same channel, rather than installing a second Ward pass.
        combatV2: { ...actor.combatV2, equipmentEffects: {
                accuracyPp: 0, evasionPp: 0, penetrationPp: 0, hexPotencyPct: 0,
                ...actor.combatV2?.equipmentEffects,
                wardPp: Math.min(1, (actor.combatV2?.equipmentEffects?.wardPp ?? 0) + get(nodes, 'wardBps') / 10000),
                shieldStrengthPct: (actor.combatV2?.equipmentEffects?.shieldStrengthPct ?? 0) + get(nodes, 'shieldStrengthBps') / 10000,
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
        const nodes = compileChoiceNodesV2(p.classId, p.level, p.selectedNodeIds);
        const outgoing = {}, resistance = {};
        const equipment = gear.find(g => g.actorId === a.id);
        for (const ch of channels) {
            outgoing[ch] = ch === 'physical' ? get(nodes, ch + 'DamageBps') : Math.min(choice_elemental_equipment_1.COMBINED_ELEMENTAL_DAMAGE_CAP_BPS, get(nodes, ch + 'DamageBps') + (equipment?.outgoing[ch] ?? 0));
            resistance[ch] = ch === 'physical' ? 0 : Math.min(choice_elemental_equipment_1.COMBINED_ELEMENTAL_RESISTANCE_CAP_BPS, get(nodes, ch + 'ResistanceBps') + (equipment?.resistance[ch] ?? 0));
        }
        profiles.set(a.id, Object.freeze({ outgoing: Object.freeze(outgoing), resistance: Object.freeze(resistance), damageReductionBps: get(nodes, 'damageReductionBps'), retaliationBps: get(nodes, 'retaliationBps'), ordinaryIds: ordinaryIds(a) }));
        return applyStats(a, nodes);
    });
    for (const a of input.enemies) {
        const matches = enemies.filter(e => e.actorId === a.id), e = matches[0];
        if (matches.length !== 1 || !e || a.team !== 'enemies' || !id(e.kitId) || !Number.isSafeInteger(e.revision) || e.revision < 1 || !e.resistanceBps || Object.entries(e.resistanceBps).some(([k, v]) => !channels.includes(k) || k === 'physical' || typeof v !== 'number' || !Number.isSafeInteger(v) || v < -2000 || v > 3000))
            fail('enemy_source');
        profiles.set(a.id, Object.freeze({ outgoing: Object.freeze({}), resistance: Object.freeze({ ...e.resistanceBps }), damageReductionBps: 0, retaliationBps: 0, ordinaryIds: ordinaryIds(a) }));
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
