"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TRIGGERS_V2 = exports.RESOURCE_CAP_V2 = exports.RESOURCE_NAME_V2 = exports.RESOURCE_BY_CLASS_V2 = void 0;
/** Canonical server resource policy. The mobile mirror is checked by online regression. */
exports.RESOURCE_BY_CLASS_V2 = {
    IRONWARDEN: 'guard', BASTION: 'barrier', DREADGUARD: 'dread', WAYFINDER: 'focus',
    RAVAGER: 'fury', HEXWEAVER: 'threads', KNIFE_DANCER: 'rhythm', DAWNKEEPER: 'radiance',
    STONECALLER: 'resonance',
};
exports.RESOURCE_NAME_V2 = {
    guard: 'Guard Marks', barrier: 'Barrier Layers', dread: 'Dread', focus: 'Focus',
    fury: 'Fury', threads: 'Threads', rhythm: 'Rhythm', radiance: 'Radiance', resonance: 'Resonance',
};
exports.RESOURCE_CAP_V2 = {
    guard: 3, barrier: 3, dread: 5, focus: 3, fury: 5, threads: 5, rhythm: 5, radiance: 5, resonance: 5,
};
exports.TRIGGERS_V2 = {
    guard: ['taunt', 'interrupt', 'shield_absorb'],
    barrier: ['shield_absorb', 'shield_granted'],
    dread: ['taunt', 'damage_taken'],
    focus: ['direct_hit'],
    fury: ['direct_hit', 'damage_taken'],
    threads: ['periodic_hit'],
    rhythm: ['direct_hit', 'evade'],
    radiance: ['effective_heal', 'shield_granted'],
    resonance: ['effective_heal', 'shield_granted'],
};
