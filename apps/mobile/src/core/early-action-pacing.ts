/** A skill's first levels run faster than its authored pace and grow into it.
 *
 * New characters, and veterans picking up a profession they never trained, should
 * see an action finish while they are still looking at the screen. Only the
 * duration of one action is shortened: XP per action, yields, inputs, drop
 * chances and every combat multiplier are untouched, and a skill at or above the
 * full-pace level behaves exactly as it did before this curve existed.
 *
 * The curve is deliberately the same shape as `earlyLevelBaseStatScale`, which
 * grows class base stats into their baseline over the same early stretch. */
export const EARLY_ACTION_FULL_PACE_LEVEL=10;
/** An action at skill level 1 takes this fraction of its authored duration. */
export const EARLY_ACTION_MIN_TIME_SCALE=.4;
/** Multiplier applied to an action's authored seconds. Never above 1. */
export function earlyActionTimeScale(level:number):number{
 const safe=Number.isFinite(level)?Math.max(1,Math.floor(level)):1;
 if(safe>=EARLY_ACTION_FULL_PACE_LEVEL)return 1;
 return EARLY_ACTION_MIN_TIME_SCALE+(1-EARLY_ACTION_MIN_TIME_SCALE)*(safe-1)/(EARLY_ACTION_FULL_PACE_LEVEL-1);
}
/** Display helper: how much faster this skill's actions currently are, in whole
 * percent, or 0 once the skill has grown into its authored pace. */
export function earlyActionSpeedPercent(level:number):number{
 return Math.round((1/earlyActionTimeScale(level)-1)*100);
}
/** Convenience for callers holding a skill list: the time scale for one skill. */
export function earlyActionTimeScaleForSkill(skills:readonly {skillId:string;level:number}[]|undefined,skillId:string):number{
 return earlyActionTimeScale(skills?.find(row=>row.skillId===skillId)?.level??1);
}
/** The scale an in-flight activity settles on: the value frozen when it started,
 * falling back to the skill's current level for activities saved before the
 * reservation existed. A stored value outside (0,1] is not trusted. */
export function activeEarlyActionTimeScale(stored:number|undefined,skills:readonly {skillId:string;level:number}[]|undefined,skillId:string):number{
 return typeof stored==='number'&&Number.isFinite(stored)&&stored>0&&stored<=1
  ?stored:earlyActionTimeScaleForSkill(skills,skillId);
}
