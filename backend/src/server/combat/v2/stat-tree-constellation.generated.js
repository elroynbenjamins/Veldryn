"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STAT_TREE_KIND_LABEL_V2 = exports.STAT_TREE_CAPS_V2 = exports.KEYSTONE_EFFECT_GRADE_V2 = exports.CONSTELLATION_POLICY_VERSION_V2 = void 0;
exports.statTreeLabelV2 = statTreeLabelV2;
exports.statTreeValueV2 = statTreeValueV2;
exports.statTreeV2 = statTreeV2;
exports.statTreePointsV2 = statTreePointsV2;
exports.statTreeNodeStateV2 = statTreeNodeStateV2;
exports.statTreeCanRefundV2 = statTreeCanRefundV2;
exports.statTreeApplyV2 = statTreeApplyV2;
exports.statTreeTotalsV2 = statTreeTotalsV2;
exports.statTreeStatSumV2 = statTreeStatSumV2;
exports.statTreePathSpentV2 = statTreePathSpentV2;
exports.statTreeSanitizeV2 = statTreeSanitizeV2;
exports.statTreeRouteV2 = statTreeRouteV2;
exports.statTreeTakeRouteV2 = statTreeTakeRouteV2;
exports.CONSTELLATION_POLICY_VERSION_V2 = 'stat-constellation-v2-20261209';
/** Grade a keystone's effect copy is issued at, of the five gem grades. The
 * midpoint, and the single balance dial for every effect-bearing keystone. */
exports.KEYSTONE_EFFECT_GRADE_V2 = 3;
/** The one Stat Tree cap table: every ceiling a tree stat can reach, for saving
 * and for combat alike. The constellation authority caps a saved selection
 * against it and the gameplay authority caps the same selection against it when
 * a fight freezes its build, so the two cannot drift: there is nothing second
 * to edit. A stat a node awards that is missing here cannot be saved at all.
 *
 * Speed is one stat with one ceiling. Its key is hasteBps because running hunts,
 * saved receipts and installed app versions already read that key as Speed; the
 * tree no longer awards evasionBps, which used to be a second hidden Speed.
 *
 * accuracyBps is what the tree authors (basis points of hit chance).
 * accuracyFlat is the same ceiling in rating, at 14 rating per percentage
 * point; no live node awards it. */
exports.STAT_TREE_CAPS_V2 = Object.freeze({ "physicalDamageBps": 1800, "critChanceBps": 1200, "accuracyFlat": 101, "accuracyBps": 720, "hasteBps": 4000, "defenseBps": 1920, "maxHpBps": 2160, "healingPowerBps": 2160, "shieldStrengthBps": 1800, "wardBps": 720, "fireDamageBps": 1800, "fireResistanceBps": 1440, "iceDamageBps": 1800, "iceResistanceBps": 1440, "shadowDamageBps": 1800, "shadowResistanceBps": 1440, "arcaneDamageBps": 1800, "arcaneResistanceBps": 1440, "natureDamageBps": 1800, "natureResistanceBps": 1440, "attackFlat": 120, "defenseFlat": 240, "maxHpFlat": 600, "healingPowerFlat": 120, "damageReductionBps": 960, "retaliationBps": 1440, "critDamageBps": 3600, "penetrationBps": 2400 });
/** 'lightSpeed' is not a stat: it is an authoring slot for a half-step Speed node.
 * It is written out as plain Speed (hasteBps), so no node, total or save can
 * carry a second kind of Speed. */
