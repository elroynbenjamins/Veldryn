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

import type {ClassId} from './types';

/** Server engine class IDs are CamelCase; mobile artwork uses canonical uppercase IDs. */
export function partyEventCanonicalClassId(value:string|undefined):ClassId|undefined{
 const key=value?.trim().toUpperCase().replace(/[ -]+/g,'_');
 const id=key==='KNIFEDANCER'?'KNIFE_DANCER':key;
 return id&&['IRONWARDEN','BASTION','DREADGUARD','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER','DAWNKEEPER','STONECALLER'].includes(id)?id as ClassId:undefined;
}
export type PartyEventRole='tank'|'damage'|'support';
export interface PartyEventLoadoutSelection{characterId:string;name:string;classId:string;role:PartyEventRole;level:number;loadoutId:string|null;loadoutName:string|null;companionId:string|null;skillMode?:'legacy'|'selected'|'default';counterSetup?:{skills:readonly {name:string;variantIndex?:number;kinds:readonly string[]}[];companionKinds?:readonly string[]}}
export interface PartyEventLoadoutCharacter{characterId:string;name:string;classId:string;role:PartyEventRole;level:number;loadouts:readonly {id:string;name:string}[]}
export interface PartyEventLoadoutOptions{accountId:string;characters:readonly PartyEventLoadoutCharacter[];companions:readonly {id:string;name?:string}[];locked:boolean;skillMode?:'legacy'|'selected'|'default'}
export interface PartyEventLoadoutRequest{eventId:string;characterId:string;loadoutId:string|null;companionId:string|null}
export interface PartyEventMember{accountId:string;name:string;activityPoints:number;specialPoints:number;loadoutSaved:boolean;selection?:PartyEventLoadoutSelection|null}
export interface PartyEventSupplyOrder{orderId:string;stage:1|2|3;kind:'required'|'optional';preparation:string|null;itemId:string;
 category:string;tier:string;targetQuantity:number;donatedQuantity:number}
export interface PartyEventContribution{accountId:string;characterId?:string;role:'tank'|'damage'|'support';damage:number;healing:number;shielding:number;
 absorbedDamage:number;damageTaken?:number;interrupts:number}
export interface PartyEventRewardBundleView{kind:PartyEventRewardChoice|'participation';gold:number;combatXp:number;skillXp:number;
 companionEssence:number;bondstones:number;partyRenown:number;materials:Record<string,number>}
export interface PartyEventReward{status:string;participationOnly:boolean;choice:PartyEventRewardChoice|null;bundle:PartyEventRewardBundleView|null;
 rewardBand:number;personalPoints:number;sigilsGranted:number|null;sigils:number;
 /** False only for a test run beyond the week's paid ones: collecting it pays nothing. */pays?:boolean}
export interface PartyEventFinaleTier{tier:number;cleared:boolean;bossMaxHp:number;bossRemainingHp:number;partyDamage:number;durationMs:number;reason:'victory'|'wipe'|'timeout';formationMaxHp?:number;formationRemainingHp?:number;formationDamage?:number}
export type PartyFinaleReplayBeatKind='strike'|'boss_cast'|'boss_shield'|'phase'|'interrupt'|'down';
/** One moment of a finale fight. Mirrors weekly-party-finale-replay-v1 on the server. */
export interface PartyFinaleReplayBeat{/** Milliseconds into the tier. */t:number;k:PartyFinaleReplayBeatKind;/** Boss health left, in thousandths. */hp:number;
 /** Ability or phase id. */a?:string;/** Account id of the member involved. */by?:string;/** boss_cast: the member it was aimed at; absent when it hits the whole party. */to?:string;/** Damage of a strike or size of a shield. */n?:number;
 /** strike: the damage each member dealt in it, in the order of the tier's party. */s?:number[];
 /** Each member's health after this beat, in thousandths, in the order of the tier's party. */p?:number[]}
