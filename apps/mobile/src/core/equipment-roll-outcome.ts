import {craftedGearRarityOutcomes,craftedRarityStatMultiplier} from './crafted-gear-rarity';
import {craftedGearQualityChanceAtLeast,craftedGearQualityMultiplier} from './crafted-gear-instances';
import {rarityMeta,type ItemRarity} from './item-rarity';
import {isWorldBossGatheringItemId} from './world-boss-gathering-gear';
import type {CraftedGearInstance} from './types';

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

/** P(a fresh roll's quality is at most q): the complement, at q+1, of the chance the
 * minting code publishes, so this cannot drift from what the Forge rolls. */
export function rollQualityAtMost(quality:number){
  if(quality<ROLL_QUALITY_FLOOR)return 0;
  if(quality>=ROLL_QUALITY_CEILING)return 1;
  return 1-craftedGearQualityChanceAtLeast(Math.floor(quality)+1);
}

/** The total stat multiplier a copy of this rarity and quality carries. */
export function rollOutcomeMultiplier(itemId:string,rarity:ItemRarity,quality:number){
  if(!isRollQuality(quality))throw new Error('Invalid roll quality');
  return craftedRarityStatMultiplier(itemId,rarity)*qualityMultiplier(quality);
}

/** Every rarity this recipe can roll, as windows on one shared scale. Pass the crafter's Forge
 * rarity bonus wherever the chances are shown: the Forge stores it on the job and mints with it. */
export function rollOutcomeRibbon(itemId:string,forgeRarityBonusPercent=0):RollOutcomeRibbon{
  const outcomes=craftedGearRarityOutcomes(itemId,forgeRarityBonusPercent);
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

/** What one owned copy rolled, for the inspect sheet and the equip preview. */
export interface CraftedCopyRoll{
  rarity:ItemRarity;
  /** What the copy's base stats are multiplied by. */
  multiplier:number;
  /** Missing on a copy forged before quality existed: it has a rarity, but no quality roll to rank. */
  quality?:number;
  /** Share of crafts of the same rarity that come out strictly worse. */
  luck?:number;
}
/** Undefined for gear without a Forge or versioned Party chest mint: a plain stack, starter or dungeon gear without a
 * copy record, World Boss gathering gear (its rolls scale gathering speed by another table, never
 * these stats) and a retired item id. */
export function craftedCopyRoll(copy:Pick<CraftedGearInstance,'itemId'|'rarity'|'quality'|'acquireSource'>|undefined):CraftedCopyRoll|undefined{
  if(!copy||!['craft','party_event_chest'].includes(copy.acquireSource)||isWorldBossGatheringItemId(copy.itemId))return undefined;
  try{
    if(!isRollQuality(copy.quality))return {rarity:copy.rarity,multiplier:craftedRarityStatMultiplier(copy.itemId,copy.rarity)};
    return {rarity:copy.rarity,multiplier:rollOutcomeMultiplier(copy.itemId,copy.rarity,copy.quality),
      quality:copy.quality,luck:rollQualityLuck(copy.quality)};
  }catch{return undefined} // A retired id must never break a sheet.
}
export const rollMultiplierLabel=(multiplier:number)=>'×'+multiplier.toFixed(2);
export const rollLuckLabel=(luck:number)=>Math.round(luck*100)+'%';
