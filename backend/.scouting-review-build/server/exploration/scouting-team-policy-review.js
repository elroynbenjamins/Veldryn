"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scoutingPreferredAffinities = scoutingPreferredAffinities;
exports.scoutingTeamBreakdown = scoutingTeamBreakdown;
/** Shared deterministic scouting team speed policy; no dispatch or wallet changes. */
const content_1 = require("../companions/content");
const fail = (why) => { throw Error(why); };
const regionOrigin = (zone) => zone === 'SUNSCAR' ? 'REG_SUNSCAR' : zone === 'FROSTMARCH' ? 'REG_FROSTMARCH' : 'REG_001';
function scoutingPreferredAffinities(route) {
    if (route.zoneId === 'SUNSCAR')
        return ['primal', 'radiant'];
    if (route.zoneId === 'FROSTMARCH')
        return ['arcane', 'construct'];
    if (route.zoneId === 'OLD_MINES')
        return ['construct', 'umbral'];
    if (route.zoneId === 'KINGS_ROAD')
        return ['radiant', 'umbral'];
    if (route.zoneId === 'SILVERBROOK')
        return ['arcane', 'primal'];
    return ['wild', 'primal'];
}
function scoutingTeamBreakdown(route, ids, authority) {
    if (ids.length > 3 || new Set(ids).size !== ids.length)
        return fail('invalid_team');
    const affinityList = scoutingPreferredAffinities(route);
    const scouts = ids.map(id => {
        const owned = authority.owned[id], d = (0, content_1.companionServerDefinition)(id);
        if (!owned || !d)
            return fail('not_owned');
        return { id, levelBonus: Math.min(.04, Math.max(0, owned.level) * .001), bondBonus: Math.min(.02, Math.max(0, owned.bondLevel) * .002), originBonus: d.originId === regionOrigin(route.zoneId) ? .04 : 0, affinityBonus: affinityList.includes(d.affinity) ? .03 : 0 };
    });
    const raw = scouts.reduce((sum, s) => sum + s.levelBonus + s.bondBonus + s.originBonus + s.affinityBonus, 0);
    return { scouts, raw, total: Math.min(.20, raw), cap: .20, preferredAffinities: affinityList };
}