const slotStat = (slot) => slot === 'lightSpeed' ? 'hasteBps' : slot;
const P = (name, theme, trade, effect) => ({ name, theme, trade, effect });
const TREES = {
    IRONWARDEN: { name: 'Iron Bastion', paths: [
            P('Fortification', ['defenseFlat', 'maxHpFlat', 'damageReductionBps', 'shieldStrengthBps', 'wardBps', 'maxHpBps'], 'hasteBps', 'effect2_bulwark'),
            P('Retaliation', ['retaliationBps', 'defenseFlat', 'attackFlat', 'maxHpFlat', 'damageReductionBps', 'critChanceBps'], 'shieldStrengthBps', 'effect2_retaliation'),
            P('Shieldbreaker', ['attackFlat', 'physicalDamageBps', 'accuracyBps', 'critChanceBps', 'hasteBps', 'damageReductionBps'], 'defenseFlat', 'effect2_execution')
        ] },
    BASTION: { name: 'Citadel', paths: [
            P('Bulwark', ['defenseFlat', 'shieldStrengthBps', 'damageReductionBps', 'wardBps', 'maxHpBps', 'retaliationBps'], 'hasteBps', 'effect2_aegis'),
            P('Vitality', ['maxHpFlat', 'maxHpBps', 'healingPowerFlat', 'defenseFlat', 'damageReductionBps', 'healingPowerBps'], 'attackFlat', 'effect2_sustenance'),
            P('Guardian', ['wardBps', 'damageReductionBps', 'maxHpFlat', 'retaliationBps', 'shieldStrengthBps', 'arcaneResistanceBps'], 'hasteBps', 'effect2_guardians_gift')
        ] },
    DREADGUARD: { name: 'Bloodbound Web', paths: [
            P('Bloodguard', ['maxHpFlat', 'healingPowerFlat', 'defenseFlat', 'maxHpBps', 'damageReductionBps', 'retaliationBps'], 'wardBps', 'effect2_last_stand'),
            P('Dread', ['shadowDamageBps', 'attackFlat', 'accuracyBps', 'critChanceBps', 'hasteBps', 'maxHpFlat'], 'defenseFlat', 'effect2_predator'),
            P('Reprisal', ['retaliationBps', 'damageReductionBps', 'attackFlat', 'defenseFlat', 'shadowDamageBps', 'maxHpBps'], 'healingPowerFlat', 'effect2_ruin')
        ] },
    WAYFINDER: { name: "Hunter's Web", paths: [
            // Trades Defense, not Speed, which this path grants.
            P('Marksman', ['accuracyBps', 'critChanceBps', 'attackFlat', 'physicalDamageBps', 'hasteBps', 'natureDamageBps'], 'defenseFlat', 'effect2_opportunist'),
            P('Skirmisher', ['lightSpeed', 'hasteBps', 'attackFlat', 'maxHpFlat', 'damageReductionBps', 'critChanceBps'], 'physicalDamageBps', 'effect2_cadence'),
            P('Wild Arrow', ['natureDamageBps', 'attackFlat', 'hasteBps', 'accuracyBps', 'critChanceBps', 'lightSpeed'], 'defenseFlat', 'effect2_momentum')
        ] },
    RAVAGER: { name: 'Warpath', paths: [
            P('Crushing Force', ['attackFlat', 'physicalDamageBps', 'critChanceBps', 'accuracyBps', 'retaliationBps', 'maxHpFlat'], 'hasteBps', 'effect2_execution'),
            P('Fury', ['hasteBps', 'attackFlat', 'critChanceBps', 'fireDamageBps', 'lightSpeed', 'physicalDamageBps'], 'defenseFlat', 'effect2_momentum'),
            P('Survivor', ['maxHpFlat', 'defenseFlat', 'damageReductionBps', 'lightSpeed', 'healingPowerFlat', 'maxHpBps'], 'attackFlat', 'effect2_last_stand')
        ] },
    HEXWEAVER: { name: 'Runic Constellation', paths: [
            P('Arcane Force', ['arcaneDamageBps', 'attackFlat', 'critChanceBps', 'accuracyBps', 'hasteBps', 'shadowDamageBps'], 'maxHpFlat', 'effect2_ruin'),
            P('Hexes', ['shadowDamageBps', 'hasteBps', 'accuracyBps', 'attackFlat', 'critChanceBps', 'arcaneDamageBps'], 'defenseFlat', 'effect2_predator'),
            P('Spellguard', ['wardBps', 'maxHpFlat', 'lightSpeed', 'arcaneResistanceBps', 'damageReductionBps', 'shieldStrengthBps'], 'attackFlat', 'effect2_aegis')
        ] },
    KNIFE_DANCER: { name: 'Blade Spiral', paths: [
            P('Precision', ['critChanceBps', 'accuracyBps', 'attackFlat', 'physicalDamageBps', 'hasteBps', 'shadowDamageBps'], 'maxHpFlat', 'effect2_opportunist'),
            P('Tempo', ['hasteBps', 'attackFlat', 'lightSpeed', 'critChanceBps', 'accuracyBps', 'damageReductionBps'], 'defenseFlat', 'effect2_cadence'),
            P('Shadowstep', ['lightSpeed', 'shadowDamageBps', 'maxHpFlat', 'hasteBps', 'critChanceBps', 'damageReductionBps'], 'accuracyBps', 'effect2_predator')
        ] },
    DAWNKEEPER: { name: 'Solar Halo', paths: [
            P('Radiance', ['fireDamageBps', 'attackFlat', 'accuracyBps', 'critChanceBps', 'hasteBps', 'healingPowerFlat'], 'defenseFlat', 'effect2_momentum'),
            P('Renewal', ['healingPowerFlat', 'healingPowerBps', 'hasteBps', 'maxHpFlat', 'wardBps', 'shieldStrengthBps'], 'attackFlat', 'effect2_mercy'),
            P('Sunward', ['shieldStrengthBps', 'wardBps', 'defenseFlat', 'maxHpFlat', 'damageReductionBps', 'healingPowerBps'], 'hasteBps', 'effect2_guardians_gift')
        ] },
    STONECALLER: { name: 'Rooted Constellation', paths: [
            P('Earthguard', ['defenseFlat', 'shieldStrengthBps', 'maxHpFlat', 'damageReductionBps', 'wardBps', 'natureDamageBps'], 'hasteBps', 'effect2_bulwark'),
            P('Restoration', ['healingPowerFlat', 'healingPowerBps', 'maxHpFlat', 'hasteBps', 'shieldStrengthBps', 'wardBps'], 'attackFlat', 'effect2_benediction'),
            P('Stormcraft', ['natureDamageBps', 'attackFlat', 'critChanceBps', 'hasteBps', 'accuracyBps', 'damageReductionBps'], 'defenseFlat', 'effect2_ruin')
        ] },
};
const STAT_LABELS = {
    // Speed is awarded as hasteBps only. evasionBps keeps its label for hunts and receipts
    // frozen before the two were merged.
    attackFlat: 'Attack', defenseFlat: 'Armor', maxHpFlat: 'Max HP', healingPowerFlat: 'Ability Power', accuracyBps: 'Accuracy', evasionBps: 'Speed',
    hasteBps: 'Speed', critChanceBps: 'Crit Rate', damageReductionBps: 'Damage Reduction', retaliationBps: 'Damage Retaliation', wardBps: 'Elemental Ward',
    shieldStrengthBps: 'Shield Strength', maxHpBps: 'Max HP', healingPowerBps: 'Ability Power', physicalDamageBps: 'Physical Damage', fireDamageBps: 'Fire Damage',
    shadowDamageBps: 'Shadow Damage', arcaneDamageBps: 'Arcane Damage', natureDamageBps: 'Nature Damage', arcaneResistanceBps: 'Arcane Resistance',
};
/** Three names per stat; Major nodes take them in turn so one tree rarely repeats a name. */
const MAJOR_NAMES = {
    attackFlat: ['Honed Strikes', 'Brutal Edge', 'Killing Intent'], defenseFlat: ['Iron Skin', 'Steel Plating', 'Stoneguard'],
    maxHpFlat: ['Hardy Frame', 'Deep Reserves', 'Lifeblood'], maxHpBps: ['Vigor', 'Endurance', 'Undying Frame'],
    healingPowerFlat: ['Mending Touch', 'Gentle Hands', 'Warm Light'], healingPowerBps: ['Wellspring', 'Overflowing Grace', 'Second Dawn'],
    accuracyBps: ['Keen Eye', 'True Aim', 'Steady Hand'], lightSpeed: ['Light Feet', 'Slip Away', 'Blur'],
    hasteBps: ['Quickening', 'Flow', 'Swift Hands'], critChanceBps: ['Weak Spots', 'Precise Cuts', 'Lethal Focus'],
    damageReductionBps: ['Unbroken', 'Hold the Line', 'Bastion Stance'], retaliationBps: ['Thorns', 'Answer in Kind', 'Spiked Guard'],
    wardBps: ['Runed Shell', 'Warding Sigil', 'Spell Mantle'], shieldStrengthBps: ['Reinforced Shield', 'Barrier Craft', 'Layered Guard'],
    physicalDamageBps: ['Bone Breaker', 'Heavy Blows', 'Rending'], fireDamageBps: ['Kindled', 'Searing Heat', 'Sunfire'],
    shadowDamageBps: ['Umbral Touch', 'Night Edge', 'Dread Shade'], arcaneDamageBps: ['Spell Weave', 'Arcane Surge', 'Runic Power'],
    natureDamageBps: ['Wild Growth', 'Storm Call', 'Thornroot'], arcaneResistanceBps: ['Null Shell', 'Spell Ward', 'Anti-Magic'],
};
/** Defense takes the same step as attack. It used to take four, which made one
 * minor node worth a third of a new character's whole armour and about 35% of a
 * level-65 one's across the tree, against roughly 3% for attack and 4% for HP.
 * Defense is also flat subtraction from incoming damage (×.58, no diminishing
 * returns, floor of 1), so a point of it already buys more than a point of
 * attack; four of them made every other node on the board a mistake. */
