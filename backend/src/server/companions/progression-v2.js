"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.activeCompanionTechnique = void 0;
exports.companionXpToNextServer = companionXpToNextServer;
exports.techniqueUnlocked = techniqueUnlocked;
exports.selectCompanionTechnique = selectCompanionTechnique;
exports.clearCompanionTechnique = clearCompanionTechnique;
exports.grantCombatCompanionOrConvertDuplicate = grantCombatCompanionOrConvertDuplicate;
exports.awardCompanionXpServer = awardCompanionXpServer;
exports.awardCompanionBondXpServer = awardCompanionBondXpServer;
exports.companionUnlockRequirementSatisfied = companionUnlockRequirementSatisfied;
exports.companionUnlockRequirementsSatisfied = companionUnlockRequirementsSatisfied;
exports.companionUnlockRequirementProgress = companionUnlockRequirementProgress;
exports.companionCodexEntry = companionCodexEntry;
exports.setCompanionShowcase = setCompanionShowcase;
const content_1 = require("./content");
Object.defineProperty(exports, "activeCompanionTechnique", { enumerable: true, get: function () { return content_1.activeCompanionTechnique; } });
const policy_1 = require("./policy");
const trial_season_1 = require("./trial-season");
const XP_MULT = { standard: 1, rare: 1.08, elite: 1.16, prestige: 1.25 };
const BOND_THRESHOLDS = [0, 270, 630, 1110, 1740, 2520, 3480, 4620, 5970, 7560];
const LEGACY_BOND_THRESHOLDS = [0, 90, 210, 370, 580, 840, 1160, 1540, 1990, 2520];
function companionXpToNextServer(companionId, level) { const def = (0, content_1.companionServerDefinition)(companionId); if (!def)
    throw new Error('unknown_companion'); if (level >= content_1.COMPANION_RARITY_MAX_LEVEL[def.rarity])
    return 0; return Math.max(1, Math.round(65 * Math.pow(1.16, Math.max(0, level - 1)) * XP_MULT[def.rarity])); }
function techniqueUnlocked(progress, techniqueId) { const t = (0, content_1.companionTechnique)(techniqueId); if (!t || t.companionId !== progress.companionId)
    return false; const asc = progress.ascensionTier >= t.unlock.ascensionTier, bond = progress.bondLevel >= t.unlock.bondLevel; return t.unlock.mode === 'all' ? asc && bond : asc || bond; }
const NO_COST = { gold: 0, companionEssence: 0 };
/** Legacy `companion_technique` command, kept so older clients and queued
 * commands keep working. It can only ever confirm the one technique, free. */
