/**
 * Hidden World Boss V109 — the server transaction around the V108 rules.
 *
 * V108 is a pure state machine. This module is what a route calls: it loads
 * and saves the event through a storage port, makes every command safe to
 * retry, and keeps the slow Combat 2.0 fight outside any database lock:
 *
 *   1. RESERVE  (transaction)  freeze the attempt: ordinal, worldwide phase,
 *                              server seed, verified roster, War Camp levels.
 *   2. FIGHT    (no lock)      deterministic from the reservation alone, so a
 *                              crashed or repeated request fights the same fight.
 *   3. SETTLE   (transaction)  world HP, Impact, Sigils, chests, wallet,
 *                              ranking row and replay commit together or not at all.
 *
 * Nothing is trusted from the client except IDs: the account comes from the
 * authenticated principal, characters are verified by the roster port, and the
 * seed, phase and clock are the server's. The module imports no Node API and
 * is not mounted on any route; `WORLD_BOSS_SERVICE_V109_LIVE` stays false.
 */
import {WORLD_BOSS_MAX_ROSTER_V108,type WorldBossRoleV108} from './world-boss-balance-v108';
import {donateWorldBossSuppliesV108,markWorldBossChestOpenedV108,newWorldBossAccountEventV108,settleWorldBossAttemptV108,
 syncWorldBossAccountV108,worldBossAttemptsLeftV108,worldBossCreditedTotalV108,worldBossImpactTotalV108,worldBossPhaseV108,
 worldBossRemainingBpsV108,worldBossSigilsEarnedV108,worldBossRaidOpenV108,worldBossDonationOpenV108,WORLD_BOSS_ATTEMPTS_PER_EVENT_V108,WORLD_BOSS_SIGILS_V108,
 type WorldBossAccountEventV108,type WorldBossAttemptReceiptV108,type WorldBossCampV108,type WorldBossChestKindV108,
 type WorldBossChestRollV108,type WorldBossEventV108,type WorldBossFightResultV108,type WorldBossIdV108,
 type WorldBossPhaseV108,type WorldBossWorldV108} from './world-boss-season-v108';
import {creditWorldSigilsV108,newWorldSigilWalletV108,purchaseWorldSigilItemV108,worldSigilShopViewV108,
 WORLD_SIGIL_EQUIPMENT_CHEST_V150,type WorldSigilReceiptV108,type WorldSigilShopWindowV108,type WorldSigilWalletV108} from './world-boss-sigil-shop-v108';
import {worldBossBoardViewV108,type WorldBossBoardV108,type WorldBossBoardViewV108,type WorldBossRankingRowV108} from './world-boss-rankings-v108';

import type {CampCountsV113,CampGoalsV113} from './world-boss-camp-v113';

export const WORLD_BOSS_SERVICE_V109_LIVE=false as const;
export const WORLD_BOSS_SERVICE_VERSION_V109='wb_service_v109' as const;
export type WorldBossCampTrackV109='fortifications'|'fieldProvisions'|'siegecraft';
export type WorldBossCampLevelsV109=Readonly<Record<WorldBossCampTrackV109,0|1|2>>;
const TRACKS:readonly WorldBossCampTrackV109[]=['fortifications','fieldProvisions','siegecraft'];

/** Characters verified as owned by the account and frozen for one attempt. */
export interface WorldBossFrozenRosterV109{
 readonly characterIds:readonly string[];
 readonly roles:readonly WorldBossRoleV108[];
 /** Digest of the frozen server-side builds. The fight port must fight exactly these characters. */
 readonly digest:string;
}
import {WORLD_BOSS_MECHANICS_VERSION_V119,type WorldBossMechanicsVersionV119} from './world-boss-mechanics-v119';
import {worldBossCampRecipesV120,type WorldBossBundleReceiptV120} from './world-boss-camp-recipes-v120';
import type {PointCampSnapshotV123} from './world-boss-point-snapshot-v123';

