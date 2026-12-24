"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STAT_TALENT_CANDIDATE_VERSION = void 0;
exports.issueTalentAuthorityDraft = issueTalentAuthorityDraft;
exports.readTalentAuthorityDraft = readTalentAuthorityDraft;
const stat_tree_constellation_authority_1 = require("./stat-tree-constellation-authority");
const stat_tree_constellation_authority_2 = require("./stat-tree-constellation-authority");
const stat_tree_constellation_generated_1 = require("./stat-tree-constellation.generated");
const stat_tree_major_talent_draft_1 = require("./stat-tree-major-talent-draft");
exports.STAT_TALENT_CANDIDATE_VERSION = 'stat-tree-talents-2.0.5-major-review-v1';
const issued = new WeakMap();
const validId = (s) => typeof s === 'string' && s.length > 0 && s.length <= 160 && s.trim() === s;
const fail = (reason) => { throw Error('stat_talent_draft_' + reason); };
const catalog = Object.freeze([
    ...stat_tree_major_talent_draft_1.MAJOR_TALENT_DRAFTS.map(row => ({ ...row, nodeId: (0, stat_tree_major_talent_draft_1.majorTalentNodeId)(row) })),
].map(row => Object.freeze({ ...row, sourceId: 'V2_MASTERY:' + row.nodeId })));
if (new Set(catalog.map(row => row.nodeId)).size !== catalog.length)
    fail('duplicate_catalog_identity');
/** Private 2.0.5 review: validate against the current saved-build policy.
 * Only Major and bridge talents are issued. Existing Keystones already grant
 * gem effects, so their proposed replacement mechanics must stay unissued.
 * Names are candidate labels; stable IDs and node kinds bind the current graph.
 * No fabricated gem copies, gem ownership or resonance enters this authority.
 */
function issueTalentAuthorityDraft(input) {
    if (!validId(input.encounterId) || !validId(input.actorId) || !validId(input.characterId) || !validId(input.accountId) ||
        !Number.isSafeInteger(input.revision) || input.revision < 1 || input.policyVersion !== stat_tree_constellation_authority_2.CONSTELLATION_POLICY_VERSION_V2)
        fail('identity_or_revision');
    (0, stat_tree_constellation_authority_1.compileConstellationV2)(input.classId, input.level, input.selectedNodeIds);
    const tree = (0, stat_tree_constellation_generated_1.statTreeV2)(input.classId), selected = new Set(input.selectedNodeIds);
    const talents = catalog.filter(row => row.classId === input.classId && selected.has(row.nodeId));
    for (const row of talents) {
        const node = tree.byId.get(row.nodeId);
        if (!node || node.kind !== 'notable' || node.bridge !== row.nodeId.endsWith(':x2'))
            fail('catalog_identity');
    }
    const token = Object.freeze({});
    issued.set(token, Object.freeze({ encounterId: input.encounterId, actorId: input.actorId, characterId: input.characterId, accountId: input.accountId,
        classId: input.classId, revision: input.revision, version: exports.STAT_TALENT_CANDIDATE_VERSION, policyVersion: stat_tree_constellation_authority_2.CONSTELLATION_POLICY_VERSION_V2, level: input.level, selectedNodeIds: Object.freeze([...input.selectedNodeIds].sort()), talents: Object.freeze(talents) }));
    return token;
}
function readTalentAuthorityDraft(token) {
    const snapshot = issued.get(token);
    if (!snapshot)
        return fail('unissued_authority');
    return snapshot;
}
