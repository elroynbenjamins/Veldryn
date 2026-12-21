import type {ExpeditionDefinition} from '../expeditions/content/launch-content';
import {COOP_ROGUELITE_CONFIG,PUBLISHED_COOP_TIERS,coopRequiredLevel,type CoopTier} from './config';

/** Requirements refer to the character-sheet Combat Power rating, not the
 * separate normalized Dungeon Power metric used for matchmaking similarity. */
export const DUNGEON_UNLOCK_LEVEL=10;
export const DUNGEON_CHAPTER_ONE_BOSS='FALLEN_KNIGHT';
const DUNGEON_REQUIREMENTS:Readonly<Record<string,{minLevel:number;powers:readonly [number,number,number];requiresChapterOne:boolean}>>=Object.freeze({
 // 2.0 entry gates, set from the Combat Power of the weakest class wearing the neutral
 // roll (Common, quality 50, +0, no gems) of the best Equipment 2.0 gear for its level:
 //   Tier I   = the region's first gear tier at the dungeon's level gate (T1 at 10, T3 at 26)
 //   Tier II  = Asterfall: T2 gear at level 12; Sunscar: T3 gear improved about 12% over neutral
 //   Tier III = Asterfall: T2 gear improved about 12% over neutral; Sunscar: T4 gear at level 40
 // Measured by backend/online/tests/dungeon-eq2-gear-probe.ts (EQ2_GEAR_FLOOR).
 EXP_001:{minLevel:10,powers:[2400,3750,4250],requiresChapterOne:false},
 EXP_003:{minLevel:25,powers:[5500,6250,7150],requiresChapterOne:true},
 // Frostmarch. Held out of publishedRegularDungeon by UNRELEASED_DUNGEONS below, so
 // these values gate nothing for players yet; they are what the harnesses calibrate on.
 // NOTE: the original gated this on clearing the Sunscar chapter boss (requiresBossId),
 // which this table has no field for. requiresChapterOne is the nearest shape and is a
 // WEAKER gate. Restore the per-boss requirement before EXP_005 ships.
 EXP_005:{minLevel:45,powers:[7400,8650,9850],requiresChapterOne:true},
});
/** Combat Power at which each tier's enemy multipliers (regional-power-balance.ts) were
 * simulation-calibrated. These are balance reference points, NOT admission rules: retuning
 * an entry gate must not move them, or the calibration tests would measure a different party. */
const DUNGEON_CALIBRATION_POWERS:Readonly<Record<string,readonly [number,number,number]>>=Object.freeze({
 EXP_001:[2500,3750,5000],
 EXP_003:[6000,7250,8500],
 EXP_005:[8000,9500,11000],
});
export function regularDungeonTierCalibrationPower(def:ExpeditionDefinition,tier:CoopTier):number{
 if(!PUBLISHED_COOP_TIERS.some(value=>value===tier))return 0;
 return DUNGEON_CALIBRATION_POWERS[def.id]?.[tier-1]??0;
}
const DEVELOPMENT_DUNGEONS=new Set(['EXP_007']);
/** Fully authored and calibrated, but not yet released. Removing an id from this set is
 * the single switch that releases the dungeon. EXP_005 (Frostmarch) is held here because
 * every party containing a HEXWEAVER clears 0% of it; co-op normalizes the primary stats,
 * so that is the class kit, not gear or Combat Power. See coop-composition-coverage. */
const UNRELEASED_DUNGEONS=new Set<string>(['EXP_005']);
export function publishedRegularDungeon(def:ExpeditionDefinition):boolean{return def.coopImplemented&&Boolean(DUNGEON_REQUIREMENTS[def.id])&&!UNRELEASED_DUNGEONS.has(def.id);}
export function listedRegularDungeon(def:ExpeditionDefinition):boolean{return publishedRegularDungeon(def)||DEVELOPMENT_DUNGEONS.has(def.id)||UNRELEASED_DUNGEONS.has(def.id);}
/** Calibration and balance harnesses must still reach a fully authored dungeon that is
 * being held back, or an unreleased dungeon would be measured by nothing. */