export interface PartyFinaleReplayMember{/** Account id. */by:string;/** Combat class. */c?:string;maxHp:number;companionId?:string|null}
export type PartyEventTargetOrder='healers_first'|'buffers_first'|'damage_first'|'boss_first';
export type PartyEventEnemyRole='boss'|'healer'|'buffer'|'ranger'|'fighter';
export interface PartyEventEnemyAbility{abilityId:string;name:string;kind:'heal'|'shield'|'buff'|'damage'|'debuff';description:string;cooldownMs:number;castTimeMs:number;target:string}
export interface PartyEventIntelEnemy{enemyId:string;name:string;role:PartyEventEnemyRole;position:number;artKey?:string;abilities?:PartyEventEnemyAbility[];clue?:string}
export interface PartyEventStrategy{version:"party-event-formation-v1";targetOrder:PartyEventTargetOrder;revision:number;canEdit:boolean;intel:{version:"party-event-formation-v1";knownEnemies:PartyEventIntelEnemy[];unknownCount:number}}
export interface PartyEventFormationEnemy{enemyId:string;name:string;role:PartyEventEnemyRole;position:0|1|2;maxHp:number;finalHp:number;artKey?:string;clue?:string;abilities?:PartyEventEnemyAbility[]}
export type PartyEventFormationBeatKind='damage'|'dot_tick'|'miss'|'heal'|'hot_tick'|'shield'|'cast_complete'|'phase'|'interrupt'|'death'|'down'|'combat_end';
export interface PartyEventFormationBeat{t:number;k:PartyEventFormationBeatKind;actorId?:string;targetId?:string;abilityId?:string;amount?:number;enemyHp:number[];partyHp:number[]}
export interface PartyEventFormationReplay{version:'party-event-formation-v1';targetOrder:PartyEventTargetOrder;enemies:PartyEventFormationEnemy[];partyActorIds:string[];beats:PartyEventFormationBeat[]}
export interface PartyFinaleReplayTier{tier:number;cleared:boolean;reason:'victory'|'wipe'|'timeout';durationMs:number;clockMs:number;bossMaxHp:number;party?:PartyFinaleReplayMember[];beats:PartyFinaleReplayBeat[];formation?:PartyEventFormationReplay|null}
export interface PartyEventInstance{
 eventId:string;partyId:string;startsAt:string;endsAt:string;family:PartyEventFamily;variation:string;difficulty:PartyEventDifficulty;
 memberCount:number;stage:1|2|3;eventPoints:number;targetPoints:number;status:'active'|'completed'|'expired';enrolled:boolean;
 strategy?:PartyEventStrategy;
 members:PartyEventMember[];supplyOrders:PartyEventSupplyOrder[];
 /** Party contracts of all three stages. Absent on a server that predates them. */contracts?:PartyEventContract[]|null;
 /** The party path. Absent on a server that predates it. */path?:PartyEventPath|null;
 finale:{resolvedAt:string;tiersCleared:number;highestTier:number;rewardBand:number;bossDamage:number;contributions:PartyEventContribution[]|null;
  /** Every tier fought, in order. */tiers?:PartyEventFinaleTier[]|null;/** The fights worth watching, as beats. */replay?:PartyFinaleReplayTier[]|null}|null;
 finaleDue:boolean;reward:PartyEventReward|null;
 /** A testers' event: outside the calendar, with small goals. */isTest?:boolean;/** How often its finale was fought again. */attempt?:number;
}
/** Finale names are taken only from the selected snapshot matching the recorded actor.
 * Path encounters and historical results keep the public party member name. */
export function partyEventReplayDisplayName(event:PartyEventInstance,accountId:string,encounter=false):string|undefined{
 const member=event.members.find(row=>row.accountId===accountId);
 if(!member)return undefined;
 if(encounter||!member.selection?.name)return member.name;
 const recorded=event.finale?.contributions?.find(row=>row.accountId===accountId);
 return recorded?.characterId&&recorded.characterId===member.selection.characterId?member.selection.name:member.name;
}
/** Sent to a listed tester while the owner has testing switched on, and to nobody else. */
export interface PartyEventTesting{until:string;goalSpeed:number;paidRunsPerWeek:number;paidRunsLeft:number;
 /** What the test gives and takes is undone when it ends, and it pays no XP. */refundable?:boolean}
/** What a tester can do to their test event. The server checks every one of them. */
export type PartyEventTestAction='next_day'|'finish_stage'|'to_finale'|'finale_again'|'encounter_again'|'reset';
export interface PartyEventStatus{
 released:boolean;rankingsReleased:boolean;serverNow:string;sigils:number;
 cadence:{active:boolean;eventStart:string|null;eventEnd:string|null;nextEventStart:string|null;family:PartyEventFamily|null};
 party:{partyId:string;isLeader:boolean;/** Members who can take part. */memberCount:number;/** Everyone in the party. More than memberCount only while testing. */partySize?:number}|null;
 test?:PartyEventTesting|null;
 event:PartyEventInstance|null;
 formationAvailable?:boolean;formationTestControlsAvailable?:boolean;loadoutOptions?:PartyEventLoadoutOptions|null;loadoutSaved?:boolean;loadoutError?:string;finaleResolved?:boolean;finaleError?:string;
}
export interface PartyEventRankingRow{rank:number;partyId:string;partyName:string;family:PartyEventFamily;partySize:number;tiersCleared:number;
 bossDamage:number;teamSupport:number;teamAbsorbed:number;teamInterrupts:number;score:number}
export interface PartyEventRankings{/** The testers' own board. */test?:boolean;eventStartsAt:string|null;ownPartyId:string|null;weeks:string[];rows:PartyEventRankingRow[]}
export interface PartySigilShopSnapshot{sigils:number;lifetimeSigils:number;shopEnabled:boolean;
 /** The level of the account's highest character; a gear chest above what it can wear is locked. */
 highestCharacterLevel:number;ownedOfferIds:string[];ownedNameStyleIds:string[];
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
  if(!status.cadence.active||event.isTest)return 'finished';
 }
 // A tester can start an event in any week.
 if(!status.cadence.active&&!status.test)return 'resting';
 if(!status.party)return 'needs_party';
 if(status.party.memberCount<2)return 'needs_party';
 return status.party.isLeader?'startable':'waiting_for_leader';
}
export interface PartyEventStageView{stage:1|2|3;goal:number;points:number;pointsMet:boolean;requiredOpen:number;
 blocker:'points'|'supplies'|'finale'}
