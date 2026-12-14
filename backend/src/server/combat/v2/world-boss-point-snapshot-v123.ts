/** Five-tier camp snapshot, derived exclusively from committed event counters.
 * Digest is an integrity check, not an authorization token. The actual
 * reservation is private and stored while holding the same event row lock
 * as donations. Shared HP revisions never change the camp snapshot. */
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import {campTierV121,campBonusesV121,CONTRIBUTION_TRACKS_V121,type CampGoalsV121,type CampCountsV121,type CampTierV121} from './world-boss-contribution-policy-v121';
import type {WorldBossCampTrackV109,WorldBossCampLevelsV109} from './world-boss-service-v109';
export const POINT_CAMP_SNAPSHOT_VERSION_V123='wb_point_camp_v123' as const;
export type PointCampLevelsV123=Readonly<Record<WorldBossCampTrackV109,CampTierV121>>;
export interface PointCampSnapshotV123{
 readonly version:typeof POINT_CAMP_SNAPSHOT_VERSION_V123;readonly eventId:string;
 readonly goals:CampGoalsV121;readonly counts:CampCountsV121;
 readonly levels:PointCampLevelsV123;readonly digest:string;
}
export function makePointCampSnapshotV123(eventId:string,goals:CampGoalsV121,counts:CampCountsV121):PointCampSnapshotV123{
 if(typeof eventId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(eventId)||
  !counts||Object.keys(counts).length!==3)throw Error('world_boss_v110_invalid_point_camp');
 const levels=Object.fromEntries(CONTRIBUTION_TRACKS_V121.map(t=>[t,campTierV121(counts[t],goals)])) as PointCampLevelsV123;
 const body={version:POINT_CAMP_SNAPSHOT_VERSION_V123,eventId,goals:structuredClone(goals),counts:{...counts},levels};
 return {...body,digest:enemyV2SnapshotDigest(body)};
}
export function derivePointCampV123(s:PointCampSnapshotV123,eventId:string){
 if(!s||s.version!==POINT_CAMP_SNAPSHOT_VERSION_V123||s.eventId!==eventId)throw Error('world_boss_v110_invalid_point_camp');
 const expected=makePointCampSnapshotV123(eventId,s.goals,s.counts);
 if(s.digest!==expected.digest||enemyV2SnapshotDigest(s.levels)!==enemyV2SnapshotDigest(expected.levels))
  throw Error('world_boss_v110_invalid_point_camp_digest');
 return campBonusesV121(expected.levels);
}
/** Only the existing standing/chest eligibility helper uses the legacy
 * shape. Combat MUST use the full point snapshot, never this projection. */
export function legacyStandingCampLevelsV123(s:PointCampSnapshotV123):WorldBossCampLevelsV109{
 return Object.fromEntries(CONTRIBUTION_TRACKS_V121.map(t=>[t,Math.min(2,s.levels[t])])) as WorldBossCampLevelsV109;
}
