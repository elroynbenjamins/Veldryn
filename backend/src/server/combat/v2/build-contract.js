"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.talentPointsAtLevelV2 = exports.BUILD_RULES_V2 = exports.BUILD_CONTRACT_VERSION_V2 = exports.GEAR_SLOTS_V2 = exports.CLASS_ROLES_V2 = void 0;
exports.completeUnlockedSkillSlotsV2 = completeUnlockedSkillSlotsV2;
exports.validateBuildV2 = validateBuildV2;
exports.buildMayAffectCombatV2 = buildMayAffectCombatV2;
/**
 * VELDRYN Combat 2.0: isolated, server-authoritative loadout contract.
 * This module is not imported by live combat. Nothing here mutates a character
 * or item. Numeric affixes and skill execution belong to later passes.
 */
exports.CLASS_ROLES_V2 = {
    IRONWARDEN: 'tank', BASTION: 'tank', DREADGUARD: 'tank',
    WAYFINDER: 'damage', RAVAGER: 'damage', HEXWEAVER: 'damage', KNIFE_DANCER: 'damage',
    DAWNKEEPER: 'support', STONECALLER: 'support',
};
exports.GEAR_SLOTS_V2 = ['helmet', 'chest', 'gloves', 'legs', 'boots', 'weapon', 'offhand', 'cape', 'amulet', 'ring'];
exports.BUILD_CONTRACT_VERSION_V2 = 1;
exports.BUILD_RULES_V2 = {
    specializationLevel: 10, variantLevel: 20, signaturePassiveLevel: 30, capstoneLevel: 50,
    earlyActiveSlots: 2, activeSlots: 3, signaturePassiveSlots: 2, maxTalentRank: 3,
    talentPointLevels: [10, 15, 20, 25, 30, 35, 40, 45, 50],
};
const isSlot = (s) => exports.GEAR_SLOTS_V2.includes(s);
const talentPointsAtLevelV2 = (level) => exports.BUILD_RULES_V2.talentPointLevels.filter(x => level >= x).length;
exports.talentPointsAtLevelV2 = talentPointsAtLevelV2;
/** Complete vacant, unlocked slots in a trusted persisted selection (or a new
 * default). Never replace an equipped skill/variant or silently drop a bad ID.
 * Callers still validate the result. Do not use this to sanitize client writes. */
function completeUnlockedSkillSlotsV2(selected, verified, catalog, progressionOnly = false) {
    const { classId, level } = verified;
    const slots = level >= exports.BUILD_RULES_V2.specializationLevel ? exports.BUILD_RULES_V2.activeSlots : exports.BUILD_RULES_V2.earlyActiveSlots;
    // Existing deliberately partial builds remain readable until their next
    // explicit skill save. Only the normal two-to-three unlock is auto-filled.
    if (progressionOnly && (level < exports.BUILD_RULES_V2.specializationLevel ||
        (selected.specializationId !== null && selected.activeSkills.length !== exports.BUILD_RULES_V2.earlyActiveSlots)))
        return selected;
    const specializationId = level >= exports.BUILD_RULES_V2.specializationLevel && selected.specializationId === null && selected.capstoneId === null
        ? Object.values(catalog.specializationsById).find(s => s.classId === classId)?.id ?? null : selected.specializationId;
    const activeSkills = [...selected.activeSkills];
    const candidates = Object.values(catalog.skillsById).filter(s => s.classId === classId && s.unlockLevel <= level).sort((a, b) => a.unlockLevel - b.unlockLevel);
    for (const skill of candidates) {
        if (activeSkills.length >= slots)
            break;
        if (!activeSkills.some(s => s.skillId === skill.id))
            activeSkills.push({ skillId: skill.id, variantId: skill.defaultVariantId });
    }
    return { ...selected, specializationId, activeSkills };
}
/**
 * Validate using ONLY a trusted snapshot and server-owned catalog.
 * No stat changes, rerolls, drop changes, DB writes, or implicit migration.
 */