/** What still stands between the party and the next stage. */
export function partyEventStageView(event:PartyEventInstance):PartyEventStageView{
 const goal=partyEventStageGoal(event.targetPoints,event.stage),pointsMet=event.eventPoints>=goal;
 const requiredOpen=event.supplyOrders.filter(order=>order.stage===event.stage&&order.kind==='required'&&order.donatedQuantity<order.targetQuantity).length;
 const blocker=!pointsMet?'points':requiredOpen>0?'supplies':event.stage===3?'finale':'points';
 return {stage:event.stage,goal,points:event.eventPoints,pointsMet,requiredOpen,blocker};
}
export function partyEventMemberPoints(member:PartyEventMember):number{return member.activityPoints+member.specialPoints;}

/** A shared goal: time the whole party spends on one kind of activity during a stage. */
export type PartyEventContractKind='combat'|'elite'|'gathering'|'crafting';
export interface PartyEventContract{stage:number;slot:number;kind:PartyEventContractKind;targetSeconds:number;progressSeconds:number;completed:boolean;
 /** What this player has put in, and the Event Points it earned them. */ownSeconds:number;ownPoints:number}
/** Event Points a contract pays each member who did their part, and the most contracts can pay in a week. */
export const PARTY_EVENT_CONTRACT_POINTS=2;
export const PARTY_EVENT_CONTRACT_POINT_CAP=20;
/** Doing your part means at least this share of an equal split of the contract. Percent. */
export const PARTY_EVENT_CONTRACT_MIN_SHARE_PERCENT=25;
const CONTRACT_KINDS:readonly string[]=['combat','elite','gathering','crafting'];
/** The contracts of the stage the event is in, in the order the server lists them. */
export function partyEventStageContracts(event:PartyEventInstance):PartyEventContract[]{
 return (event.contracts??[]).filter(contract=>contract&&(contract.stage===event.stage||contract.slot>PARTY_EVENT_STAGE_CONTRACTS)&&CONTRACT_KINDS.includes(contract.kind)
  &&Number.isFinite(contract.targetSeconds)&&contract.targetSeconds>0).sort((a,b)=>a.slot-b.slot);
}
/** A stage has this many contracts of its own; a higher slot is an extra one from the party path,
 * which the party can fill in any stage. */
export const PARTY_EVENT_STAGE_CONTRACTS=3;

/** The party path: once a day the party votes on one of three hidden ways forward. */
export type PartyEventPathSign='contract'|'cache'|'camp'|'danger'|'unknown';
export type PartyEventPathNode='contract'|'cache'|'toll'|'camp'|'shrine'|'plunder'|'ambush'|'encounter'|'elite';
export interface PartyEventPathOption{slot:number;sign:PartyEventPathSign;votes:number}
export interface PartyEventPathFork{day:number;status:'open'|'resolved';closesAt:string;chosenSlot:number|null;
 /** What the chosen path held. Null until the fork is decided. */node:PartyEventPathNode|null;
 outcome:{kind?:PartyEventContractKind;targetSeconds?:number;itemId?:string;quantity?:number;points?:number;
  /** Encounters: waiting for the fight, then whether it was fought and won, and the fight to watch. */
  pending?:boolean;fought?:boolean;won?:boolean;tier?:number;bossLeft?:number;replay?:unknown}|null;
 ownSlot:number|null;options:PartyEventPathOption[]}
export interface PartyEventPath{day:number;forks:PartyEventPathFork[]}
/** Six forks, one a day; the seventh day of the event is the finale's. */
export const PARTY_EVENT_PATH_DAYS=6;
/** The finale is fought this long after the week ends, so late play still counts. */
export const PARTY_EVENT_FINALE_DELAY_MS=3_600_000;
/** Days an event runs. */
export const PARTY_EVENT_DAYS=7;
const PATH_SIGNS:readonly string[]=['contract','cache','camp','danger','unknown'];
const PATH_NODES:readonly string[]=['contract','cache','toll','camp','shrine','plunder','ambush','encounter','elite'];
export interface PartyEventTrailView{day:number;/** Decided forks, oldest first. */walked:PartyEventPathFork[];/** The fork waiting for votes. */open:PartyEventPathFork|null;
 /** Days after today that have no fork yet. */daysAhead:number;
 /** The last day of the week has no fork: it is the day of the finale. */finaleDay:boolean}
