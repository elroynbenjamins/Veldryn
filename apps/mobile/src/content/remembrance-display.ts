import {remembranceCatalog} from './remembrance-catalog';
import {VEILBREAK_EVENT} from './veilbreak-event';
import {FROSTFALL_EVENT} from './annual-events-v2';
import type {EventReward,LiveEventDef} from './live-events';
import type {RemembranceKind} from './remembrance-policy';
import type {RemembranceFestivalView} from './remembrance-view';

export interface RemembranceDisplayReward{
 reward:EventReward;definition:LiveEventDef;kind:RemembranceKind;
}
/** Resolve the original collectible presentation, never a second set of reward
 * names or artwork. The fixed allowlist prevents future content leaking in. */
export function remembranceDisplayCatalog(year:number):RemembranceDisplayReward[]{
 return remembranceCatalog(year).flatMap(offer=>{
  const definition=offer.sourceEventId===VEILBREAK_EVENT.id?VEILBREAK_EVENT:
   offer.sourceEventId===FROSTFALL_EVENT.id?FROSTFALL_EVENT:undefined;
  if(!definition)return [];
  const rewards=[...definition.milestones('IRONWARDEN').map(row=>row.reward),
   ...definition.shop.map(row=>row.reward),...definition.discoveries.map(row=>row.reward)];
  const reward=rewards.find(row=>row.id===offer.rewardId&&row.kind===offer.kind);
  return reward?[{reward,definition,kind:offer.kind}]:[];
 });
}
export function remembranceDisplayRows(view:RemembranceFestivalView){
 const catalog=remembranceDisplayCatalog(view.year);
 return catalog.flatMap(entry=>{
  const status=view.offers.find(row=>row.rewardId===entry.reward.id)?.status;
  // Missing server offer is never rendered as an eligible collectible.
  return status?[{...entry,status}]:[];
 });
}