export interface WorldBossReservationV109{
 readonly requestId:string;readonly ordinal:number;readonly phase:WorldBossPhaseV108;readonly seed:string;
 readonly roster:WorldBossFrozenRosterV109;readonly campLevels:WorldBossCampLevelsV109;readonly reservedAtMs:number;
 /** Frozen shared HP, not the artificial local boss health pool. */
 readonly worldRemainingBps?:number;
 readonly mechanicsVersion?:WorldBossMechanicsVersionV119;
 readonly pointCamp?:PointCampSnapshotV123;
}
export interface WorldBossChestLootV109{
 readonly resources:readonly {readonly itemId:string;readonly name:string;readonly quantity:number}[];
 readonly gear:null|(Readonly<Record<string,unknown>>&{readonly instanceId:string;readonly slot:string});
}
export interface WorldBossChestReceiptV109 extends WorldBossChestLootV109{
 readonly sourceKey:string;readonly kind:WorldBossChestKindV108;readonly bossId:WorldBossIdV108;readonly openedAtMs:number;
 /** Required only for the shop chest; ties the immutable gear receipt to its exact wallet purchase. */
 readonly purchase?:WorldSigilReceiptV108;
}
export interface WorldBossEventRowV109{
 readonly event:WorldBossEventV108;readonly world:WorldBossWorldV108;readonly campLevels:WorldBossCampLevelsV109;
 /** Featured shop items stay on sale until the next boss awakens. */
 readonly shopClosesAtMs:number;
 readonly campProgress?:{readonly goals:CampGoalsV113;readonly counts:CampCountsV113};
 readonly pointCamp?:PointCampSnapshotV123;
}
export interface WorldBossAccountRowV109{
 readonly account:WorldBossAccountEventV108;
 readonly reservation:WorldBossReservationV109|null;
 readonly attacks:readonly {readonly requestId:string;readonly rosterKey:string;readonly receipt:WorldBossAttemptReceiptV108}[];
 readonly donationRequests:readonly string[];
 readonly donationReceipts?:readonly {requestId:string;receipt:WorldBossBundleReceiptV120}[];
 readonly chestReceipts:readonly WorldBossChestReceiptV109[];
}
/** One reward the game's reward ledger must deliver exactly once per key. */
export type WorldBossGrantV109=
 {readonly kind:'chest';readonly loot:WorldBossChestLootV109}|
 {readonly kind:'shop';readonly grant:WorldSigilReceiptV108['grant']};

/**
 * One database transaction scoped to an event and an account. Reads lock the
 * rows they return (account first, then world: always in that order). If the
 * work throws, nothing it wrote may survive.
 */
export interface WorldBossTxV109{
 event():Promise<WorldBossEventRowV109|null>;
 account():Promise<WorldBossAccountRowV109|null>;
 wallet():Promise<WorldSigilWalletV108|null>;
 putWorld(world:WorldBossWorldV108):Promise<void>;
 putAccount(row:WorldBossAccountRowV109):Promise<void>;
 putWallet(wallet:WorldSigilWalletV108):Promise<void>;
 putRanking(row:WorldBossRankingRowV108):Promise<void>;
 putReplay(ordinal:number,replay:unknown):Promise<void>;
 /** Queue a reward in the same transaction. A key that is already queued is ignored. */
 enqueueGrant(key:string,grant:WorldBossGrantV109):Promise<void>;
 /** Persist the exact earned gathering roll before opening a scheduled chest. */
 recordGatheringEntitlement?(receipt:WorldBossChestReceiptV109):Promise<void>;
 verifyGatheringEntitlement?(receipt:WorldBossChestReceiptV109):Promise<void>;
 /** DB clock sampled on the locked connection, never supplied by a client. */
 shopNowMs?():Promise<number>;
 /**
  * Consume one War Supplies bundle from the account and add it to a camp
  * track; returns the camp levels afterwards. Throws when the account cannot pay.
  */
 contributeSupplies(track:WorldBossCampTrackV109):Promise<WorldBossCampLevelsV109|{campLevels:WorldBossCampLevelsV109;receipt:WorldBossBundleReceiptV120}>;
 lockGameAccount?():Promise<void>;
 /** Point-mode reservations must compile and persist on the locked connection. */
 freezeScheduledRoster?(characterIds:readonly string[]):Promise<WorldBossFrozenRosterV109>;
 /** Required for scheduled events, serialized with the donation transaction. */
 lockScheduledCamp?():Promise<WorldBossCampLevelsV109>;
 /** Gathering slots of this boss's set the account already owns. */
 ownedGatheringSlots(bossId:WorldBossIdV108):Promise<readonly string[]>;
}
export interface WorldBossStoreV109{
 transaction<T>(scope:{eventId:string;accountId:string},work:(tx:WorldBossTxV109)=>Promise<T>):Promise<T>;
 rankings(eventId:string):Promise<readonly WorldBossRankingRowV108[]>;
 replay(scope:{eventId:string;accountId:string;ordinal:number}):Promise<unknown|null>;
}
export interface WorldBossFightRequestV109{
 readonly eventId:string;readonly accountId:string;readonly bossId:WorldBossIdV108;readonly phase:WorldBossPhaseV108;
 readonly seed:string;readonly ordinal:number;readonly roster:WorldBossFrozenRosterV109;readonly campLevels:WorldBossCampLevelsV109;
 readonly worldRemainingBps?:number;
 readonly mechanicsVersion?:WorldBossMechanicsVersionV119;
 readonly pointCamp?:PointCampSnapshotV123;
}
export interface WorldBossPortsV109{
 readonly store:WorldBossStoreV109;
 /** Server clock. */
 nowMs():number;
 /** Secure server entropy; never derived from anything the client sent. */
 seed():string;
 /** Verifies that every character belongs to the account and may fight, then freezes its build. Called inside the reserve transaction. */
 freezeRoster(input:{accountId:string;eventId:string;characterIds:readonly string[]}):Promise<WorldBossFrozenRosterV109>;
 /** Scheduled events must never fall back to the legacy bare QA reader. */
 freezeScheduledRoster?(input:{accountId:string;eventId:string;characterIds:readonly string[]}):Promise<WorldBossFrozenRosterV109>;
 /** The Combat 2.0 fight (full party and every smaller subset). Must be deterministic for the same request. */
 fight(request:WorldBossFightRequestV109):Promise<{result:WorldBossFightResultV108;replay:unknown}>;
 readonly chestRoll:WorldBossChestRollV108;
 openChest(input:{sourceKey:string;bossId:WorldBossIdV108;kind:WorldBossChestKindV108;ownedSlots:readonly string[]}):WorldBossChestLootV109;
 displayName(accountId:string):Promise<string>;
}