function validateBuildV2(verified, requested, catalog) {
    const issues = [];
    const issue = (code, at) => { issues.push({ code, at }); };
    const level = verified.level, role = exports.CLASS_ROLES_V2[verified.classId];
    if (!Number.isSafeInteger(level) || level < 1)
        issue('invalid_level', 'character.level');
    const activeSkillSlots = level >= 10 ? exports.BUILD_RULES_V2.activeSlots : exports.BUILD_RULES_V2.earlyActiveSlots;
    const availableTalentPoints = (0, exports.talentPointsAtLevelV2)(level);
    const spec = requested.specializationId ? catalog.specializationsById[requested.specializationId] : undefined;
    if (level < exports.BUILD_RULES_V2.specializationLevel) {
        if (requested.specializationId)
            issue('specialization_locked', 'specializationId');
    }
    else if (!requested.specializationId)
        issue('specialization_required', 'specializationId');
    else if (!spec || spec.id !== requested.specializationId || spec.classId !== verified.classId)
        issue('specialization_invalid', 'specializationId');
    if (requested.capstoneId !== null) {
        if (level < exports.BUILD_RULES_V2.capstoneLevel)
            issue('capstone_locked', 'capstoneId');
        if (!spec || requested.capstoneId !== spec.capstoneId)
            issue('capstone_invalid', 'capstoneId');
    }
    if (requested.activeSkills.length > activeSkillSlots)
        issue('too_many_active_skills', 'activeSkills');
    const seenSkills = new Set();
    requested.activeSkills.forEach((s, i) => {
        const at = 'activeSkills.' + i;
        if (seenSkills.has(s.skillId))
            issue('duplicate_skill', at);
        seenSkills.add(s.skillId);
        const skill = catalog.skillsById[s.skillId];
        if (!skill || skill.id !== s.skillId || skill.classId !== verified.classId) {
            issue('unknown_skill', at);
            return;
        }
        if (skill.unlockLevel > level)
            issue('skill_locked', at);
        if (!skill.variantIds.includes(s.variantId))
            issue('invalid_variant', at);
        if (level < exports.BUILD_RULES_V2.variantLevel && s.variantId !== skill.defaultVariantId)
            issue('variant_locked', at);
    });
    const seenItems = new Set(), counts = new Map();
    for (const [slot, instanceId] of Object.entries(requested.equipment)) {
        const at = 'equipment.' + slot;
        if (!isSlot(slot)) {
            issue('unknown_equipment_slot', at);
            continue;
        }
        if (typeof instanceId !== 'string' || !instanceId) {
            issue('unknown_item', at);
            continue;
        }
        if (seenItems.has(instanceId))
            issue('duplicate_item', at);
        seenItems.add(instanceId);
        if (!verified.ownedInstanceIds.has(instanceId)) {
            issue('item_not_owned', at);
            continue;
        }
        const item = catalog.itemsByInstanceId[instanceId];
        if (!item || item.instanceId !== instanceId) {
            issue('unknown_item', at);
            continue;
        }
        if (item.slot !== slot) {
            issue('item_slot_mismatch', at);
            continue;
        }
        if (item.requiredLevel !== undefined && (!Number.isSafeInteger(item.requiredLevel) || item.requiredLevel < 1 || level < item.requiredLevel)) {
            issue('item_level_ineligible', at);
            continue;
        }
        const classLocked = Boolean(item.eligibleClasses?.length);
        const roleLocked = Boolean(item.eligibleRoles?.length);
        // Both restrictions must pass when both are present. Nothing becomes universal.
        if (classLocked && !item.eligibleClasses.includes(verified.classId)) {
            issue('item_class_ineligible', at);
            continue;
        }
        if (roleLocked && !item.eligibleRoles.includes(role)) {
            issue('item_role_ineligible', at);
            continue;
        }
        if (!classLocked && !roleLocked) {
            issue('item_role_ineligible', at);
            continue;
        }
        if (!item.setFamilyId)
            continue;
        const set = catalog.setsById[item.setFamilyId];
        if (!set || set.id !== item.setFamilyId || set.role !== role || !set.slots.includes(slot) ||
            set.slots.includes('weapon') || set.slots.includes('offhand') ||
            set.thresholds.some(t => !Number.isSafeInteger(t) || t < 2 || t > set.slots.length)) {
            issue('invalid_set_definition', at);
            continue;
        }
        counts.set(set.id, (counts.get(set.id) ?? 0) + 1);
    }
    let spentTalentPoints = 0;
    for (const [id, rank] of Object.entries(requested.talentRanks)) {
        const at = 'talentRanks.' + id, node = catalog.passivesById[id];
        if (!node || node.id !== id || node.classId !== verified.classId) {
            issue('unknown_passive', at);
            continue;
        }
        if (!Number.isSafeInteger(rank) || rank < 1 || rank > node.maxRank || rank > exports.BUILD_RULES_V2.maxTalentRank) {
            issue('invalid_talent_rank', at);
            continue;
        }
        spentTalentPoints += rank;
        if (node.unlockLevel > level)
            issue('talent_locked', at);
        if (node.prerequisite && (requested.talentRanks[node.prerequisite.id] ?? 0) < node.prerequisite.rank)
            issue('missing_prerequisite', at);
    }
    if (spentTalentPoints > availableTalentPoints)
        issue('too_many_talent_points', 'talentRanks');
    if (level < exports.BUILD_RULES_V2.signaturePassiveLevel && requested.signaturePassiveIds.length)
        issue('signature_passive_locked', 'signaturePassiveIds');
    if (requested.signaturePassiveIds.length > exports.BUILD_RULES_V2.signaturePassiveSlots)
        issue('too_many_signature_passives', 'signaturePassiveIds');
    const seenSignatures = new Set();
    requested.signaturePassiveIds.forEach((id, i) => {
        const at = 'signaturePassiveIds.' + i;
        if (seenSignatures.has(id))
            issue('duplicate_signature_passive', at);
        seenSignatures.add(id);
        const node = catalog.passivesById[id];
        if (!node || node.id !== id || node.classId !== verified.classId || node.unlockLevel > level ||
            !requested.talentRanks[id])
            issue('invalid_signature_passive', at);
    });
    const resolvedSets = [...counts.entries()].map(([familyId, pieces]) => ({
        familyId, pieces,
        activeThresholds: [...new Set(catalog.setsById[familyId].thresholds)]
            .sort((a, b) => a - b).filter(t => pieces >= t),
    })).sort((a, b) => a.familyId.localeCompare(b.familyId));
    return { valid: issues.length === 0, issues, activeSkillSlots, availableTalentPoints, spentTalentPoints, resolvedSets };
}
/** Explicit server-only kill switch: disabled without both conditions. */
function buildMayAffectCombatV2(serverEnabled, validation) {
    return serverEnabled === true && validation.valid;
}
