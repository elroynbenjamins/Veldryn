"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SPECIAL_SCOUTING_MISSIONS = exports.SPECIAL_SCOUTING_RELEASED = void 0;
exports.specialScoutingCollection = specialScoutingCollection;
exports.specialScoutingMilestones = specialScoutingMilestones;
/** Special mission and landmark proposal. Separate from legacy expedition
 * definitions so no old assignment, reward seed or claim changes.
 * Material IDs refer to the shared disabled equipment QA registry.
 * No dispatch, custody, payout, combat gate or achievement grant. */
exports.SPECIAL_SCOUTING_RELEASED = false;
exports.SPECIAL_SCOUTING_MISSIONS = Object.freeze([
    { id: 'SCOUT_SPECIAL_GREENFIELDS', routeId: 'SCOUT_GREENFIELDS', zoneId: 'GREENFIELDS', region: 'ASTERFALL', name: 'Forgotten trail markers', level: 6, minutes: 120, camp: 1, gold: 100, materials: [{ itemId: 'GREENWOOD_LOG', quantity: 8 }, { itemId: 'COPPER_ORE', quantity: 6 }], landmark: { id: 'SCOUT_LANDMARK_WAYSTONE', name: 'The Mossbound Waystone', kind: 'landmark', description: 'An old marker used by the first travelers.' } },
    { id: 'SCOUT_SPECIAL_MINES', routeId: 'SCOUT_OLD_MINES', zoneId: 'OLD_MINES', region: 'ASTERFALL', name: 'Lost miners’ cache', level: 15, minutes: 240, camp: 1, gold: 220, materials: [{ itemId: 'ASTER_IRON_ORE', quantity: 10 }, { itemId: 'IRONWOOD_LOG', quantity: 6 }], landmark: { id: 'SCOUT_LANDMARK_MINERS_CACHE', name: 'The Lantern Cache', kind: 'cache', description: 'Supplies left behind by a vanished mining crew.' } },
    { id: 'SCOUT_SPECIAL_SCORCHWIND', routeId: 'SCOUT_SUNSCAR_SCORCHWIND', zoneId: 'SUNSCAR', region: 'SUNSCAR', name: 'Caravan trail recovery', level: 22, minutes: 240, camp: 1, gold: 350, materials: [{ itemId: 'CHARBARK', quantity: 8 }, { itemId: 'SUNSTONE_ORE', quantity: 8 }], landmark: { id: 'SCOUT_LANDMARK_CARAVAN', name: 'The Silent Caravan', kind: 'cache', description: 'Remnants of an abandoned desert trade route.' } },
    { id: 'SCOUT_SPECIAL_MIRAGE', routeId: 'SCOUT_SUNSCAR_MIRAGE', zoneId: 'SUNSCAR', region: 'SUNSCAR', name: 'Mirage inscriptions', level: 35, minutes: 360, camp: 2, gold: 500, materials: [{ itemId: 'MIRAGE_BLOOM', quantity: 6 }, { itemId: 'SAFFRON_REED', quantity: 8 }], landmark: { id: 'SCOUT_LANDMARK_MIRAGE', name: 'The Glass Archive', kind: 'ruin', description: 'Ancient inscriptions hidden within shimmering stone.' } },
    { id: 'SCOUT_SPECIAL_WHITEPINE', routeId: 'SCOUT2_FROST_WHITEPINE', zoneId: 'FROSTMARCH', region: 'FROSTMARCH', name: 'Whitepine waymarkers', level: 42, minutes: 360, camp: 2, gold: 650, materials: [{ itemId: 'WHITEPINE_LOG', quantity: 10 }, { itemId: 'WINTERMINT', quantity: 6 }], landmark: { id: 'SCOUT_LANDMARK_WHITEPINE', name: 'The Winter Lantern', kind: 'landmark', description: 'A sheltered beacon on an old mountain trail.' } },
    { id: 'SCOUT_SPECIAL_WYRMSPINE', routeId: 'SCOUT2_FROST_WYRMSPINE', zoneId: 'FROSTMARCH', region: 'FROSTMARCH', name: 'Frozen reliquary', level: 55, minutes: 480, camp: 2, gold: 850, materials: [{ itemId: 'FROSTIRON', quantity: 10 }, { itemId: 'WINTERMINT', quantity: 8 }], landmark: { id: 'SCOUT_LANDMARK_RELIQUARY', name: 'The Rimebound Reliquary', kind: 'ruin', description: 'A buried sanctuary preserved beneath the ice.' } },
].map(m => Object.freeze({ ...m, materials: Object.freeze(m.materials.map(r => Object.freeze(r))), landmark: Object.freeze(m.landmark) })));
function specialScoutingCollection(accountId, evidence) {
    return exports.SPECIAL_SCOUTING_MISSIONS.map(m => {
        const found = evidence.some(e => e.accountId === accountId && e.missionId === m.id && e.landmarkId === m.landmark.id && e.settled === true && e.discovered === true && /^[A-Za-z0-9:_-]{1,128}$/.test(e.completionId) && !!e.characterId);
        return { id: m.landmark.id, region: m.region, kind: m.landmark.kind, discovered: found, name: found ? m.landmark.name : null, description: found ? m.landmark.description : null, rewardGranted: false };
    });
}
/** Cosmetic title candidates only; no stats, duplicate XP, or ownership grant.
 * Eligible milestones derive exclusively from settled account landmark evidence. */
const landmarkTitles = [
    { id: 'asterfall', region: 'ASTERFALL', title: 'Keeper of Asterfall Trails' },
    { id: 'sunscar', region: 'SUNSCAR', title: 'Secrets of the Sands' },
    { id: 'frostmarch', region: 'FROSTMARCH', title: 'Keeper of the Frozen Paths' },
];
function specialScoutingMilestones(accountId, evidence, claimedIds = []) {
    const landmarks = specialScoutingCollection(accountId, evidence);
    const claimed = new Set(claimedIds);
    const region = landmarkTitles.map(r => {
        const rows = landmarks.filter(l => l.region === r.region), count = rows.filter(l => l.discovered).length;
        const id = 'scouting2:landmarks:' + r.id + ':v1', complete = rows.length > 0 && count === rows.length;
        return { id, title: r.title, region: r.region, count, total: rows.length, complete, claimed: complete && claimed.has(id), eligible: complete && !claimed.has(id), rewardGranted: false };
    });
    const count = landmarks.filter(l => l.discovered).length, total = landmarks.length, id = 'scouting2:landmarks:realm:v1', complete = total > 0 && count === total;
    return { region, realm: { id, title: 'Keeper of Forgotten Places', count, total, complete, claimed: complete && claimed.has(id), eligible: complete && !claimed.has(id), rewardGranted: false }, released: exports.SPECIAL_SCOUTING_RELEASED };
}