const ID=/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const REQUEST=/^[A-Za-z0-9][A-Za-z0-9:._-]{7,127}$/;
const fail=(code:string):never=>{throw Error('world_boss_v109_'+code);};
const scopeOf=(cmd:{accountId:string;eventId:string})=>{
 if(!cmd||!ID.test(cmd.accountId)||!ID.test(cmd.eventId))fail('invalid_scope');
 return {eventId:cmd.eventId,accountId:cmd.accountId};
};
const request=(id:string)=>{if(typeof id!=='string'||!REQUEST.test(id))fail('invalid_request');return id;};
const campOf=(levels:WorldBossCampLevelsV109):WorldBossCampV108=>({tracksAtLeastTier1:TRACKS.filter(t=>levels[t]>=1).length});
const emptyRow=(event:WorldBossEventV108,accountId:string):WorldBossAccountRowV109=>
 ({account:newWorldBossAccountEventV108(event,accountId),reservation:null,attacks:[],donationRequests:[],chestReceipts:[]});
/** Move the event's Sigil ledger into the account-wide wallet. Every ledger entry is credited once. */
function creditLedger(wallet:WorldSigilWalletV108,account:WorldBossAccountEventV108):WorldSigilWalletV108{
 let next=wallet;
 for(const entry of account.sigils)next=creditWorldSigilsV108(next,account.eventId+':'+entry.key,entry.sigils);
 return next;
}
const rankingRow=(account:WorldBossAccountEventV108,displayName:string):WorldBossRankingRowV108=>({
 accountId:account.accountId,displayName,attempts:account.attempts.length,
 creditedDamage:worldBossCreditedTotalV108(account),impact:worldBossImpactTotalV108(account),
 bestAttemptDamage:Math.max(0,...account.attempts.map(a=>a.creditedDamage)),
 reachedAtMs:account.attempts.length?account.attempts[account.attempts.length-1].settledAtMs:0});

export interface WorldBossAttackCommandV109{
 readonly accountId:string;readonly eventId:string;
 /** Client-generated idempotency key for this attempt. */
 readonly requestId:string;
 /** One to three of the account's own characters. */
 readonly characterIds:readonly string[];
}
export interface WorldBossAttackResultV109{
 readonly receipt:WorldBossAttemptReceiptV108;
 /** True when this request had already been settled and nothing changed. */
 readonly repeated:boolean;
}
/**
 * Spend one attempt. Safe to call again with the same request ID at any point:
 * before the fight it resumes the reservation, afterwards it returns the receipt.
 */