const SMALL = { attackFlat: 1, defenseFlat: 1, maxHpFlat: 5, healingPowerFlat: 1, accuracyBps: 50, lightSpeed: 50, critChanceBps: 25, damageReductionBps: 50 };
const smallAmount = (stat) => SMALL[stat] ?? 100;
function statTreeLabelV2(stat) { return STAT_LABELS[stat] ?? stat; }
/** Use the same displayed flat-stat units as the Character screen. */
function statTreeValueV2(stat, amount) {
    const sign = amount > 0 ? '+' : amount < 0 ? '−' : '', size = Math.abs(amount);
    return stat.endsWith('Bps') ? sign + String(Math.round(size) / 100) + '%' : sign + String(Math.round(size));
}
/** Player-facing size names. */
exports.STAT_TREE_KIND_LABEL_V2 = { small: 'Minor', notable: 'Major', keystone: 'Keystone' };
/** Trunk radius where each side branch leaves, which side it grows to, and how far it fans out. */
const BRANCHES = [
    { from: 1, side: 1, fan: [22, 34, 43] }, { from: 2, side: -1, fan: [15, 25, 33] }, { from: 4, side: 1, fan: [9, 16, 22] }, { from: 5, side: -1, fan: [7, 13, 18] },
];
/** A bridge runs through the gap between path p and path p+1, in degrees from path p's axis. */
const BRIDGE = [{ angle: 41, radius: 6.9 }, { angle: 50, radius: 7 }, { angle: 60, radius: 7.1 }, { angle: 70, radius: 7 }, { angle: 80, radius: 6.9 }];
const TRUNK = 6;
const rad = (deg) => deg * Math.PI / 180;
const round = (value) => Math.round(value * 1000) / 1000;
function build(classId) {
    const def = TREES[classId], nodes = [], used = new Map();
    const link = (a, b) => { a.neighbors.push(b.id); b.neighbors.push(a.id); };
    const majorName = (stat) => { const n = used.get(stat) ?? 0; used.set(stat, n + 1); return MAJOR_NAMES[stat]?.[n % 3] ?? 'Greater ' + statTreeLabelV2(slotStat(stat)); };
    const place = (path, local, kind, slots, name, radius, angle, bridge = false, effect) => {
        const axis = -90 + path * 120;
        // A node naming two Speed slots awards one Speed amount, not two lines.
        const effects = [];
        for (const slot of slots) {
            const stat = slotStat(slot.stat), same = effects.findIndex(effect => effect.stat === stat);
            if (same < 0)
                effects.push({ stat, amount: slot.amount });
            else
                effects[same] = { stat, amount: effects[same].amount + slot.amount };
        }
        const node = { id: classId + ':' + path + ':' + local, path, kind, stat: effects[0].stat, amount: effects[0].amount, effects, name, bridge,
            ...(effect ? { effect } : {}),
            x: round(radius * Math.sin(rad(angle))), y: round(radius * Math.cos(rad(angle))),
            mapX: round(radius * Math.cos(rad(axis + angle))), mapY: round(radius * Math.sin(rad(axis + angle))),
            neighbors: [], root: false };
        nodes.push(node);
        return node;
    };
    const minor = (stat) => [{ stat, amount: smallAmount(stat) }];
    /** Major: three times its main stat plus one step of a second stat. */
    const major = (stat, second) => [{ stat, amount: smallAmount(stat) * 3 }, { stat: second, amount: smallAmount(second) }];
    const outerMajors = [];
    def.paths.forEach((pathDef, path) => {
        const theme = pathDef.theme, ends = [];
        const trunk = [];
        for (let step = 1; step <= TRUNK; step += 1) {
            const stat = theme[(step - 1) % 2], node = place(path, 't' + step, 'small', minor(stat), statTreeLabelV2(slotStat(stat)), step, 0);
            if (step === 1)
                node.root = true;
            else
                link(trunk[trunk.length - 1], node);
            trunk.push(node);
        }
        // Keystone: big main stat, a solid second stat, and a real cost.
        link(trunk[TRUNK - 1], place(path, 'k', 'keystone', [
            { stat: theme[0], amount: smallAmount(theme[0]) * 6 }, { stat: theme[1], amount: smallAmount(theme[1]) * 3 }, { stat: pathDef.trade, amount: -smallAmount(pathDef.trade) * 2 },
        ], pathDef.name + ' Keystone', TRUNK + 1.1, 0, false, pathDef.effect));
        BRANCHES.forEach((branch, index) => {
            const stat = theme[index], other = theme[index + 2], at = (step) => branch.side * branch.fan[step];
            const a = place(path, 'b' + index + 'a', 'small', minor(stat), statTreeLabelV2(slotStat(stat)), branch.from + .55, at(0));
            const b = place(path, 'b' + index + 'b', 'small', minor(other), statTreeLabelV2(slotStat(other)), branch.from + 1.1, at(1));
            const c = place(path, 'b' + index + 'c', 'small', minor(stat), statTreeLabelV2(slotStat(stat)), branch.from + 1.65, at(2));
            const big = place(path, 'b' + index + 'n', 'notable', major(stat, other), majorName(stat), branch.from + 2.3, at(2) * 1.04);
            const fork = place(path, 'b' + index + 'f', 'small', minor(other), statTreeLabelV2(slotStat(other)), branch.from + 1.45, at(2) + branch.side * (branch.from < 3 ? 14 : 9));
            const side = place(path, 'b' + index + 'm', 'notable', major(other, stat), majorName(other), branch.from + 2.05, at(2) + branch.side * (branch.from < 3 ? 19 : 12));
            link(trunk[branch.from - 1], a);
            link(a, b);
            link(b, c);
            link(c, big);
            link(b, fork);
            link(fork, side);
            ends[index] = side;
        });
        outerMajors[path] = ends;
    });
    // Bridges: from path p's outer +side Major (branch 2) to path p+1's outer -side Major (branch 3).
    def.paths.forEach((pathDef, path) => {
        const next = (path + 1) % 3, a = pathDef.theme[0], b = def.paths[next].theme[0];
        const chain = BRIDGE.map((spot, i) => i === 2
            ? place(path, 'x' + i, 'notable', [{ stat: a, amount: smallAmount(a) * 2 }, { stat: b, amount: smallAmount(b) * 2 }], pathDef.name + ' & ' + def.paths[next].name, spot.radius, spot.angle, true)
            : place(path, 'x' + i, 'small', minor(i < 2 ? a : b), statTreeLabelV2(slotStat(i < 2 ? a : b)), spot.radius, spot.angle, true));
        link(outerMajors[path][2], chain[0]);
        for (let i = 1; i < chain.length; i += 1)
            link(chain[i - 1], chain[i]);
        link(chain[chain.length - 1], outerMajors[next][3]);
    });
    return { classId, name: def.name, paths: def.paths.map(p => p.name), nodes, byId: new Map(nodes.map(node => [node.id, node])) };
}
const cache = new Map();
function statTreeV2(classId) {
    let tree = cache.get(classId);
    if (!tree) {
        tree = build(classId);
        cache.set(classId, tree);
    }
    return tree;
}
/** One point per level after the first. */
function statTreePointsV2(level) { return Math.max(0, Math.min(100, Math.floor(level)) - 1); }
function connected(tree, taken) {
    const seen = new Set(), pending = tree.nodes.filter(node => node.root && taken.has(node.id)).map(node => node.id);
    while (pending.length) {
        const id = pending.pop();
        if (seen.has(id))
            continue;
        seen.add(id);
        for (const next of tree.byId.get(id).neighbors)
            if (taken.has(next) && !seen.has(next))
                pending.push(next);
    }
    return seen.size === taken.size;
}
function statTreeNodeStateV2(tree, taken, id) {
    const node = tree.byId.get(id);
    if (!node)
        return 'locked';
    if (taken.has(id))
        return 'taken';
    return node.root || node.neighbors.some(next => taken.has(next)) ? 'available' : 'locked';
}
/** A taken node can be refunded when nothing further out depends on it. */
function statTreeCanRefundV2(tree, taken, id) {
    if (!taken.has(id))
        return false;
    const rest = new Set(taken);
    rest.delete(id);
    return connected(tree, rest);
}
/** Returns the new allocation, or the same one when the move is not allowed. */
function statTreeApplyV2(tree, taken, level, move) {
    if (move.kind === 'reset')
        return taken.length ? [] : taken;
    const set = new Set(taken);
    if (move.kind === 'take') {
        if (set.size >= statTreePointsV2(level) || statTreeNodeStateV2(tree, set, move.id) !== 'available')
            return taken;
        return [...taken, move.id];
    }
    return statTreeCanRefundV2(tree, set, move.id) ? taken.filter(id => id !== move.id) : taken;
}
/** Every effect of the taken nodes, summed per stat; trade-offs count as negatives. */
function statTreeTotalsV2(tree, taken) {
    const totals = new Map();
    for (const id of taken) {
        const node = tree.byId.get(id);
        if (node)
            for (const effect of node.effects)
                totals.set(effect.stat, (totals.get(effect.stat) ?? 0) + effect.amount);
    }
    return [...totals].filter(([, amount]) => amount !== 0).map(([stat, amount]) => ({ stat, amount, label: statTreeLabelV2(stat), value: statTreeValueV2(stat, amount) })).sort((a, b) => a.label.localeCompare(b.label));
}
/** Sum of one stat over a set of nodes. */
function statTreeStatSumV2(tree, ids, stat) {
    let sum = 0;
    for (const id of ids) {
        const node = tree.byId.get(id);
        if (node)
            for (const effect of node.effects)
                if (effect.stat === stat)
                    sum += effect.amount;
    }
    return sum;
}
function statTreePathSpentV2(tree, taken) {
    const spent = [0, 0, 0];
    for (const id of taken) {
        const node = tree.byId.get(id);
        if (node)
            spent[node.path] += 1;
    }
    return spent;
}
/** Drops picks that no longer fit, for example after the level was lowered. */
function statTreeSanitizeV2(tree, taken, level) {
    const known = taken.filter(id => tree.byId.has(id));
    return known.length <= statTreePointsV2(level) && connected(tree, new Set(known)) ? known : [];
}
/** Untaken nodes, nearest first, that lead from what is already taken (or the
 * path origin) to this node. Empty when the node is already taken. */
function statTreeRouteV2(tree, taken, id) {
    if (!tree.byId.has(id) || taken.has(id))
        return [];
    const parent = new Map([[id, null]]), queue = [id];
    while (queue.length) {
        const at = queue.shift(), node = tree.byId.get(at);
        const anchored = node.root || node.neighbors.some(next => taken.has(next));
        if (anchored) {
            const route = [];
            for (let step = at; step; step = parent.get(step) ?? null)
                route.push(step);
            return route;
        }
        for (const next of node.neighbors)
            if (!parent.has(next) && !taken.has(next)) {
                parent.set(next, at);
                queue.push(next);
            }
    }
    return [];
}
/** Takes every node on the route when the points allow it; otherwise changes nothing. */
function statTreeTakeRouteV2(tree, taken, level, id) {
    const route = statTreeRouteV2(tree, new Set(taken), id);
    if (!route.length || taken.length + route.length > statTreePointsV2(level))
        return taken;
    return [...taken, ...route];
}
