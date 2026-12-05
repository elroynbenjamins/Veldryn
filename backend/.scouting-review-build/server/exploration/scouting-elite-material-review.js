"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SCOUT_ELITE_MATERIAL_POOLS = exports.SCOUT_ELITE_MATERIAL_POLICY = exports.SCOUT_ELITE_MATERIALS_RELEASED = void 0;
exports.decideScoutEliteMaterialReview = decideScoutEliteMaterialReview;
/** Private proposed material reward pools for discovered elite victories.
 * Uses existing canonical material identities; not a new material registry.
 * Caller must load a committed verified victory and pinned secret from the
 * real encounter store, then persist outcome once, including no-drop.
 * No live reward grant or exclusive item identity is introduced here. */
const node_crypto_1 = require("node:crypto");
const scouting_elite_review_1 = require("./scouting-elite-review");
const equipment_crafting_v2_core_combat_materials_1 = require("../equipment/equipment-crafting-v2-core-combat-materials");
exports.SCOUT_ELITE_MATERIALS_RELEASED = false;
exports.SCOUT_ELITE_MATERIAL_POLICY = 'scout-elite-material-v1';
exports.SCOUT_ELITE_MATERIAL_POOLS = Object.freeze([
    { eliteId: 'SCOUT_ELITE_IRONWOOD', itemId: 'IRONWOOD_FANG', chanceBps: 1000, quantity: 1 },
    { eliteId: 'SCOUT_ELITE_MINES', itemId: 'WISP_DUST', chanceBps: 800, quantity: 1 },
    { eliteId: 'SCOUT_ELITE_SUNSPINE', itemId: 'SCORPION_VENOM', chanceBps: 700, quantity: 1 },
    { eliteId: 'SCOUT_ELITE_MIRAGE', itemId: 'EQ2_MIRAGE_ESSENCE', chanceBps: 600, quantity: 1 },
    { eliteId: 'SCOUT_ELITE_WHITEPINE', itemId: 'EQ2_NEEDLEFANG_PELT', chanceBps: 500, quantity: 1 },
    { eliteId: 'SCOUT_ELITE_WYRMSPINE', itemId: 'EQ2_FROSTBOUND_INSIGNIA', chanceBps: 400, quantity: 1 },
].map(x => Object.freeze(x)));
if (scouting_elite_review_1.SCOUTING_ELITES.length !== exports.SCOUT_ELITE_MATERIAL_POOLS.length || scouting_elite_review_1.SCOUTING_ELITES.some(e => exports.SCOUT_ELITE_MATERIAL_POOLS.filter(p => p.eliteId === e.id).length !== 1) || exports.SCOUT_ELITE_MATERIAL_POOLS.some(p => !(0, equipment_crafting_v2_core_combat_materials_1.isCoreCombatMaterial)(p.itemId)))
    throw Error('scout_elite_material_catalogue_drift');
const id = (x) => typeof x === 'string' && /^[A-Za-z0-9:_-]{1,128}$/.test(x);
function decideScoutEliteMaterialReview(v, serverKey) {
    const pool = exports.SCOUT_ELITE_MATERIAL_POOLS.find(p => p.eliteId === v.eliteId);
    if (!pool || !id(v.accountId) || !id(v.characterId) || !id(v.encounterId) || v.committed !== true || typeof v.victory !== 'boolean' || v.policyVersion !== exports.SCOUT_ELITE_MATERIAL_POLICY || typeof serverKey !== 'string' || serverKey.length < 32)
        throw Error('invalid_scout_elite_victory');
    if (!v.victory)
        return { material: null, released: exports.SCOUT_ELITE_MATERIALS_RELEASED };
    const draw = (0, node_crypto_1.createHmac)('sha256', serverKey).update(JSON.stringify([v.policyVersion, v.accountId, v.characterId, v.encounterId, v.eliteId])).digest().readUInt32BE(0);
    return { material: draw < Math.floor(pool.chanceBps * 0x100000000 / 10000) ? { itemId: pool.itemId, quantity: pool.quantity } : null, released: exports.SCOUT_ELITE_MATERIALS_RELEASED };
}
