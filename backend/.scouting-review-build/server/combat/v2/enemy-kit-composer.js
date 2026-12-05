"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ENEMY_V2_KIT_VERSION = void 0;
exports.prepareSoloBossCounterplayKitsV2 = prepareSoloBossCounterplayKitsV2;
exports.prepareSoloEnemyKitsV2 = prepareSoloEnemyKitsV2;
exports.preparePartyEnemyKitsV2 = preparePartyEnemyKitsV2;
exports.verifyPersistedEnemyKitsV2 = verifyPersistedEnemyKitsV2;
exports.verifyPersistedPartyEnemyKitsV2 = verifyPersistedPartyEnemyKitsV2;
const enemy_v2_prototype_1 = require("../enemy-v2-prototype");
const boss_v2_asterfall_prototype_1 = require("../boss-v2-asterfall-prototype");
const boss_v2_regional_prototype_1 = require("../boss-v2-regional-prototype");
const boss_counterplay_asterfall_profile_1 = require("./boss-counterplay-asterfall-profile");
const boss_counterplay_regional_profile_1 = require("./boss-counterplay-regional-profile");
const enemy_engine_authority_1 = require("./enemy-engine-authority");
const enemy_t1_intro_kit_1 = require("./enemy-t1-intro-kit");
exports.ENEMY_V2_KIT_VERSION = 'enemy-kit-composer-v1';
const KIT_TAG = 'enemy-v2:kit:v1';
const permittedBossIds = {
    asterfall: ['BOSS_EXP_ROOT', 'BOSS_EXP_BELL'],
    sunscar: ['BOSS_EXP_SOLAR', 'BOSS_EXP_SPHINX'],
    frostmarch: ['BOSS_EXP_BELLBEAST', 'BOSS_EXP_CANTOR'],
};
function assert(condition, code) {
    if (!condition)
        throw Error('combat_v2_enemy_kit_' + code);
}
const validId = (x) => typeof x === 'string' && x.length > 0 && x.length <= 128 && /^[A-Za-z0-9:_-]+$/.test(x);
const distinct = (ids) => new Set(ids).size === ids.length;
const duplicateAbility = (entry) => {
    const ids = entry.abilities.map(x => x.id);
    const phases = (entry.phases ?? []).map(x => x.id);
    return !distinct(ids) || !distinct(phases);
};
const originalArchetypes = {
    guardian: 'bulwark', bruiser: 'berserker', executioner: 'berserker',
    assassin: 'predator', swarm: 'predator', caster: 'spellcaster',
    hexer: 'hexer', support: 'mender',
};
const baseIsUncompiled = (enemy) => (enemy.team === 'enemies' && enemy.role === 'enemy' && validId(enemy.id) &&
    Array.isArray(enemy.abilities) && Array.isArray(enemy.tags ?? []) &&
    !(enemy.tags ?? []).some(tag => tag === 'combat-v2-enemy' || tag.startsWith('enemy-v2:')) &&
    !enemy.abilities.some(ability => /^ENEMY_V2_|^V2_ENEMY_|^ENEMY_T1_/.test(ability.id)) &&
    !duplicateAbility(enemy));
const clone = (entry) => ({
    ...entry, stats: { ...entry.stats }, tags: [...(entry.tags ?? [])],
    abilities: entry.abilities.map(a => ({ ...a, effects: a.effects.map(e => ({ ...e })), tags: a.tags ? [...a.tags] : undefined })),
    phases: entry.phases?.map((p) => ({ ...p, effects: p.effects.map((e) => ({ ...e })) })),
});
const sortedUnique = (ids) => [...ids].sort();
const clonePreview = (x) => ({
    enemyId: x.enemyId, kind: x.kind, profile: x.profile,
    traitIds: [...x.traitIds], abilityNames: [...x.abilityNames],
    phaseNames: [...x.phaseNames],
});
/** This produces a CANDIDATE only. A trusted transaction must persist it
 * exactly once, then return an authenticated PersistedEnemyKitV2 receipt.
 * It must not be called on retry/replay: load the frozen kit from storage. */