/** The trail as the screen draws it. Null when the server sent no path; a malformed fork is left out. */
export function partyEventTrail(event:PartyEventInstance):PartyEventTrailView|null{
 const path=event.path;
 if(!path||!Array.isArray(path.forks))return null;
 const day=Math.min(PARTY_EVENT_DAYS,Math.max(1,Math.floor(Number(path.day)||1)));
 const forks=path.forks.filter(fork=>fork&&Number.isInteger(fork.day)&&fork.day>=1&&fork.day<=PARTY_EVENT_PATH_DAYS&&Array.isArray(fork.options)
  &&(fork.status==='resolved'
   ?PATH_NODES.includes(String(fork.node))&&[1,2,3].includes(Number(fork.chosenSlot))
   :fork.status==='open'&&fork.options.length===3&&fork.options.every(option=>option&&[1,2,3].includes(option.slot)&&PATH_SIGNS.includes(option.sign))))
  .sort((a,b)=>a.day-b.day);
 const open=forks.find(fork=>fork.status==='open')??null;
 const last=Math.min(PARTY_EVENT_PATH_DAYS,Math.max(day,...forks.map(fork=>fork.day)));
 return {day,walked:forks.filter(fork=>fork.status==='resolved'),open:open?{...open,options:[...open.options].sort((a,b)=>a.slot-b.slot)}:null,
  daysAhead:PARTY_EVENT_PATH_DAYS-last,finaleDay:day>PARTY_EVENT_PATH_DAYS};
}
/** Seconds one member must put in to share in a contract's reward. */
export function partyEventContractFairShareSeconds(contract:PartyEventContract,memberCount:number):number{
 return Math.ceil(contract.targetSeconds*PARTY_EVENT_CONTRACT_MIN_SHARE_PERCENT/100/Math.max(1,memberCount));
}
/** A stretch of play time in words a player reads at a glance: "45m", "3h", "3h 20m". */
export function partyEventPlayTime(seconds:number,say:(text:string)=>string=text=>text):string{
 const minutes=Math.max(0,Math.floor((Number.isFinite(seconds)?seconds:0)/60)),hours=Math.floor(minutes/60),rest=minutes%60;
 return say(hours?(rest?'{h}h {m}m':'{h}h'):'{m}m').replace('{h}',String(hours)).replace('{m}',String(rest));
}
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
const OFFLINE='No answer from the server. Check your connection and try again. Nothing is taken or paid twice.';
/** Server error codes the player can act on, in plain words. Unknown codes pass through. */
export function partyEventErrorText(code:string):string{
 const known:Record<string,string>={
  party_weekly_events_disabled:'Party Events are not open yet.',
  party_event_leaderboards_disabled:'Rankings are not open yet.',
  party_sigil_shop_unreleased:'The Sigil shop is not open yet.',
  party_event_leader_required:'Only the party leader can start the event.',
  party_event_already_started:'Your party already started this event.',
  party_event_member_not_enrolled:'Join the event first.',
  party_event_companion_already_selected:'Another party member already selected that companion. Choose a different one.',
  party_event_invalid_selection:'That character, loadout or companion is unavailable. Refresh and choose again.',
  party_event_formation_unavailable:'This formation is not available in this build.',
  party_event_formation_already_legacy:'This event already started with the original combat format.',
  party_event_formation_invalid_strategy:'Review the attack order and try again.',
  party_event_strategy_locked:'The attack order is locked.',
  party_event_selected_skills_required:'This saved skill build is unavailable. Review your selection.',

  insufficient_party_sigils:'Not enough Party Sigils.',
  party_sigil_storage_full:'Your bag and Bank are full. Free a slot first.',
  party_sigil_reward_already_owned:'You already own this.',
  party_sigil_offer_unavailable:'This offer is not available right now.',
  party_sigil_chest_level_locked:'None of your characters can wear that gear yet.',
  inventory_full_for_party_reward:'Your bag and Bank are full. Free a slot, then collect again.',
  profession_target_required:'Choose which profession gets the XP.',
  stale_state:'Your setup or game changed. Refresh and try again.',
  name_style_not_owned:'You do not own that name colour.',
  party_event_insufficient_items:'You do not have enough of that material in your bag and Bank.',
  party_event_item_locked:'You locked that item. Unlock it to deliver it.',
  party_event_supply_stage_locked:'That order opens in a later stage.',
  party_event_not_active:'This event has already ended.',
  party_event_path_closed:'That vote is already closed.',
  party_event_loadout_frozen:'The finale has already been fought.',
  party_event_loadout_save_closed:'Gear for this finale can no longer be saved.',
  party_event_insufficient_saved_loadouts:'The finale needs all required saved characters.',
  party_event_roster_full:'This event already has four players.',
  party_event_enrollment_closed:'This event can no longer be joined.',
  party_event_member_not_in_party:'You are no longer in this party.',
  party_event_requires_two_to_four:'You need a party of 2 to 4 players.',
  party_event_party_required:'You need a party of 2 to 4 players.',
  party_event_not_scheduled:'No event runs this week.',
  party_event_reward_not_eligible:'There is no reward for you in this event.',
  party_event_reward_choice_locked:'You already chose your reward.',
  party_event_test_closed:'Testing is not open for you right now.',
  live_mode_test_closed:'Testing is not open for you right now.',
  party_event_test_last_day:'It is already the last day. Fight the finale next.',
  party_event_test_no_finale:'Fight the finale first.',
  party_event_test_run_unpaid:'Your paid test runs of this week are used up.',
  character_required:'Choose a character first.',
  party_event_supply_target_exceeded:'That order needs less than that. Refresh and try again.',
  party_event_supply_closed:'That supply order is closed.',
  party_event_member_in_another_event:'Someone in your party already plays this week\'s event with another party.',
  party_event_in_another_event:'You already play this week\'s event with another party.',
  // What the connection itself can answer; those texts speak of dungeons.
  'could not reach dungeons. check your connection and try again.':OFFLINE,
  'dungeon request timed out. try again.':OFFLINE,
  'could not confirm the co-op action. retry it.':OFFLINE,
  'dungeons are temporarily unavailable. try again.':'Party Events are unavailable. Try again.',
  'a co-op action is already being saved.':'Your last action is still being saved. Try again in a moment.',
  'retry the pending co-op action before starting another one.':'A dungeon action is still waiting for its answer. Open Dungeons and retry it first.',
 };
 return known[code.toLowerCase()]??code;
}

