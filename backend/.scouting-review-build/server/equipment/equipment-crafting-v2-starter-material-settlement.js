"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SUNSCAR_LEATHER_PROCESS = exports.DUNE_CLOTH_PROCESS = exports.DUNE_FIBRE_GATHER = exports.SUNSCAR_MATERIALS = exports.SUNSCAR_LEATHER = exports.SUNSCAR_HIDE = exports.DUNE_CLOTH = exports.DUNE_FIBRE = exports.EQ2_SUNSCAR_MATERIAL_POLICY = exports.STARTER_LEATHER_PROCESS = exports.STARTER_MATERIALS = exports.STARTER_LEATHER = exports.STARTER_PELT = exports.EQ2_STARTER_MATERIAL_POLICY = exports.EQ2_STARTER_MATERIAL_RELEASED = void 0;
exports.isStarterMaterialId = isStarterMaterialId;
exports.isPilotMaterialId = isPilotMaterialId;
exports.settleStarterMaterialPilot = settleStarterMaterialPilot;
exports.assertStarterMaterialRelease = assertStarterMaterialRelease;
/**
 * Hidden starter-material settlement pilot. No public import, route or DB
 * adapter. The live EQ2_ stack rejection remains unchanged.
 *
 * Only a service-owned transaction may read completed sources. The pilot
 * defines exact identities and atomic debit/credit semantics; it does not
 * register live items or authorize a caller to invent a completion.
 */