export async function attackWorldBossV109(ports:WorldBossPortsV109,cmd:WorldBossAttackCommandV109,options:{resumeOnly?:boolean}={}):Promise<WorldBossAttackResultV109>{
 const scope=scopeOf(cmd),requestId=request(cmd.requestId);
 const ids=cmd.characterIds;
 if(!Array.isArray(ids)||ids.length<1||ids.length>WORLD_BOSS_MAX_ROSTER_V108||ids.some(id=>typeof id!=='string'||!ID.test(id))||
  new Set(ids).size!==ids.length)fail('invalid_roster');
 const rosterKey=[...ids].sort().join(',');
 type Reserved={done:WorldBossAttemptReceiptV108}|{done:null;reservation:WorldBossReservationV109;bossId:WorldBossIdV108};
 const reserved=await ports.store.transaction(scope,async(tx):Promise<Reserved>=>{
  await tx.lockGameAccount?.();
  const row=await tx.account(),ev=await tx.event();
  if(!ev)return fail('unknown_event');
  const current=row??emptyRow(ev.event,scope.accountId);
  const done=current.attacks.find(a=>a.requestId===requestId);
  if(done){
   if(done.rosterKey!==rosterKey)fail('request_reused');
   return {done:done.receipt};
  }
  if(current.reservation){
   // One fight at a time. The pending attempt is finished by repeating ITS request.
   if(current.reservation.requestId!==requestId)fail('attempt_in_progress');
   if([...current.reservation.roster.characterIds].sort().join(',')!==rosterKey)fail('request_reused');
   return {done:null,reservation:current.reservation,bossId:ev.event.bossId};
  }
  // A cross-device recovery command must never reserve a new attempt.
  if(options.resumeOnly)return fail('reservation_lost');
  if(ev.pointCamp&&!tx.shopNowMs)return fail('raid_clock_unavailable');
  const nowMs=ev.pointCamp?await tx.shopNowMs!():ports.nowMs();
  if(!worldBossRaidOpenV108(ev.event,nowMs))fail('event_closed');
  if(current.account.attempts.length>=WORLD_BOSS_ATTEMPTS_PER_EVENT_V108)fail('no_attempts_left');
  // Never fall back to a reader on another connection for point mode.
  const freeze=ev.event.battleStartsAtMs===undefined?ports.freezeRoster:ports.freezeScheduledRoster;
  const roster=ev.pointCamp?
   await (tx.freezeScheduledRoster?.([...ids])??fail('scheduled_roster_unavailable')):
   await (freeze?.({accountId:scope.accountId,eventId:scope.eventId,characterIds:[...ids]})??fail('scheduled_roster_unavailable'));
  if(!roster||roster.characterIds.join(',')!==ids.join(',')||roster.roles.length!==ids.length||
   roster.roles.some(r=>r!=='tank'&&r!=='damage'&&r!=='support')||!/^[a-f0-9]{64}$/.test(roster.digest))fail('invalid_frozen_roster');
  const campLevels=ev.event.battleStartsAtMs===undefined?ev.campLevels:
   await (tx.lockScheduledCamp?.()??fail('scheduled_camp_unavailable'));
  // The scheduled camp lock also locks the event row. Re-read shared HP
  // under it so the phase and gem threshold are one immutable observation.
  const battle=ev.event.battleStartsAtMs===undefined?ev:await tx.event();
  if(!battle)return fail('unknown_event');
  // Recheck AFTER roster compilation and the scheduled event row lock.
  // No new point-mode reservation can cross the closing boundary.
  const reservedAtMs=battle.pointCamp?await tx.shopNowMs!():nowMs;
  if(battle.pointCamp&&!worldBossRaidOpenV108(battle.event,reservedAtMs))return fail('event_closed');
  const seed=ports.seed();
  if(typeof seed!=='string'||seed.length<16||seed.length>128)fail('invalid_seed');
  const reservation:WorldBossReservationV109={requestId,ordinal:current.account.attempts.length+1,
   phase:worldBossPhaseV108(battle.event,battle.world),seed,
   ...(ev.event.battleStartsAtMs===undefined?{}:{worldRemainingBps:worldBossRemainingBpsV108(battle.event,battle.world),mechanicsVersion:WORLD_BOSS_MECHANICS_VERSION_V119}),
   roster:{characterIds:[...roster.characterIds],roles:[...roster.roles],digest:roster.digest},
   campLevels:{...campLevels},...(battle.pointCamp?{pointCamp:structuredClone(battle.pointCamp)}:{}),reservedAtMs};
  await tx.putAccount({...current,reservation});
  return {done:null,reservation,bossId:ev.event.bossId};
 });
 if(reserved.done)return {receipt:reserved.done,repeated:true};
 const {reservation,bossId}=reserved;
 const fought=await ports.fight({eventId:scope.eventId,accountId:scope.accountId,bossId,phase:reservation.phase,seed:reservation.seed,
  ordinal:reservation.ordinal,roster:reservation.roster,campLevels:reservation.campLevels,
  ...(reservation.worldRemainingBps===undefined?{}:{worldRemainingBps:reservation.worldRemainingBps}),
  ...(reservation.mechanicsVersion===undefined?{}:{mechanicsVersion:reservation.mechanicsVersion}),
  ...(reservation.pointCamp?{pointCamp:reservation.pointCamp}:{})});
 if(!fought||!fought.result||fought.result.phase!==reservation.phase||
  fought.result.roles.join(',')!==reservation.roster.roles.join(','))fail('fight_mismatch');
 const displayName=await ports.displayName(scope.accountId);
 return ports.store.transaction(scope,async tx=>{
  const row=await tx.account(),ev=await tx.event();
  if(!ev||!row)return fail('reservation_lost');
  // A concurrent duplicate of this request may have settled first.
  const done=row.attacks.find(a=>a.requestId===requestId);
  if(done){if(done.rosterKey!==rosterKey)return fail('request_reused');return {receipt:done.receipt,repeated:true};}
  const current=row.reservation;
  if(!current||current.requestId!==requestId||current.seed!==reservation.seed||
   current.ordinal!==reservation.ordinal||current.ordinal!==row.account.attempts.length+1||
   current.reservedAtMs!==reservation.reservedAtMs||current.phase!==reservation.phase||
   current.roster.digest!==reservation.roster.digest||current.roster.characterIds.join(',')!==reservation.roster.characterIds.join(',')||
   current.roster.roles.join(',')!==reservation.roster.roles.join(',')||
   current.worldRemainingBps!==reservation.worldRemainingBps||current.mechanicsVersion!==reservation.mechanicsVersion||
   TRACKS.some(t=>current.campLevels[t]!==reservation.campLevels[t])||
   current.pointCamp?.digest!==reservation.pointCamp?.digest||ev.pointCamp?.digest!==reservation.pointCamp?.digest)return fail('reservation_lost');
  if(ev.pointCamp&&!tx.shopNowMs)return fail('raid_clock_unavailable');
  // Historical QA keeps its old effective event timestamp. The point-mode
  // reservation is actual proof of eligibility: record real settlement time,
  // even after close. Credit only the original event, never the next boss.
  const nowMs=ev.pointCamp?await tx.shopNowMs!():Math.min(ports.nowMs(),ev.event.endsAtMs-1);
  const settled=settleWorldBossAttemptV108({event:ev.event,world:ev.world,account:row.account,camp:campOf(ev.campLevels),nowMs,
   ...(ev.pointCamp?{reservedAtMs:current.reservedAtMs}:{}),
   result:fought.result,chestRoll:ports.chestRoll});
  await tx.putWorld(settled.world);
  await tx.putAccount({...row,account:settled.account,reservation:null,
   attacks:[...row.attacks,{requestId,rosterKey,receipt:settled.receipt}]});
  await tx.putWallet(creditLedger(await tx.wallet()??newWorldSigilWalletV108(scope.accountId),settled.account));
  await tx.putRanking(rankingRow(settled.account,displayName));
  await tx.putReplay(settled.receipt.ordinal,fought.replay);
  return {receipt:settled.receipt,repeated:false};
 });
}