/** The order the four stories rotate in. Mirrors private.party_event_cadence_v2. */
export const PARTY_EVENT_FAMILY_ORDER:readonly PartyEventFamily[]=['broken_caravan','nightfall_hunt','broken_wards','lost_reliquary'];
/** The story of the next event while this cycle's week is over. During a rest the server still
 * reports the cycle's own story, so the next one is the story after it; before the very first
 * event the reported story is itself the next one. */
export function partyEventNextFamily(cadence:PartyEventStatus['cadence'],nowIso:string):PartyEventFamily|null{
 if(!cadence.family)return null;
 if(cadence.eventStart&&Date.parse(cadence.eventStart)>Date.parse(nowIso))return cadence.family;
 const index=PARTY_EVENT_FAMILY_ORDER.indexOf(cadence.family);
 return index<0?null:PARTY_EVENT_FAMILY_ORDER[(index+1)%PARTY_EVENT_FAMILY_ORDER.length]!;
}
/** Event Points a party of this size needs over the week. Mirrors weeklyPartyBudget. */
export function partyEventTargetForSize(members:number):number|null{
 return members===2?100:members===3?135:members===4?170:null;
}
/** How far the party is along each of the three stages, 0 to 1, for the stage road. */
export function partyEventStageProgress(event:PartyEventInstance):[number,number,number]{
 return [1,2,3].map(stage=>{
  if(event.status!=='active'||stage<event.stage)return 1;
  if(stage>event.stage)return 0;
  const from=stage===1?0:partyEventStageGoal(event.targetPoints,(stage-1) as 1|2),to=partyEventStageGoal(event.targetPoints,stage as 1|2|3);
  return Math.max(0,Math.min(1,(event.eventPoints-from)/Math.max(1,to-from)));
 }) as [number,number,number];
}
export interface PartyEventGate{kind:'points'|'supplies';done:boolean;have:number;need:number}
/** Everything the current stage asks for, each marked done or open, in the order it blocks. */
export function partyEventStageGates(event:PartyEventInstance):PartyEventGate[]{
 const view=partyEventStageView(event);
 const required=event.supplyOrders.filter(order=>order.stage===event.stage&&order.kind==='required');
 const gates:PartyEventGate[]=[{kind:'points',done:view.pointsMet,have:Math.min(view.points,view.goal),need:view.goal}];
 if(required.length)gates.push({kind:'supplies',done:view.requiredOpen===0,have:required.length-view.requiredOpen,need:required.length});
 return gates;
}
export type PartyEventNextStep=
 |{kind:'rest'|'form_party'|'need_testers'|'wait_leader'|'start'|'join'|'finale_running'|'finale_waiting'|'collect'|'done'|'test_done'|'none'}
 |{kind:'earn_points';left:number}
 |{kind:'deliver_supplies';left:number}
 |{kind:'choose_path'|'advancing'}
 |{kind:'save_gear'|'ready'};
/** The one thing this player should do now. */
export function partyEventNextStep(status:PartyEventStatus):PartyEventNextStep{
 const phase=partyEventPhase(status),event=status.event;
 if(phase==='resting')return {kind:'rest'};
 if(phase==='needs_party')return {kind:status.test&&(status.party?.partySize??0)>1?'need_testers':'form_party'};
 if(phase==='waiting_for_leader')return {kind:'wait_leader'};
 if(phase==='startable')return {kind:'start'};
 if(phase==='joinable')return {kind:'join'};
 if(phase==='finale_pending')return {kind:event?.finaleDue&&event.members.filter(member=>member.loadoutSaved).length<2?'finale_waiting':'finale_running'};
 if(phase==='reward_ready')return {kind:'collect'};
 if(phase==='finished')return {kind:event?.isTest?'test_done':'done'};
 if(phase!=='running'||!event)return {kind:'none'};
 const view=partyEventStageView(event);
 // Today's fork the player has not voted on comes first: it is the only step with a deadline.
 const fork=partyEventTrail(event)?.open;
 if(fork&&!fork.ownSlot)return {kind:'choose_path'};
 // Points and supplies are in: the server moves the stage on within a minute.
 if(view.blocker==='points'&&view.pointsMet)return {kind:'advancing'};
 if(view.blocker==='points')return {kind:'earn_points',left:Math.max(0,view.goal-view.points)};
 if(view.blocker==='supplies')return {kind:'deliver_supplies',left:view.requiredOpen};
 return {kind:status.loadoutSaved===false?'save_gear':'ready'};
}
/** What the event's banner says: whose story it is, where the week stands and what the clock
 * counts down to. The Event view's banner and the Party overview card both read it, so the two
 * can never disagree. Before this week's event exists the story is this week's; in a rest it is
 * the next one. */
