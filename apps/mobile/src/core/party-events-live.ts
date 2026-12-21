/**
 * Party Events: the shapes the co-op server returns and the small rules the screen needs.
 * Pure: no React, no network. The server is the authority; nothing here grants anything.
 */
export type PartyEventFamily='broken_caravan'|'nightfall_hunt'|'broken_wards'|'lost_reliquary';
export type PartyEventDifficulty='standard'|'veteran'|'heroic';
export type PartyEventRewardChoice='warrior'|'artisan'|'companion';
export const PARTY_EVENT_DIFFICULTIES:readonly PartyEventDifficulty[]=['standard','veteran','heroic'];
export const PARTY_EVENT_RANKING_METRICS=['depth','damage','support','shielding','mechanics'] as const;
export type PartyEventRankingMetric=typeof PARTY_EVENT_RANKING_METRICS[number];
/** Event Points a member needs for the full reward; below it they get the participation reward. */
export const PARTY_EVENT_FULL_REWARD_POINTS=15;
export const PARTY_EVENT_PARTICIPATION_POINTS=5;
export const PARTY_EVENT_FINALE_TIERS=12;

export interface PartyEventMember{accountId:string;name:string;activityPoints:number;specialPoints:number;loadoutSaved:boolean}
export interface PartyEventSupplyOrder{orderId:string;stage:1|2|3;kind:'required'|'optional';preparation:string|null;itemId:string;
 category:string;tier:string;targetQuantity:number;donatedQuantity:number}
export interface PartyEventVote{voteId:string;stage:2|3;options:string[];defaultChoice:string;resolvedChoice:string|null;closesAt:string;
 status:'open'|'resolved';ownChoice:string|null;ballots:number}
export interface PartyEventContribution{accountId:string;role:'tank'|'damage'|'support';damage:number;healing:number;shielding:number;
 absorbedDamage:number;interrupts:number}
export interface PartyEventRewardBundleView{kind:PartyEventRewardChoice|'participation';gold:number;combatXp:number;skillXp:number;
 companionEssence:number;bondstones:number;partyRenown:number;materials:Record<string,number>}
export interface PartyEventReward{status:string;participationOnly:boolean;choice:PartyEventRewardChoice|null;bundle:PartyEventRewardBundleView|null;
 rewardBand:number;personalPoints:number;sigilsGranted:number;sigils:number}
export interface PartyEventInstance{
 eventId:string;partyId:string;startsAt:string;endsAt:string;family:PartyEventFamily;variation:string;difficulty:PartyEventDifficulty;
 memberCount:number;stage:1|2|3;eventPoints:number;targetPoints:number;status:'active'|'completed'|'expired';enrolled:boolean;
 members:PartyEventMember[];supplyOrders:PartyEventSupplyOrder[];votes:PartyEventVote[];
 finale:{resolvedAt:string;tiersCleared:number;highestTier:number;rewardBand:number;bossDamage:number;contributions:PartyEventContribution[]|null}|null;
 finaleDue:boolean;reward:PartyEventReward|null;
}
export interface PartyEventStatus{
 released:boolean;rankingsReleased:boolean;serverNow:string;sigils:number;
 cadence:{active:boolean;eventStart:string|null;eventEnd:string|null;nextEventStart:string|null;family:PartyEventFamily|null};
 party:{partyId:string;isLeader:boolean;memberCount:number}|null;
 event:PartyEventInstance|null;
 loadoutSaved?:boolean;loadoutError?:string;finaleResolved?:boolean;finaleError?:string;
}
export interface PartyEventRankingRow{rank:number;partyId:string;partyName:string;family:PartyEventFamily;partySize:number;tiersCleared:number;
 bossDamage:number;teamSupport:number;teamAbsorbed:number;teamInterrupts:number;score:number}
export interface PartyEventRankings{eventStartsAt:string|null;ownPartyId:string|null;weeks:string[];rows:PartyEventRankingRow[]}
export interface PartySigilShopSnapshot{sigils:number;lifetimeSigils:number;shopEnabled:boolean;ownedOfferIds:string[];ownedNameStyleIds:string[];
 offers:{offerId:string;price:number;available:boolean}[]}

/** Event Points the party needs to finish each stage: 25%, then 75%, then all of the target.
 * Mirrors private.party_weekly_event_maybe_advance_v2. */