/** Donate one War Supplies bundle to a camp track: 5 Sigils, at most two per event. */
export async function donateWorldBossSuppliesV109(ports:WorldBossPortsV109,cmd:{accountId:string;eventId:string;requestId:string;
 track:WorldBossCampTrackV109}):Promise<{donations:number;sigilsThisEvent:number;campLevels:WorldBossCampLevelsV109;repeated:boolean;receipt?:WorldBossBundleReceiptV120}>{
 const scope=scopeOf(cmd),requestId=request(cmd.requestId);
 if(!TRACKS.includes(cmd.track))fail('invalid_track');
 return ports.store.transaction(scope,async tx=>{
  await tx.lockGameAccount?.();
  const row=await tx.account(),ev=await tx.event();
  if(!ev)return fail('unknown_event');
  if(ev.pointCamp)return fail('use_point_donation');
  const current=row??emptyRow(ev.event,scope.accountId);
  const view=(account:WorldBossAccountEventV108,campLevels:WorldBossCampLevelsV109,repeated:boolean,receipt?:WorldBossBundleReceiptV120)=>
   ({donations:account.donations,sigilsThisEvent:worldBossSigilsEarnedV108(account),campLevels,repeated,...(receipt?{receipt}:{})});
  if(current.donationRequests.includes(requestId)){
   const receipt=current.donationReceipts?.find(r=>r.requestId===requestId)?.receipt;
   if(receipt&&receipt.track!==cmd.track)return fail('request_reused');
   return view(current.account,ev.campLevels,true,receipt);
  }
  const nowMs=ports.nowMs();
  // Refuse (cap, closed event) before anything is consumed.
  donateWorldBossSuppliesV108({event:ev.event,world:ev.world,account:current.account,camp:campOf(ev.campLevels),nowMs});
  const contribution=await tx.contributeSupplies(cmd.track);
  const receipt='receipt' in contribution?contribution.receipt:undefined;
  const campLevels='campLevels' in contribution?contribution.campLevels:contribution;
  if(ev.event.battleStartsAtMs!==undefined&&(!receipt||receipt.track!==cmd.track))return fail('missing_donation_receipt');
  if(!campLevels||TRACKS.some(t=>![0,1,2].includes(campLevels[t])))fail('invalid_camp');
  const account=donateWorldBossSuppliesV108({event:ev.event,world:ev.world,account:current.account,camp:campOf(campLevels),nowMs});
  await tx.putAccount({...current,account,donationRequests:[...current.donationRequests,requestId],
   ...(receipt?{donationReceipts:[...(current.donationReceipts??[]),{requestId,receipt}]}:{})});
  await tx.putWallet(creditLedger(await tx.wallet()??newWorldSigilWalletV108(scope.accountId),account));
  return view(account,campLevels,false,receipt);
 });
}