export interface PartyEventHeadline{
 family:PartyEventFamily|null;
 /** resting: next event ahead · open: this week, not started or joined yet · live: running ·
  * finale: the week is over and the fight is being settled · over: the result is in. */
 state:'resting'|'open'|'live'|'finale'|'over';
 /** The moment the clock counts down to, when there is one. */
 until:string|null;
 difficulty:PartyEventDifficulty|null;
}
export function partyEventHeadline(status:PartyEventStatus):PartyEventHeadline{
 const phase=partyEventPhase(status),event=status.event,cadence=status.cadence;
 if(phase==='resting')return {family:partyEventNextFamily(cadence,status.serverNow),state:'resting',until:cadence.nextEventStart,difficulty:null};
 // A test event has no story until it is started, and no week it belongs to.
 if(phase==='startable'||phase==='needs_party'||phase==='waiting_for_leader')return status.test?{family:null,state:'open',until:null,difficulty:null}
  :{family:cadence.family,state:'open',until:cadence.eventEnd,difficulty:null};
 const family=event?.family??cadence.family;
 if(event&&(phase==='running'||phase==='finale_pending')){
  const ended=Date.parse(status.serverNow)>=Date.parse(event.endsAt);
  return {family,state:ended?'finale':'live',until:ended?null:event.endsAt,difficulty:event.difficulty};
 }
 if(phase==='joinable')return {family,state:'open',until:cadence.eventEnd,difficulty:null};
 return {family,state:'over',until:null,difficulty:event?.difficulty??null};
}
/** Milliseconds from the server's now until the next moment the event can change by the clock
 * alone: today's fork closing (the next one opens), the week ending, or the next event starting.
 * Null when no such moment is known. Lets the app ask the server then instead of on a timer. */
export function partyEventNextChangeInMs(status:PartyEventStatus):number|null{
 const now=Date.parse(status.serverNow),headline=partyEventHeadline(status);
 const fork=status.event?.path?.forks.find(row=>row.status==='open')?.closesAt??null;
 // The finale is fought one hour after the week ends.
 const finale=headline.state==='finale'&&status.event?new Date(Date.parse(status.event.endsAt)+PARTY_EVENT_FINALE_DELAY_MS).toISOString():null;
 const moments=[headline.state==='live'?fork:null,headline.until,finale].map(iso=>iso?Date.parse(iso)-now:NaN).filter(ms=>Number.isFinite(ms)&&ms>0);
 return moments.length?Math.min(...moments):null;
}
/** True when the event has something waiting for this player: today's fork without their vote, a
 * finale that is fought as soon as a member opens the event, or a reward not yet collected. Drives the dot on the Event view. */
export function partyEventNeedsAttention(status:PartyEventStatus|null|undefined):boolean{
 if(!status?.released)return false;
 const kind=partyEventNextStep(status).kind;
 return kind==='choose_path'||kind==='collect'||(kind==='finale_running'&&!!status.event?.finaleDue);
}
/** Reward level for a number of cleared finale tiers: a new level every two tiers, six at most. */
export function partyEventBandForTiers(tiers:number):number{return Math.min(6,Math.floor(Math.max(0,tiers)/2)+1);}
/** How many more tiers the party needed for the next reward level, or 0 at the top level. */
export function partyEventTiersToNextBand(tiers:number):number{
 const band=partyEventBandForTiers(tiers);
 return band>=6?0:band*2-tiers;
}
/** Party Renown is standing, not a currency: every full reward adds some (more on harder
 * difficulties), it is never spent, and it only decides the rank shown here. */
