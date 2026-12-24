"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SOLO_POTION_REVIEW_EVENT = exports.SOLO_POTION_REVIEW_CAP = void 0;
exports.soloPotionReviewPlanV2 = soloPotionReviewPlanV2;
/** Explicit private solo-story balance probe, not an inventory or gameplay authority.
 * Use the owner-selected 2.0 story boss cap (3) and shared authored potion fractions.
 * Each run has its own equipped stock. No revival, free heals or class modifiers.
 */
const healing_potion_catalog_1 = require("../../../shared/healing-potion-catalog");
exports.SOLO_POTION_REVIEW_CAP = 3;
exports.SOLO_POTION_REVIEW_EVENT = 'QA_STORY_HEALING_POTION:';
function soloPotionReviewPlanV2(input, config, choiceAuthorized) {
    if (config === undefined)
        return undefined;
    const actor = input.players[0], boss = input.enemies[0];
    if (!choiceAuthorized || input.players.length !== 1 || input.enemies.length !== 1 ||
        !actor.id.startsWith('QA_PLAYER_') || !input.seed.startsWith('choice-matrix-') ||
        !boss.boss || !['BOSS_002', 'BOSS_003'].includes(boss.id) ||
        !actor.combatV2 || input.initialPlayerState !== undefined || actor.alchemyModifiers !== undefined)
        throw Error('solo_potion_review_scope');
    const { itemId, quantity, thresholdPct } = config;
    const fraction = (0, healing_potion_catalog_1.healingPotionFraction)(itemId);
    if (fraction === undefined || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > exports.SOLO_POTION_REVIEW_CAP ||
        !Number.isSafeInteger(thresholdPct) || thresholdPct < 10 || thresholdPct > 90)
        throw Error('solo_potion_review_invalid_stock');
    let remaining = quantity;
    return { afterIncomingHit(now, source, target, hpDamage, events) {
            if (remaining <= 0 || source.definition.id !== boss.id || target.definition.id !== actor.id ||
                !target.alive || target.downed || target.hp <= 0 || hpDamage <= 0 ||
                target.hp / target.definition.stats.maxHp > thresholdPct / 100)
                return;
            const amount = Math.min(target.definition.stats.maxHp - target.hp, Math.ceil(target.definition.stats.maxHp * fraction));
            if (amount <= 0)
                return;
            target.hp += amount;
            remaining--;
            events.push({ atMs: now, type: 'heal', actorId: actor.id, targetId: actor.id, abilityId: exports.SOLO_POTION_REVIEW_EVENT + itemId,
                amount: Number(amount.toFixed(2)), detail: 'private_review_consumed_one_equipped_potion' });
        } };
}
