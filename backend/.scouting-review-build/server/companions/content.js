"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.COMPANION_TRIAL_ROTATION_ANCHOR = exports.COMPANION_TRIAL_ROTATIONS = exports.COMPANION_SPECIAL_CHALLENGES = exports.COMPANION_CODEX_MILESTONES = exports.COMPANION_PROVING_GROUNDS = exports.companionMission = exports.COMPANION_MISSIONS = exports.COMPANION_WEEKLY_CHALLENGES = exports.COMPANION_MONTHLY_COMPLETION_REWARD = exports.companionTrialReward = exports.companionTrialFloorModifiers = exports.companionTrialEnemyScale = exports.companionTrialRecommendedPower = exports.COMPANION_TRIAL_MITIGATION_CONSTANT = exports.COMPANION_TRIAL_ENEMY_GROWTH = exports.COMPANION_TRIAL_RECOMMENDED_POWER_END = exports.COMPANION_TRIAL_RECOMMENDED_POWER_START = exports.COMPANION_TRIAL_BOSS_INTERVAL = exports.COMPANION_TRIAL_FLOOR_COUNT = exports.COMPANION_TRIAL_MODIFIERS = exports.COMPANION_SYNERGY_COMBAT_CAP = exports.COMPANION_TECHNIQUE_SWITCH_COST = exports.COMPANION_EXPEDITION_BONUS_CHANCE_CAP = exports.COMPANION_EXPEDITION_PEN_DURATION_REDUCTION = exports.COMPANION_EXPEDITION_GRADE_THRESHOLDS = exports.COMPANION_EXPEDITION_BOND_RATE = exports.COMPANION_MAX_XP_WEEKLY_ESSENCE_CAP = exports.COMPANION_MAX_XP_ESSENCE_RATE = exports.COMPANION_DUPLICATE_ESSENCE = exports.COMPANION_RARITY_MAX_LEVEL = exports.COMPANION_RARITY_TARGET = exports.companionTechnique = exports.companionTechniques = exports.COMPANION_TECHNIQUES = exports.COMPANION_TECHNIQUE_UNLOCK = exports.companionServerDefinition = exports.COMPANION_SERVER_DEFINITIONS = void 0;
exports.companionTrialRotationIndex = companionTrialRotationIndex;
exports.companionTrialRotation = companionTrialRotation;
exports.companionTrialSeasonDefinition = companionTrialSeasonDefinition;
const companion_affinity_catalog_1 = require("../../shared/companion-affinity-catalog");
const raw = [
    ['UNIT_001', 'Ironwood Hound', 'damage', 'standard', 'REG_001', 180, 22, 12, 2, 'damage', 1.00], ['UNIT_002', 'Runebound Sentry', 'tank', 'standard', 'REG_001', 260, 14, 24, 2.6, 'shield', .06], ['UNIT_003', 'Silverbrook Sprite', 'support', 'standard', 'REG_001', 150, 12, 10, 2.2, 'heal', .04],
    ['UNIT_004', 'Briarhorn Cub', 'damage', 'rare', 'REG_001', 230, 25, 18, 2.4, 'damage', 1.20], ['UNIT_005', 'Lantern Wisp', 'support', 'rare', 'REG_001', 145, 18, 11, 2, 'interrupt', .55], ['UNIT_006', 'Oathbound Page', 'tank', 'rare', 'REG_001', 290, 16, 25, 2.8, 'shield', .05],
    ['UNIT_007', 'Gloamknife Shade', 'damage', 'elite', 'REG_001', 155, 29, 10, 1.7, 'damage', 1.45], ['UNIT_008', 'Dawnwing', 'support', 'elite', 'REG_001', 180, 14, 14, 2.3, 'shield', .04], ['UNIT_009', 'Echo Stalker', 'damage', 'elite', 'REG_001', 175, 27, 13, 1.9, 'damage', 1.25],
    ['UNIT_010', 'Forge Automaton', 'damage', 'rare', 'REG_001', 205, 26, 20, 2.9, 'damage', 1.35], ['UNIT_011', "Veyren's Memory", 'support', 'elite', 'REG_001', 190, 21, 16, 2.4, 'damage', .85], ['UNIT_012', 'Oathglass Knightling', 'support', 'prestige', 'REG_001', 220, 23, 21, 2.2, 'utility', .25],
    ['UNIT_013', 'Dune Stalker', 'damage', 'rare', 'REG_SUNSCAR', 190, 27, 15, 2.2, 'damage', 1.10], ['UNIT_014', 'Oasis Djinnling', 'support', 'elite', 'REG_SUNSCAR', 205, 18, 15, 2.2, 'heal', .05], ['UNIT_015', 'Solar Scarab', 'tank', 'elite', 'REG_SUNSCAR', 205, 18, 25, 2.2, 'shield', .05], ['UNIT_016', "Tyrant's Heir", 'tank', 'prestige', 'REG_SUNSCAR', 225, 18, 25, 2.2, 'shield', .06],
    ['UNIT_017', 'Rime Wolf Pup', 'damage', 'rare', 'REG_FROSTMARCH', 190, 27, 15, 2.2, 'damage', 1.10], ['UNIT_018', 'Bell Sprite', 'support', 'elite', 'REG_FROSTMARCH', 205, 18, 15, 2.2, 'heal', .05], ['UNIT_019', 'Choir Golem', 'tank', 'elite', 'REG_FROSTMARCH', 205, 18, 25, 2.2, 'shield', .05], ['UNIT_020', 'Wyrm Echo', 'damage', 'prestige', 'REG_FROSTMARCH', 225, 27, 15, 2.2, 'damage', 1.18],
    ['UNIT_021', 'Obsidian Drakelet', 'damage', 'rare', 'REG_ASHLANDS', 190, 27, 15, 2.2, 'damage', 1.10], ['UNIT_022', 'Forge Custodian', 'tank', 'elite', 'REG_ASHLANDS', 205, 18, 25, 2.2, 'shield', .05], ['UNIT_023', 'Primal Spark', 'damage', 'elite', 'REG_ASHLANDS', 205, 27, 15, 2.2, 'damage', 1.14], ['UNIT_024', 'Regent Shade', 'support', 'prestige', 'REG_ASHLANDS', 225, 18, 15, 2.2, 'heal', .06],
    ['GUILD_UNIT_001', 'Stormwatch Sentinel', 'tank', 'elite', 'GUILD_TOKEN_SHOP', 205, 18, 25, 2.2, 'mitigation', .07],
    ['GUILD_UNIT_002', 'Oathbound Seeker', 'damage', 'elite', 'GUILD_TOKEN_SHOP', 205, 27, 15, 2.0, 'damage', 1.08],
    ['GUILD_UNIT_003', 'Dawncall Herald', 'support', 'elite', 'GUILD_TOKEN_SHOP', 205, 18, 15, 2.2, 'utility', .05],
    ['EVT_UNIT_001', 'Keeper of First Dawn', 'support', 'elite', 'EVENT_TURNING_OF_THE_AGE', 205, 18, 15, 2.2, 'utility', .05],
    ['EVT_UNIT_002', 'Vowbound Cherub', 'support', 'prestige', 'EVENT_HEARTBOND_FESTIVAL', 225, 18, 15, 2.2, 'utility', .05],
    ['EVT_UNIT_003', 'Bloomwarden', 'tank', 'elite', 'EVENT_BLOOMWAKE', 205, 18, 24, 2.2, 'mitigation', .06],
    ['EVT_UNIT_004', 'Suncrest Champion', 'damage', 'prestige', 'EVENT_SUNCREST_GAMES', 225, 28, 15, 2.2, 'damage', 1.08],
    ['EVT_UNIT_005', 'Astral Wayfarer', 'damage', 'elite', 'EVENT_STARFALL_NIGHTS', 205, 25, 15, 2.2, 'damage', 1.08],
    ['EVT_UNIT_006', 'Harvest Guardian', 'tank', 'elite', 'EVENT_HARVESTWAKE', 205, 18, 24, 2.2, 'mitigation', .06],
    ['EVT_UNIT_007', 'Veil Hound', 'damage', 'elite', 'EVENT_VEILBREAK', 205, 25, 15, 2.2, 'damage', 1.08],
    ['EVT_UNIT_008', 'Hollow Knightling', 'tank', 'elite', 'EVENT_VEILBREAK', 205, 18, 24, 2.2, 'mitigation', .07],
    ['EVT_UNIT_011', 'Lantern Keeper', 'support', 'elite', 'EVENT_VEILBREAK', 205, 18, 15, 2.2, 'utility', .05],
    ['EVT_UNIT_009', 'Frostbell Herald', 'support', 'elite', 'EVENT_FROSTFALL_FESTIVAL', 205, 18, 15, 2.2, 'heal', .05],
    ['EVT_UNIT_012', 'Rimeshard Wolverine', 'damage', 'elite', 'EVENT_FROSTFALL_FESTIVAL', 205, 25, 15, 2.0, 'damage', 1.06],
    ['EVT_UNIT_013', 'Hearthguard Ram', 'tank', 'elite', 'EVENT_FROSTFALL_FESTIVAL', 215, 18, 24, 2.4, 'shield', .052],
    ['EVT_UNIT_010', 'Caravan Sentinel', 'support', 'elite', 'EVENT_MERCHANT_GUILD_FESTIVAL', 205, 18, 15, 2.2, 'utility', .05],
];
const COMPANION_IDENTITY_PROFILES = {
    // Existing Asterfall companions have gameplay identities, not only generic role actives.
    // Keep these modest: rarity and investment remain the source of total power.
    UNIT_001: { activeName: 'Hamstring Pounce', activeDamageMultiplier: 1.04, activeExecuteBonus: .05, activeCooldownMultiplier: .97, bond: { activeExecuteBonus: .04, activeCooldownMultiplier: .96 } },
    UNIT_002: { activeName: 'Rune Brace', activeShieldMultiplier: 1.05, activeReflectPct: .015, bond: { activeShieldMultiplier: 1.04, activeReflectPct: .02 } },
    UNIT_003: { activeName: 'Silver Current', activeHealMultiplier: 1.07, activeCooldownMultiplier: .94, bond: { activeHealMultiplier: 1.05 } },
    UNIT_004: { activeName: 'Briar Charge', activeDamageMultiplier: 1.06, bond: { activeDamageMultiplier: 1.04 } },
    UNIT_005: { activeName: 'Lantern Snuff', activeCooldownMultiplier: .92, hasteBonus: .015, bond: { activeCooldownMultiplier: .94 } },
    UNIT_006: { activeName: "Page's Vow", activeShieldMultiplier: 1.09, bond: { activeShieldMultiplier: 1.05 } },
    UNIT_007: { activeName: 'Gloamstep', activeDamageMultiplier: 1.03, activeExecuteBonus: .10, bond: { activeExecuteBonus: .05 } },
    UNIT_008: { activeName: 'Dawn Pinion', activeShieldMultiplier: 1.08, activeCooldownMultiplier: .97, bond: { activeShieldMultiplier: 1.06 } },
    UNIT_009: { activeName: 'Echo Rend', activeDamageMultiplier: 1.07, bond: { activeDamageMultiplier: 1.035 } },
    UNIT_010: { activeName: 'Siege Bolt', activeDamageMultiplier: 1.08, activeCooldownMultiplier: 1.04, bond: { activeDamageMultiplier: 1.05 } },
    UNIT_011: { activeName: 'Memory Command', activeDamageMultiplier: 1.04, bond: { activeCooldownMultiplier: .96 } },
    UNIT_012: { activeName: 'Oathglass Reflection', utilityMultiplier: 1.10, activeCooldownMultiplier: .96, bond: { utilityMultiplier: 1.04 } },
    UNIT_013: { activeName: 'Venom Pounce', basicDamageMultiplier: 1.02, activeDamageMultiplier: 1.04, activeExecuteBonus: .05, hasteBonus: .015, bond: { activeExecuteBonus: .03, hasteBonus: .01 } },
    UNIT_014: { activeName: 'Mirage Spring', activeHealMultiplier: 1.12, activeCooldownMultiplier: .95, hasteBonus: .02, bond: { activeHealMultiplier: 1.08, hasteBonus: .02 } },
    UNIT_015: { activeName: 'Solar Carapace', activeShieldMultiplier: 1.15, activeReflectPct: .08, defenseMultiplier: 1.02, bond: { activeReflectPct: .04, defenseMultiplier: 1.02 } },
    UNIT_016: { activeName: 'Crownward', activeShieldMultiplier: 1.12, defenseMultiplier: 1.04, basicDamageMultiplier: 1.03, bond: { activeShieldMultiplier: 1.06, defenseMultiplier: 1.02 } },
    UNIT_017: { activeName: 'Rimefang Rush', activeDamageMultiplier: 1.04, activeExecuteBonus: .06, hasteBonus: .02, bond: { activeExecuteBonus: .03, activeCooldownMultiplier: .96 } },
    UNIT_018: { activeName: 'Resonant Chime', activeHealMultiplier: 1.08, activeCooldownMultiplier: .90, hasteBonus: .015, bond: { activeHealMultiplier: 1.05, hasteBonus: .02 } },
    UNIT_019: { activeName: 'Choir Ward', activeShieldMultiplier: 1.10, defenseMultiplier: 1.05, basicDamageMultiplier: 1.04, bond: { defenseMultiplier: 1.02, activeShieldMultiplier: 1.05 } },
    UNIT_020: { activeName: "Wyrm's Verdict", activeDamageMultiplier: 1.08, activeExecuteBonus: .07, bond: { activeDamageMultiplier: 1.04, activeCooldownMultiplier: .96 } },
    UNIT_021: { activeName: 'Obsidian Rend', activeDamageMultiplier: 1.06, basicDamageMultiplier: 1.04, hasteBonus: .01, bond: { activeExecuteBonus: .04 } },
    UNIT_022: { activeName: 'Forge Barrier', activeShieldMultiplier: 1.13, defenseMultiplier: 1.04, activeReflectPct: .05, bond: { activeReflectPct: .04 } },
    UNIT_023: { activeName: 'Primal Arc', activeDamageMultiplier: 1.06, hasteBonus: .03, activeCooldownMultiplier: .96, bond: { activeDamageMultiplier: 1.03 } },
    UNIT_024: { activeName: "Regent's Decree", activeHealMultiplier: 1.08, activeCooldownMultiplier: .94, hasteBonus: .02, defenseMultiplier: 1.02, bond: { activeHealMultiplier: 1.05, defenseMultiplier: 1.02 } },
    GUILD_UNIT_001: { activeName: 'Stormwatch Aegis', mitigationMultiplier: 1.12, defenseMultiplier: 1.04, bond: { mitigationMultiplier: 1.06, defenseMultiplier: 1.02 } },
    GUILD_UNIT_002: { activeName: 'Oathstrike', activeDamageMultiplier: 1.06, activeExecuteBonus: .055, bond: { activeExecuteBonus: .025 } },
    GUILD_UNIT_003: { activeName: 'Dawncall', utilityMultiplier: 1.06, hasteBonus: .018, bond: { utilityMultiplier: 1.04 } },
    EVT_UNIT_001: { activeName: 'First Dawn', utilityMultiplier: 1.08, activeHealMultiplier: 1.05, activeCooldownMultiplier: .95, hasteBonus: .02, bond: { utilityMultiplier: 1.04, hasteBonus: .01 } },
    EVT_UNIT_002: { activeName: 'Vow Link', utilityMultiplier: 1.06, activeHealMultiplier: 1.12, defenseMultiplier: 1.02, bond: { activeHealMultiplier: 1.05, defenseMultiplier: 1.02 } },
    EVT_UNIT_003: { activeName: 'Living Bastion', mitigationMultiplier: 1.12, defenseMultiplier: 1.04, bond: { mitigationMultiplier: 1.06, defenseMultiplier: 1.02 } },
    EVT_UNIT_004: { activeName: 'Solar Momentum', activeDamageMultiplier: 1.08, activeExecuteBonus: .05, hasteBonus: .01, bond: { activeDamageMultiplier: 1.04 } },
    EVT_UNIT_005: { activeName: 'Starfall Mark', activeDamageMultiplier: 1.06, activeCooldownMultiplier: .94, hasteBonus: .02, bond: { activeExecuteBonus: .04 } },
    EVT_UNIT_006: { activeName: 'Harvest Bulwark', mitigationMultiplier: 1.10, defenseMultiplier: 1.04, bond: { mitigationMultiplier: 1.05, defenseMultiplier: 1.02 } },
    EVT_UNIT_007: { activeName: 'Veil Rend', activeDamageMultiplier: 1.06, activeExecuteBonus: .07, hasteBonus: .01, bond: { activeExecuteBonus: .03 } },
    EVT_UNIT_008: { activeName: 'Gravebell Ward', mitigationMultiplier: 1.12, defenseMultiplier: 1.04, activeCooldownMultiplier: .96, bond: { mitigationMultiplier: 1.05, defenseMultiplier: 1.02 } },
    EVT_UNIT_011: { activeName: 'Lantern Grace', utilityMultiplier: 1.06, activeHealMultiplier: 1.08, activeCooldownMultiplier: .94, hasteBonus: .025, bond: { activeHealMultiplier: 1.05, hasteBonus: .01 } },
    EVT_UNIT_009: { activeName: 'Frostbell Cycle', activeHealMultiplier: 1.05, activeCooldownMultiplier: .88, hasteBonus: .01, bond: { activeHealMultiplier: 1.04 } },
    EVT_UNIT_012: { activeName: 'Rimeshard Mark', activeDamageMultiplier: 1.03, hasteBonus: .01, bond: { activeDamageMultiplier: 1.03 } },
    EVT_UNIT_013: { activeName: 'Hearthguard Aegis', activeShieldMultiplier: .98, activeReflectPct: .10, defenseMultiplier: 1.01, bond: { activeReflectPct: .05, activeShieldMultiplier: 1.04 } },
    EVT_UNIT_010: { activeName: 'Caravan Formation', utilityMultiplier: 1.05, activeHealMultiplier: 1.05, defenseMultiplier: 1.02, hasteBonus: .02, bond: { activeCooldownMultiplier: .96 } },
};
const cooldown = (rarity, role) => 1000 * (role === 'damage' ? (rarity === 'prestige' ? 18 : 20) : rarity === 'prestige' ? 22 : 24);
const target = (role, kind) => kind === 'damage' ? { assistTarget: 'current_target', standaloneTarget: 'current_target' } : kind === 'interrupt' ? { assistTarget: 'interruptible_casting_enemy', standaloneTarget: 'interruptible_casting_enemy' } : role === 'tank' ? { assistTarget: 'owner', standaloneTarget: 'self' } : { assistTarget: 'owner', standaloneTarget: 'lowest_hp_ally' };
const effect = (kind) => kind === 'damage' ? 'damage' : kind === 'shield' ? 'shield' : kind === 'interrupt' ? 'interrupt' : kind === 'heal' ? 'heal' : kind === 'mitigation' ? 'mitigation' : 'utility';
exports.COMPANION_SERVER_DEFINITIONS = raw.map(([id, name, role, rarity, originId, hp, power, defense, attackSpeed, kind, coeff]) => ({
    id, name, role, rarity, affinity: (0, companion_affinity_catalog_1.companionAffinityById)(id), originId, baseStats: { hp, power, defense, attackSpeed }, tags: [role, rarity, originId, (0, companion_affinity_catalog_1.companionAffinityById)(id), `affinity:${(0, companion_affinity_catalog_1.companionAffinityById)(id)}`],
    active: { id: `${id}_ACTIVE`, name: COMPANION_IDENTITY_PROFILES[id]?.activeName ?? `${name} Signature`, cooldownMs: cooldown(rarity, role), baseCoeff: coeff, perLevelCoeff: kind === 'damage' ? .004 : .0006, effectKind: effect(kind), targeting: target(role, kind) },
    identity: COMPANION_IDENTITY_PROFILES[id],
    visual: rarity === 'prestige' ? { rarityFrame: 'prestige', summonEffect: 'prestige_summon', idleEffect: 'prestige_idle', profileFrame: 'prestige_profile', masteryMarker: 'prestige_mastery', nameplateTreatment: 'prestige_nameplate', animationRef: `${id}_prestige_entry`, rarityIcon: '★', rarityLabel: 'Prestige', accessibilityLabel: 'Prestige combat companion. Star rarity icon and ornate structured frame.', reducedMotionFallback: 'prestige_static_entry' } : rarity === 'elite' ? { rarityFrame: 'elite', summonEffect: 'elite_summon', masteryMarker: 'elite_mastery', rarityIcon: '◆◆◆', rarityLabel: 'Elite', accessibilityLabel: 'Elite combat companion. Triple-diamond rarity icon and distinct structured frame.', reducedMotionFallback: 'elite_static_entry' } : rarity === 'rare' ? { rarityFrame: 'rare', rarityIcon: '◆◆', rarityLabel: 'Rare', accessibilityLabel: 'Rare combat companion. Double-diamond rarity icon and enhanced frame.' } : { rarityFrame: 'standard', rarityIcon: '◆', rarityLabel: 'Standard', accessibilityLabel: 'Standard combat companion. Single-diamond rarity icon and simple frame.' },
}));
const companionServerDefinition = (id) => exports.COMPANION_SERVER_DEFINITIONS.find(x => x.id === id);
exports.companionServerDefinition = companionServerDefinition;
exports.COMPANION_TECHNIQUE_UNLOCK = { ascensionTier: 2, bondLevel: 7, mode: 'any' };
const CUSTOM_TECHNIQUE_SEEDS = {
    // Preserve legacy technique IDs so no player loses a selected path.
    // Each option deliberately changes an effect that its companion actually uses.
    UNIT_001: [
        { suffix: 'EXECUTIONER', name: 'Relentless Hunter', description: 'Hamstring Pounce gains +11% execute pressure below 30% HP.', effects: [{ kind: 'execute', value: .11 }] },
        { suffix: 'RELENTLESS', name: 'Swift Pursuit', description: 'Exchange burst for a quicker Pounce cycle.', effects: [{ kind: 'damage', value: .025 }, { kind: 'cooldown', value: -.10 }] },
    ],
    UNIT_002: [
        { suffix: 'FORTIFIED', name: 'Deeper Runes', description: 'Fortify Rune Brace with +16% shield strength.', effects: [{ kind: 'shield_strength', value: .16 }] },
        { suffix: 'REFLECTIVE', name: 'Mirror Runes', description: 'Give up a little shield strength to reflect more damage.', effects: [{ kind: 'shield_strength', value: -.04 }, { kind: 'reflect', value: .12 }] },
    ],
    UNIT_003: [
        { suffix: 'DEEP_RESTORATION', name: 'Deep Current', description: 'Silver Current restores +15% more HP, including its restorative pulse.', effects: [{ kind: 'heal_strength', value: .15 }] },
        { suffix: 'RAPID_AID', name: 'Running Brook', description: 'A shorter cooldown with a smaller increase to initial healing.', effects: [{ kind: 'heal_strength', value: .04 }, { kind: 'cooldown', value: -.11 }] },
    ],
    UNIT_004: [
        { suffix: 'EXECUTIONER', name: 'Briar Breaker', description: 'A stronger Briar Charge against enemies close to defeat.', effects: [{ kind: 'execute', value: .10 }, { kind: 'damage', value: .02 }] },
        { suffix: 'RELENTLESS', name: 'Rushing Thorns', description: 'Faster charges for repeated short vulnerability windows.', effects: [{ kind: 'cooldown', value: -.11 }, { kind: 'damage', value: .02 }] },
    ],
    UNIT_005: [
        { suffix: 'DEEP_RESTORATION', name: 'Flicker Sense', description: 'Improve Haste and readiness while preserving an interrupt.', effects: [{ kind: 'haste', value: .045 }, { kind: 'cooldown', value: -.04 }] },
        { suffix: 'RAPID_AID', name: 'Quick Snuff', description: 'A substantially shorter interrupt cooldown with modest Haste.', effects: [{ kind: 'haste', value: .012 }, { kind: 'cooldown', value: -.16 }] },
    ],
    UNIT_006: [
        { suffix: 'FORTIFIED', name: 'Oathkeeper', description: 'Page\'s Vow grants a stronger shield on demanding encounters.', effects: [{ kind: 'shield_strength', value: .16 }] },
        { suffix: 'REFLECTIVE', name: 'Reprisal Vow', description: 'A thinner ward reflects a portion of absorbed blows.', effects: [{ kind: 'shield_strength', value: -.04 }, { kind: 'reflect', value: .10 }] },
    ],
    UNIT_007: [
        { suffix: 'EXECUTIONER', name: 'Final Shadow', description: 'Gloamstep hits wounded enemies much harder.', effects: [{ kind: 'execute', value: .13 }] },
        { suffix: 'RELENTLESS', name: 'Veiled Assault', description: 'A more frequent strike with smaller damage increases.', effects: [{ kind: 'damage', value: .025 }, { kind: 'cooldown', value: -.11 }] },
    ],
    UNIT_008: [
        { suffix: 'DEEP_RESTORATION', name: 'Bright Ward', description: 'Strengthen Dawn Pinion shielding by 16% while retaining its cleanse.', effects: [{ kind: 'shield_strength', value: .16 }] },
        { suffix: 'RAPID_AID', name: 'Quick Pinion', description: 'A shorter emergency shield and cleanse cycle.', effects: [{ kind: 'shield_strength', value: -.03 }, { kind: 'cooldown', value: -.15 }] },
    ],
    UNIT_009: [
        { suffix: 'EXECUTIONER', name: 'Resonant Rend', description: 'Sharper finishing attacks during Echo Rend vulnerability windows.', effects: [{ kind: 'execute', value: .08 }, { kind: 'damage', value: .02 }] },
        { suffix: 'RELENTLESS', name: 'Echo Pursuit', description: 'Maintain pressure with faster Rends.', effects: [{ kind: 'damage', value: .025 }, { kind: 'cooldown', value: -.10 }] },
    ],
    UNIT_010: [
        { suffix: 'EXECUTIONER', name: 'High-Caliber Bolt', description: 'Concentrate artillery power into one heavier Siege Bolt.', effects: [{ kind: 'damage', value: .075 }] },
        { suffix: 'RELENTLESS', name: 'Rapid Calibration', description: 'Use quicker bolts with a lower peak damage increase.', effects: [{ kind: 'damage', value: .025 }, { kind: 'cooldown', value: -.10 }] },
    ],
    UNIT_011: [
        { suffix: 'DEEP_RESTORATION', name: 'Precise Command', description: 'Improve Memory Command damage instead of unused restoration.', effects: [{ kind: 'damage', value: .075 }] },
        { suffix: 'RAPID_AID', name: 'Swift Orders', description: 'Use quicker tactical commands for repeated openings.', effects: [{ kind: 'damage', value: .02 }, { kind: 'cooldown', value: -.13 }] },
    ],
    UNIT_012: [
        { suffix: 'DEEP_RESTORATION', name: 'Clear Reflection', description: 'Strengthen the damage boost from Oathglass Reflection.', effects: [{ kind: 'damage', value: .11 }] },
        { suffix: 'RAPID_AID', name: 'Shifting Reflection', description: 'Recover Reflection sooner to support frequent attack windows.', effects: [{ kind: 'cooldown', value: -.14 }] },
    ],
    UNIT_013: [
        { suffix: 'VENOM_AMBUSH', name: 'Venom Ambush', description: 'Lean into poisoned prey with stronger finishing pressure.', effects: [{ kind: 'damage', value: .04 }, { kind: 'execute', value: .08 }] },
        { suffix: 'SANDSTEP', name: 'Sandstep', description: 'Trade burst for faster repositioning and active cycles.', effects: [{ kind: 'haste', value: .08 }, { kind: 'cooldown', value: -.06 }] },
    ],
    UNIT_014: [
        { suffix: 'DEEP_OASIS', name: 'Deep Oasis', description: 'Strengthen restoration for long encounters.', effects: [{ kind: 'heal_strength', value: .16 }] },
        { suffix: 'MIRAGE_CURRENT', name: 'Mirage Current', description: 'Quicker support pulses with a small haste bonus.', effects: [{ kind: 'haste', value: .06 }, { kind: 'cooldown', value: -.08 }] },
    ],
    UNIT_015: [
        { suffix: 'SOLAR_SHELL', name: 'Solar Shell', description: 'Build a stronger protective shell before retaliation.', effects: [{ kind: 'shield_strength', value: .18 }] },
        { suffix: 'SUN_MIRROR', name: 'Sun Mirror', description: 'Slightly thinner shields reflect more absorbed damage.', effects: [{ kind: 'shield_strength', value: -.03 }, { kind: 'reflect', value: .15 }] },
    ],
    UNIT_016: [
        { suffix: 'TYRANT_BULWARK', name: 'Tyrant Bulwark', description: 'Favor raw staying power and stronger barriers.', effects: [{ kind: 'defense', value: .08 }, { kind: 'shield_strength', value: .10 }] },
        { suffix: 'BURNING_CROWN', name: 'Burning Crown', description: 'Convert some defensive budget into pressure.', effects: [{ kind: 'damage', value: .05 }, { kind: 'defense', value: .03 }] },
    ],
    UNIT_017: [
        { suffix: 'SHATTERFANG', name: 'Shatterfang', description: 'Punish weakened prey with heavier finishing bites.', effects: [{ kind: 'execute', value: .12 }] },
        { suffix: 'WINTER_HUNT', name: 'Winter Hunt', description: 'Maintain a quicker hunting rhythm against durable targets.', effects: [{ kind: 'haste', value: .10 }, { kind: 'damage', value: .02 }] },
    ],
    UNIT_018: [
        { suffix: 'GRAND_RESONANCE', name: 'Grand Resonance', description: 'Bigger bell pulses improve restorative output.', effects: [{ kind: 'heal_strength', value: .12 }] },
        { suffix: 'QUICK_CHIME', name: 'Quick Chime', description: 'Ring more often at the cost of peak effect strength.', effects: [{ kind: 'heal_strength', value: -.03 }, { kind: 'cooldown', value: -.14 }] },
    ],
    UNIT_019: [
        { suffix: 'RESONANT_PLATING', name: 'Resonant Plating', description: 'Harden the Choir Golem for sustained punishment.', effects: [{ kind: 'defense', value: .10 }, { kind: 'shield_strength', value: .06 }] },
        { suffix: 'FRACTURE_HYMN', name: 'Fracture Hymn', description: 'Turn resonance into a more aggressive guard pattern.', effects: [{ kind: 'damage', value: .05 }, { kind: 'defense', value: .03 }] },
    ],
    UNIT_020: [
        { suffix: 'WYRMS_FURY', name: "Wyrm's Fury", description: 'Commit to higher sustained damage.', effects: [{ kind: 'damage', value: .07 }] },
        { suffix: 'TELEGRAPH_HUNTER', name: 'Telegraph Hunter', description: 'Gain a larger payoff against enemies near defeat.', effects: [{ kind: 'execute', value: .11 }, { kind: 'cooldown', value: -.04 }] },
    ],
    UNIT_021: [
        { suffix: 'OBSIDIAN_FANG', name: 'Obsidian Fang', description: 'Drive harder through armored targets.', effects: [{ kind: 'damage', value: .055 }] },
        { suffix: 'MOLTEN_PURSUIT', name: 'Molten Pursuit', description: 'Sacrifice some peak damage for speed and uptime.', effects: [{ kind: 'haste', value: .09 }, { kind: 'cooldown', value: -.05 }] },
    ],
    UNIT_022: [
        { suffix: 'FORGE_BARRIER', name: 'Forge Barrier', description: 'Reinforce every generated barrier.', effects: [{ kind: 'shield_strength', value: .16 }, { kind: 'defense', value: .04 }] },
        { suffix: 'OVERHEAT_GUARD', name: 'Overheat Guard', description: 'Return a portion of absorbed pressure to attackers.', effects: [{ kind: 'shield_strength', value: -.02 }, { kind: 'reflect', value: .12 }] },
    ],
    UNIT_023: [
        { suffix: 'CHAIN_SURGE', name: 'Chain Surge', description: 'Increase Primal Spark damage output.', effects: [{ kind: 'damage', value: .06 }] },
        { suffix: 'QUICK_SPARK', name: 'Quick Spark', description: 'Favor rapid casts and attack tempo.', effects: [{ kind: 'haste', value: .12 }, { kind: 'cooldown', value: -.06 }] },
    ],
    UNIT_024: [
        { suffix: 'REGENTS_WARD', name: "Regent's Ward", description: 'Lean into defensive utility for difficult fights.', effects: [{ kind: 'defense', value: .08 }, { kind: 'heal_strength', value: .08 }] },
        { suffix: 'SHADE_COMMAND', name: 'Shade Command', description: 'Cycle tactical support effects more quickly.', effects: [{ kind: 'haste', value: .08 }, { kind: 'cooldown', value: -.08 }] },
    ],
    GUILD_UNIT_001: [
        { suffix: 'AEGIS_BULWARK', name: 'Aegis Bulwark', description: 'Deepen the Sentinel’s sheltering ward.', effects: [{ kind: 'shield_strength', value: .08 }, { kind: 'defense', value: .06 }] },
        { suffix: 'WATCHFUL_REPRISAL', name: 'Watchful Reprisal', description: 'Turn steady defense into a measured counter.', effects: [{ kind: 'reflect', value: .07 }, { kind: 'shield_strength', value: .06 }] },
    ],
    GUILD_UNIT_002: [
        { suffix: 'OATHSTRIKE', name: 'Oathstrike', description: 'Sharpen the Seeker’s decisive finishing blow.', effects: [{ kind: 'damage', value: .05 }, { kind: 'execute', value: .07 }] },
        { suffix: 'TRAILFINDER', name: 'Trailfinder', description: 'Keep the Seeker moving from mark to mark.', effects: [{ kind: 'haste', value: .10 }, { kind: 'cooldown', value: -.06 }] },
    ],
    GUILD_UNIT_003: [
        { suffix: 'DAWNCALL', name: 'Dawncall', description: 'Carry a brighter restorative refrain through the party.', effects: [{ kind: 'heal_strength', value: .08 }, { kind: 'haste', value: .06 }] },
        { suffix: 'SKYLARK_CADENCE', name: 'Skylark Cadence', description: 'Raise the tempo of the Herald’s support cycle.', effects: [{ kind: 'haste', value: .09 }, { kind: 'cooldown', value: -.07 }] },
    ],
    EVT_UNIT_001: [
        { suffix: 'FIRST_LIGHT', name: 'First Light', description: 'Strengthen the Keeper’s opening protection.', effects: [{ kind: 'shield_strength', value: .12 }, { kind: 'haste', value: .04 }] },
        { suffix: 'NEW_DAWN', name: 'New Dawn', description: 'Trade peak protection for faster support cycles.', effects: [{ kind: 'cooldown', value: -.12 }] },
    ],
    EVT_UNIT_002: [
        { suffix: 'SHARED_VOW', name: 'Shared Vow', description: 'Strengthen restorative effects on vulnerable allies.', effects: [{ kind: 'heal_strength', value: .14 }] },
        { suffix: 'GUARDED_BOND', name: 'Guarded Bond', description: 'Favor protection over healing throughput.', effects: [{ kind: 'defense', value: .08 }, { kind: 'cooldown', value: -.05 }] },
    ],
    EVT_UNIT_003: [
        { suffix: 'ROOT_BASTION', name: 'Root Bastion', description: 'Grow thicker shields as the fight continues.', effects: [{ kind: 'shield_strength', value: .15 }, { kind: 'defense', value: .05 }] },
        { suffix: 'LIVING_BARK', name: 'Living Bark', description: 'Favor sustained defense and faster recovery cycles.', effects: [{ kind: 'defense', value: .09 }, { kind: 'cooldown', value: -.05 }] },
    ],
    EVT_UNIT_004: [
        { suffix: 'SOLAR_MOMENTUM', name: 'Solar Momentum', description: 'Build stronger sustained pressure.', effects: [{ kind: 'damage', value: .07 }] },
        { suffix: 'FINAL_RADIANCE', name: 'Final Radiance', description: 'Save the brightest strike for wounded enemies.', effects: [{ kind: 'execute', value: .13 }] },
    ],
    EVT_UNIT_005: [
        { suffix: 'STARFALL', name: 'Starfall', description: 'Increase the damage budget of Star Mark bursts.', effects: [{ kind: 'damage', value: .055 }] },
        { suffix: 'ASTRAL_TEMPO', name: 'Astral Tempo', description: 'Cycle Star Marks faster with increased tempo.', effects: [{ kind: 'haste', value: .10 }, { kind: 'cooldown', value: -.06 }] },
    ],
    EVT_UNIT_006: [
        { suffix: 'STORED_HARVEST', name: 'Stored Harvest', description: 'Convert more incoming pressure into future barriers.', effects: [{ kind: 'shield_strength', value: .15 }] },
        { suffix: 'AUTUMN_REPRISAL', name: 'Autumn Reprisal', description: 'Return a portion of absorbed damage to attackers.', effects: [{ kind: 'reflect', value: .12 }, { kind: 'defense', value: .03 }] },
    ],
    EVT_UNIT_007: [
        { suffix: 'VEIL_REND', name: 'Veil Rend', description: 'Hit weakened, debuffed targets much harder.', effects: [{ kind: 'execute', value: .12 }, { kind: 'damage', value: .02 }] },
        { suffix: 'SHADOW_CHASE', name: 'Shadow Chase', description: 'Stay on debuffed targets with faster attacks and actives.', effects: [{ kind: 'haste', value: .08 }, { kind: 'cooldown', value: -.07 }] },
    ],
    EVT_UNIT_008: [
        { suffix: 'GRAVEBELL_WARD', name: 'Gravebell Ward', description: 'Reinforce the Knightling’s ward for prolonged frontline pressure.', effects: [{ kind: 'shield_strength', value: .15 }, { kind: 'defense', value: .05 }] },
        { suffix: 'TOLL_OF_STONE', name: 'Toll of Stone', description: 'Trade a little ward strength for faster defensive cycling.', effects: [{ kind: 'defense', value: .08 }, { kind: 'cooldown', value: -.06 }] },
    ],
    EVT_UNIT_011: [
        { suffix: 'WARDLIGHT', name: 'Wardlight', description: 'Strengthen Lanternwing’s restorative support pulse.', effects: [{ kind: 'heal_strength', value: .10 }, { kind: 'haste', value: .04 }] },
        { suffix: 'LAST_LANTERN', name: 'Last Lantern', description: 'Cycle support more quickly while retaining a smaller recovery boost.', effects: [{ kind: 'heal_strength', value: .05 }, { kind: 'cooldown', value: -.10 }] },
    ],
    EVT_UNIT_009: [
        { suffix: 'GRAND_BELL', name: 'Grand Bell', description: 'Strengthen Frostbell Cycle healing while keeping its brief protection.', effects: [{ kind: 'heal_strength', value: .12 }] },
        { suffix: 'QUICK_BELL', name: 'Quick Bell', description: 'Rotate healing bells more frequently.', effects: [{ kind: 'cooldown', value: -.14 }, { kind: 'haste', value: .04 }] },
    ],
    EVT_UNIT_012: [
        { suffix: 'RIMESHARD_FOCUS', name: 'Rimeshard Focus', description: 'Sharper marked-target strikes.', effects: [{ kind: 'damage', value: .06 }] },
        { suffix: 'AURORA_PURSUIT', name: 'Aurora Pursuit', description: 'Quicker marks with less peak damage.', effects: [{ kind: 'cooldown', value: -.10 }, { kind: 'haste', value: .06 }] },
    ],
    EVT_UNIT_013: [
        { suffix: 'HEARTH_WARD', name: 'Hearth Ward', description: 'Thicken the reflecting ward.', effects: [{ kind: 'shield_strength', value: .14 }] },
        { suffix: 'WINTER_MIRROR', name: 'Winter Mirror', description: 'Give up some shield power for more reflection.', effects: [{ kind: 'shield_strength', value: -.04 }, { kind: 'reflect', value: .10 }] },
    ],
    EVT_UNIT_010: [
        { suffix: 'CARAVAN_WARD', name: 'Caravan Ward', description: 'Favor protection for long expeditions and boss fights.', effects: [{ kind: 'defense', value: .08 }, { kind: 'heal_strength', value: .06 }] },
        { suffix: 'ADAPTABLE_ROUTE', name: 'Adaptable Route', description: 'Favor flexible tempo and shorter support cooldowns.', effects: [{ kind: 'haste', value: .08 }, { kind: 'cooldown', value: -.06 }] },
    ],
};
const techniquePair = (def) => {
    const group = `${def.id}:technique`, unlock = exports.COMPANION_TECHNIQUE_UNLOCK, custom = CUSTOM_TECHNIQUE_SEEDS[def.id];
    if (custom?.length === 2) {
        const suffixes = def.role === 'tank' ? ['FORTIFIED', 'REFLECTIVE'] : def.role === 'damage' ? ['EXECUTIONER', 'RELENTLESS'] : ['DEEP_RESTORATION', 'RAPID_AID'];
        return custom.map((seed, index) => ({ id: `${def.id}_${suffixes[index]}`, companionId: def.id, name: seed.name, description: seed.description, mutuallyExclusiveGroup: group, unlock, effects: [...seed.effects] }));
    }
    if (def.role === 'tank')
        return [
            { id: `${def.id}_FORTIFIED`, companionId: def.id, name: 'Fortified Shell', description: 'Shield strength +15%.', mutuallyExclusiveGroup: group, unlock, effects: [{ kind: 'shield_strength', value: .15 }] },
            { id: `${def.id}_REFLECTIVE`, companionId: def.id, name: 'Reflective Shell', description: 'Shield strength -5%, but reflects part of absorbed damage.', mutuallyExclusiveGroup: group, unlock, effects: [{ kind: 'shield_strength', value: -.05 }, { kind: 'reflect', value: .12 }] },
        ];
    if (def.role === 'damage')
        return [
            { id: `${def.id}_EXECUTIONER`, companionId: def.id, name: 'Executioner', description: 'Higher damage against enemies below 30% HP.', mutuallyExclusiveGroup: group, unlock, effects: [{ kind: 'execute', value: .10 }] },
            { id: `${def.id}_RELENTLESS`, companionId: def.id, name: 'Relentless', description: 'Smaller damage bonus with a shorter active cooldown.', mutuallyExclusiveGroup: group, unlock, effects: [{ kind: 'damage', value: .03 }, { kind: 'cooldown', value: -.08 }] },
        ];
    return [
        { id: `${def.id}_DEEP_RESTORATION`, companionId: def.id, name: 'Deep Restoration', description: 'Stronger healing and restoration.', mutuallyExclusiveGroup: group, unlock, effects: [{ kind: 'heal_strength', value: .13 }] },
        { id: `${def.id}_RAPID_AID`, companionId: def.id, name: 'Rapid Aid', description: 'Slightly weaker effect with a shorter active cooldown.', mutuallyExclusiveGroup: group, unlock, effects: [{ kind: 'heal_strength', value: -.04 }, { kind: 'cooldown', value: -.12 }] },
    ];
};
exports.COMPANION_TECHNIQUES = exports.COMPANION_SERVER_DEFINITIONS.flatMap(techniquePair);
const companionTechniques = (companionId) => exports.COMPANION_TECHNIQUES.filter(x => x.companionId === companionId);
exports.companionTechniques = companionTechniques;
const companionTechnique = (id) => exports.COMPANION_TECHNIQUES.find(x => x.id === id);
exports.companionTechnique = companionTechnique;
exports.COMPANION_RARITY_TARGET = { standard: 1, rare: 1.09, elite: 1.12, prestige: 1.155 };
exports.COMPANION_RARITY_MAX_LEVEL = { standard: 20, rare: 25, elite: 30, prestige: 35 };
exports.COMPANION_DUPLICATE_ESSENCE = { standard: 50, rare: 100, elite: 180, prestige: 300 };
exports.COMPANION_MAX_XP_ESSENCE_RATE = .10;
exports.COMPANION_MAX_XP_WEEKLY_ESSENCE_CAP = 500;
exports.COMPANION_EXPEDITION_BOND_RATE = .25;
exports.COMPANION_EXPEDITION_GRADE_THRESHOLDS = { B: 1.10, A: 1.25, S: 1.50 };
exports.COMPANION_EXPEDITION_PEN_DURATION_REDUCTION = { 0: 0, 1: 0, 2: .03, 3: .05 };
exports.COMPANION_EXPEDITION_BONUS_CHANCE_CAP = .20;
exports.COMPANION_TECHNIQUE_SWITCH_COST = { gold: 0, companionEssence: 80 };
exports.COMPANION_SYNERGY_COMBAT_CAP = 1.06;
exports.COMPANION_TRIAL_MODIFIERS = {
    armored: { id: 'armored', description: 'Enemies have increased defense.', enemyDefenseMultiplier: 1.10 },
    rushing: { id: 'rushing', description: 'Enemies act faster.', enemyHasteBonus: .05 },
    anti_heal: { id: 'anti_heal', description: 'Healing is reduced.', playerHealingMultiplier: .88 },
    shattering: { id: 'shattering', description: 'Enemy attacks pressure shields.', enemyAttackMultiplier: 1.04, playerShieldMultiplier: .94 },
    arcane_storm: { id: 'arcane_storm', description: 'Periodic magic pressure.', enemyAttackMultiplier: 1.06 },
    execution: { id: 'execution', description: 'Low-HP companions are threatened.', enemyAttackMultiplier: 1.03, enemyAccuracyBonus: .02 },
    predator: { id: 'predator', description: 'Enemies pressure the weakest companion.', enemyAccuracyBonus: .03 },
    unstable_magic: { id: 'unstable_magic', description: 'Companion cooldowns recover slightly faster, but enemy magic pressure rises.', playerHasteBonus: .04, enemyAttackMultiplier: 1.05 },
    thick_hide: { id: 'thick_hide', description: 'Enemies resist basic pressure.', enemyDefenseMultiplier: 1.06, enemyHpMultiplier: 1.03 },
    frailty: { id: 'frailty', description: 'Companion shields are modestly weaker.', playerShieldMultiplier: .90 },
    shatterstorm: { id: 'shatterstorm', description: 'Enemy impacts weaken shielding this month.', playerShieldMultiplier: .82, enemyAttackMultiplier: 1.04 },
    relentless: { id: 'relentless', description: 'Enemies fight with increasing tempo.', enemyHasteBonus: .07 },
};
exports.COMPANION_TRIAL_FLOOR_COUNT = 30;
exports.COMPANION_TRIAL_BOSS_INTERVAL = 5;
exports.COMPANION_TRIAL_RECOMMENDED_POWER_START = 2750;
exports.COMPANION_TRIAL_RECOMMENDED_POWER_END = 4300;
exports.COMPANION_TRIAL_ENEMY_GROWTH = 1.020;
exports.COMPANION_TRIAL_MITIGATION_CONSTANT = 100;
const companionTrialRecommendedPower = (floor) => { const f = Math.max(1, Math.min(exports.COMPANION_TRIAL_FLOOR_COUNT, Math.floor(floor))); const t = (f - 1) / Math.max(1, exports.COMPANION_TRIAL_FLOOR_COUNT - 1); return Math.round(exports.COMPANION_TRIAL_RECOMMENDED_POWER_START * Math.pow(exports.COMPANION_TRIAL_RECOMMENDED_POWER_END / exports.COMPANION_TRIAL_RECOMMENDED_POWER_START, t)); };
exports.companionTrialRecommendedPower = companionTrialRecommendedPower;
const companionTrialEnemyScale = (floor) => Math.pow(exports.COMPANION_TRIAL_ENEMY_GROWTH, Math.max(0, Math.floor(floor) - 1));
exports.companionTrialEnemyScale = companionTrialEnemyScale;
const companionTrialFloorModifiers = (floor) => {
    const pool = ['armored', 'rushing', 'anti_heal', 'shattering', 'arcane_storm', 'execution', 'predator', 'unstable_magic', 'thick_hide', 'frailty', 'relentless'];
    const count = floor >= 21 ? 3 : floor >= 11 ? 2 : 1;
    return Array.from({ length: count }, (_, i) => pool[(floor * 3 + i * 4) % pool.length]);
};
exports.companionTrialFloorModifiers = companionTrialFloorModifiers;
const companionTrialReward = (floor, firstClear, boss) => ({
    companionEssence: firstClear ? Math.round(25 + floor * 4 + (boss ? 60 : 0)) : 0,
    gold: firstClear ? Math.round(300 + floor * 90 + (boss ? 1200 : 0)) : Math.round(20 + floor * 3),
    bondstones: firstClear && boss ? (floor >= 30 ? 3 : floor >= 20 ? 2 : floor >= 10 ? 1 : 0) : 0,
    materials: firstClear && boss ? { TRIAL_SANCTUARY_MATERIAL: Math.max(1, Math.floor(floor / 10)) } : {},
});
exports.companionTrialReward = companionTrialReward;
exports.COMPANION_MONTHLY_COMPLETION_REWARD = { companionEssence: 600, gold: 15000, bondstones: 3, materials: { TRIAL_SANCTUARY_MATERIAL: 4 } };
exports.COMPANION_WEEKLY_CHALLENGES = [
    { id: 'NO_PRESTIGE_15', name: 'Humble Resolve', description: 'Clear Floor 15 with no Prestige companion.', minimumFloor: 15, restrictions: [{ type: 'prohibit_rarity', rarity: 'prestige' }], rewards: { companionEssence: 120, bondstones: 1, gold: 2500 } },
    { id: 'STANDARD_BOSS', name: 'Common Ground', description: 'Clear a boss using at least one Standard companion.', minimumFloor: 5, restrictions: [{ type: 'require_rarity', rarity: 'standard', count: 1 }], rewards: { companionEssence: 100, bondstones: 1, gold: 2200 } },
    { id: 'ASTERFALL_PAIR', name: 'Asterfall Kin', description: 'Clear Floor 10+ with two Asterfall companions.', minimumFloor: 10, restrictions: [{ type: 'require_origin', originId: 'REG_001', count: 2 }], rewards: { companionEssence: 110, bondstones: 0, gold: 2500, materials: { IRONWOOD_FANG: 3 } } },
    { id: 'RARITY_SPECTRUM', name: 'Rarity Spectrum', description: 'Clear Floor 10+ with Standard, Rare and Elite/Prestige represented.', minimumFloor: 10, restrictions: [{ type: 'rarity_mix', rarities: ['standard', 'rare', 'elite'] }], rewards: { companionEssence: 150, bondstones: 1, gold: 3000 } },
    { id: 'WORLDLY_TRIO', name: 'Worldly Trio', description: 'Clear Floor 10+ with companions from three different origins.', minimumFloor: 10, restrictions: [{ type: 'different_origins', count: 3 }], rewards: { companionEssence: 125, bondstones: 0, gold: 2800, materials: { TRIAL_SANCTUARY_MATERIAL: 1 } } },
    { id: 'FLAWLESS_15', name: 'Unbroken Formation', description: 'Clear Floor 15+ without any companion being defeated.', minimumFloor: 15, restrictions: [{ type: 'no_defeats' }], rewards: { companionEssence: 135, bondstones: 0, gold: 3000, materials: { TRIAL_SANCTUARY_MATERIAL: 1 } } },
    { id: 'UNDER_POWER_20', name: 'Against the Measure', description: 'Clear Floor 20+ with Team Power at or below 3,600.', minimumFloor: 20, restrictions: [{ type: 'max_team_power', value: 3600 }], rewards: { companionEssence: 165, bondstones: 0, gold: 3400, materials: { TRIAL_SANCTUARY_MATERIAL: 1 } } },
    { id: 'SUNSCAR_PAIR', name: 'Sunscar Kin', description: 'Clear Floor 10+ with at least two Sunscar companions.', minimumFloor: 10, restrictions: [{ type: 'require_origin', originId: 'REG_SUNSCAR', count: 2 }], rewards: { companionEssence: 120, bondstones: 0, gold: 2750, materials: { AMBERGLASS: 3 } } },
    { id: 'FROSTMARCH_PAIR', name: 'Frostmarch Kin', description: 'Clear Floor 10+ with at least two Frostmarch companions.', minimumFloor: 10, restrictions: [{ type: 'require_origin', originId: 'REG_FROSTMARCH', count: 2 }], rewards: { companionEssence: 120, bondstones: 0, gold: 2750, materials: { RIMEGLASS: 3 } } },
    { id: 'ASHLANDS_PAIR', name: 'Ashlands Kin', description: 'Clear Floor 10+ with at least two Ashlands companions.', minimumFloor: 10, restrictions: [{ type: 'require_origin', originId: 'REG_ASHLANDS', count: 2 }], rewards: { companionEssence: 120, bondstones: 0, gold: 2750, materials: { BANNER_ASH: 3 } } },
    { id: 'AFFINITY_TRIAD', name: 'Threefold Nature', description: 'Clear Floor 10+ with three different Companion Affinities.', minimumFloor: 10, restrictions: [{ type: 'affinity_unique' }], rewards: { companionEssence: 145, bondstones: 0, gold: 3000, materials: { TRIAL_SANCTUARY_MATERIAL: 1 } } },
    { id: 'RADIANT_UMBRAL', name: 'Light and Shadow', description: 'Clear Floor 15+ with at least one Radiant and one Umbral companion.', minimumFloor: 15, restrictions: [{ type: 'require_affinity', affinity: 'radiant', count: 1 }, { type: 'require_affinity', affinity: 'umbral', count: 1 }], rewards: { companionEssence: 150, bondstones: 0, gold: 3150 } },
    { id: 'NO_CONSTRUCT_15', name: 'Flesh and Spirit', description: 'Clear Floor 15+ without a Construct companion.', minimumFloor: 15, restrictions: [{ type: 'prohibit_affinity', affinity: 'construct' }], rewards: { companionEssence: 130, bondstones: 0, gold: 2950, materials: { TRIAL_SANCTUARY_MATERIAL: 1 } } },
    { id: 'PRIMAL_WILD_PAIR', name: 'Untamed Company', description: 'Clear Floor 10+ with at least one Primal and one Wild companion.', minimumFloor: 10, restrictions: [{ type: 'require_affinity', affinity: 'primal', count: 1 }, { type: 'require_affinity', affinity: 'wild', count: 1 }], rewards: { companionEssence: 135, bondstones: 0, gold: 2900 } },
];
exports.COMPANION_MISSIONS = [
    { id: 'MISSION_SCOUT_2H', name: 'Asterfall Perimeter Patrol', originId: 'REG_001', durationMs: 2 * 3600_000, missionVersion: 2, minCompanions: 1, maxCompanions: 2, minimumPenLevel: 1, minimumLevel: 5, recommendedPower: 1050, requirements: [{ type: 'min_level', value: 5 }], bonusRequirements: [{ type: 'origin_count', originId: 'REG_001', count: 1 }, { type: 'affinity_count', affinity: 'wild', count: 1 }], costs: { gold: 300 }, baseRewards: { companionEssence: 6, gold: 448, companionXp: 128, bondXp: 24, materials: { IRONWOOD_FANG: 2, COPPER_ORE: 20 } }, bonusRewards: { companionEssence: 4 }, bonusRewardChanceByGrade: { B: .08, A: .15, S: .20 } },
    { id: 'MISSION_APPRENTICE_3H', name: 'Apprentice Field Survey', originId: 'REG_001', durationMs: 3 * 3600_000, missionVersion: 1, minCompanions: 2, maxCompanions: 2, minimumPenLevel: 1, minimumLevel: 8, recommendedPower: 1650, requirements: [{ type: 'max_rarity', rarity: 'rare' }, { type: 'min_level', value: 8 }], bonusRequirements: [{ type: 'role_count', role: 'support', count: 1 }, { type: 'affinity_diversity', count: 2 }], specialtyBonus: { label: 'Mentorship: +15% Companion XP with the bonus team.', companionXpMultiplier: 1.15 }, costs: { gold: 430 }, baseRewards: { companionEssence: 10, gold: 624, companionXp: 180, bondXp: 32, materials: { WISP_DUST: 2, GREENWOOD_LOG: 25 } }, bonusRewards: { companionEssence: 4 }, bonusRewardChanceByGrade: { B: .06, A: .12, S: .18 } },
    { id: 'MISSION_SILVERBROOK_4H', name: 'Silverbrook Relief Run', originId: 'REG_001', durationMs: 4 * 3600_000, missionVersion: 1, minCompanions: 2, maxCompanions: 3, minimumPenLevel: 1, minimumLevel: 10, recommendedPower: 2100, requirements: [{ type: 'role_count', role: 'support', count: 1 }, { type: 'min_level', value: 10 }], bonusRequirements: [{ type: 'origin_count', originId: 'REG_001', count: 2 }, { type: 'affinity_count', affinity: 'arcane', count: 1 }], costs: { gold: 600 }, baseRewards: { companionEssence: 14, gold: 832, companionXp: 233, bondXp: 40, materials: { WISP_DUST: 3, SILVERFIN: 35 } }, bonusRewards: { companionEssence: 6, materials: { ECHO_QUARTZ: 1 } }, bonusRewardChanceByGrade: { B: .06, A: .14, S: .20 } },
    { id: 'MISSION_SUNSCAR_4H', name: 'Sunscar Caravan Guard', originId: 'REG_SUNSCAR', durationMs: 4 * 3600_000, missionVersion: 2, minCompanions: 2, maxCompanions: 3, minimumPenLevel: 1, minimumLevel: 15, recommendedPower: 2800, requirements: [{ type: 'role_count', role: 'tank', count: 1 }, { type: 'role_count', role: 'support', count: 1 }, { type: 'min_level', value: 15 }, { type: 'origin_count', originId: 'REG_SUNSCAR', count: 1 }, { type: 'affinity_diversity', count: 2 }], bonusRequirements: [{ type: 'origin_count', originId: 'REG_SUNSCAR', count: 2 }], bonusOriginId: 'REG_SUNSCAR', costs: { gold: 650 }, baseRewards: { companionEssence: 14, gold: 960, companionXp: 240, bondXp: 40, materials: { AMBERGLASS: 2, DUNEWOOD: 6, OASIS_CARP: 4 } }, bonusRewards: { companionEssence: 8, materials: { AMBERGLASS: 1 } }, bonusRewardChanceByGrade: { B: .06, A: .12, S: .20 } },
    { id: 'MISSION_FROST_SCOUT_4H', name: 'Frostmarch Whiteout Scout', originId: 'REG_FROSTMARCH', durationMs: 4 * 3600_000, missionVersion: 1, minCompanions: 2, maxCompanions: 2, minimumPenLevel: 1, minimumLevel: 15, recommendedPower: 2750, requirements: [{ type: 'role_count', role: 'damage', count: 1 }, { type: 'min_level', value: 15 }, { type: 'origin_count', originId: 'REG_FROSTMARCH', count: 1 }], bonusRequirements: [{ type: 'role_count', role: 'support', count: 1 }, { type: 'affinity_diversity', count: 2 }], costs: { gold: 690 }, baseRewards: { companionEssence: 14, gold: 976, companionXp: 248, bondXp: 42, materials: { FROSTIRON: 2, WHITEPINE_LOG: 5 } }, bonusRewards: { companionEssence: 8, materials: { RIMEGLASS: 1 } }, bonusRewardChanceByGrade: { B: .06, A: .12, S: .20 } },
    { id: 'MISSION_ASTERFALL_SHRINE_8H', name: 'Forgotten Asterfall Shrine', originId: 'REG_001', durationMs: 8 * 3600_000, missionVersion: 1, minCompanions: 3, maxCompanions: 3, minimumPenLevel: 2, minimumBondLevel: 4, recommendedPower: 3000, requirements: [{ type: 'min_bond', value: 4 }, { type: 'min_rarity', rarity: 'rare', count: 1 }], bonusRequirements: [{ type: 'origin_count', originId: 'REG_001', count: 3 }, { type: 'affinity_unique' }], costs: { gold: 1050 }, baseRewards: { companionEssence: 28, gold: 1440, companionXp: 375, bondXp: 60, materials: { IRONWOOD_FANG: 5, ASTER_IRON_ORE: 30, IRONWOOD_LOG: 25 } }, bonusRewards: { companionEssence: 14, materials: { TRIAL_SANCTUARY_MATERIAL: 1 } }, bonusRewardChanceByGrade: { A: .09, S: .20 } },
    { id: 'MISSION_SUNSCAR_RUINS_8H', name: 'Sunscar Ruin Survey', originId: 'REG_SUNSCAR', durationMs: 8 * 3600_000, missionVersion: 1, minCompanions: 3, maxCompanions: 3, minimumPenLevel: 2, minimumLevel: 18, recommendedPower: 3300, requirements: [{ type: 'role_count', role: 'damage', count: 1 }, { type: 'role_count', role: 'support', count: 1 }, { type: 'origin_count', originId: 'REG_SUNSCAR', count: 2 }, { type: 'min_level', value: 18 }, { type: 'affinity_diversity', count: 2 }], bonusRequirements: [{ type: 'min_bond', value: 5, count: 2 }], costs: { gold: 1200 }, baseRewards: { companionEssence: 30, gold: 1640, companionXp: 428, bondXp: 68, materials: { ASTRAL_SCRIPT: 2, SUNSTONE_ORE: 10, DUNEWOOD: 6 } }, bonusRewards: { companionEssence: 14, materials: { SUNSTONE_ORE: 1 } }, bonusRewardChanceByGrade: { A: .08, S: .18 } },
    { id: 'MISSION_FROST_8H', name: 'Frostmarch Bell Route', originId: 'REG_FROSTMARCH', durationMs: 8 * 3600_000, missionVersion: 2, minCompanions: 2, maxCompanions: 3, minimumPenLevel: 2, minimumLevel: 15, recommendedPower: 3000, requirements: [{ type: 'role_count', role: 'support', count: 1 }, { type: 'min_level', value: 15 }], bonusRequirements: [{ type: 'origin_count', originId: 'REG_FROSTMARCH', count: 2 }, { type: 'affinity_diversity', count: 2 }], bonusOriginId: 'REG_FROSTMARCH', costs: { gold: 1100 }, baseRewards: { companionEssence: 30, gold: 1520, companionXp: 405, bondXp: 64, materials: { RIMEGLASS: 2, WHITEPINE_LOG: 8, ICEFIN: 5 } }, bonusRewards: { companionEssence: 14, materials: { RIMEGLASS: 1 } }, bonusRewardChanceByGrade: { A: .08, S: .18 }, bondstoneEligible: true },
    { id: 'MISSION_ASH_RESCUE_8H', name: 'Ashlands Furnace Rescue', originId: 'REG_ASHLANDS', durationMs: 8 * 3600_000, missionVersion: 1, minCompanions: 3, maxCompanions: 3, minimumPenLevel: 2, minimumLevel: 18, recommendedPower: 3500, requirements: [{ type: 'role_count', role: 'tank', count: 1 }, { type: 'role_count', role: 'support', count: 1 }, { type: 'origin_count', originId: 'REG_ASHLANDS', count: 1 }, { type: 'min_level', value: 18 }, { type: 'affinity_diversity', count: 2 }], bonusRequirements: [{ type: 'min_ascension', tier: 2, count: 2 }], costs: { gold: 1280 }, baseRewards: { companionEssence: 30, gold: 1728, companionXp: 450, bondXp: 72, materials: { BANNER_ASH: 2, CINDERWOOD_LOG: 5, EMBERFIN: 3 } }, bonusRewards: { companionEssence: 14, materials: { TRIAL_SANCTUARY_MATERIAL: 1 } }, bonusRewardChanceByGrade: { A: .06, S: .15 } },
    { id: 'MISSION_ASH_12H', name: 'Ashlands Crucible Watch', originId: 'REG_ASHLANDS', durationMs: 12 * 3600_000, missionVersion: 2, minCompanions: 3, maxCompanions: 3, minimumPenLevel: 3, minimumLevel: 20, recommendedPower: 4000, requirements: [{ type: 'role_count', role: 'tank', count: 1 }, { type: 'role_count', role: 'damage', count: 1 }, { type: 'min_level', value: 20 }, { type: 'min_ascension', tier: 2, count: 2 }, { type: 'affinity_unique' }], bonusRequirements: [{ type: 'origin_count', originId: 'REG_ASHLANDS', count: 2 }], bonusOriginId: 'REG_ASHLANDS', costs: { gold: 1600 }, baseRewards: { companionEssence: 44, gold: 2160, companionXp: 600, bondXp: 88, materials: { BANNER_ASH: 2, BLACKGLASS_ORE: 8, CINDERWOOD_LOG: 6 } }, bonusRewards: { companionEssence: 20, materials: { TRIAL_SANCTUARY_MATERIAL: 1 } }, bonusRewardChanceByGrade: { A: .06, S: .15 }, bondstoneEligible: true },
    { id: 'MISSION_GREENFIELDS_FORAGE_2H', name: 'Greenfields Forage Run', originId: 'REG_001', durationMs: 2 * 3600_000, missionVersion: 1, minCompanions: 1, maxCompanions: 2, minimumPenLevel: 1, minimumLevel: 5, recommendedPower: 1000, requirements: [{ type: 'min_level', value: 5 }, { type: 'max_rarity', rarity: 'rare' }], bonusRequirements: [{ type: 'max_rarity', rarity: 'standard' }, { type: 'affinity_count', affinity: 'wild', count: 1 }], specialtyBonus: { label: 'Low-rarity mentorship: +25% Companion XP with an all-Standard bonus team.', companionXpMultiplier: 1.25 }, costs: { gold: 260 }, baseRewards: { companionEssence: 4, gold: 368, companionXp: 120, bondXp: 20, materials: { WISP_DUST: 2, GREENWOOD_LOG: 12, MEADOW_PERCH: 12 } }, bonusRewards: { companionEssence: 4, materials: { MOSS_FIBER: 2 } }, bonusRewardChanceByGrade: { B: .09, A: .15, S: .20 } },
    { id: 'MISSION_IRONWOOD_TRACK_4H', name: 'Ironwood Tracking Detail', originId: 'REG_001', durationMs: 4 * 3600_000, missionVersion: 1, minCompanions: 2, maxCompanions: 2, minimumPenLevel: 1, minimumLevel: 10, recommendedPower: 2200, requirements: [{ type: 'role_count', role: 'damage', count: 1 }, { type: 'min_level', value: 10 }, { type: 'origin_count', originId: 'REG_001', count: 1 }], bonusRequirements: [{ type: 'origin_count', originId: 'REG_001', count: 2 }, { type: 'affinity_count', affinity: 'wild', count: 1 }], costs: { gold: 520 }, baseRewards: { companionEssence: 10, gold: 752, companionXp: 225, bondXp: 36, materials: { THORN_SAP: 3, IRONWOOD_LOG: 25, ROOTSTREAM_TROUT: 15 } }, bonusRewards: { companionEssence: 6, materials: { IRONWOOD_FANG: 2 } }, bonusRewardChanceByGrade: { B: .08, A: .15, S: .20 } },
    { id: 'MISSION_SUNSCAR_RELIC_6H', name: 'Sunscar Relic Survey', originId: 'REG_SUNSCAR', durationMs: 6 * 3600_000, missionVersion: 1, minCompanions: 2, maxCompanions: 3, minimumPenLevel: 2, minimumLevel: 18, recommendedPower: 3150, requirements: [{ type: 'role_count', role: 'support', count: 1 }, { type: 'min_bond', value: 4, count: 2 }, { type: 'origin_count', originId: 'REG_SUNSCAR', count: 1 }], bonusRequirements: [{ type: 'origin_count', originId: 'REG_SUNSCAR', count: 2 }, { type: 'affinity_count', affinity: 'primal', count: 1 }], specialtyBonus: { label: 'Relic recovery: +25% base material yield with the regional bonus team.', materialMultiplier: 1.25 }, costs: { gold: 900 }, baseRewards: { companionEssence: 14, gold: 1216, companionXp: 323, bondXp: 52, materials: { ASTRAL_SCRIPT: 2, SUNSTONE_ORE: 9 } }, bonusRewards: { companionEssence: 10, materials: { SUNSTONE_ORE: 2 } }, bonusRewardChanceByGrade: { A: .12, S: .20 } },
    { id: 'MISSION_FROST_RESONANCE_6H', name: 'Frostmarch Resonance Survey', originId: 'REG_FROSTMARCH', durationMs: 6 * 3600_000, missionVersion: 1, minCompanions: 2, maxCompanions: 3, minimumPenLevel: 2, minimumLevel: 18, recommendedPower: 3250, requirements: [{ type: 'role_count', role: 'tank', count: 1 }, { type: 'min_bond', value: 5, count: 2 }, { type: 'origin_count', originId: 'REG_FROSTMARCH', count: 1 }], bonusRequirements: [{ type: 'origin_count', originId: 'REG_FROSTMARCH', count: 2 }, { type: 'affinity_count', affinity: 'arcane', count: 1 }], specialtyBonus: { label: 'Resonant bonding: +30% Bond XP with the regional bonus team.', bondXpMultiplier: 1.30 }, costs: { gold: 940 }, baseRewards: { companionEssence: 16, gold: 1280, companionXp: 338, bondXp: 56, materials: { CHOIR_BLOOM: 2, FROSTIRON: 6, ICEFIN: 4 } }, bonusRewards: { companionEssence: 10, materials: { FROSTIRON: 2 } }, bonusRewardChanceByGrade: { A: .11, S: .20 } },
    { id: 'MISSION_ASHLANDS_SALVAGE_8H', name: 'Blackglass Salvage Run', originId: 'REG_ASHLANDS', durationMs: 8 * 3600_000, missionVersion: 1, minCompanions: 2, maxCompanions: 3, minimumPenLevel: 2, minimumLevel: 20, recommendedPower: 3600, requirements: [{ type: 'role_count', role: 'damage', count: 1 }, { type: 'min_ascension', tier: 1, count: 2 }, { type: 'origin_count', originId: 'REG_ASHLANDS', count: 1 }], bonusRequirements: [{ type: 'origin_count', originId: 'REG_ASHLANDS', count: 2 }, { type: 'affinity_count', affinity: 'construct', count: 1 }], specialtyBonus: { label: 'Salvage expertise: +30% base material yield with the regional bonus team.', materialMultiplier: 1.30 }, costs: { gold: 1250 }, baseRewards: { companionEssence: 24, gold: 1680, companionXp: 465, bondXp: 72, materials: { BLACKGLASS_CORE: 2, BLACKGLASS_ORE: 7 } }, bonusRewards: { companionEssence: 14, materials: { BANNER_ASH: 2 } }, bonusRewardChanceByGrade: { A: .09, S: .20 } },
    { id: 'MISSION_OLD_FRIENDS_8H', name: 'Old Friends Patrol', originId: 'REG_001', durationMs: 8 * 3600_000, missionVersion: 1, minCompanions: 3, maxCompanions: 3, minimumPenLevel: 2, minimumBondLevel: 6, recommendedPower: 2850, requirements: [{ type: 'max_rarity', rarity: 'standard' }, { type: 'min_bond', value: 6 }], bonusRequirements: [{ type: 'origin_count', originId: 'REG_001', count: 3 }, { type: 'affinity_unique' }], specialtyBonus: { label: 'Veteran bond: +35% Bond XP when the full Asterfall Standard trio qualifies.', bondXpMultiplier: 1.35 }, costs: { gold: 950 }, baseRewards: { companionEssence: 20, gold: 1312, companionXp: 420, bondXp: 76, materials: { WISP_DUST: 5, COPPER_ORE: 35, GREENWOOD_LOG: 35 } }, bonusRewards: { companionEssence: 16, materials: { TRIAL_SANCTUARY_MATERIAL: 1 } }, bonusRewardChanceByGrade: { A: .12, S: .20 } },
    { id: 'MISSION_PRESTIGE_VIGIL_12H', name: 'Sanctuary Prestige Vigil', durationMs: 12 * 3600_000, missionVersion: 1, minCompanions: 3, maxCompanions: 3, minimumPenLevel: 3, minimumLevel: 20, recommendedPower: 4250, requirements: [{ type: 'min_rarity', rarity: 'elite', count: 2 }, { type: 'min_ascension', tier: 2, count: 3 }, { type: 'min_bond', value: 7, count: 3 }], bonusRequirements: [{ type: 'min_rarity', rarity: 'prestige', count: 1 }, { type: 'affinity_diversity', count: 3 }], specialtyBonus: { label: 'Prestige mentorship: +20% Companion XP and +10% Essence when a Prestige companion joins.', companionXpMultiplier: 1.20, essenceMultiplier: 1.10 }, costs: { gold: 1750 }, baseRewards: { companionEssence: 36, gold: 2320, companionXp: 630, bondXp: 96, materials: { TRIAL_SANCTUARY_MATERIAL: 2, SUNSTONE_ORE: 6, FROSTIRON: 5, BLACKGLASS_ORE: 4 } }, bonusRewards: { companionEssence: 24, materials: { TRIAL_SANCTUARY_MATERIAL: 1 } }, bonusRewardChanceByGrade: { A: .08, S: .18 }, bondstoneEligible: true },
];
const companionMission = (id) => exports.COMPANION_MISSIONS.find(x => x.id === id);
exports.companionMission = companionMission;
exports.COMPANION_PROVING_GROUNDS = [
    { id: 'PG_UNDERESTIMATED', name: 'Underestimated', description: 'Defeat a boss while using a Rare-or-lower Combat Companion.', eventTypes: ['boss_defeat'], targetCount: 1, condition: { maxRarity: 'rare' }, rewards: { companionEssence: 100, gold: 2500, bondstones: 1 } },
    { id: 'PG_TRUSTED_ALLY', name: 'Trusted Ally', description: 'Complete a Dungeon using a Companion with Bond Level 8+.', eventTypes: ['dungeon_complete'], targetCount: 1, condition: { minBondLevel: 8 }, rewards: { companionEssence: 80, gold: 2200, bondstones: 0, materials: { TRIAL_SANCTUARY_MATERIAL: 1 } } },
    { id: 'PG_BORROWED_DEFENSE', name: 'Borrowed Defense', description: 'As a Damage character, complete content using a Tank Companion.', eventTypes: ['battle_complete', 'boss_defeat', 'dungeon_complete'], targetCount: 3, condition: { requiredCharacterRole: 'damage', requiredCompanionRole: 'tank' }, rewards: { companionEssence: 75, gold: 1800, bondstones: 0 } },
    { id: 'PG_OLD_FRIENDS', name: 'Old Friends', description: 'Complete 25 battles using a Standard Companion.', eventTypes: ['battle_complete'], targetCount: 25, condition: { requiredRarity: 'standard' }, rewards: { companionEssence: 130, gold: 3200, bondstones: 1 } },
    { id: 'PG_REGIONAL_LOYALTY', name: 'Regional Loyalty', description: 'Clear a Companion Trial boss with at least two Companions from the same origin.', eventTypes: ['trial_boss_clear'], targetCount: 1, condition: { requiredOriginCount: 2 }, rewards: { companionEssence: 110, gold: 2600, bondstones: 1 } },
    { id: 'PG_AGAINST_ODDS', name: 'Against the Odds', description: 'Clear a Companion Trial floor below its recommended Companion Team Power.', eventTypes: ['trial_floor_clear', 'trial_boss_clear'], targetCount: 1, condition: { belowRecommendedPower: true }, rewards: { companionEssence: 90, gold: 2100, bondstones: 0 } },
    { id: 'PG_MIXED_COMPANY', name: 'Mixed Company', description: 'Clear Companion Trials with one Standard, one Rare and one Elite/Prestige.', eventTypes: ['trial_floor_clear', 'trial_boss_clear'], targetCount: 3, condition: { rarityMix: ['standard', 'rare', 'elite'] }, rewards: { companionEssence: 150, gold: 3400, bondstones: 1 } },
];
exports.COMPANION_CODEX_MILESTONES = [
    { id: 'CODEX_COLLECTOR_I', name: 'Companion Collector I', description: 'Own 5 Combat Companions.', requirement: { type: 'owned_total', count: 5 }, reward: { companionEssence: 120, rewardIds: ['PROFILE_BADGE_COMPANION_COLLECTOR_I'] } },
    { id: 'CODEX_COLLECTOR_II', name: 'Companion Collector II', description: 'Own 15 Combat Companions.', requirement: { type: 'owned_total', count: 15 }, reward: { companionEssence: 200, rewardIds: ['PROFILE_BACKGROUND_COMPANION_GALLERY'], showcaseSlots: 2 } },
    { id: 'CODEX_BONDKEEPER', name: 'Bondkeeper', description: 'Reach Bond 10 with 5 Combat Companions.', requirement: { type: 'bond_10', count: 5 }, reward: { companionEssence: 160, rewardIds: ['TITLE_BONDKEEPER'] } },
    { id: 'CODEX_MASTER_HANDLER', name: 'Master Handler', description: 'Fully Master 3 Combat Companions.', requirement: { type: 'mastered', count: 3 }, reward: { companionEssence: 250, rewardIds: ['PROFILE_BORDER_MASTER_HANDLER'], showcaseSlots: 3 } },
    { id: 'CODEX_WORLDLY_COMPANY', name: 'Worldly Company', description: 'Own Combat Companions from 5 different origins.', requirement: { type: 'origins_owned', count: 5 }, reward: { companionEssence: 180, rewardIds: ['PROFILE_BADGE_WORLDLY_COMPANY'] } },
    { id: 'CODEX_COLLECTOR_III', name: 'Companion Collector III', description: 'Own 24 Combat Companions.', requirement: { type: 'owned_total', count: 24 }, reward: { companionEssence: 350, rewardIds: ['TITLE_COMPANION_CURATOR'] } },
    { id: 'CODEX_BONDKEEPER_II', name: 'Bondkeeper II', description: 'Reach Bond 10 with 12 Combat Companions.', requirement: { type: 'bond_10', count: 12 }, reward: { companionEssence: 300, rewardIds: ['PROFILE_BACKGROUND_BONDED_COMPANY'] } },
    { id: 'CODEX_MASTER_HANDLER_II', name: 'Master Handler II', description: 'Fully Master 8 Combat Companions.', requirement: { type: 'mastered', count: 8 }, reward: { companionEssence: 450, rewardIds: ['TITLE_MASTER_OF_COMPANIONS'] } },
    { id: 'CODEX_PRESTIGE_KEEPER', name: 'Prestige Keeper', description: 'Own 3 Prestige Combat Companions.', requirement: { type: 'owned_rarity', rarity: 'prestige', count: 3 }, reward: { companionEssence: 300, rewardIds: ['PROFILE_BADGE_PRESTIGE_KEEPER'] } },
    { id: 'CODEX_EVENT_HISTORIAN', name: 'Event Historian', description: 'Own 5 annual Event Companions.', requirement: { type: 'event_owned', count: 5 }, reward: { companionEssence: 250, rewardIds: ['PROFILE_BACKGROUND_EVENT_HISTORIAN'] } },
    { id: 'CODEX_TRIALBOUND', name: 'Trialbound', description: 'Own 3 companions earned from special Companion challenges.', requirement: { type: 'trial_boss_owned', count: 3 }, reward: { companionEssence: 325, rewardIds: ['PROFILE_BORDER_TRIALBOUND'] } },
];
exports.COMPANION_SPECIAL_CHALLENGES = [
    { id: 'CHALLENGE_OATHGLASS_KNIGHTLING', name: 'Oathglass Reflection Trial', bossId: 'BOSS_COMPANION_OATHGLASS', rewardCompanionId: 'UNIT_012', recommendedTeamPower: 3800, teamRestrictions: [{ type: 'affinity_unique' }], requirements: [
            { type: 'trial_floor', amount: 20, description: 'Reach Companion Trial Floor 20.' }, { type: 'boss_clear_count', target: 'FALLEN_KNIGHT', amount: 10, description: 'Defeat the Fallen Knight 10 times.' }, { type: 'companion_owned', target: 'UNIT_007', amount: 1, description: 'Own Gloamknife Shade.' }, { type: 'companion_bond_total', amount: 18, originId: 'REG_001', description: 'Reach 18 total Bond across Asterfall companions.' },
        ] },
    { id: 'CHALLENGE_TYRANTS_HEIR', name: "Tyrant's Heir Trial", bossId: 'BOSS_COMPANION_TYRANT_HEIR', rewardCompanionId: 'UNIT_016', recommendedTeamPower: 3950, teamRestrictions: [{ type: 'require_affinity', affinity: 'primal', count: 1 }, { type: 'require_affinity', affinity: 'radiant', count: 1 }], requirements: [
            { type: 'trial_floor', amount: 20, description: 'Reach Companion Trial Floor 20.' }, { type: 'companion_owned', target: 'UNIT_013', description: 'Own Dune Stalker.' }, { type: 'companion_owned', target: 'UNIT_014', description: 'Own Oasis Djinnling.' }, { type: 'companion_owned', target: 'UNIT_015', description: 'Own Solar Scarab.' }, { type: 'companion_bond_total', amount: 18, originId: 'REG_SUNSCAR', description: 'Reach 18 total Bond across Sunscar companions.' },
        ] },
    { id: 'CHALLENGE_WYRM_ECHO', name: 'Wyrm Echo Trial', bossId: 'BOSS_COMPANION_WYRM_ECHO', rewardCompanionId: 'UNIT_020', recommendedTeamPower: 4200, teamRestrictions: [{ type: 'require_affinity', affinity: 'wild', count: 1 }, { type: 'require_affinity', affinity: 'arcane', count: 1 }], requirements: [
            { type: 'trial_floor', amount: 25, description: 'Reach Companion Trial Floor 25.' }, { type: 'companion_owned', target: 'UNIT_017', description: 'Own Rime Wolf Pup.' }, { type: 'companion_owned', target: 'UNIT_018', description: 'Own Bell Sprite.' }, { type: 'companion_owned', target: 'UNIT_019', description: 'Own Choir Golem.' }, { type: 'companion_bond_total', amount: 18, originId: 'REG_FROSTMARCH', description: 'Reach 18 total Bond across Frostmarch companions.' },
        ] },
    { id: 'CHALLENGE_REGENT_SHADE', name: 'Regent Shade Trial', bossId: 'BOSS_COMPANION_REGENT_SHADE', rewardCompanionId: 'UNIT_024', recommendedTeamPower: 4400, teamRestrictions: [{ type: 'affinity_diversity', count: 3 }], requirements: [
            { type: 'trial_floor', amount: 30, description: 'Reach Companion Trial Floor 30.' }, { type: 'companion_owned', target: 'UNIT_021', description: 'Own Obsidian Drakelet.' }, { type: 'companion_owned', target: 'UNIT_022', description: 'Own Forge Custodian.' }, { type: 'companion_owned', target: 'UNIT_023', description: 'Own Primal Spark.' }, { type: 'companion_bond_total', amount: 21, originId: 'REG_ASHLANDS', description: 'Reach 21 total Bond across Ashlands companions.' },
        ] },
    { id: 'CHALLENGE_ASHEN_SUNWYRM_FUTURE', name: 'Ashen Sunwyrm Challenge', bossId: 'BOSS_COMPANION_ASHEN_SUNWYRM', rewardCompanionId: 'FUTURE_ASHEN_SUNWYRM', recommendedTeamPower: 4350, requirements: [
            { type: 'region_completion', target: 'REG_SUNSCAR', description: 'Complete Sunscar story progression.' }, { type: 'trial_floor', amount: 25, description: 'Reach Companion Trial Floor 25.' }, { type: 'boss_clear_count', target: 'SUNSCAR_REGIONAL_BOSS', amount: 15, description: 'Defeat the Sunscar regional boss 15 times.' }, { type: 'companion_bond_total', amount: 18, originId: 'REG_SUNSCAR', description: 'Reach 18 total Bond across Sunscar companions.' },
        ] },
];
const utcBounds = (seasonKey) => { const [y, m] = seasonKey.split('-').map(Number); const startsAt = new Date(Date.UTC(y, m - 1, 1)).toISOString(); const endsAt = new Date(Date.UTC(y, m, 1)).toISOString(); return { startsAt, endsAt }; };
exports.COMPANION_TRIAL_ROTATIONS = [
    { id: 'ROTATION_1_GLASS_AND_SAND', name: 'Glass & Sand', floorSetId: 'tower_v1', modifiers: ['armored', 'unstable_magic'], rewardSetId: 'monthly_v1', specialChallenges: ['NO_PRESTIGE_15', 'SUNSCAR_PAIR', 'AFFINITY_TRIAD'], featuredOrigin: 'REG_SUNSCAR', featuredCompanionIds: ['UNIT_013', 'UNIT_014', 'UNIT_015', 'UNIT_016'] },
    { id: 'ROTATION_2_BELLS_AND_SHADOW', name: 'Bells & Shadow', floorSetId: 'tower_v1', modifiers: ['thick_hide', 'execution'], rewardSetId: 'monthly_v1', specialChallenges: ['STANDARD_BOSS', 'FROSTMARCH_PAIR', 'RADIANT_UMBRAL'], featuredOrigin: 'REG_FROSTMARCH', featuredCompanionIds: ['UNIT_017', 'UNIT_018', 'UNIT_019', 'UNIT_020'] },
    { id: 'ROTATION_3_CRUCIBLE', name: 'The Crucible', floorSetId: 'tower_v1', modifiers: ['relentless', 'frailty'], rewardSetId: 'monthly_v1', specialChallenges: ['RARITY_SPECTRUM', 'ASHLANDS_PAIR', 'NO_CONSTRUCT_15'], featuredOrigin: 'REG_ASHLANDS', featuredCompanionIds: ['UNIT_021', 'UNIT_022', 'UNIT_023', 'UNIT_024'] },
    { id: 'ROTATION_4_ROOTS_AND_RUNES', name: 'Roots & Runes', floorSetId: 'tower_v1', modifiers: ['rushing', 'shattering'], rewardSetId: 'monthly_v1', specialChallenges: ['ASTERFALL_PAIR', 'PRIMAL_WILD_PAIR', 'FLAWLESS_15'], featuredOrigin: 'REG_001', featuredCompanionIds: ['UNIT_001', 'UNIT_002', 'UNIT_003', 'UNIT_004'] },
    { id: 'ROTATION_5_RIFT_CONVERGENCE', name: 'Rift Convergence', floorSetId: 'tower_v1', modifiers: ['arcane_storm', 'anti_heal'], rewardSetId: 'monthly_v1', specialChallenges: ['AFFINITY_TRIAD', 'WORLDLY_TRIO', 'UNDER_POWER_20'] },
    { id: 'ROTATION_6_ECHO_CROWN', name: 'Echo Crown', floorSetId: 'tower_v1', modifiers: ['predator', 'armored'], rewardSetId: 'monthly_v1', specialChallenges: ['RADIANT_UMBRAL', 'RARITY_SPECTRUM', 'PRIMAL_WILD_PAIR'] },
];
exports.COMPANION_TRIAL_ROTATION_ANCHOR = '2026-09';
function companionTrialRotationIndex(seasonKey) {
    const [year, month] = seasonKey.split('-').map(Number), [anchorYear, anchorMonth] = exports.COMPANION_TRIAL_ROTATION_ANCHOR.split('-').map(Number);
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12)
        throw new Error('invalid_companion_trial_season_key');
    const delta = (year - anchorYear) * 12 + (month - anchorMonth);
    return ((delta % exports.COMPANION_TRIAL_ROTATIONS.length) + exports.COMPANION_TRIAL_ROTATIONS.length) % exports.COMPANION_TRIAL_ROTATIONS.length;
}
function companionTrialRotation(seasonKey) { return exports.COMPANION_TRIAL_ROTATIONS[companionTrialRotationIndex(seasonKey)]; }
function companionTrialSeasonDefinition(seasonKey) {
    const bounds = utcBounds(seasonKey), rotation = companionTrialRotation(seasonKey);
    return { seasonKey, ...bounds, rotationId: rotation.id, rotationName: rotation.name, floorSetId: rotation.floorSetId, modifiers: [...rotation.modifiers], rewardSetId: rotation.rewardSetId, specialChallenges: [...rotation.specialChallenges], featuredOrigin: 'featuredOrigin' in rotation ? rotation.featuredOrigin : undefined, featuredCompanionIds: 'featuredCompanionIds' in rotation ? [...rotation.featuredCompanionIds] : undefined };
}
