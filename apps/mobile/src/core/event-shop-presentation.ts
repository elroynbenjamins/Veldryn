import {eventCandies,type EventReward,type EventShopOffer,type LiveEventDef} from '../content/live-events';
import {consumableDurationLabel} from './timed-consumable-presentation';

/** Bond candy is an instant XP grant, not a one-second timed effect. */
export function eventRewardDurationLabel(reward:Pick<EventReward,'kind'|'id'>,definition:Pick<LiveEventDef,'id'|'name'|'visualKey'>,language='en'):string{
 if(reward.kind!=='candy')return '';
 const candy=eventCandies(definition).find(row=>row.id===reward.id);
 return candy&&candy.kind!=='companion'?consumableDurationLabel(candy.secondsPerUse,language):'';
}

/** A purchase-limit marker is not the same as global stock: each account has its own allowance. */
export function eventShopPurchaseStatus(offer:Pick<EventShopOffer,'limit'|'reward'|'perUtcWeek'>,recordedCount:number){
 const limit=Math.max(0,Math.floor(offer.perUtcWeek??offer.limit));
 const bought=Math.max(0,Math.min(limit,Number.isFinite(recordedCount)?Math.floor(recordedCount):0));
 const remaining=Math.max(0,limit-bought);
 const complete=remaining===0;
 const permanent=!['candy','gold','companion_essence','bondstones','crafting_material'].includes(offer.reward.kind)&&limit===1;
 return {
  bought,remaining,complete,
  label:complete?(permanent?'✓ OWNED':'✓ LIMIT REACHED'):bought>0?`${bought} / ${limit} BOUGHT`:`${limit} AVAILABLE`,
  detail:complete?(permanent?'Permanently unlocked on your account.':`You have purchased all ${limit} allowed ${offer.perUtcWeek?'this UTC week':'for this event'}.`):bought>0?`${bought} purchased · ${remaining} remaining`:`${remaining} purchases available`,
 };
}

export const EVENT_SHOP_SECTIONS=['Emotes','Titles','Pets & Companions','Cosmetics','Resources & Materials','Consumables'] as const;
export type EventShopSection=typeof EVENT_SHOP_SECTIONS[number];
export function eventShopSection(reward:Pick<EventReward,'kind'>):EventShopSection{
 switch(reward.kind){
  case 'emote':return 'Emotes';
  case 'title':return 'Titles';
  case 'pet':case 'companion':return 'Pets & Companions';
  case 'candy':return 'Consumables';
  case 'gold':case 'companion_essence':case 'bondstones':case 'crafting_material':return 'Resources & Materials';
  default:return 'Cosmetics';
 }
}