export function calibratedRegularDungeon(def:ExpeditionDefinition):boolean{return def.coopImplemented&&Boolean(DUNGEON_REQUIREMENTS[def.id]);}
export function regularDungeonTierRequiredLevel(def:ExpeditionDefinition,tier:CoopTier):number{
 if(!PUBLISHED_COOP_TIERS.some(value=>value===tier))return coopRequiredLevel(def.minLevel,tier); // legacy tier 4/5 saved-run fixtures
 return DUNGEON_REQUIREMENTS[def.id]?.minLevel??Math.max(DUNGEON_UNLOCK_LEVEL,def.minLevel);
}
export function regularDungeonTierRequiredPower(def:ExpeditionDefinition,tier:CoopTier):number{
 if(!PUBLISHED_COOP_TIERS.some(value=>value===tier))return 0; // new entries reject 4/5 separately
 return DUNGEON_REQUIREMENTS[def.id]?.powers[tier-1]??0;
}
export function highestEligibleRegularDungeonTier(def:ExpeditionDefinition,level:number,combatPower=0):CoopTier|undefined{
 if(!publishedRegularDungeon(def)||!Number.isInteger(level))return undefined;
 return [...PUBLISHED_COOP_TIERS].reverse().find(tier=>level>=regularDungeonTierRequiredLevel(def,tier)&&combatPower>=regularDungeonTierRequiredPower(def,tier));
}
export function regularDungeonReadyTier(def:ExpeditionDefinition,level:number,normalizedScore:number,combatPower=0):CoopTier|undefined{
 if(!Number.isFinite(normalizedScore)||normalizedScore<COOP_ROGUELITE_CONFIG.normalizedReadinessFloor)return undefined;
 return highestEligibleRegularDungeonTier(def,level,combatPower);
}
export function defeatedDungeonChapterBoss(state:{defeatedBossIds?:readonly string[]}|null|undefined):boolean{
 return Array.isArray(state?.defeatedBossIds)&&state.defeatedBossIds.includes(DUNGEON_CHAPTER_ONE_BOSS);
}
export type DungeonEntryError='dungeon_unavailable'|'dungeon_level_requirement'|'chapter_one_required'|'dungeon_power_requirement';
export function regularDungeonEntryError(def:ExpeditionDefinition,state:{defeatedBossIds?:readonly string[]}|null|undefined,characterLevel:number,combatPower=0,tier:CoopTier=1,mode:'qmode'|'live'='live'):DungeonEntryError|undefined{
 const rule=DUNGEON_REQUIREMENTS[def.id];
 if(!publishedRegularDungeon(def)||!rule)return 'dungeon_unavailable';
 if(!Number.isInteger(characterLevel)||characterLevel<regularDungeonTierRequiredLevel(def,tier))return 'dungeon_level_requirement';
 if(rule.requiresChapterOne&&!defeatedDungeonChapterBoss(state))return 'chapter_one_required';
 if(mode==='live'&&(combatPower<regularDungeonTierRequiredPower(def,tier)||(!Number.isFinite(combatPower)&&combatPower!==Number.POSITIVE_INFINITY)))return 'dungeon_power_requirement';
 return undefined;
}
export function regularDungeonLockedReason(def:ExpeditionDefinition,state:{defeatedBossIds?:readonly string[]}|null|undefined,level:number,combatPower=0,mode:'qmode'|'live'='live'):string|undefined{
 const error=regularDungeonEntryError(def,state,level,combatPower,1,mode);
 if(!error)return undefined;
 if(error==='dungeon_unavailable')return DEVELOPMENT_DUNGEONS.has(def.id)||UNRELEASED_DUNGEONS.has(def.id)||def.region==='Ashlands'?'In Development':'No longer available for new runs';
 if(error==='dungeon_level_requirement')return `Requires level ${regularDungeonTierRequiredLevel(def,1)}`;
 if(error==='dungeon_power_requirement')return `Requires ${regularDungeonTierRequiredPower(def,1).toLocaleString('en-US')} Combat Power`;
 return 'Defeat the Fallen Knight (Chapter I) to unlock Sunscar dungeons.';
}
