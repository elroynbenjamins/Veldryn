"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SECONDARY_OFFENSE_RATES_V2 = exports.SECONDARY_OFFENSE_TAG_V2 = void 0;
exports.secondaryOffenseConvertedV2 = secondaryOffenseConvertedV2;
exports.secondaryOffenseScaleV2 = secondaryOffenseScaleV2;
exports.secondaryOffenseAttackPowerV2 = secondaryOffenseAttackPowerV2;
/** 2.0 secondary offense: tanks and supports convert part of their Defense,
 * max HP and healing/shield power ("ability power") into attack for damage
 * they deal. Opt-in per actor through SECONDARY_OFFENSE_TAG_V2; without the
 * tag the engine keeps the legacy role contribution, so no existing replay,
 * fixture or live route changes. Candidate rates, NOT approved balance. */
const calculations_1 = require("../calculations");
const skill_catalog_1 = require("./skill-catalog");
const secondary_offense_tag_1 = require("./secondary-offense-tag");
Object.defineProperty(exports, "SECONDARY_OFFENSE_TAG_V2", { enumerable: true, get: function () { return secondary_offense_tag_1.SECONDARY_OFFENSE_TAG_V2; } });
exports.SECONDARY_OFFENSE_RATES_V2 = {
    BASTION: { defense: .20, hp: 0, healing: 0 },
    IRONWARDEN: { defense: .15, hp: .01, healing: 0 },
    DREADGUARD: { defense: 0, hp: .03, healing: 0 },
    DAWNKEEPER: { defense: 0, hp: 0, healing: .35 },
    STONECALLER: { defense: .10, hp: 0, healing: .20 },
};
const byClass = new Map();
for (const [classId, rates] of Object.entries(exports.SECONDARY_OFFENSE_RATES_V2)) {
    byClass.set(classId, rates);
    byClass.set(skill_catalog_1.CLASS_NAMES_V2[classId], rates);
}
/** Full value up to 50% of attack, then diminishing towards +100% attack, so
 * a pure HP/Defense build never becomes independent of its weapon. Never
 * lower than the legacy role contribution. */
function secondaryOffenseConvertedV2(attackPower, raw) {
    if (!(attackPower > 0) || !(raw > 0))
        return 0;
    const knee = attackPower * .5;
    return raw <= knee ? raw : knee + knee * (1 - Math.exp(-(raw - knee) / knee));
}
/** Scale from the optional companion tag; 1 when absent or malformed. */
function secondaryOffenseScaleV2(actor) {
    const tag = actor.tags?.find(t => t.startsWith(secondary_offense_tag_1.SECONDARY_OFFENSE_SCALE_TAG_PREFIX_V2));
    if (!tag)
        return 1;
    const bps = Number(tag.slice(secondary_offense_tag_1.SECONDARY_OFFENSE_SCALE_TAG_PREFIX_V2.length));
    return Number.isSafeInteger(bps) && bps >= secondary_offense_tag_1.SECONDARY_OFFENSE_SCALE_BPS_RANGE_V2[0] && bps <= secondary_offense_tag_1.SECONDARY_OFFENSE_SCALE_BPS_RANGE_V2[1] ? bps / 10000 : 1;
}
function secondaryOffenseAttackPowerV2(actor) {
    const { attackPower, defense, maxHp, healingPower } = actor.stats;
    const legacy = (0, calculations_1.roleAdjustedAttackPower)({ team: actor.team, role: actor.role, attackPower, defense, maxHp, healingPower });
    if (actor.team !== 'players' || !actor.combatV2 || !actor.tags?.includes(secondary_offense_tag_1.SECONDARY_OFFENSE_TAG_V2))
        return legacy;
    const rates = actor.classId ? byClass.get(actor.classId) : undefined;
    if (!rates || ![attackPower, defense, maxHp, healingPower].every(n => Number.isFinite(n) && n >= 0))
        return legacy;
    const raw = rates.defense * defense + rates.hp * maxHp + rates.healing * healingPower;
    return Math.max(legacy, (attackPower + secondaryOffenseConvertedV2(attackPower, raw)) * secondaryOffenseScaleV2(actor));
}
