"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SCOUT_ELITE_COMBAT_RELEASED = void 0;
exports.prepareScoutingEliteCombatReview = prepareScoutingEliteCombatReview;
/** Private elite combat candidate. Uses the existing enemy-kit compiler exactly once.
 * Base must come from an authoritative server catalogue, not a player request.
 * No live encounter registration, settlement or release authorization. */
const scouting_elite_review_1 = require("./scouting-elite-review");
const enemy_v2_prototype_1 = require("../combat/enemy-v2-prototype");
const enemy_kit_composer_1 = require("../combat/v2/enemy-kit-composer");
exports.SCOUT_ELITE_COMBAT_RELEASED = false;
const profiles = {
    SCOUT_ELITE_IRONWOOD: { hp: 1.55, attack: 1.12, defense: 1.08, tier: 1, archetype: 'assassin', name: 'Thornfang Pounce', cast: 1400, cooldown: 15000, target: 'current_target', effects: [{ kind: 'damage', coeff: 1.05, damageType: 'physical' }, { kind: 'dot', coeff: .09, damageType: 'physical', tag: 'bleed', durationMs: 4000, tickMs: 1000, removable: true }], counterplay: 'Interrupt the pounce or sustain through the bleed.' },
    SCOUT_ELITE_MINES: { hp: 1.75, attack: 1.12, defense: 1.20, tier: 2, archetype: 'guardian', name: 'Runestone Carapace', cast: 1600, cooldown: 22000, target: 'self', effects: [{ kind: 'shield', coeff: .55 }], counterplay: 'Interrupt the shell or break the shield.' },
    SCOUT_ELITE_SUNSPINE: { hp: 1.70, attack: 1.16, defense: 1.10, tier: 3, archetype: 'assassin', name: 'Embersting Venom', cast: 1600, cooldown: 17000, target: 'current_target', effects: [{ kind: 'damage', coeff: .85, damageType: 'nature' }, { kind: 'dot', coeff: .13, damageType: 'nature', tag: 'poison', durationMs: 5000, tickMs: 1000, removable: true }], counterplay: 'Interrupt the sting; cleanse or heal the poison.' },
    SCOUT_ELITE_MIRAGE: { hp: 1.65, attack: 1.18, defense: 1.10, tier: 4, archetype: 'hexer', name: 'Prismatic Hex', cast: 1800, cooldown: 18000, target: 'current_target', effects: [{ kind: 'damage', coeff: .90, damageType: 'arcane' }, { kind: 'debuff', tag: 'damage_done', value: -.10, durationMs: 5000, removable: true }], counterplay: 'Interrupt the channel or weather the temporary damage penalty.' },
    SCOUT_ELITE_WHITEPINE: { hp: 1.75, attack: 1.16, defense: 1.12, tier: 5, archetype: 'assassin', name: 'Needlefang Ambush', cast: 1500, cooldown: 16000, target: 'current_target', effects: [{ kind: 'damage', coeff: 1.15, damageType: 'physical' }, { kind: 'dot', coeff: .11, damageType: 'physical', tag: 'bleed', durationMs: 4000, tickMs: 1000, removable: true }], counterplay: 'Interrupt the ambush or shield the hit and cleanse the bleed.' },
    SCOUT_ELITE_WYRMSPINE: { hp: 1.85, attack: 1.18, defense: 1.15, tier: 5, archetype: 'guardian', name: 'Rimewing Breath', cast: 2000, cooldown: 19000, target: 'current_target', effects: [{ kind: 'damage', coeff: 1.20, damageType: 'ice' }, { kind: 'debuff', tag: 'damage_done', value: -.08, durationMs: 5000, removable: true }], counterplay: 'Interrupt the breath or mitigate its damage; recover during the cooldown.' },
};
if (scouting_elite_review_1.SCOUTING_ELITES.length !== Object.keys(profiles).length || scouting_elite_review_1.SCOUTING_ELITES.some(e => !profiles[e.id]))
    throw Error('scout_elite_profile_coverage');
function prepareScoutingEliteCombatReview(input) {
    const elite = scouting_elite_review_1.SCOUTING_ELITES.find(e => e.id === input.eliteId), p = profiles[input.eliteId];
    if (!elite || !p)
        throw Error('scout_elite_unknown');
    if ((0, scouting_elite_review_1.scoutingEliteAccessReview)(elite.id, input.accountId, input.characterId, input.evidence, input.access).status !== 'eligible_review')
        throw Error('scout_elite_access_denied');
    const base = input.loadCanonicalBase(elite.baseEnemyId);
    if (!base || base.id !== elite.baseEnemyId || base.team !== 'enemies' || base.role !== 'enemy' || base.boss || base.phases?.length || base.tags?.some(t => t.startsWith('enemy-v2:') || t === 'combat-v2-enemy') || base.abilities.some(a => /^(ENEMY_V2_|V2_ENEMY_|ENEMY_T1_|SCOUT_ELITE_)/.test(a.id)))
        throw Error('scout_elite_invalid_base');
    const stats = { ...base.stats, maxHp: Math.round(base.stats.maxHp * p.hp), attackPower: Math.round(base.stats.attackPower * p.attack), defense: Math.round(base.stats.defense * p.defense) };
    if (!Object.values(stats).every(Number.isFinite) || stats.maxHp <= 0 || stats.attackPower <= 0 || stats.defense < 0)
        throw Error('scout_elite_invalid_stats');
    const signature = { id: elite.id + '_SIGNATURE', name: p.name, castTimeMs: p.cast, cooldownMs: p.cooldown, priority: 76, target: p.target, interruptible: true, effects: p.effects.map(e => e.kind === 'shield' ? { kind: 'shield', flat: Math.max(1, Math.round(stats.maxHp * .08)) } : { ...e }) };
    const enemy = { ...structuredClone(base), id: elite.id, name: elite.name, level: elite.combatLevel, stats, tags: [...(base.tags ?? []).filter(t => !t.startsWith('pve:archetype:')), 'pve:archetype:' + p.archetype, 'scouting-elite'], abilities: [...structuredClone(base.abilities), signature] };
    const kit = (0, enemy_kit_composer_1.prepareSoloEnemyKitsV2)([enemy], { ruleset: enemy_v2_prototype_1.ENEMY_V2_RULESET, serverSeed: input.serverSeed, encounterId: input.encounterId, region: elite.region.toLowerCase(), equipmentTier: p.tier, eliteEnemyIds: [elite.id] });
    return { baseEnemy: enemy, kit, preview: { eliteId: elite.id, name: elite.name, combatLevel: elite.combatLevel, signature: p.name, counterplay: p.counterplay, mechanics: kit.preview }, mayEnter: false, released: exports.SCOUT_ELITE_COMBAT_RELEASED };
}
