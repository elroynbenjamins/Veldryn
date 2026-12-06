/**
 * Hidden QA harness: one complete World Boss attempt of synthetic ten-slot
 * characters, exactly as the season runtime consumes it. The attempt (full
 * party, every smaller subset, replay export) is the production module
 * `world-boss-fight-v109`.
 */
import {exportWorldBossReplayV109,playWorldBossAttemptV109,WORLD_BOSS_REPLAY_ROUND_MS_V109,
 type WorldBossReplayEventV109,type WorldBossReplayV109} from '../world-boss-fight-v109';
import {harnessCharactersV108,harnessFightInputV108,type HarnessFightInputV108,type HarnessFightV108,
 type HarnessMemberV108} from './world-boss-fight-harness-v108';

export const WORLD_BOSS_REPLAY_ROUND_MS_V108=WORLD_BOSS_REPLAY_ROUND_MS_V109;
export type ReplayEventV108=WorldBossReplayEventV109;
export type ReplayExportV108=WorldBossReplayV109;
export function exportWorldBossReplayV108(fight:HarnessFightV108,members:readonly HarnessMemberV108[],bossId:string,
 phase:'armored'|'exposed'|'enraged'):ReplayExportV108{
 return exportWorldBossReplayV109(fight,harnessCharactersV108(bossId as 'hollowroot',members,'QA_WB108_ACCOUNT'),bossId,phase);
}
export function playWorldBossAttemptV108(input:HarnessFightInputV108){
 return playWorldBossAttemptV109(harnessFightInputV108(input));
}
