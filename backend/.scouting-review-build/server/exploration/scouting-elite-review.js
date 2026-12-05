"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SCOUTING_ELITES = exports.SCOUTING_ELITES_RELEASED = void 0;
exports.scoutingEliteAccessReview = scoutingEliteAccessReview;
/** Hidden elite location catalogue. Distinct encounter IDs, not normal hunt replacements.
 * Base identities are candidate combat templates, never an existing monster unlock.
 * No encounter registration, stat multipliers, loot rolls or live access grant. */
const combat_launch_balance_1 = require("../progression/v2/combat-launch-balance");
exports.SCOUTING_ELITES_RELEASED = false;
exports.SCOUTING_ELITES = Object.freeze([
    { id: 'SCOUT_ELITE_IRONWOOD', name: 'Thornfang Alpha', location: 'Hidden wolf den', region: 'ASTERFALL', zoneId: 'IRONWOOD', routeId: 'SCOUT_IRONWOOD', baseEnemyId: 'IRONWOOD_WOLF', combatLevel: 10, explorationLevel: 8 },
    { id: 'SCOUT_ELITE_MINES', name: 'Runebound Skitter', location: 'Sealed mine chamber', region: 'ASTERFALL', zoneId: 'OLD_MINES', routeId: 'SCOUT_OLD_MINES', baseEnemyId: 'CAVE_SKITTER', combatLevel: 18, explorationLevel: 12 },
    { id: 'SCOUT_ELITE_SUNSPINE', name: 'Embersting Matriarch', location: 'Buried scorpion nest', region: 'SUNSCAR', zoneId: 'SUNSCAR', areaId: 'ZONE_007', routeId: 'SCOUT_SUNSCAR_SCORCHWIND', baseEnemyId: 'SUNMON_005', combatLevel: 34, explorationLevel: 20 },
    { id: 'SCOUT_ELITE_MIRAGE', name: 'Prismatic Wraith', location: 'Mirage sanctum', region: 'SUNSCAR', zoneId: 'SUNSCAR', areaId: 'ZONE_008', routeId: 'SCOUT_SUNSCAR_MIRAGE', baseEnemyId: 'SUNMON_010', combatLevel: 39, explorationLevel: 30 },
    { id: 'SCOUT_ELITE_WHITEPINE', name: 'Needlefang Stalker', location: 'Whitepine hollow', region: 'FROSTMARCH', zoneId: 'FROSTMARCH', areaId: 'ZONE_012', routeId: 'SCOUT2_FROST_WHITEPINE', baseEnemyId: 'FRMON_005', combatLevel: 52, explorationLevel: 40 },
    { id: 'SCOUT_ELITE_WYRMSPINE', name: 'Rimewing Sentinel', location: 'Frozen brood chamber', region: 'FROSTMARCH', zoneId: 'FROSTMARCH', areaId: 'ZONE_015', routeId: 'SCOUT2_FROST_WYRMSPINE', baseEnemyId: 'FRMON_016', combatLevel: 59, explorationLevel: 50 },
].map(e => Object.freeze(e)));
if (new Set(exports.SCOUTING_ELITES.map(e => e.id)).size !== exports.SCOUTING_ELITES.length || exports.SCOUTING_ELITES.some(e => {
    if (e.region === 'ASTERFALL')
        return e.areaId !== undefined || e.combatLevel > 25;
    const band = combat_launch_balance_1.LAUNCH_ZONE_BANDS.find(b => b.id === e.areaId && b.region === e.region);
    const base = combat_launch_balance_1.LAUNCH_REGIONAL_ENEMY_LEVELS.find(b => b.id === e.baseEnemyId && b.zoneId === e.areaId);
    return !band || !base || e.combatLevel < base.level || e.combatLevel > band.max;
}))
    throw Error('scouting_elite_catalogue_drift');
/** Mapping and retained legacy access alone never manufacture a hidden discovery.
 * The upstream settled survey decision must be server-owned; the caller must
 * query it from storage. This pure review does not authenticate supplied data. */
function scoutingEliteAccessReview(eliteId, accountId, characterId, evidence, access) {
    const e = exports.SCOUTING_ELITES.find(x => x.id === eliteId);
    if (!e)
        return { status: 'unknown', mayEnter: false, releaseEnabled: exports.SCOUTING_ELITES_RELEASED };
    const discovered = evidence.some(x => x.accountId === accountId && x.eliteId === e.id && x.routeId === e.routeId && x.settled === true && x.discovered === true && x.kind === 'survey' && Number.isSafeInteger(x.explorationLevelAtDispatch) && x.explorationLevelAtDispatch >= e.explorationLevel && x.explorationLevelAtDispatch <= 100 && Number.isSafeInteger(x.companionCount) && x.companionCount >= 1 && x.companionCount <= 3 && /^[A-Za-z0-9:_-]{1,128}$/.test(x.completionId) && !!x.characterId);
    const status = !discovered ? 'undiscovered' : !access || access.accountId !== accountId || access.characterId !== characterId ? 'access_unverified' : !Number.isSafeInteger(access.combatLevel) || access.combatLevel < e.combatLevel ? 'combat_level' : !access.zoneIds.includes(e.zoneId) || !!e.areaId && !access.areaIds.includes(e.areaId) ? 'travel_required' : 'eligible_review';
    return { status, mayEnter: false, releaseEnabled: exports.SCOUTING_ELITES_RELEASED };
}
