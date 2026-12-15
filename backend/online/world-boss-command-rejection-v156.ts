/** Private shared transport vocabulary. These errors are emitted only
 * after authoritative prior-receipt lookup and before any committed mutation.
 * Do not turn arbitrary simulation, storage or transport faults into 4xx.
 */
export class WorldBossCommandRejectedV156 extends Error{
 constructor(readonly code:'unsupported_command'|'legacy_activity_requires_drain'|'unsupported_queue'|'combat_build_invalid'|'combat_companion_reserved'|'companion_activity_requires_settlement'|'story_boss_not_ready'){
  super(code);this.name='WorldBossCommandRejectedV156';
 }
}
