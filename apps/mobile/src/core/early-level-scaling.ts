/** New characters start below their class baseline and grow into it by levelling.
 * Only the class base stats are scaled; gear, sets, gems and skills are never reduced,
 * and characters at or above the full-strength level are unchanged. */
export const EARLY_LEVEL_FULL_STRENGTH_LEVEL=12;
export const EARLY_LEVEL_MIN_SCALE=.4;
export function earlyLevelBaseStatScale(level:number):number{
 const safe=Number.isFinite(level)?Math.max(1,level):1;
 if(safe>=EARLY_LEVEL_FULL_STRENGTH_LEVEL)return 1;
 return EARLY_LEVEL_MIN_SCALE+(1-EARLY_LEVEL_MIN_SCALE)*(safe-1)/(EARLY_LEVEL_FULL_STRENGTH_LEVEL-1);
}