function prepareEnemyKitsForModeV2(enemies, options, mode, bossProfileVersion) {
    assert(options && options.ruleset === enemy_v2_prototype_1.ENEMY_V2_RULESET, 'missing_server_ruleset');
    assert(validId(options.encounterId) && typeof options.serverSeed === 'string' &&
        options.serverSeed.length >= 8 && options.serverSeed.length <= 256, 'invalid_encounter_identity');
    assert(['asterfall', 'sunscar', 'frostmarch'].includes(options.region) &&
        Number.isSafeInteger(options.equipmentTier) &&
        options.equipmentTier >= (mode === 'solo' ? 1 : 2) && options.equipmentTier <= 5, 'unsupported_region_or_tier');
    assert(Array.isArray(enemies) && enemies.length >= 1 && enemies.length <= 4 &&
        enemies.every(baseIsUncompiled) && distinct(enemies.map(e => e.id)), 'unverified_or_already_compiled_enemy');
    const eliteIds = [...(options.eliteEnemyIds ?? [])];
    assert(eliteIds.every(validId) && distinct(eliteIds) &&
        eliteIds.every(id => enemies.some(e => e.id === id && !e.boss)), 'invalid_elite_enemy_ids');
    const bossIds = enemies.filter(e => e.boss === true).map(e => e.id);
    assert(bossIds.length <= 1 && bossIds.every(id => permittedBossIds[options.region].includes(id)), 'boss_requires_regional_profile');
    assert(bossProfileVersion === undefined || (bossProfileVersion === 2 && mode === 'solo' && bossIds.length === 1 && enemies.length === 1), 'invalid_boss_profile_version');
    const names = new Set();
    const preview = [];
    const prepared = enemies.map((base) => {
        let transformed;
        let traitIds = [];
        let kind;
        let profile;
        if (base.boss) {
            kind = 'boss';
            transformed = prepareVersionedBoss(base, options.region, bossProfileVersion);
            profile = options.region + '-boss-v' + (bossProfileVersion ?? 1);
            assert(transformed !== base &&
                (transformed.tags ?? []).some((t) => t.startsWith('enemy-v2:boss-profile:')), 'unrecognized_authored_boss');
            // Both boss prototypes replace phases; preserve pre-existing legacy phases
            // as part of a new-run-only compiled snapshot, never erase authored tells.
            transformed = { ...transformed, phases: [
                    ...(base.phases ?? []).map((p) => ({ ...p, effects: p.effects.map((e) => ({ ...e })) })),
                    ...(transformed.phases ?? []).map((p) => ({ ...p, effects: p.effects.map((e) => ({ ...e })) })),
                ] };
        }
        else {
            kind = eliteIds.includes(base.id) ? 'elite' : 'normal';
            if (options.equipmentTier === 1) {
                const archetype = (0, enemy_t1_intro_kit_1.t1IntroArchetypeV2)(base);
                assert(archetype, 'unsupported_t1_archetype');
                transformed = (0, enemy_t1_intro_kit_1.prepareTierOneIntroEnemyV2)(base);
                profile = (0, enemy_t1_intro_kit_1.introProfileV2)(archetype);
            }
            else {
                const result = (0, enemy_v2_prototype_1.prepareEnemyV2)([base], options);
                transformed = result.enemies[0];
                traitIds = [...(result.preview[0]?.traitIds ?? [])];
                profile = result.preview[0]?.archetype ?? 'unrolled';
            }
        }
        const next = clone(transformed);
        next.tags = [...(next.tags ?? []), KIT_TAG];
        assert(next.team === 'enemies' && next.id === base.id &&
            next.name === base.name && next.role === base.role &&
            next.level === base.level && next.boss === base.boss &&
            !duplicateAbility(next), 'duplicate_or_mutated_enemy_kit');
        // Require every new ability and phase ID to differ from the original;
        // never allow two independent kit compilers to touch a single enemy.
        const baselineIds = new Set(base.abilities.map((a) => a.id));
        const baselinePhases = new Set((base.phases ?? []).map((p) => p.id));
        assert(next.abilities.filter((a) => !baselineIds.has(a.id)).every((a) => !names.has(base.id + ':' + a.id)) &&
            (next.phases ?? []).filter((p) => !baselinePhases.has(p.id)).every((p) => !names.has(base.id + ':phase:' + p.id)), 'duplicate_authored_id');
        for (const a of next.abilities)
            names.add(base.id + ':' + a.id);
        for (const p of next.phases ?? [])
            names.add(base.id + ':phase:' + p.id);
        preview.push({
            enemyId: base.id, kind, traitIds, profile,
            abilityNames: next.abilities.filter((a) => !baselineIds.has(a.id)).map((a) => a.name),
            phaseNames: (next.phases ?? []).filter((p) => !baselinePhases.has(p.id)).map((p) => p.name ?? p.id),
        });
        return next;
    });
    const enemyIds = enemies.map(e => e.id);
    return {
        source: 'unpersisted-candidate-v2',
        kitVersion: exports.ENEMY_V2_KIT_VERSION, ruleset: enemy_v2_prototype_1.ENEMY_V2_RULESET, mode,
        ...(bossProfileVersion === 2 ? { bossProfileVersion } : {}),
        encounterId: options.encounterId, seed: options.serverSeed,
        region: options.region, equipmentTier: options.equipmentTier,
        eliteEnemyIds: sortedUnique(eliteIds), enemyIds, bossIds,
        baseEnemyDigest: (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(enemies),
        preparedEnemyDigest: (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(prepared),
        preparedEnemies: prepared.map(clone), preview: preview.map(clonePreview),
    };
}
function prepareVersionedBoss(base, region, version) {
    if (version === 2)
        return region === 'asterfall' ? (0, boss_counterplay_asterfall_profile_1.prepareAsterfallBossCounterplayV2)(base, enemy_v2_prototype_1.ENEMY_V2_RULESET) : (0, boss_counterplay_regional_profile_1.prepareRegionalBossCounterplayV2)(base, enemy_v2_prototype_1.ENEMY_V2_RULESET);
    return region === 'asterfall' ? (0, boss_v2_asterfall_prototype_1.prepareAsterfallBossV2)(base, enemy_v2_prototype_1.ENEMY_V2_RULESET) : (0, boss_v2_regional_prototype_1.prepareRegionalBossV2)(base, enemy_v2_prototype_1.ENEMY_V2_RULESET);
}
/** Hidden, separate solo-only candidate entry. Ordinary callers still select v1. */
function prepareSoloBossCounterplayKitsV2(enemies, options) {
    return prepareEnemyKitsForModeV2(enemies, options, 'solo', 2);
}
function prepareSoloEnemyKitsV2(enemies, options) { return prepareEnemyKitsForModeV2(enemies, options, 'solo'); }
function preparePartyEnemyKitsV2(enemies, options) { return prepareEnemyKitsForModeV2(enemies, options, 'party'); }
/** Structural proof only; the caller MUST additionally check authoritative
 * persisted ownership, kit digest, receipt revision and combat digest through
 * its authenticated persistence callback before executing combat. */
function verifyPersistedEnemyKitsForModeV2(baseEnemies, snapshot, mode) {
    assert(snapshot && snapshot.source === 'server-persisted-v2' &&
        snapshot.kitVersion === exports.ENEMY_V2_KIT_VERSION && snapshot.ruleset === enemy_v2_prototype_1.ENEMY_V2_RULESET &&
        snapshot.mode === mode && validId(snapshot.encounterId) &&
        typeof snapshot.seed === 'string' && snapshot.seed.length >= 8 && snapshot.seed.length <= 256 &&
        Number.isSafeInteger(snapshot.revision) && snapshot.revision >= 1, 'invalid_stored_kit');
    assert(['asterfall', 'sunscar', 'frostmarch'].includes(snapshot.region) &&
        Number.isSafeInteger(snapshot.equipmentTier) && snapshot.equipmentTier >= (mode === 'solo' ? 1 : 2) &&
        snapshot.equipmentTier <= 5, 'invalid_stored_region_or_tier');
    assert(Array.isArray(baseEnemies) && Array.isArray(snapshot.enemyIds) &&
        Array.isArray(snapshot.preparedEnemies) && Array.isArray(snapshot.bossIds) &&
        Array.isArray(snapshot.eliteEnemyIds) && Array.isArray(snapshot.preview) &&
        baseEnemies.length >= 1 && baseEnemies.length <= 4 &&
        snapshot.enemyIds.length === baseEnemies.length &&
        snapshot.preparedEnemies.length === baseEnemies.length &&
        snapshot.preview.length === baseEnemies.length, 'invalid_stored_kit_size');
    assert(baseEnemies.every(baseIsUncompiled) && distinct(snapshot.enemyIds) &&
        distinct(snapshot.bossIds) && snapshot.bossIds.length <= 1 &&
        distinct(snapshot.eliteEnemyIds) &&
        snapshot.eliteEnemyIds.every((id) => snapshot.enemyIds.includes(id) && !snapshot.bossIds.includes(id)), 'invalid_stored_enemy_membership');
    assert(snapshot.baseEnemyDigest === (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(baseEnemies) &&
        snapshot.preparedEnemyDigest === (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(snapshot.preparedEnemies), 'stored_kit_digest_mismatch');
    assert(snapshot.preview.every((p) => p && typeof p === 'object' && validId(p.enemyId) &&
        ['normal', 'elite', 'boss'].includes(p.kind) &&
        typeof p.profile === 'string' && p.profile.length <= 80 &&
        Array.isArray(p.traitIds) && p.traitIds.length <= 2 &&
        p.traitIds.every((id) => typeof id === 'string' && id.length <= 40) &&
        Array.isArray(p.abilityNames) && p.abilityNames.length <= 32 &&
        Array.isArray(p.phaseNames) && p.phaseNames.length <= 16 &&
        [...p.abilityNames, ...p.phaseNames].every((name) => typeof name === 'string' && name.length > 0 && name.length <= 120)), 'invalid_stored_preview');
    assert(snapshot.enemyIds.every((id, i) => id === baseEnemies[i].id &&
        id === snapshot.preparedEnemies[i].id && id === snapshot.preview[i].enemyId), 'stored_kit_order_mismatch');
    const actualBossIds = snapshot.preparedEnemies.filter((e) => e.boss === true).map((e) => e.id);
    assert(JSON.stringify(actualBossIds) === JSON.stringify(snapshot.bossIds) &&
        snapshot.bossIds.every((id) => permittedBossIds[snapshot.region].includes(id)), 'invalid_stored_boss_profile');
    assert(snapshot.bossProfileVersion === undefined || (snapshot.bossProfileVersion === 2 && mode === 'solo' && actualBossIds.length === 1 && baseEnemies.length === 1), 'invalid_stored_boss_profile_version');
    for (let i = 0; i < baseEnemies.length; i++) {
        const base = baseEnemies[i], next = snapshot.preparedEnemies[i], p = snapshot.preview[i];
        assert(next.team === 'enemies' && next.role === base.role && next.name === base.name &&
            next.level === base.level && next.boss === base.boss &&
            (next.tags ?? []).filter((t) => t === KIT_TAG).length === 1 &&
            !duplicateAbility(next), 'invalid_stored_enemy_identity');
        const baseAbilityIds = new Set(base.abilities.map((a) => a.id));
        const preservedAbilities = next.abilities.filter((a) => baseAbilityIds.has(a.id));
        const basePhaseIds = new Set((base.phases ?? []).map((p) => p.id));
        const preservedPhases = (next.phases ?? []).filter((p) => basePhaseIds.has(p.id));
        assert((0, enemy_engine_authority_1.enemyV2SnapshotDigest)(preservedAbilities) === (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(base.abilities) &&
            (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(preservedPhases) === (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(base.phases ?? []) &&
            (base.tags ?? []).every((tag) => (next.tags ?? []).includes(tag)), 'original_enemy_kit_mutated');
        // Preview names are part of the authoritative encounter contract. A
        // persisted row must not invent an ability/phase that the frozen kit lacks.
        const addedAbilities = next.abilities.filter((a) => !baseAbilityIds.has(a.id)).map((a) => a.name);
        const addedPhases = (next.phases ?? []).filter((p) => !basePhaseIds.has(p.id)).map((p) => p.name ?? p.id);
        assert(JSON.stringify(p.abilityNames) === JSON.stringify(addedAbilities) &&
            JSON.stringify(p.phaseNames) === JSON.stringify(addedPhases), 'stored_preview_mechanics_mismatch');
        if (base.boss)
            assert((0, enemy_engine_authority_1.enemyV2SnapshotDigest)(next.stats) === (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(base.stats), 'boss_base_stats_mutated');
        assert((base.boss === true) === (p.kind === 'boss') &&
            (!base.boss || next.tags?.some((t) => t.startsWith('enemy-v2:boss-profile:'))), 'invalid_stored_enemy_profile');
        if (!base.boss) {
            assert((p.kind === 'normal' || p.kind === 'elite') &&
                p.kind === (snapshot.eliteEnemyIds.includes(base.id) ? 'elite' : 'normal'), 'invalid_stored_elite_kind');
        }
        assert(p.traitIds.length <= (p.kind === 'elite' && snapshot.equipmentTier >= 3 ? 2 : 1) &&
            distinct(p.traitIds), 'invalid_stored_trait_count');
        if (!base.boss && snapshot.equipmentTier === 1) {
            const archetype = (0, enemy_t1_intro_kit_1.t1IntroArchetypeV2)(base);
            assert(archetype && p.profile === (0, enemy_t1_intro_kit_1.introProfileV2)(archetype) && p.traitIds.length === 0, 'invalid_stored_t1_intro_profile');
            const regenerated = (0, enemy_t1_intro_kit_1.prepareTierOneIntroEnemyV2)(base);
            const expected = clone({ ...regenerated, tags: [...(regenerated.tags ?? []), KIT_TAG] });
            assert((0, enemy_engine_authority_1.enemyV2SnapshotDigest)(next) === (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(expected), 'stored_t1_intro_kit_mismatch');
        }
        else if (!base.boss) {
            const actual = (next.tags ?? []).filter((t) => t.startsWith('enemy-v2:trait:'))
                .map((t) => t.slice('enemy-v2:trait:'.length));
            const archetypes = (next.tags ?? []).filter((t) => t.startsWith('enemy-v2:archetype:'))
                .map((t) => t.slice('enemy-v2:archetype:'.length));
            const old = (base.tags ?? []).find((t) => t.startsWith('pve:archetype:'))?.slice('pve:archetype:'.length);
            const group = new Set();
            for (const trait of actual) {
                const spec = enemy_v2_prototype_1.ENEMY_V2_TRAITS[trait];
                assert(spec?.implemented === true, 'stored_unimplemented_trait');
                if (spec.group !== 'control') {
                    assert(!group.has(spec.group), 'stored_incompatible_trait_groups');
                    group.add(spec.group);
                }
            }
            assert(JSON.stringify(actual) === JSON.stringify(p.traitIds) &&
                p.profile === (archetypes[0] ?? 'unrolled') && archetypes.length < 2 &&
                (archetypes.length === 0 || originalArchetypes[old ?? ''] === archetypes[0]), 'stored_trait_evidence_mismatch');
            // Recompose every seeded kit, including unrolled normals. A self-consistent
            // digest is not evidence that the trusted source selected these mechanics.
            const replay = (0, enemy_v2_prototype_1.prepareEnemyV2)([base], { ruleset: enemy_v2_prototype_1.ENEMY_V2_RULESET, serverSeed: snapshot.seed,
                encounterId: snapshot.encounterId, region: snapshot.region, equipmentTier: snapshot.equipmentTier,
                eliteEnemyIds: snapshot.eliteEnemyIds });
            const expected = clone({ ...replay.enemies[0], tags: [...(replay.enemies[0].tags ?? []), KIT_TAG] });
            assert((0, enemy_engine_authority_1.enemyV2SnapshotDigest)(next) === (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(expected), 'stored_seeded_enemy_kit_mismatch');
            assert(JSON.stringify(p.traitIds) === JSON.stringify(replay.preview[0]?.traitIds ?? []) &&
                p.profile === (replay.preview[0]?.archetype ?? 'unrolled'), 'stored_seeded_enemy_preview_mismatch');
        }
        else {
            assert(p.profile === snapshot.region + '-boss-v' + (snapshot.bossProfileVersion ?? 1) &&
                p.traitIds.length === 0 &&
                (next.tags ?? []).filter((t) => t.startsWith('enemy-v2:boss-profile:')).length === 1, 'stored_boss_profile_mismatch');
            // Re-derive the exact stored version, never upgrade an in-flight kit.
            const authored = prepareVersionedBoss(base, snapshot.region, snapshot.bossProfileVersion);
            assert(authored !== base, 'stored_boss_authored_source_unavailable');
            const expected = clone({ ...authored, phases: [...(base.phases ?? []), ...(authored.phases ?? [])], tags: [...(authored.tags ?? []), KIT_TAG] });
            assert((0, enemy_engine_authority_1.enemyV2SnapshotDigest)(next) === (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(expected), 'stored_boss_authored_kit_mismatch');
        }
    }
    return {
        enemies: snapshot.preparedEnemies.map(clone),
        preview: snapshot.preview.map(clonePreview),
    };
}
function verifyPersistedEnemyKitsV2(baseEnemies, snapshot) { return verifyPersistedEnemyKitsForModeV2(baseEnemies, snapshot, 'solo'); }
function verifyPersistedPartyEnemyKitsV2(baseEnemies, snapshot) { return verifyPersistedEnemyKitsForModeV2(baseEnemies, snapshot, 'party'); }