export function partyEventStageGoal(targetPoints:number,stage:1|2|3):number{
 const first=Math.round(targetPoints*0.25);
 return stage===1?first:stage===2?first+Math.round(targetPoints*0.5):targetPoints;
}
export type PartyEventPhase='none'|'resting'|'joinable'|'startable'|'needs_party'|'waiting_for_leader'|'running'|'finale_pending'|'reward_ready'|'finished';
/** The single thing the screen should lead with. */
export function partyEventPhase(status:PartyEventStatus):PartyEventPhase{
 const event=status.event,nowMs=Date.parse(status.serverNow);
 if(event){
  if(!event.enrolled)return event.status==='active'&&nowMs<Date.parse(event.endsAt)?'joinable':'none';
  if(event.reward&&event.reward.status!=='granted')return 'reward_ready';
  if(event.status==='active')return nowMs<Date.parse(event.endsAt)?'running':'finale_pending';
  // A finished event stays on screen until the next one can be started.
  if(!status.cadence.active)return 'finished';
 }
 if(!status.cadence.active)return 'resting';
 if(!status.party)return 'needs_party';
 if(status.party.memberCount<2)return 'needs_party';
 return status.party.isLeader?'startable':'waiting_for_leader';
}
export interface PartyEventStageView{stage:1|2|3;goal:number;points:number;pointsMet:boolean;requiredOpen:number;vote:PartyEventVote|null;
 blocker:'points'|'supplies'|'vote'|'finale'}
/** What still stands between the party and the next stage. */
export function partyEventStageView(event:PartyEventInstance):PartyEventStageView{
 const goal=partyEventStageGoal(event.targetPoints,event.stage),pointsMet=event.eventPoints>=goal;
 const requiredOpen=event.supplyOrders.filter(order=>order.stage===event.stage&&order.kind==='required'&&order.donatedQuantity<order.targetQuantity).length;
 const vote=event.votes.find(row=>row.stage===event.stage)??null;
 const blocker=!pointsMet?'points':requiredOpen>0?'supplies':event.stage===2&&vote?.status!=='resolved'?'vote':event.stage===3?'finale':'points';
 return {stage:event.stage,goal,points:event.eventPoints,pointsMet,requiredOpen,vote,blocker};
}
export function partyEventMemberPoints(member:PartyEventMember):number{return member.activityPoints+member.specialPoints;}
export function partyEventRewardTier(points:number):'full'|'participation'|'none'{
 return points>=PARTY_EVENT_FULL_REWARD_POINTS?'full':points>=PARTY_EVENT_PARTICIPATION_POINTS?'participation':'none';
}
/** Whole days and hours until a moment, never negative. */
export function partyEventCountdown(untilIso:string|null,nowIso:string):{days:number;hours:number;minutes:number}|null{
 if(!untilIso)return null;
 const ms=Math.max(0,Date.parse(untilIso)-Date.parse(nowIso));
 if(!Number.isFinite(ms))return null;
 return {days:Math.floor(ms/86400000),hours:Math.floor(ms%86400000/3600000),minutes:Math.floor(ms%3600000/60000)};
}
/** Server error codes the player can act on, in plain words. Unknown codes pass through. */
export function partyEventErrorText(code:string):string{
 const known:Record<string,string>={
  party_weekly_events_disabled:'Party Events are not open yet.',
  party_event_leaderboards_disabled:'Rankings are not open yet.',
  party_sigil_shop_unreleased:'The Sigil shop is not open yet.',
  party_event_leader_required:'Only the party leader can start the event.',
  party_event_already_started:'Your party already started this event.',
  party_event_member_not_enrolled:'Join the event first.',
  insufficient_party_sigils:'Not enough Party Sigils.',
  party_sigil_storage_full:'Your bag and Bank are full. Free a slot first.',
  party_sigil_reward_already_owned:'You already own this.',
  party_sigil_offer_unavailable:'This offer is not available right now.',
  inventory_full_for_party_reward:'Your bag and Bank are full. Free a slot, then collect again.',
  profession_target_required:'Choose which profession gets the XP.',
  stale_state:'Your game changed while collecting. Try again.',
  name_style_not_owned:'You do not own that name colour.',
  party_event_insufficient_items:'You do not have enough of that material in your bag.',
  party_event_supply_target_exceeded:'That order needs less than that. Refresh and try again.',
  party_event_supply_closed:'That supply order is closed.',
 };
 return known[code.toLowerCase()]??code;
}
