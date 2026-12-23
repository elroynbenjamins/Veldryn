"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_VISUAL_FRAMES_V2 = exports.VISUAL_FRAME_INTERVAL_V2 = void 0;
exports.captureVisualStateFrameV2 = captureVisualStateFrameV2;
exports.visualFrameDigestV2 = visualFrameDigestV2;
const enemy_engine_authority_1 = require("./enemy-engine-authority");
exports.VISUAL_FRAME_INTERVAL_V2 = 500;
exports.MAX_VISUAL_FRAMES_V2 = 362;
/** Status labels are deliberately coarse: do not expose source IDs, stack
 * internals, or infer what an unclassified modifier does. */
const labels = Object.freeze({
    haste: 'Haste', ward: 'Ward', elemental_ward: 'Ward', ward_pct: 'Ward', burn: 'Burn', poison: 'Poison',
    frost: 'Frost', bleed: 'Bleed', hex: 'Hex', stun: 'Stun', slow: 'Slow', silence: 'Silence',
});
const label = (tag, fallback) => tag && Object.prototype.hasOwnProperty.call(labels, tag) ? labels[tag] : fallback;
function captureVisualStateFrameV2(frames, atMs, actors, terminal = false) {
    if (!Number.isSafeInteger(atMs) || atMs < 0 || atMs > 180000 || actors.length < 2 || actors.length > 5)
        throw Error('combat_v2_visual_frame_scope');
    const previous = frames[frames.length - 1];
    if (previous && atMs < previous.atMs)
        throw Error('combat_v2_visual_frame_order');
    if (!terminal && previous && atMs - previous.atMs < exports.VISUAL_FRAME_INTERVAL_V2)
        return;
    const states = actors.map(a => {
        const buffs = new Set(), debuffs = new Set();
        if (a.alive && !a.downed) {
            for (const p of a.periodic)
                if (p.expiresAt > atMs)
                    (p.kind === 'hot' ? buffs : debuffs).add(p.kind === 'hot' ? 'Healing over time' : label(p.tag, 'Damage over time'));
            for (const m of a.modifiers)
                if (m.expiresAt > atMs) {
                    if (m.kind === 'buff')
                        buffs.add(label(m.tag, 'Buff'));
                    else if (m.kind === 'debuff')
                        debuffs.add(label(m.tag, 'Debuff'));
                    else if (m.kind === 'gem')
                        buffs.add('Gem effect');
                }
        }
        return { actorId: a.definition.id, hp: a.hp, maxHp: a.definition.stats.maxHp, shield: a.shield, downed: !a.alive || a.downed || a.hp === 0, buffs: [...buffs].sort(), debuffs: [...debuffs].sort() };
    });
    const frame = { atMs, states };
    if (previous?.atMs === atMs)
        frames[frames.length - 1] = frame;
    else {
        if (frames.length >= exports.MAX_VISUAL_FRAMES_V2)
            throw Error('combat_v2_visual_frame_limit');
        frames.push(frame);
    }
}
function visualFrameDigestV2(frames) {
    const chunks = [];
    for (let i = 0; i < frames.length; i += 64)
        chunks.push((0, enemy_engine_authority_1.enemyV2SnapshotDigest)(frames.slice(i, i + 64)));
    return (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(chunks);
}