/** Open one earned chest. Opening it again returns the same loot and grants nothing more. */
export async function openWorldBossChestV109(ports:WorldBossPortsV109,cmd:{accountId:string;eventId:string;sourceKey:string}):
 Promise<{receipt:WorldBossChestReceiptV109;repeated:boolean}>{
 const scope=scopeOf(cmd);
 if(typeof cmd.sourceKey!=='string'||cmd.sourceKey.length>200)fail('unknown_chest');
 return ports.store.transaction(scope,async tx=>{
  const row=await tx.account(),ev=await tx.event();
  if(!ev||!row)return fail('unknown_chest');
  const previous=row.chestReceipts.find(r=>r.sourceKey===cmd.sourceKey);
  if(previous)return {receipt:previous,repeated:true};
  // Chests owed because the world moved since the last visit are earned first.
  const nowMs=ports.nowMs();
  const standing=syncWorldBossAccountV108({event:ev.event,world:ev.world,account:row.account,camp:campOf(ev.campLevels),nowMs});
  const chest=standing.chests.find(c=>c.sourceKey===cmd.sourceKey);
  if(!chest)return fail('unknown_chest');
  const account=markWorldBossChestOpenedV108(standing,cmd.sourceKey);
  const loot=ports.openChest({sourceKey:cmd.sourceKey,bossId:ev.event.bossId,kind:chest.kind,
   ownedSlots:await tx.ownedGatheringSlots(ev.event.bossId)});
  if(!loot||!Array.isArray(loot.resources))fail('invalid_loot');
  const receipt:WorldBossChestReceiptV109={sourceKey:cmd.sourceKey,kind:chest.kind,bossId:ev.event.bossId,openedAtMs:nowMs,
   resources:loot.resources.map(r=>({...r})),gear:loot.gear?{...loot.gear}:null};
  if(receipt.gear&&ev.event.battleStartsAtMs!==undefined){
   if(!tx.recordGatheringEntitlement)return fail('gathering_entitlement_unavailable');
   await tx.recordGatheringEntitlement(receipt);
  }
  await tx.enqueueGrant('chest:'+cmd.sourceKey,{kind:'chest',loot:{resources:receipt.resources,gear:receipt.gear}});
  await tx.putAccount({...row,account,chestReceipts:[...row.chestReceipts,receipt]});
  await tx.putWallet(creditLedger(await tx.wallet()??newWorldSigilWalletV108(scope.accountId),account));
  return {receipt,repeated:false};
 });
}

const shopWindow=(ev:WorldBossEventRowV109):WorldSigilShopWindowV108=>({eventId:ev.event.eventId,featuredBossId:ev.event.bossId,
 opensAtMs:ev.event.startsAtMs,closesAtMs:ev.shopClosesAtMs,...(ev.pointCamp?{premiumCosmetics:true}:{})});
/** Buy one World Sigil shop item. The same request ID returns the original receipt. */
export async function buyWorldSigilItemV109(ports:WorldBossPortsV109,cmd:{accountId:string;eventId:string;requestId:string;
 itemId:string;optionId?:string|null}):Promise<{receipt:WorldSigilReceiptV108;balance:number;repeated:boolean;equipmentChest?:WorldBossChestReceiptV109}>{
 const scope=scopeOf(cmd),requestId=request(cmd.requestId);
 return ports.store.transaction(scope,async tx=>{
  const existing=await tx.account();
  const ev=await tx.event();
  if(!ev)return fail('unknown_event');
  const wallet=await tx.wallet()??newWorldSigilWalletV108(scope.accountId);
  if(wallet.accountId!==scope.accountId)return fail('invalid_wallet');
  if(ev.pointCamp&&!tx.shopNowMs)return fail('shop_clock_unavailable');
  const nowMs=ev.pointCamp?await tx.shopNowMs!():ports.nowMs();
  const bought=purchaseWorldSigilItemV108({wallet,window:shopWindow(ev),nowMs,requestId,itemId:cmd.itemId,optionId:cmd.optionId??null});
  if(bought.receipt.grant.kind==='equipment_chest'){
   if(!ev.pointCamp||cmd.itemId!==WORLD_SIGIL_EQUIPMENT_CHEST_V150.itemId||!tx.recordGatheringEntitlement||!tx.verifyGatheringEntitlement)return fail('gathering_entitlement_unavailable');
   const row=existing??emptyRow(ev.event,scope.accountId);
   const sourceKey='wb108:'+scope.eventId+':'+scope.accountId+':shop_equipment';
   const previous=row.chestReceipts.find(r=>r.sourceKey===sourceKey);
   if(bought.replayed){
    if(!previous||previous.kind!=='shop_equipment'||previous.bossId!==ev.event.bossId||!previous.gear||
     !row.account.chests.some(c=>c.sourceKey===sourceKey&&c.kind==='shop_equipment'&&c.opened))return fail('invalid_loot');
    if(!previous.purchase||previous.purchase.requestId!==bought.receipt.requestId||previous.purchase.eventId!==bought.receipt.eventId||previous.purchase.itemId!==bought.receipt.itemId||previous.purchase.price!==bought.receipt.price||previous.purchase.atMs!==bought.receipt.atMs||previous.purchase.balanceAfter!==bought.receipt.balanceAfter||previous.purchase.optionId!==bought.receipt.optionId||previous.purchase.catalogVersion!==bought.receipt.catalogVersion)return fail('invalid_loot');
    await tx.verifyGatheringEntitlement(previous);
    return {receipt:bought.receipt,balance:wallet.balance,repeated:true,equipmentChest:previous};
   }
   if(previous||row.account.chests.some(c=>c.sourceKey===sourceKey))return fail('invalid_loot');
   const ownedSlots=await tx.ownedGatheringSlots(ev.event.bossId);
   const loot=ports.openChest({sourceKey,bossId:ev.event.bossId,kind:'shop_equipment',ownedSlots});
   if(!loot?.gear||!Array.isArray(loot.resources)||loot.resources.length!==0)return fail('invalid_loot');
   const openedAtMs=bought.receipt.atMs;
   const equipmentChest:WorldBossChestReceiptV109={sourceKey,kind:'shop_equipment',bossId:ev.event.bossId,openedAtMs,resources:[],gear:{...loot.gear},purchase:bought.receipt};
   const account:WorldBossAccountEventV108={...row.account,chests:[...row.account.chests,{sourceKey,kind:'shop_equipment',earnedAtMs:openedAtMs,opened:true}]};
   // The purchased chest is opened atomically: no second claim, no resource
   // delivery job, and no wallet debit survives without the exact copy.
   await tx.recordGatheringEntitlement(equipmentChest);
   await tx.putAccount({...row,account,chestReceipts:[...row.chestReceipts,equipmentChest]});
   await tx.putWallet(bought.wallet);
   await tx.verifyGatheringEntitlement(equipmentChest);
   return {receipt:bought.receipt,balance:bought.wallet.balance,repeated:false,equipmentChest};
  }
  if(!bought.replayed){
   await tx.putWallet(bought.wallet);
   await tx.enqueueGrant('shop:'+scope.accountId+':'+requestId,{kind:'shop',grant:bought.receipt.grant});
  }
  return {receipt:bought.receipt,balance:bought.wallet.balance,repeated:bought.replayed};
 });
}

