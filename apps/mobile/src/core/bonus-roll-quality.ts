import type {ItemRarity} from './item-rarity';

/** Presentation only: an affix's position in its own mint-time range, not item rarity or drop odds.
 * Use integer basis points and reserve Mythic for the actual maximum; never round up to perfect.
 * Unknown or inconsistent historical ranges are ungraded rather than misleadingly colored.
 */
export function bonusRollQualityRarity(basisPoints:number,range:readonly [number,number]|undefined):ItemRarity|undefined{
  if(!range)return undefined;
  const [min,max]=range;
  if(![basisPoints,min,max].every(Number.isSafeInteger)||min>max||basisPoints<min||basisPoints>max)return undefined;
  if(basisPoints===max)return 'mythic';
  const position=(basisPoints-min)*5;
  const span=max-min;
  return position>=span*4?'legendary':position>=span*3?'epic':position>=span*2?'rare':position>=span?'uncommon':'common';
}
