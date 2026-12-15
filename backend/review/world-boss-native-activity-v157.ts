/** Explicit foreground activities that do not use World Boss gathering
 * equipment. Ordinary core reducers remain authoritative; no legacy ore,
 * wood or fish activity is retroactively adopted. Combat, training,
 * exploration, and mixed queues are deliberately outside this slice.
 */
export const WORLD_BOSS_NATIVE_ACTIVITY_KINDS_V157=['herbalism','processing','alchemy','faith'] as const;
export type NativeForegroundV157=typeof WORLD_BOSS_NATIVE_ACTIVITY_KINDS_V157[number];
export function isWorldBossNativeActivityV157(kind:unknown):kind is NativeForegroundV157{
 return typeof kind==='string'&&(WORLD_BOSS_NATIVE_ACTIVITY_KINDS_V157 as readonly string[]).includes(kind);
}

/** V158 admits only normal solo hunts, never internal Guard review cursors. */
export function isWorldBossNativeForegroundV158(activity:import('../../apps/mobile/src/core/types').ActiveActivity|null|undefined):boolean{
 return !!activity&&!activity.guardCheckpointReviewV2&&!activity.queueManaged&&(activity.kind==='combat'||isWorldBossNativeActivityV157(activity.kind));
}
