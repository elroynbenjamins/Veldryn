import type {ImageSourcePropType} from 'react-native';
import type {WorldBossLiveTrack} from '../core/world-boss-live';

/**
 * Boss artwork for the World Boss screens (delivered 2026-12-22, see docs/roadmap/world-boss-art-delivery-v112.md).
 * Every frame of one boss shares the master's 768×640 canvas, so swapping frames never moves the boss.
 * Requires are static so Metro bundles the files.
 */
export type WorldBossArtId='hollowroot'|'sunscar'|'frostmarch';
export type WorldBossArtPhase='armored'|'exposed'|'enraged';
export interface WorldBossArtSet{
 readonly master:ImageSourcePropType;readonly portrait:ImageSourcePropType;
 readonly phase:Readonly<Record<WorldBossArtPhase,ImageSourcePropType>>;
 /** Keyed by the server ability id, e.g. ROOT_SLAM. */
 readonly windup:Readonly<Record<string,ImageSourcePropType>>;readonly impact:Readonly<Record<string,ImageSourcePropType>>;
}
export const WORLD_BOSS_ART:Readonly<Record<WorldBossArtId,WorldBossArtSet>>={
 hollowroot:{
  master:require('../../assets/world-bosses/hollowroot/master.webp'),portrait:require('../../assets/world-bosses/hollowroot/portrait.webp'),
  phase:{armored:require('../../assets/world-bosses/hollowroot/phase-armored.webp'),exposed:require('../../assets/world-bosses/hollowroot/phase-exposed.webp'),enraged:require('../../assets/world-bosses/hollowroot/phase-enraged.webp')},
  windup:{ROOT_SLAM:require('../../assets/world-bosses/hollowroot/windup-root_slam.webp'),SPOREBURST:require('../../assets/world-bosses/hollowroot/windup-sporeburst.webp'),SPLINTERSTORM:require('../../assets/world-bosses/hollowroot/windup-splinterstorm.webp')},
  impact:{ROOT_SLAM:require('../../assets/world-bosses/hollowroot/impact-root_slam.webp'),SPOREBURST:require('../../assets/world-bosses/hollowroot/impact-sporeburst.webp'),SPLINTERSTORM:require('../../assets/world-bosses/hollowroot/impact-splinterstorm.webp')},
 },
 sunscar:{
  master:require('../../assets/world-bosses/sunscar/master.webp'),portrait:require('../../assets/world-bosses/sunscar/portrait.webp'),
  phase:{armored:require('../../assets/world-bosses/sunscar/phase-armored.webp'),exposed:require('../../assets/world-bosses/sunscar/phase-exposed.webp'),enraged:require('../../assets/world-bosses/sunscar/phase-enraged.webp')},
  windup:{SANDBREAKER:require('../../assets/world-bosses/sunscar/windup-sandbreaker.webp'),BURNING_TEMPEST:require('../../assets/world-bosses/sunscar/windup-burning_tempest.webp'),SOLAR_COLLAPSE:require('../../assets/world-bosses/sunscar/windup-solar_collapse.webp')},
  impact:{SANDBREAKER:require('../../assets/world-bosses/sunscar/impact-sandbreaker.webp'),BURNING_TEMPEST:require('../../assets/world-bosses/sunscar/impact-burning_tempest.webp'),SOLAR_COLLAPSE:require('../../assets/world-bosses/sunscar/impact-solar_collapse.webp')},
 },
 frostmarch:{
  master:require('../../assets/world-bosses/frostmarch/master.webp'),portrait:require('../../assets/world-bosses/frostmarch/portrait.webp'),
  phase:{armored:require('../../assets/world-bosses/frostmarch/phase-armored.webp'),exposed:require('../../assets/world-bosses/frostmarch/phase-exposed.webp'),enraged:require('../../assets/world-bosses/frostmarch/phase-enraged.webp')},
  windup:{ICE_SPEAR:require('../../assets/world-bosses/frostmarch/windup-ice_spear.webp'),FREEZING_CHAINS:require('../../assets/world-bosses/frostmarch/windup-freezing_chains.webp'),WHITEOUT:require('../../assets/world-bosses/frostmarch/windup-whiteout.webp')},
  impact:{ICE_SPEAR:require('../../assets/world-bosses/frostmarch/impact-ice_spear.webp'),FREEZING_CHAINS:require('../../assets/world-bosses/frostmarch/impact-freezing_chains.webp'),WHITEOUT:require('../../assets/world-bosses/frostmarch/impact-whiteout.webp')},
 },
};
export const worldBossArt=(bossId:string):WorldBossArtSet|undefined=>WORLD_BOSS_ART[bossId as WorldBossArtId];

/** Decorative preparation-track artwork. Resource requirements keep their own item icons. */
export const WORLD_BOSS_PREPARATION_ART:Readonly<Record<WorldBossLiveTrack,ImageSourcePropType>>={
 fortifications:require('../../assets/world-bosses/preparation/fortifications.webp'),
 fieldProvisions:require('../../assets/world-bosses/preparation/field-provisions.webp'),
 siegecraft:require('../../assets/world-bosses/preparation/siegecraft.webp'),
};
