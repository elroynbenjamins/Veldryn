import type {CombatCandyWindow} from './combat-timing';
import {winterHearthBonusesAt,frostfallRedeemFactor} from './winter-hearth-bonus-windows';
import type {GameState} from './types';
import {WINTER_HEARTH_GUILD_RELEASED} from './release-flags';
import {eventCandyUtilityMultiplier} from './live-events';
import {dailySupplyCurrentBonus} from './daily-supplies';

/** A completed action at a timer's ending boundary earned its final boosted work.
 * At activation time itself, already completed work cannot earn the new buff. */
export function candyXpAtCompletion(window:CombatCandyWindow|undefined,atMs:number){
 return !!window&&atMs>window.startsAtMs&&atMs<=window.endsAtMs?1.1:1;
}
export function seasonalActionXpFactor(state:Pick<GameState,'winterHearthBonusWindows'|'frostfallRedeemWindow'>,atMs:number,kind:'skill'|'combat',candyFactor=1){
 const bonus=WINTER_HEARTH_GUILD_RELEASED?winterHearthBonusesAt(state.winterHearthBonusWindows??[],atMs):undefined;
 return candyFactor*(1+(kind==='skill'?bonus?.skillXpBps??0:bonus?.combatXpBps??0)/10000)*(kind==='skill'?frostfallRedeemFactor(state.frostfallRedeemWindow,atMs):1);
}
/** Average the product per completed action, never multiply two independent
 * averages (which would incorrectly reward non-overlapping bonus windows). */
export function seasonalActionXpAverage(state:Pick<GameState,'winterHearthBonusWindows'|'frostfallRedeemWindow'>,actions:readonly {atMs:number;candy:boolean}[],kind:'skill'|'combat'){
 return actions.length?actions.reduce((sum,row)=>sum+seasonalActionXpFactor(state,row.atMs,kind,row.candy?1.1:1),0)/actions.length:1;
}

/** Instantaneous rate forecast, not an offline reward or a promise that a timed boost lasts an hour. Daily supplies add to the non-candy XP base, exactly as settlement does. */
export function currentActionXpFactor(state:GameState,atMs:number,kind:'skill'|'combat',includeSupply=true){
 const candy=eventCandyUtilityMultiplier(state,atMs,kind);
 const seasonal=seasonalActionXpFactor(state,atMs,kind,1);
 return seasonal*(candy+(includeSupply?dailySupplyCurrentBonus(state,kind==='combat'?'combat_xp':'skill_xp'):0));
}
