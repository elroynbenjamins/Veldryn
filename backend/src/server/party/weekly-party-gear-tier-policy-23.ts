/** Shared pure 2.3 policy; mobile Metro and backend consume the same
 * family table. Each family has a starter pool and two higher milestones.
 * Never grant gear above a character's frozen enrollment level. Skipped
 * tiers do not exist in the 2.3 release candidate. No T6+ policy yet. */
import type {WeeklyPartyFamily} from './weekly-party-events-v2';
import {partyEventGearPieceV51} from './weekly-party-event-gear-v51';
export const PARTY_GEAR_TIER_POLICY_23='party-gear-staggered-families-23-review' as const;
export type PartyGearTier23=1|2|3|4|5;
export const PARTY_GEAR_TIER_FLOORS_23=[1,10,25,35,45] as const;
export const PARTY_GEAR_FAMILY_TIERS_23={
 broken_caravan:[1,3,5],
 nightfall_hunt:[1,2,4],
 broken_wards:[1,2,5],
 lost_reliquary:[1,3,4],
} as const satisfies Readonly<Record<WeeklyPartyFamily,readonly PartyGearTier23[]>>;
export function partyGearFamilyTiers23(family:WeeklyPartyFamily):readonly PartyGearTier23[]{
 if(!Object.prototype.hasOwnProperty.call(PARTY_GEAR_FAMILY_TIERS_23,family))
  throw Error('party_gear_23_invalid_family');
 return PARTY_GEAR_FAMILY_TIERS_23[family];
}
export function isPartyGearTierOffered23(family:WeeklyPartyFamily,tier:number):tier is PartyGearTier23{
 return partyGearFamilyTiers23(family).some(t=>t===tier);
}
export function isPartyGearPieceTierOffered23(pieceId:string,tier:number):boolean{
 const piece=partyEventGearPieceV51(pieceId);
 return !!piece&&isPartyGearTierOffered23(piece.family,tier);
}
export function partyGearTierAtLevel23(family:WeeklyPartyFamily,level:number):PartyGearTier23{
 if(!Number.isSafeInteger(level)||level<1||level>100)throw Error('party_gear_23_invalid_level');
 let selected:PartyGearTier23=1;
 for(const tier of partyGearFamilyTiers23(family))
  if(level>=PARTY_GEAR_TIER_FLOORS_23[tier-1])selected=tier;
 return selected;
}