export interface WorldBossOverviewV109{
 readonly eventId:string;readonly bossId:WorldBossIdV108;readonly startsAtMs:number;readonly endsAtMs:number;readonly open:boolean;
 readonly phase:WorldBossPhaseV108;readonly remainingBps:number;readonly defeated:boolean;
 readonly worldMaxHp:number;readonly worldRemainingHp:number;
 readonly pendingAttack?:{requestId:string;characterIds:readonly string[]};
 /** Separate calendar state from the HP-based combat phase. */
 readonly battleStartsAtMs?:number;readonly canAttack?:boolean;readonly canDonate?:boolean;
 readonly campProgress?:WorldBossEventRowV109['campProgress'];
 readonly campRecipes?:ReturnType<typeof worldBossCampRecipesV120>;
 readonly pointCamp?:PointCampSnapshotV123;
 readonly campLevels:WorldBossCampLevelsV109;
 readonly attemptsLeft:number;readonly donationsLeft:number|null;
 readonly sigilsThisEvent:number;readonly sigilCap:number;readonly impactTotal:number;readonly creditedTotal:number;
 /** An attempt that was reserved but not settled. Repeat this request ID to finish it. */
 readonly pendingRequestId:string|null;
 readonly attempts:readonly WorldBossAttemptReceiptV108[];
 readonly chests:readonly {readonly sourceKey:string;readonly kind:WorldBossChestKindV108;readonly opened:boolean}[];
 readonly walletBalance:number;
 readonly shop:ReturnType<typeof worldSigilShopViewV108>;
}
/**
 * The World Boss screen for one account. Reading it also pays anything newly
 * owed because other players moved the world (milestone Sigils and chests).
 */
