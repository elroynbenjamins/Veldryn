import {craftedGearRarityOutcomes,craftedRarityStatMultiplier} from './crafted-gear-rarity';
import {craftedGearQualityMultiplier} from './crafted-gear-instances';
import {rarityMeta,type ItemRarity} from './item-rarity';

/** Where one crafted copy landed among every roll the same recipe can produce.
 *
 * A forged copy's stats are its base stats at its upgrade rank times exactly two
 * numbers, and nothing else: see craftedGearInstances (statMultiplier) and
 * enhancedGearStatsAtRank, which both compute
 *   craftedRarityStatMultiplier(itemId,rarity) * craftedGearQualityMultiplier(quality).
 * This module is the one place that reads those two as a single outcome, so the
 * Workshop's pre-craft breakdown and the inspect ribbon cannot drift apart or
 * drift away from what the Forge actually mints.
 *
 * Nothing here rolls, persists or scales a stat. It describes a roll that already
 * happened, or one that could.
 */

/** Quality is an integer 0-100; anything else is not a quality this game mints. */
export const isRollQuality=(quality:unknown):quality is number=>
  typeof quality==='number'&&Number.isInteger(quality)&&quality>=0&&quality<=100;

export const ROLL_QUALITY_FLOOR=0,ROLL_QUALITY_CEILING=100;

export interface RollOutcomeLane{
  rarity:ItemRarity;
  label:string;
  color:string;
  /** Chance this recipe rolls this rarity. */
  chance:number;
  statMultiplier:number;
  /** This rarity's reachable window, as a 0-1 position on the shared scale. */
  start:number;
  end:number;
}
export interface RollOutcomeRibbon{
  lanes:RollOutcomeLane[];
  /** The worst and best total multiplier this recipe can mint. */
  floor:number;
  ceiling:number;
  /** A total multiplier's 0-1 position on the shared scale. */
  position(total:number):number;
}

const qualityMultiplier=(quality:number)=>craftedGearQualityMultiplier(quality);

/** P(a fresh roll's quality is at most q). Q = floor(u^1.25 x 101) capped at 100,
 * so P(Q >= q) = 1 - (q/101)^0.8 and this is its complement at q+1. */
export function rollQualityAtMost(quality:number){
  if(quality<ROLL_QUALITY_FLOOR)return 0;
  if(quality>=ROLL_QUALITY_CEILING)return 1;
  return Math.pow((Math.floor(quality)+1)/101,.8);
}

/** The total stat multiplier a copy of this rarity and quality carries. */
export function rollOutcomeMultiplier(itemId:string,rarity:ItemRarity,quality:number){
  if(!isRollQuality(quality))throw new Error('Invalid roll quality');
  return craftedRarityStatMultiplier(itemId,rarity)*qualityMultiplier(quality);
}

/** Every rarity this recipe can roll, as windows on one shared scale. */
export function rollOutcomeRibbon(itemId:string):RollOutcomeRibbon{
  const outcomes=craftedGearRarityOutcomes(itemId);
  const lo=qualityMultiplier(ROLL_QUALITY_FLOOR),hi=qualityMultiplier(ROLL_QUALITY_CEILING);
  const floor=Math.min(...outcomes.map(row=>row.statMultiplier*lo));
  const ceiling=Math.max(...outcomes.map(row=>row.statMultiplier*hi));
  // A recipe with a single rarity outcome would otherwise divide by zero.
  const span=ceiling-floor||1;
  const position=(total:number)=>Math.max(0,Math.min(1,(total-floor)/span));
  return {
    floor,ceiling,position,
    lanes:outcomes.map(row=>{
      const meta=rarityMeta(row.rarity);
      return {
        rarity:row.rarity,label:meta.label,color:meta.color,
        chance:row.chance,statMultiplier:row.statMultiplier,
        start:position(row.statMultiplier*lo),end:position(row.statMultiplier*hi),
      };
    }),
  };
}

/** The share of copies of the SAME rarity that come out STRICTLY worse than this one.
 *
 * Within one rarity the total multiplier rises with quality and nothing else, so this
 * is purely the quality distribution - the rarity is what the number is *about*, not
 * an input to it. Read it as "this is a good Epic", not "this is a good craft".
 *
 * Against the whole table instead, the number saturates and stops saying anything:
 * Common alone is 80% of EQ2_RARITY_ROLLS, so every Epic, Legendary and Mythic reads
 * 99%+ no matter how its quality rolled - which is exactly the end of the range a
 * player cares about. How rare the rarity itself is already reads off the odds.
 *
 * Strictly worse, so "better than N%" is literally true: a copy is not better than the
 * copies it ties with. Quality is a discrete 0-100 roll, so ties are chunky. The floor
 * reads 0% and the ceiling just under 100%. */
export function rollQualityLuck(quality:number){
  if(!isRollQuality(quality))throw new Error('Not a rolled quality: '+quality);
  return quality<=ROLL_QUALITY_FLOOR?0:rollQualityAtMost(quality-1);
}

export interface RollMultiplierStack{
  /** Base, before either roll. The value a Q50 Common copy carries. */
  base:number;
  qualityMultiplier:number;
  rarityMultiplier:number;
  total:number;
  /** base x total. */
  value:number;
}
/** Base times quality times rarity, as four readable numbers. */
export function rollMultiplierStack(itemId:string,base:number,rarity:ItemRarity,quality:number):RollMultiplierStack{
  if(!Number.isFinite(base))throw new Error('Invalid base stat budget');
  const q=qualityMultiplier(quality),r=craftedRarityStatMultiplier(itemId,rarity);
  return {base,qualityMultiplier:q,rarityMultiplier:r,total:q*r,value:base*q*r};
}
