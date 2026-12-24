import type {GameState} from './types';

/** Server-issued, time-limited change to one character's displayed Combat Power.
 * It moves the rating (and every gate or bracket that reads it) and nothing
 * else: effectiveStats and combat resolution never read this value. */
export interface CombatPowerAdjustment {characterId:string;reduction:number;startsAtMs:number;endsAtMs:number;}

/** A malformed projection means no adjustment; it must never block a player's save from loading. */
export function parseCombatPowerAdjustment(value:unknown):CombatPowerAdjustment|undefined{
 if(!value||typeof value!=='object'||Array.isArray(value))return undefined;
 const {characterId,reduction,startsAtMs,endsAtMs}=value as Record<string,unknown>;
 if(typeof characterId!=='string'||!characterId||!Number.isSafeInteger(reduction)||(reduction as number)<=0||
  !Number.isFinite(startsAtMs)||!Number.isFinite(endsAtMs)||(endsAtMs as number)<=(startsAtMs as number))return undefined;
 return {characterId,reduction:reduction as number,startsAtMs:startsAtMs as number,endsAtMs:endsAtMs as number};
}

/** Points currently removed from the active character's rating. Ends by itself at endsAtMs. */
export function activeCombatPowerReduction(state:Pick<GameState,'character'|'combatPowerAdjustment'>,nowMs=Date.now()):number{
 const adjustment=parseCombatPowerAdjustment(state.combatPowerAdjustment);
 return adjustment&&adjustment.characterId===state.character?.id&&nowMs>=adjustment.startsAtMs&&nowMs<adjustment.endsAtMs?adjustment.reduction:0;
}