export async function worldBossOverviewV109(ports:WorldBossPortsV109,cmd:{accountId:string;eventId:string}):Promise<WorldBossOverviewV109>{
 const scope=scopeOf(cmd);
 return ports.store.transaction(scope,async tx=>{
  const row=await tx.account(),ev=await tx.event();
  if(!ev)return fail('unknown_event');
  const nowMs=ports.nowMs();
  const current=row??emptyRow(ev.event,scope.accountId);
  const account=syncWorldBossAccountV108({event:ev.event,world:ev.world,account:current.account,camp:campOf(ev.campLevels),nowMs});
  let wallet=await tx.wallet()??newWorldSigilWalletV108(scope.accountId);
  if(account.sigils.length!==current.account.sigils.length||account.chests.length!==current.account.chests.length){
   await tx.putAccount({...current,account});
  }
  const credited=creditLedger(wallet,account);
  if(credited!==wallet){wallet=credited;await tx.putWallet(wallet);}
  const e=ev.event;
  return {eventId:e.eventId,bossId:e.bossId,startsAtMs:e.startsAtMs,endsAtMs:e.endsAtMs,open:nowMs>=e.startsAtMs&&nowMs<e.endsAtMs,
   ...(e.battleStartsAtMs===undefined?{}:{battleStartsAtMs:e.battleStartsAtMs}),
   canAttack:worldBossRaidOpenV108(e,nowMs)&&!current.reservation&&worldBossAttemptsLeftV108(account)>0,
   canDonate:worldBossDonationOpenV108(e,nowMs)&&(ev.pointCamp?TRACKS.some(t=>ev.pointCamp!.levels[t]<5):account.donations<WORLD_BOSS_SIGILS_V108.donationsPerEvent&&
    (!ev.campProgress||TRACKS.some(t=>ev.campLevels[t]<2))),
   ...(ev.pointCamp?{pointCamp:ev.pointCamp}:{}),
   ...(ev.campProgress?{campProgress:ev.campProgress,campRecipes:worldBossCampRecipesV120(e.bossId)}:{}),
   phase:worldBossPhaseV108(e,ev.world),remainingBps:worldBossRemainingBpsV108(e,ev.world),defeated:ev.world.remainingHp===0,
   campLevels:ev.campLevels,attemptsLeft:worldBossAttemptsLeftV108(account),
   donationsLeft:ev.pointCamp?null:WORLD_BOSS_SIGILS_V108.donationsPerEvent-account.donations,
   sigilsThisEvent:worldBossSigilsEarnedV108(account),sigilCap:WORLD_BOSS_SIGILS_V108.eventCap,
   impactTotal:worldBossImpactTotalV108(account),creditedTotal:worldBossCreditedTotalV108(account),
   worldMaxHp:e.worldMaxHp,worldRemainingHp:ev.world.remainingHp,
   ...(current.reservation?{pendingAttack:{requestId:current.reservation.requestId,characterIds:[...current.reservation.roster.characterIds]}}:{}),
   pendingRequestId:current.reservation?.requestId??null,
   attempts:current.attacks.map(a=>a.receipt),
   chests:account.chests.map(c=>({sourceKey:c.sourceKey,kind:c.kind,opened:c.opened})),
   walletBalance:wallet.balance,shop:worldSigilShopViewV108(wallet,shopWindow(ev),nowMs)};
 });
}

/** Reconcile existing archived participation using the original account ledger.
 * No roster, raid, donation or shop action. Original credit keys prevent
 * double payment on retries or concurrent devices.
 */
export async function recoverWorldBossPastRewardsV153(ports:WorldBossPortsV109,cmd:{accountId:string;eventId:string}){
 const scope=scopeOf(cmd);
 return ports.store.transaction(scope,async tx=>{
  const row=await tx.account(),ev=await tx.event();
  if(!row||!ev?.pointCamp||!tx.shopNowMs)return fail('reward_history_unavailable');
  const nowMs=await tx.shopNowMs();
  if(nowMs<ev.shopClosesAtMs)return fail('reward_history_unavailable');
  if(row.account.accountId!==scope.accountId||row.account.eventId!==scope.eventId)return fail('invalid_state');
  const account=syncWorldBossAccountV108({event:ev.event,world:ev.world,account:row.account,camp:campOf(ev.campLevels),nowMs});
  if(account.sigils.length!==row.account.sigils.length||account.chests.length!==row.account.chests.length)await tx.putAccount({...row,account});
  const wallet=await tx.wallet()??newWorldSigilWalletV108(scope.accountId);
  if(wallet.accountId!==scope.accountId)return fail('invalid_wallet');
  const next=creditLedger(wallet,account);
  if(next!==wallet)await tx.putWallet(next);
  return {eventId:scope.eventId,bossId:ev.event.bossId,endsAtMs:ev.event.endsAtMs,
   sigilsThisEvent:worldBossSigilsEarnedV108(account),walletBalance:next.balance,
   chests:account.chests.map(c=>({sourceKey:c.sourceKey,kind:c.kind,opened:c.opened}))};
 });
}

/** One board of the event with the viewer's own row. Rankings pay no rewards. */
export async function worldBossRankingsV109(ports:WorldBossPortsV109,cmd:{accountId:string;eventId:string;board:WorldBossBoardV108;
 limit?:number}):Promise<WorldBossBoardViewV108>{
 const scope=scopeOf(cmd);
 if(cmd.board!=='damage'&&cmd.board!=='impact')fail('invalid_board');
 return worldBossBoardViewV108(await ports.store.rankings(scope.eventId),cmd.board,scope.accountId,cmd.limit??50);
}
/** The recorded fight of one of the account's own attempts. */
export async function worldBossReplayV109(ports:WorldBossPortsV109,cmd:{accountId:string;eventId:string;ordinal:number}):Promise<unknown|null>{
 const scope=scopeOf(cmd);
 if(!Number.isSafeInteger(cmd.ordinal)||cmd.ordinal<1||cmd.ordinal>WORLD_BOSS_ATTEMPTS_PER_EVENT_V108)fail('invalid_ordinal');
 return ports.store.replay({...scope,ordinal:cmd.ordinal});
}
