import {NEXT_PREMIUM_SETS} from '../core/next-premium-set-review';
import {getNextPremiumReviewFrame} from './next-premium-frame-review-assets';
import {getNextPremiumReviewBackground} from './next-premium-background-review-assets';
/** Call only after the candidate appearance has passed the owning/public gate. */
export function newLuxeBackground(id?:string|null){
 const set=NEXT_PREMIUM_SETS.find(c=>c.background===id);
 if(set){const wide=getNextPremiumReviewBackground(set.background,'wide'),square=getNextPremiumReviewBackground(set.background,'square');if(wide&&square)return {name:set.backgroundName,source:wide,variants:{wide,square}};}
 return undefined;
}
export function newLuxeBorder(id?:string|null){
 return getNextPremiumReviewFrame(id??undefined,'standard');
}
