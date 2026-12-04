/** Hidden Combat 2.0 XP policy. No runtime activation or database writes.
 * Preserve the lifetime combat XP bank. Levels 1–10 retain the 1.x curve.
 * Calibrate the added effort so the exact 1.x level-40 floor is the 2.0
 * level-30 floor. Region, profession, overall and class-mastery gates are
 * intentionally independent of this curve.
 */
export const COMBAT_XP_CURVE_VERSION_V2='combat-xp-v2-anchor-40-to-30-launch60' as const;
/** Launch cap, not the historical cap or a change to the overall/profession curves. */
export const COMBAT_LEVEL_CAP_V2=60;
const LEGACY_COMBAT_LEVEL_CAP=100;
const validLevel=(level:number)=>Number.isSafeInteger(level)&&level>=1&&level<=COMBAT_LEVEL_CAP_V2;
const validLegacyLevel=(level:number)=>Number.isSafeInteger(level)&&level>=1&&level<=LEGACY_COMBAT_LEVEL_CAP;
const validXp=(xp:number)=>Number.isSafeInteger(xp)&&xp>=0;
const legacyNeed=(level:number)=>Math.floor(90*Math.pow(level,1.65)+level*35)*8;
const legacyFloors:number[]=[0,0], weightedFloors:bigint[]=[0n,0n];
for(let level=1;level<LEGACY_COMBAT_LEVEL_CAP;level++){
 const need=legacyNeed(level);
 legacyFloors[level+1]=legacyFloors[level]+need;
 weightedFloors[level+1]=weightedFloors[level]+BigInt(need)*BigInt(Math.max(0,level-10));
}
const anchorDelta=BigInt(legacyFloors[40]-legacyFloors[30]);
const anchorWeight=weightedFloors[30];
// Floor cumulative added XP rather than each increment, avoiding anchor drift.
const floors=Object.freeze(legacyFloors.map((xp,level)=>xp+Number(weightedFloors[level]*anchorDelta/anchorWeight)));
export function combatTotalXpForLevelV2(level:number):number{
 if(!validLevel(level))throw Error('combat_xp_v2_invalid_level');
 return floors[level];
}
export function combatXpForNextLevelV2(level:number):number{
 if(!validLevel(level))throw Error('combat_xp_v2_invalid_level');
 return level===COMBAT_LEVEL_CAP_V2?0:floors[level+1]-floors[level];
}
export function combatLevelFromXpV2(xp:number):number{
 if(!validXp(xp))throw Error('combat_xp_v2_invalid_xp');
 let level=1;
 while(level<COMBAT_LEVEL_CAP_V2&&floors[level+1]<=xp)level++;
 return level;
}
export function combatXpProgressV2(xp:number){
 const level=combatLevelFromXpV2(xp),maxed=level===COMBAT_LEVEL_CAP_V2;
 const current=maxed?0:xp-floors[level],need=combatXpForNextLevelV2(level);
 return {version:COMBAT_XP_CURVE_VERSION_V2,xp,level,current,need,maxed};
}
export function previewCombatXpMigrationV2(savedLevel:number,lifetimeXp:number){
 if(!validLegacyLevel(savedLevel))throw Error('combat_xp_v2_invalid_level');
 const progress=combatXpProgressV2(lifetimeXp);
 let legacyXpLevel=1;
 while(legacyXpLevel<LEGACY_COMBAT_LEVEL_CAP&&legacyFloors[legacyXpLevel+1]<=lifetimeXp)legacyXpLevel++;
 return {savedLevel,legacyXpLevel,requiresSavedLevelReconciliation:savedLevel!==legacyXpLevel,
  requiresAccessReview:progress.level<Math.max(savedLevel,legacyXpLevel),...progress};
}