export const PARTY_RENOWN_RANKS=[
 {name:'Newcomer',at:0},{name:'Companion',at:10},{name:'Pathfinder',at:30},{name:'Roadwarden',at:60},
 {name:'Banner Bearer',at:100},{name:'Trailblazer',at:150},{name:'Party Legend',at:220},
] as const;
export interface PartyRenownStanding{renown:number;rank:number;name:string;nextName:string|null;toNext:number;progress:number}
export function partyRenownStanding(renown:number):PartyRenownStanding{
 const total=Number.isFinite(renown)?Math.max(0,Math.floor(renown)):0;
 let rank=0;
 PARTY_RENOWN_RANKS.forEach((entry,index)=>{if(total>=entry.at)rank=index;});
 const here=PARTY_RENOWN_RANKS[rank]!,next=PARTY_RENOWN_RANKS[rank+1]??null;
 return {renown:total,rank:rank+1,name:here.name,nextName:next?.name??null,toNext:next?next.at-total:0,
  progress:next?(total-here.at)/(next.at-here.at):1};
}
/** How one finale tier ended, in the numbers a player cares about. */
export interface PartyEventTierSummary{formation?:true;tier:number;cleared:boolean;reason:'victory'|'wipe'|'timeout';seconds:number;/** Share of the boss's health the party took, 0 to 100. */percentDown:number}
export function partyEventTierSummaries(tiers:readonly PartyEventFinaleTier[]|null|undefined):PartyEventTierSummary[]{
 return (tiers??[]).filter(row=>row&&Number.isFinite(row.tier)&&Number.isFinite(row.bossMaxHp)&&row.bossMaxHp>0).map(row=>{
  const formation=typeof row.formationMaxHp==='number'&&Number.isFinite(row.formationMaxHp)&&row.formationMaxHp>0&&
   typeof row.formationRemainingHp==='number'&&Number.isFinite(row.formationRemainingHp)&&row.formationRemainingHp>=0&&row.formationRemainingHp<=row.formationMaxHp;
  const max=formation?row.formationMaxHp!:row.bossMaxHp,remaining=formation?row.formationRemainingHp!:row.bossRemainingHp;
  return {tier:row.tier,cleared:!!row.cleared,reason:row.reason,seconds:Math.max(0,Math.round((row.durationMs||0)/1000)),
   percentDown:row.cleared?100:Math.max(0,Math.min(99,Math.floor((1-Math.max(0,remaining)/max)*100))),...(formation?{formation:true as const}:{})};
 });
}

const REPLAY_BEATS:readonly PartyFinaleReplayBeatKind[]=['strike','boss_cast','boss_shield','phase','interrupt','down'];
/** The fights the server kept for watching, with anything malformed dropped so a newer or older
 * server can never break the screen. Empty when there is nothing to watch. */
export function partyFinaleReplayTiers(replay:readonly PartyFinaleReplayTier[]|null|undefined):PartyFinaleReplayTier[]{
 return (replay??[]).filter(fight=>fight&&Number.isFinite(fight.tier)&&Array.isArray(fight.beats)).map(fight=>{
  const party=(Array.isArray(fight.party)?fight.party:[]).filter(member=>member&&typeof member.by==='string'&&Number.isFinite(member.maxHp)&&member.maxHp>0).slice(0,4);
  return {...fight,party,
   clockMs:Number.isFinite(fight.clockMs)&&fight.clockMs>0?fight.clockMs:90_000,
   beats:fight.beats.filter(beat=>beat&&REPLAY_BEATS.includes(beat.k)&&Number.isFinite(beat.t)&&Number.isFinite(beat.hp))
    // Member health is shown only when the beat carries one sane value per member.
    .map(beat=>{const p=Array.isArray(beat.p)&&beat.p.length===party.length&&beat.p.every(Number.isFinite)?beat.p.map(value=>Math.max(0,Math.min(1000,value))):undefined;
     const s=Array.isArray(beat.s)&&beat.s.length===party.length&&beat.s.every(Number.isFinite)?beat.s.map(value=>Math.max(0,value)):undefined;
     const {p:_dropped,s:_shares,...rest}=beat;return {...rest,hp:Math.max(0,Math.min(1000,beat.hp)),...(p?{p}:{}),...(s?{s}:{})};})};}).filter(fight=>fight.beats.length>0);
}
/** The finale as one fight: every tier's opening, its beats in order, then the end. */
export type PartyFinaleScriptStep={kind:'tier';fight:number}|{kind:'beat';fight:number;beat:number}|{kind:'end';fight:number};
export function partyFinaleScript(fights:readonly PartyFinaleReplayTier[]):PartyFinaleScriptStep[]{
 const steps:PartyFinaleScriptStep[]=[];
 fights.forEach((fight,index)=>{steps.push({kind:'tier',fight:index});fight.beats.forEach((_,beat)=>steps.push({kind:'beat',fight:index,beat}));});
 if(fights.length)steps.push({kind:'end',fight:fights.length-1});
 return steps;
}
export const partyEventClock=(ms:number)=>{const total=Math.max(0,Math.ceil(ms/1000));return Math.floor(total/60)+':'+String(total%60).padStart(2,'0');};
export type PartyEventTierState='cleared'|'fell'|'unreached';
/** The twelve finale tiers in order: cleared, the one the party fell on, and those never reached. */
export function partyEventTierLadder(tiersCleared:number):PartyEventTierState[]{
 return Array.from({length:PARTY_EVENT_FINALE_TIERS},(_,index)=>index<tiersCleared?'cleared':index===tiersCleared?'fell':'unreached');
}
/** Each member's share of the party's boss damage, 0 to 1. */
export function partyEventDamageShares(contributions:readonly PartyEventContribution[]):Map<string,number>{
 const total=contributions.reduce((sum,row)=>sum+Math.max(0,row.damage),0);
 return new Map(contributions.map(row=>[row.accountId,total>0?Math.max(0,row.damage)/total:0] as const));
}
/** How many of an item the player can deliver: the bag and the Bank together, as the server takes
 * them. A locked item cannot be delivered, and a copy with its own identity is never spent. */