function selectCompanionTechnique(progress, techniqueId, economy) {
    const t = (0, content_1.companionSignatureTechnique)(progress.companionId);
    if (!t || t.id !== techniqueId)
        throw new Error('invalid_companion_technique');
    if (!techniqueUnlocked(progress, t.id))
        throw new Error('companion_technique_locked');
    return { progress: progress.selectedTechniqueId === t.id ? progress : { ...progress, selectedTechniqueId: t.id }, economy, cost: NO_COST };
}
/** Legacy field clear. Free, because there is no longer a path to buy back. */
function clearCompanionTechnique(progress, economy) { return { progress: progress.selectedTechniqueId ? { ...progress, selectedTechniqueId: undefined } : progress, economy, cost: NO_COST }; }
function grantCombatCompanionOrConvertDuplicate(input) {
    const def = (0, content_1.companionServerDefinition)(input.companionId);
    if (!def)
        throw new Error('unknown_companion');
    if (input.owned[input.companionId])
        return { owned: input.owned, companionEssence: input.companionEssence + content_1.COMPANION_DUPLICATE_ESSENCE[def.rarity], duplicate: true, convertedEssence: content_1.COMPANION_DUPLICATE_ESSENCE[def.rarity] };
    const p = input.obtainedProgress ?? { companionId: def.id, level: 1, xp: 0, ascensionTier: 0, bondLevel: 1, bondXp: 0, bondTraitUnlocked: false };
    return { owned: { ...input.owned, [def.id]: p }, companionEssence: input.companionEssence, duplicate: false, convertedEssence: 0 };
}
function awardCompanionXpServer(input) {
    const def = (0, content_1.companionServerDefinition)(input.progress.companionId);
    if (!def)
        throw new Error('unknown_companion');
    let p = { ...input.progress }, remaining = Math.max(0, Math.floor(input.amount));
    const rarityMax = content_1.COMPANION_RARITY_MAX_LEVEL[def.rarity], currentCap = Math.min((0, policy_1.companionLevelCap)(def.id, p.ascensionTier), Number.isFinite(input.maxLevelCap) ? Math.max(1, Math.floor(input.maxLevelCap)) : 35);
    while (remaining > 0 && p.level < Math.min(rarityMax, currentCap)) {
        const needed = companionXpToNextServer(def.id, p.level) - p.xp;
        if (remaining < needed) {
            p.xp += remaining;
            remaining = 0;
            break;
        }
        remaining -= needed;
        p.level++;
        p.xp = 0;
    }
    if (p.level >= currentCap && currentCap < rarityMax) {
        p.xp = 0;
        let lifetimeCapacity = 0;
        for (let level = p.level; level < rarityMax; level++)
            lifetimeCapacity += companionXpToNextServer(def.id, level);
        const prior = Math.min(lifetimeCapacity, Math.max(0, Math.floor(p.bankedXp ?? 0))), bankedXp = Math.min(lifetimeCapacity, prior + remaining);
        p.bankedXp = bankedXp;
        return { progress: p, companionEssence: input.companionEssence, overflow: normalizeOverflow(input.overflow, input.serverNowMs), convertedEssence: 0, droppedXp: Math.max(0, remaining - (bankedXp - prior)) };
    }
    if (p.level >= rarityMax && remaining > 0) {
        const overflow = normalizeOverflow(input.overflow, input.serverNowMs), room = Math.max(0, content_1.COMPANION_MAX_XP_WEEKLY_ESSENCE_CAP - overflow.essenceConvertedThisWeek), converted = Math.min(room, Math.floor(remaining * content_1.COMPANION_MAX_XP_ESSENCE_RATE));
        return { progress: { ...p, xp: 0 }, companionEssence: input.companionEssence + converted, overflow: { ...overflow, essenceConvertedThisWeek: overflow.essenceConvertedThisWeek + converted }, convertedEssence: converted, droppedXp: remaining };
    }
    return { progress: p, companionEssence: input.companionEssence, overflow: normalizeOverflow(input.overflow, input.serverNowMs), convertedEssence: 0, droppedXp: 0 };
}
function normalizeOverflow(value, nowMs) { const weekKey = (0, trial_season_1.companionTrialWeekKey)(nowMs); return value?.weekKey === weekKey ? { weekKey, essenceConvertedThisWeek: Math.max(0, Math.floor(value.essenceConvertedThisWeek)) } : { weekKey, essenceConvertedThisWeek: 0 }; }
/** Rebase old cumulative (or legacy within-level) XP exactly once. */
function rebaseLegacyBondXp(level, rawXp) {
    const index = Math.max(0, Math.min(9, level - 1)), oldFloor = LEGACY_BOND_THRESHOLDS[index];
    if (level >= 10)
        return BOND_THRESHOLDS[9];
    const oldNext = LEGACY_BOND_THRESHOLDS[index + 1], newFloor = BOND_THRESHOLDS[index], newNext = BOND_THRESHOLDS[index + 1];
    const earned = rawXp < oldFloor ? rawXp : rawXp - oldFloor, ratio = Math.max(0, Math.min(1, earned / Math.max(1, oldNext - oldFloor)));
    return Math.min(newNext - 1, newFloor + Math.round((newNext - newFloor) * ratio));
}
function awardCompanionBondXpServer(progress, amount) {
    let level = Math.max(1, Math.min(10, progress.bondLevel));
    let total = Math.max(BOND_THRESHOLDS[level - 1], progress.bondCurveVersion === 2 ? progress.bondXp : rebaseLegacyBondXp(level, progress.bondXp)) + Math.max(0, Math.floor(amount));
    while (level < 10 && total >= BOND_THRESHOLDS[level])
        level++;
    if (level >= 10)
        return { ...progress, bondLevel: 10, bondXp: BOND_THRESHOLDS[9], bondCurveVersion: 2, bondTraitUnlocked: true };
    return { ...progress, bondLevel: level, bondXp: total, bondCurveVersion: 2, bondTraitUnlocked: progress.bondTraitUnlocked };
}
function companionUnlockRequirementSatisfied(r, f) {
    switch (r.type) {
        case 'trial_floor': return f.highestTrialFloor >= (r.amount ?? 1);
        case 'special_boss_clear': return !!r.target && f.specialBossClears.has(r.target);
        case 'boss_clear_count': return !!r.target && (f.bossClearCounts[r.target] ?? 0) >= (r.amount ?? 1);
        case 'region_completion': return !!r.target && f.regionCompletion.has(r.target);
        case 'event_completion': return !!r.target && f.eventCompletion.has(r.target);
        case 'companion_owned': return !!r.target && f.ownedCompanionIds.has(r.target);
        case 'companion_role_owned': return !!r.target && (f.ownedByRole[r.target] ?? 0) >= (r.amount ?? 1);
        case 'companion_bond_total': return (r.originId ? (f.bondTotalByOrigin?.[r.originId] ?? 0) : f.bondTotal) >= (r.amount ?? 1);
        case 'companion_level_total': return (r.originId ? (f.levelTotalByOrigin?.[r.originId] ?? 0) : f.levelTotal) >= (r.amount ?? 1);
        case 'achievement': return !!r.target && f.achievements.has(r.target);
        case 'currency_cost': return f.companionEssence >= (r.amount ?? 0);
        case 'mastery': return (typeof r.legacyTrialFloor === 'number' && r.legacyTrialFloor > 0 && f.highestTrialFloor >= r.legacyTrialFloor) || (!!r.target && (f.mastery[r.target] ?? 0) >= (r.amount ?? 1));
        case 'reputation': return !!r.target && (f.reputation[r.target] ?? 0) >= (r.amount ?? 1);
        case 'event_challenge': return !!r.target && f.eventChallenges.has(r.target);
        default: return false;
    }
}
function companionUnlockRequirementsSatisfied(requirements, facts) { return requirements.every(r => companionUnlockRequirementSatisfied(r, facts)); }
function companionUnlockRequirementProgress(r, f) {
    const total = Math.max(1, r.amount ?? 1);
    let current = 0;
    switch (r.type) {
        case 'trial_floor':
            current = f.highestTrialFloor;
            break;
        case 'special_boss_clear':
            current = !!r.target && f.specialBossClears.has(r.target) ? 1 : 0;
            break;
        case 'boss_clear_count':
            current = r.target ? f.bossClearCounts[r.target] ?? 0 : 0;
            break;
        case 'region_completion':
            current = !!r.target && f.regionCompletion.has(r.target) ? 1 : 0;
            break;
        case 'event_completion':
            current = !!r.target && f.eventCompletion.has(r.target) ? 1 : 0;
            break;
        case 'companion_owned':
            current = !!r.target && f.ownedCompanionIds.has(r.target) ? 1 : 0;
            break;
        case 'companion_role_owned':
            current = r.target ? f.ownedByRole[r.target] ?? 0 : 0;
            break;
        case 'companion_bond_total':
            current = r.originId ? f.bondTotalByOrigin?.[r.originId] ?? 0 : f.bondTotal;
            break;
        case 'companion_level_total':
            current = r.originId ? f.levelTotalByOrigin?.[r.originId] ?? 0 : f.levelTotal;
            break;
        case 'achievement':
            current = !!r.target && f.achievements.has(r.target) ? 1 : 0;
            break;
        case 'currency_cost':
            current = f.companionEssence;
            break;
        case 'mastery':
            current = typeof r.legacyTrialFloor === 'number' && r.legacyTrialFloor > 0 && f.highestTrialFloor >= r.legacyTrialFloor ? total : r.target ? f.mastery[r.target] ?? 0 : 0;
            break;
        case 'reputation':
            current = r.target ? f.reputation[r.target] ?? 0 : 0;
            break;
        case 'event_challenge':
            current = !!r.target && f.eventChallenges.has(r.target) ? 1 : 0;
            break;
    }
    return { current: Math.min(total, Math.max(0, current)), total, complete: companionUnlockRequirementSatisfied(r, f) };
}
function companionCodexEntry(progress, companionId) { const def = (0, content_1.companionServerDefinition)(companionId); if (!def)
    throw new Error('unknown_companion'); return { companionId, name: def.name, owned: !!progress, discovered: true, rarity: def.rarity, originId: def.originId, role: def.role, level: progress?.level ?? 0, maxLevel: content_1.COMPANION_RARITY_MAX_LEVEL[def.rarity], ascensionTier: progress?.ascensionTier ?? 0, bondLevel: progress?.bondLevel ?? 0, selectedTechniqueId: progress ? (0, content_1.activeCompanionTechnique)(progress)?.id : undefined, bondTraitUnlocked: progress?.bondTraitUnlocked ?? false, mastered: progress?.mastered ?? false, techniques: (0, content_1.companionTechniques)(companionId).map(x => ({ id: x.id, name: x.name, unlocked: progress ? techniqueUnlocked(progress, x.id) : false })) }; }
function setCompanionShowcase(state, ownedIds, favoriteCompanionId, showcaseCompanionIds) { if (favoriteCompanionId && !ownedIds.has(favoriteCompanionId))
    throw new Error('favorite_companion_not_owned'); const unique = [...new Set(showcaseCompanionIds)], slots = Math.max(1, Math.min(3, state.showcaseSlotsUnlocked ?? 3)); if (unique.length > slots)
    throw new Error('companion_showcase_slots_locked'); if (unique.some(id => !ownedIds.has(id)))
    throw new Error('showcase_companion_not_owned'); return { ...state, favoriteCompanionId, showcaseCompanionIds: unique, showcaseSlotsUnlocked: slots, discoveredCompanionIds: [...new Set([...(state.discoveredCompanionIds ?? []), ...ownedIds])] }; }
