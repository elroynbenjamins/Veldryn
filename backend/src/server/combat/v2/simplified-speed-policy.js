"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIMPLIFIED_STAT_TAG_V2 = void 0;
exports.simplifiedSpeedProjectionQA = simplifiedSpeedProjectionQA;
exports.temporarySpeedProjectionQA = temporarySpeedProjectionQA;
/** Shared pure candidate arithmetic. No new runtime or receipt authority. */
exports.SIMPLIFIED_STAT_TAG_V2 = 'combat-v2-core-simplified-stats-v2';
const round = (n) => Math.round(n * 100000) / 100000;
function simplifiedSpeedProjectionQA(raw) {
    if (!Number.isFinite(raw) || raw < 0 || raw > 1)
        throw Error('simplified_speed_out_of_range');
    const effective = round(Math.min(raw, .20) + Math.max(0, raw - .20) * .50);
    return { haste: effective, evasionPp: round(effective * .25) };
}
/** Reproject the combined nominal Speed while buffs are active. Negative
 * Speed may cancel earned Speed; excess slow affects cadence only, never
 * creates negative evasion. Temporary totals are bounded to the same 100%
 * nominal review domain; permanent validation still rejects invalid rolls. */
function temporarySpeedProjectionQA(permanent, temporary) {
    const base = simplifiedSpeedProjectionQA(permanent);
    if (!Number.isFinite(temporary))
        throw Error('simplified_temporary_speed_invalid');
    const raw = permanent + temporary;
    const active = simplifiedSpeedProjectionQA(Math.max(0, Math.min(1, raw)));
    return { hasteDelta: round(active.haste - base.haste + Math.min(0, raw)),
        evasionPpDelta: round(active.evasionPp - base.evasionPp) };
}
