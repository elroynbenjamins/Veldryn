"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseScoutingDispatchBody = parseScoutingDispatchBody;
exports.parseScoutingClaimBody = parseScoutingClaimBody;
const scouting_types_1 = require("./scouting-types");
const object = (input) => { if (!input || typeof input !== 'object' || Array.isArray(input))
    throw Error('INVALID_REQUEST'); return input; };
const id = (value, name) => { if (typeof value !== 'string' || value.trim().length < 1 || value.trim().length > 128 || !/^[A-Za-z0-9:_-]+$/.test(value.trim()))
    throw Error('INVALID_' + name.toUpperCase()); return value.trim(); };
const requestId = (value) => { if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(value))
    throw Error('INVALID_REQUEST_ID'); return value; };
const exact = (row, keys) => { if (Object.keys(row).some(k => !keys.includes(k)))
    throw Error('INVALID_REQUEST_FIELDS'); };
const companions = (value, min = 0) => { if (!Array.isArray(value) || value.length < min || value.length > 3)
    throw Error('INVALID_COMPANION_TEAM'); const ids = value.map(v => id(v, 'companion_id')); if (new Set(ids).size !== ids.length)
    throw Error('INVALID_COMPANION_TEAM'); return ids; };
function food(value) { if (!Array.isArray(value) || value.length > 16)
    throw Error('INVALID_FOOD'); const rows = value.map(row => { const r = object(row); exact(r, ['itemId', 'quantity']); const quantity = r.quantity; if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity <= 0 || quantity > 9999)
    throw Error('INVALID_FOOD'); return { itemId: id(r.itemId, 'item_id'), quantity }; }); if (new Set(rows.map(r => r.itemId)).size !== rows.length)
    throw Error('INVALID_FOOD'); return rows; }
function parseScoutingDispatchBody(input) {
    const row = object(input), kind = row.kind;
    if (kind === 'route') {
        exact(row, ['kind', 'requestId', 'routeId', 'companionIds']);
        return { requestId: requestId(row.requestId), command: { kind, routeId: id(row.routeId, 'route_id'), companionIds: companions(row.companionIds) } };
    }
    if (kind === 'practice' || kind === 'survey') {
        exact(row, ['kind', 'requestId', 'routeId', 'companionIds', 'trainingMinutes']);
        const minutes = row.trainingMinutes;
        if (typeof minutes !== 'number' || !scouting_types_1.SCOUTING_TRAINING_MINUTES.includes(minutes))
            throw Error('INVALID_TRAINING_DURATION');
        return { requestId: requestId(row.requestId), command: { kind, routeId: id(row.routeId, 'route_id'), companionIds: companions(row.companionIds, kind === 'survey' ? 1 : 0), trainingMinutes: minutes } };
    }
    if (kind === 'camp') {
        exact(row, ['kind', 'requestId', 'missionId', 'companionIds', 'earnExplorationXp', 'food']);
        if (typeof row.earnExplorationXp !== 'boolean')
            throw Error('INVALID_XP_MODE');
        return { requestId: requestId(row.requestId), command: { kind, missionId: id(row.missionId, 'mission_id'), companionIds: companions(row.companionIds, 1), earnExplorationXp: row.earnExplorationXp, food: food(row.food) } };
    }
    throw Error('INVALID_SCOUTING_KIND');
}
function parseScoutingClaimBody(input) { const row = object(input); exact(row, ['requestId', 'assignmentId']); return { requestId: requestId(row.requestId), assignmentId: id(row.assignmentId, 'assignment_id') }; }