exports.EQ2_STARTER_MATERIAL_RELEASED = false;
exports.EQ2_STARTER_MATERIAL_POLICY = 'eq2-starter-material-v1';
exports.STARTER_PELT = 'EQ2_MOSS_RAT_PELT';
exports.STARTER_LEATHER = 'EQ2_STARTER_SOFT_LEATHER';
exports.STARTER_MATERIALS = Object.freeze([
    Object.freeze({ id: exports.STARTER_PELT, name: 'Moss Rat Pelt', tier: 1, kind: 'stackable_material', source: 'MOSS_RAT' }),
    Object.freeze({ id: exports.STARTER_LEATHER, name: 'Starter Soft Leather', tier: 1, kind: 'stackable_material', source: 'TAILOR_STARTER_SOFT_LEATHER' }),
]);
// Initial QA rate/processing timing, not approved live balance.
exports.STARTER_LEATHER_PROCESS = Object.freeze({
    id: 'TAILOR_STARTER_SOFT_LEATHER', profession: 'tailoring', professionLevel: 1,
    input: exports.STARTER_PELT, inputQuantity: 2, output: exports.STARTER_LEATHER, outputQuantity: 1,
    seconds: 20,
});
// Add the first Sunscar chains to the same hidden transaction contract.
exports.EQ2_SUNSCAR_MATERIAL_POLICY = 'eq2-sunscar-material-v1';
exports.DUNE_FIBRE = 'EQ2_DUNE_FIBRE';
exports.DUNE_CLOTH = 'EQ2_DUNE_CLOTH';
exports.SUNSCAR_HIDE = 'EQ2_SUNSCAR_HIDE';
exports.SUNSCAR_LEATHER = 'EQ2_SUNSCAR_LEATHER';
exports.SUNSCAR_MATERIALS = Object.freeze([
    Object.freeze({ id: exports.DUNE_FIBRE, name: 'Dune Fibre', tier: 3, kind: 'stackable_material', source: 'EQ2_DUNE_FIBRE_PATCH' }),
    Object.freeze({ id: exports.DUNE_CLOTH, name: 'Dune Cloth', tier: 3, kind: 'stackable_material', source: 'TAILOR_DUNE_CLOTH' }),
    Object.freeze({ id: exports.SUNSCAR_HIDE, name: 'Sunscar Hide', tier: 3, kind: 'stackable_material', source: 'SUNMON_001' }),
    Object.freeze({ id: exports.SUNSCAR_LEATHER, name: 'Sunscar Leather', tier: 3, kind: 'stackable_material', source: 'TAILOR_SUNSCAR_LEATHER' }),
]);
exports.DUNE_FIBRE_GATHER = Object.freeze({
    id: 'EQ2_DUNE_FIBRE_PATCH', profession: 'herbalism', professionLevel: 26, zoneId: 'SUNSCAR', areaId: 'ZONE_006', seconds: 85,
});
exports.DUNE_CLOTH_PROCESS = Object.freeze({
    id: 'TAILOR_DUNE_CLOTH', profession: 'tailoring', professionLevel: 26, input: exports.DUNE_FIBRE, inputQuantity: 4, output: exports.DUNE_CLOTH, outputQuantity: 1, seconds: 42,
});
exports.SUNSCAR_LEATHER_PROCESS = Object.freeze({
    id: 'TAILOR_SUNSCAR_LEATHER', profession: 'tailoring', professionLevel: 26, input: exports.SUNSCAR_HIDE, inputQuantity: 3, output: exports.SUNSCAR_LEATHER, outputQuantity: 1, seconds: 42,
});
const processes = [exports.STARTER_LEATHER_PROCESS, exports.DUNE_CLOTH_PROCESS, exports.SUNSCAR_LEATHER_PROCESS];
const fail = (reason) => { throw Error('eq2_starter_' + reason); };
const id = (s) => typeof s === 'string' && /^[A-Za-z0-9:_-]{1,128}$/.test(s) && !['__proto__', 'constructor', 'prototype'].includes(s);
const int = (x) => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0;
function isStarterMaterialId(value) {
    return value === exports.STARTER_PELT || value === exports.STARTER_LEATHER;
}
function isPilotMaterialId(value) {
    return isStarterMaterialId(value) || exports.SUNSCAR_MATERIALS.some(row => row.id === value);
}
function equivalent(a, b) {
    if (a.policy !== b.policy || a.sourceKey !== b.sourceKey || a.accountId !== b.accountId ||
        a.characterId !== b.characterId || a.completedAtMs !== b.completedAtMs ||
        a.debit?.id !== b.debit?.id || a.debit?.quantity !== b.debit?.quantity ||
        a.credit?.id !== b.credit?.id || a.credit?.quantity !== b.credit?.quantity)
        fail('receipt_collision');
}
async function settleStarterMaterialPilot(store, principal, locator) {
    if (!id(principal?.accountId) || !id(principal?.characterId) || !id(locator?.id) ||
        !['combat_reward', 'processing_claim', 'gathering_claim'].includes(locator.kind))
        fail('invalid_scope');
    return store.transaction(async (tx) => {
        if (await tx.characterAccountId(principal.characterId) !== principal.accountId)
            fail('foreign_character');
        const activation = await tx.activatedAtMs(principal.accountId);
        if (!int(activation))
            return fail('not_activated');
        const source = await tx.completedSource(locator);
        if (!source || source.kind !== locator.kind || source.id !== locator.id || source.completed !== true ||
            source.accountId !== principal.accountId || source.characterId !== principal.characterId ||
            !int(source.completedAtMs) || source.completedAtMs <= activation)
            return fail('unverified_source');
        let debit = null, credit;
        if (source.kind === 'combat_reward') {
            if (source.victory !== true)
                fail('ineligible_combat');
            if (source.monsterId === 'MOSS_RAT')
                credit = { id: exports.STARTER_PELT, quantity: 1 };
            else if (source.monsterId === 'SUNMON_001')
                credit = { id: exports.SUNSCAR_HIDE, quantity: 1 };
            else
                return fail('ineligible_combat');
        }
        else if (source.kind === 'gathering_claim') {
            const gather = exports.DUNE_FIBRE_GATHER;
            if (source.nodeId !== gather.id || source.profession !== gather.profession ||
                source.zoneId !== gather.zoneId || source.areaId !== gather.areaId || source.safeAccessVerified !== true ||
                !int(source.professionLevelAtStart) || source.professionLevelAtStart < gather.professionLevel ||
                !int(source.startedAtMs) || source.startedAtMs <= activation ||
                !int(source.completedActions) || source.completedActions < 1 || source.completedActions > 100 ||
                source.completedAtMs - source.startedAtMs < gather.seconds * 1000 * source.completedActions)
                return fail('ineligible_gathering');
            // Fixed one per action for QA only. No caller-supplied output count.
            credit = { id: exports.DUNE_FIBRE, quantity: source.completedActions };
        }
        else {
            const process = processes.find(p => p.id === source.processId);
            if (!process || !int(source.startedAtMs) ||
                source.startedAtMs <= activation || !int(source.professionLevelAtStart) ||
                source.professionLevelAtStart < process.professionLevel ||
                !int(source.batches) || source.batches < 1 || source.batches > 100 ||
                source.completedAtMs - source.startedAtMs < process.seconds * 1000 * source.batches)
                return fail('ineligible_processing');
            debit = { id: process.input, quantity: source.batches * process.inputQuantity };
            credit = { id: process.output, quantity: source.batches * process.outputQuantity };
        }
        const receipt = { policy: isStarterMaterialId(credit.id) ? exports.EQ2_STARTER_MATERIAL_POLICY : exports.EQ2_SUNSCAR_MATERIAL_POLICY,
            sourceKey: 'eq2-starter:' + source.kind + ':' + source.id,
            accountId: principal.accountId, characterId: principal.characterId,
            completedAtMs: source.completedAtMs, debit, credit };
        const existing = await tx.findReceipt(receipt.sourceKey);
        if (existing) {
            equivalent(existing, receipt);
            return { status: 'replayed', receipt: existing };
        }
        if (!await tx.insertReceiptOnce(receipt)) {
            const winner = await tx.findReceipt(receipt.sourceKey);
            if (!winner)
                return fail('receipt_race_unresolved');
            equivalent(winner, receipt);
            return { status: 'replayed', receipt: winner };
        }
        await tx.applyMaterialDelta(principal.characterId, debit, credit);
        return { status: 'applied', receipt };
    });
}
/** Never mount the pilot as a production entry point before release approval. */
function assertStarterMaterialRelease() {
    if (!exports.EQ2_STARTER_MATERIAL_RELEASED)
        fail('not_released');
}
