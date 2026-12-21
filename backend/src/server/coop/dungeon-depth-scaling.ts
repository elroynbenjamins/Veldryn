/** Explicit, bounded initial endurance curve. Applied to enemy templates
 * AFTER regional/tier tuning and BEFORE server-authored combat resolution.
 * All snapshots and saved legacy runs without the feature marker are stable.
 * The first room has baseline difficulty; continued rooms compound steadily. */
export const DUNGEON_ENDURANCE_DIFFICULTY=Object.freeze({
 hpPerRoom:1.035,
 attackPerRoom:1.022,
 defensePerRoom:1.012,
 maxRoom:43,
} as const);

/** Depth pressure v2. Under v1 above, rooms got LONGER with depth but never
 * more dangerous: across five days of live runs every room from depth 1 to 41
 * was cleared, 100% of several hundred attempts a room, while average fight
 * length grew from 12s at depth 1 to over 90s deep in a run. The cause is the
 * v1 ratio - hp grew at 1.035 a room against attack at 1.022, so enemies
 * outlasted the party without ever threatening it, and depth bought time
 * rather than risk.
 *
 * v2 puts the whole of that correction PAST THE FIRST BOSS. Up to depth 8,
 * which is the whole of a regular published run, it is v1 exactly. Beyond it,
 * attack grows faster than hp instead of slower, so continued chapters get
 * sharper and somewhat shorter rather than becoming a longer slog. At depth 43
 * that is 3.28x attack against v1's 2.49x, on 3.26x hp against v1's 4.25x -
 * which is where the clear rate should finally bend.
 *
 * Raising the first eight rooms as well was measured and rejected. Published
 * chapter-one fights sit on a cliff around the healer's throughput: +2.5%
 * enemy attack alone took the weakest published roster from ~98% clears to
 * 78%, and +5.6% with a 4.6% hp cut - a net-harder change - landed it on 85%,
 * the floor itself. Those rosters are the gate that protects undergeared
 * parties, while the players actually running these dungeons average ten
 * levels above the entry band and clear them 100%. So the extra difficulty
 * goes where only players who chose to push deeper will meet it.
 *
 * Versioned, not edited in place: a run freezes its curve at creation, so
 * parties already inside a dungeon when this deploys finish on the numbers
 * they started with. */
export const DUNGEON_DEPTH_PRESSURE_VERSION=2 as const;
export const DUNGEON_DEPTH_PRESSURE_V2=Object.freeze({
 /** Up to and including the first boss, the v1 curve exactly. */
 hpPerRoom:1.035,
 attackPerRoom:1.022,
 /** Past the first boss the ratio inverts; continued chapters sharpen. */
 deepStart:8,
 deepHpPerRoom:1.028,
 deepAttackPerRoom:1.030,
 defensePerRoom:1.012,
 maxRoom:43,
} as const);

export interface DungeonDepthMultipliers {hp:number;attack:number;defense:number;}
export function dungeonDepthMultipliers(roomDepth:number,enabled:boolean,pressureVersion?:typeof DUNGEON_DEPTH_PRESSURE_VERSION):DungeonDepthMultipliers{
 if(!enabled)return{hp:1,attack:1,defense:1};
 const v2=pressureVersion===DUNGEON_DEPTH_PRESSURE_VERSION;
 const curve=v2?DUNGEON_DEPTH_PRESSURE_V2:DUNGEON_ENDURANCE_DIFFICULTY;
 if(!Number.isSafeInteger(roomDepth)||roomDepth<1||roomDepth>curve.maxRoom)throw new Error('invalid_dungeon_depth');
 const steps=roomDepth-1;
 if(!v2)return {
  hp:Math.pow(curve.hpPerRoom,steps),
  attack:Math.pow(curve.attackPerRoom,steps),
  defense:Math.pow(curve.defensePerRoom,steps),
 };
 // Split the run at the first boss: v1's curve up to it, the steeper one after.
 const near=Math.min(steps,DUNGEON_DEPTH_PRESSURE_V2.deepStart-1),deep=Math.max(0,steps-near);
 return {
  hp:Math.pow(DUNGEON_DEPTH_PRESSURE_V2.hpPerRoom,near)*Math.pow(DUNGEON_DEPTH_PRESSURE_V2.deepHpPerRoom,deep),
  attack:Math.pow(DUNGEON_DEPTH_PRESSURE_V2.attackPerRoom,near)*Math.pow(DUNGEON_DEPTH_PRESSURE_V2.deepAttackPerRoom,deep),
  defense:Math.pow(DUNGEON_DEPTH_PRESSURE_V2.defensePerRoom,steps),
 };
}

/** Boss durability grows separately from ordinary rooms. Versioned on new
 * runs so reconnects and already-created expeditions keep their frozen curve.
 * Preserve baseline checkpoint and attack pressure; deeper bosses have a
 * separate bounded simulation time budget.
 * Candidate coefficients require real-engine checkpoint calibration before release. */
export const DUNGEON_BOSS_ENDURANCE_VERSION=2 as const;
export function dungeonEncounterDepthMultipliers(roomDepth:number,enabled:boolean,isBoss:boolean,bossVersion?:typeof DUNGEON_BOSS_ENDURANCE_VERSION,pressureVersion?:typeof DUNGEON_DEPTH_PRESSURE_VERSION):DungeonDepthMultipliers{
 const original=dungeonDepthMultipliers(roomDepth,enabled,pressureVersion);
 if(!enabled||!isBoss||bossVersion!==DUNGEON_BOSS_ENDURANCE_VERSION)return original;
 const steps=roomDepth-1;
 return {hp:Math.pow(1.022,steps),attack:original.attack,defense:Math.pow(1.006,steps)};
}

/** Authoritative combat time budget for Endurance boss checkpoints only.
 * Indexed by actual graph depth, not the shifted difficulty depth. Existing
 * runs and ordinary rooms retain the engine's default three-minute limit. */
const ENDURANCE_BOSS_LIMIT_MS:Readonly<Record<number,number>>=Object.freeze({8:180_000,15:210_000,22:240_000,29:280_000,36:320_000,43:360_000});
export function dungeonBossTimeLimitMs(nodeDepth:number,enabled:boolean,isBoss:boolean,bossVersion?:typeof DUNGEON_BOSS_ENDURANCE_VERSION):number|undefined{
 if(!enabled||!isBoss||bossVersion!==DUNGEON_BOSS_ENDURANCE_VERSION)return undefined;
 return ENDURANCE_BOSS_LIMIT_MS[nodeDepth];
}
