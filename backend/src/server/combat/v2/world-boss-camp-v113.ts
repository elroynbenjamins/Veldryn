/** Hidden 2.2 War Camp: fixed per-event goals and one bundle per contribution.
 * Resource debits remain the responsibility of the authoritative game-save adapter.
 */
import type {WorldBossCampLevelsV109,WorldBossCampTrackV109} from './world-boss-service-v109';
export const WORLD_BOSS_CAMP_V113_LIVE=false as const;
export const CAMP_TRACKS_V113=['fortifications','fieldProvisions','siegecraft'] as const;
export type CampGoalsV113=Readonly<Record<WorldBossCampTrackV109,{readonly tier1At:number;readonly tier2At:number}>>;
export type CampCountsV113=Readonly<Record<WorldBossCampTrackV109,number>>;
export const emptyCampCountsV113=():CampCountsV113=>({fortifications:0,fieldProvisions:0,siegecraft:0});
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
/** Validate operator-owned goals once at provisioning and on every read. */
export function validateCampGoalsV113(goals:CampGoalsV113):CampGoalsV113{
 if(!goals||Object.keys(goals).length!==3) return fail('invalid_camp_goals');
 for(const t of CAMP_TRACKS_V113){
  const g=goals[t];
  if(!g||!Number.isSafeInteger(g.tier1At)||!Number.isSafeInteger(g.tier2At)||
   g.tier1At<1||g.tier2At<=g.tier1At||g.tier2At>1_000_000) return fail('invalid_camp_goals');
 }
 return goals;
}
export function campLevelsV113(goals:CampGoalsV113,counts:CampCountsV113):WorldBossCampLevelsV109{
 validateCampGoalsV113(goals);
 if(!counts||Object.keys(counts).length!==3)return fail('invalid_camp_counts');
 const levels={} as Record<WorldBossCampTrackV109,0|1|2>;
 for(const t of CAMP_TRACKS_V113){
  const n=counts[t],g=goals[t];
  if(!Number.isSafeInteger(n)||n<0||n>g.tier2At)return fail('invalid_camp_counts');
  levels[t]=n>=g.tier2At?2:n>=g.tier1At?1:0;
 }
 return levels;
}
export function addCampBundleV113(goals:CampGoalsV113,counts:CampCountsV113,track:WorldBossCampTrackV109){
 const prior=campLevelsV113(goals,counts);
 if(!CAMP_TRACKS_V113.includes(track))return fail('invalid_track');
 if(prior[track]===2)return fail('camp_track_complete');
 const next={...counts,[track]:counts[track]+1};
 return {counts:next,levels:campLevelsV113(goals,next)};
}
