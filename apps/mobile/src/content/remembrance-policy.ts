/** Remembrance festival policy. All timestamps are UTC; server time is authoritative.
 * This module describes eligibility only. It must not grant rewards on the client.
 */
export const REMEMBRANCE_VOUCHERS = {pet:1,companion:1,emote:2} as const;
export type RemembranceKind=keyof typeof REMEMBRANCE_VOUCHERS;
export type RemembrancePhase='closed'|'festival'|'claiming'|'archived';
export interface RemembranceSeason{
  year:number;startsAtMs:number;revealAtMs:number;endsAtMs:number;claimsEndAtMs:number;
  sourceEventIds:readonly string[];includeActiveDays:boolean;
}
export const REMEMBRANCE_2026:RemembranceSeason={
  year:2026,
  startsAtMs:Date.UTC(2026,11,29),
  revealAtMs:Date.UTC(2026,11,31),
  endsAtMs:Date.UTC(2027,0,5),
  claimsEndAtMs:Date.UTC(2027,0,12),
  sourceEventIds:['EVT_ANNUAL_010_2026','EVT_ANNUAL_012_2026'],
  includeActiveDays:false,
};
export function remembrancePhase(season:RemembranceSeason,serverNowMs:number):RemembrancePhase{
  if(!Number.isFinite(serverNowMs)||serverNowMs<season.startsAtMs)return 'closed';
  if(serverNowMs<season.endsAtMs)return 'festival';
  if(serverNowMs<season.claimsEndAtMs)return 'claiming';
  return 'archived';
}
export function chronicleRevealed(season:RemembranceSeason,serverNowMs:number):boolean{
  return Number.isFinite(serverNowMs)&&serverNowMs>=season.revealAtMs;
}
export function remembranceAccountEligible(season:RemembranceSeason,createdAtMs:number):boolean{
  return Number.isFinite(createdAtMs)&&createdAtMs<Date.UTC(season.year+1,0,1);
}
export function remembranceVoucherRemaining(kind:RemembranceKind,redeemedCount:number):number{
  if(!Number.isSafeInteger(redeemedCount)||redeemedCount<0)return 0;
  return Math.max(0,REMEMBRANCE_VOUCHERS[kind]-redeemedCount);
}
export interface RemembranceOffer{sourceEventId:string;rewardId:string;kind:RemembranceKind;}
export function remembranceOfferStatus(input:{
  season:RemembranceSeason;serverNowMs:number;enabled:boolean;createdAtMs:number;
  offer:RemembranceOffer;owned:boolean;redeemedCount:number;
}):'available'|'owned'|'ineligible'|'closed'|'spent'{
  const {season,serverNowMs,enabled,createdAtMs,offer,owned,redeemedCount}=input;
  if(owned)return 'owned';
  if(!season.sourceEventIds.includes(offer.sourceEventId)||!Object.prototype.hasOwnProperty.call(REMEMBRANCE_VOUCHERS,offer.kind)||!remembranceAccountEligible(season,createdAtMs))return 'ineligible';
  const phase=remembrancePhase(season,serverNowMs);
  if(!enabled||(phase!=='festival'&&phase!=='claiming'))return 'closed';
  if(!remembranceVoucherRemaining(offer.kind,redeemedCount))return 'spent';
  return 'available';
}