export function partyEventSupplyCount(state:{inventory:{stacks:readonly {itemId:string;quantity:number;instanceId?:string}[]};bank?:{stacks:readonly {itemId:string;quantity:number;instanceId?:string}[]};
 settings?:{lockedItemIds?:readonly string[]}},itemId:string):number{
 if(state.settings?.lockedItemIds?.includes(itemId))return 0;
 return [...state.inventory.stacks,...(state.bank?.stacks??[])].reduce((sum,stack)=>stack.itemId===itemId&&!stack.instanceId?sum+stack.quantity:sum,0);
}
/** The last trail fight that was fought and can be fought again in a test event. */
export function partyEventLastFight(event:PartyEventInstance):PartyEventPathFork|null{
 return [...(event.path?.forks??[])].reverse().find(fork=>fork.status==='resolved'&&(fork.node==='encounter'||fork.node==='elite')&&fork.outcome?.fought===true)??null;
}

/** Recorded actors stay tied to their authoritative HP and damage array index, even when laid out tank-first. */
export function partyEventReplayFormation<T extends {by:string}>(field:readonly T[],roleFor:(member:T)=>PartyEventRole|undefined):{front:{member:T;index:number}[];rear:{member:T;index:number}[]}{
 const indexed=field.map((member,index)=>({member,index}));
 const tanks=indexed.filter(row=>roleFor(row.member)==='tank');
 if(!tanks.length)return {front:indexed.slice(0,2),rear:indexed.slice(2)};
 const front=tanks.slice(0,2),frontIds=new Set(front.map(row=>row.member.by));
 return {front,rear:indexed.filter(row=>!frontIds.has(row.member.by))};
}
/** The server is authoritative on uniqueness. This only disables visibly occupied choices before a request. */
export function partyEventCompanionOwners(members:readonly PartyEventMember[],ownAccountId:string):ReadonlyMap<string,string>{
 const occupied=new Map<string,string>();
 for(const member of members)if(member.accountId!==ownAccountId&&member.selection?.companionId)occupied.set(member.selection.companionId,member.name);
 return occupied;
}

/** Resolve recorded actor IDs to the visual account/enemy IDs without inventing targets.
 * Cast and phase effects belong to the caster; only the recorded target receives damage,
 * healing, shielding, interruption or defeat. Formation sampling may omit a cue entirely. */
export function partyEventFormationCue(beat:PartyEventFormationBeat|undefined,formation:PartyEventFormationReplay|null|undefined,party:readonly PartyFinaleReplayMember[]):{actor?:string;target?:string;affected?:string}{
 if(!beat||!formation)return {};
 const visual=(id:string|undefined)=>id?formation.enemies.some(enemy=>enemy.enemyId===id)?id:party[formation.partyActorIds.indexOf(id)]?.by:undefined;
 const actor=visual(beat.actorId),target=visual(beat.targetId);
 const affected=beat.k==='cast_complete'||beat.k==='phase'?actor:beat.k==='combat_end'?undefined:target;
 return {actor,target,affected};
}
/** Keep the boss prominent while allowing translated/large text on a narrow phone. */
export function partyEventFormationStacked(stageWidth:number,fontScale:number):boolean{
 return stageWidth>0&&(stageWidth<300||fontScale>=1.35);
}
/** Only an actual, complete, versioned server formation may activate the multi-enemy replay. */
export function partyEventFormationReplay(tier:PartyFinaleReplayTier):PartyEventFormationReplay|null{
 const f=tier.formation,party=tier.party??[];
 if(!f||f.version!=='party-event-formation-v1'||!['healers_first','buffers_first','damage_first','boss_first'].includes(f.targetOrder))return null;
 if(!Array.isArray(f.enemies)||f.enemies.length!==3||!Array.isArray(f.partyActorIds)||f.partyActorIds.length!==party.length||party.length<2||party.length>4)return null;
 const ids=f.enemies.map(enemy=>enemy?.enemyId);
 if(ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==3||f.partyActorIds.some(id=>typeof id!=='string'||!id||ids.includes(id))||new Set(f.partyActorIds).size!==party.length)return null;
 if(f.enemies.some((enemy,index)=>!enemy||enemy.position!==index||typeof enemy.name!=='string'||!enemy.name||!['boss','healer','buffer','ranger','fighter'].includes(enemy.role)||(index===0)!==(enemy.role==='boss')||!Number.isFinite(enemy.maxHp)||enemy.maxHp<=0||!Number.isFinite(enemy.finalHp)||enemy.finalHp<0||enemy.finalHp>enemy.maxHp))return null;
 if(!Array.isArray(f.beats)||!f.beats.length)return null;
 const sane=(values:unknown,length:number)=>Array.isArray(values)&&values.length===length&&values.every(value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1000);
 let previous=0;
 for(const beat of f.beats){
  if(!beat||!['damage','dot_tick','miss','heal','hot_tick','shield','cast_complete','phase','interrupt','death','down','combat_end'].includes(beat.k)||!Number.isFinite(beat.t)||beat.t<previous||beat.t<0||!sane(beat.enemyHp,3)||!sane(beat.partyHp,party.length))return null;
  previous=beat.t;
 }
 return f.beats[f.beats.length-1]?.k==='combat_end'?f:null;
}
