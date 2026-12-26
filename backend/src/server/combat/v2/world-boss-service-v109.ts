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
import {WORLD_BOSS_PARTY_LIMIT_V108,type WorldBossRoleV108} from './world-boss-balance-v108';
import {donateWorldBossSuppliesV108,markWorldBossChestOpenedV108,newWorldBossAccountEventV108,settleWorldBossAttemptV108,
 syncWorldBossAccountV108,worldBossAttemptsLeftV108,worldBossCreditedTotalV108,worldBossImpactTotalV108,worldBossPhaseV108,
 worldBossRemainingBpsV108,worldBossSigilsEarnedV108,
 worldBossAttemptsUsedV108,worldBossBestAttemptV108,WORLD_BOSS_ATTEMPTS_PER_EVENT_V108,WORLD_BOSS_KEPT_ATTEMPTS_V108,WORLD_BOSS_TEST_ATTEMPTS_MAX_V108,WORLD_BOSS_SIGILS_V108,
 type WorldBossAccountEventV108,type WorldBossAttemptReceiptV108,type WorldBossCampV108,type WorldBossChestKindV108,
 type WorldBossChestRollV108,type WorldBossEventV108,type WorldBossFightResultV108,type WorldBossIdV108,
 type WorldBossPhaseV108,type WorldBossWorldV108} from './world-boss-season-v108';
import {creditWorldSigilsV108,newWorldSigilWalletV108,purchaseWorldSigilItemV108,worldSigilShopViewV108,
 type WorldSigilReceiptV108,type WorldSigilShopWindowV108,type WorldSigilWalletV108} from './world-boss-sigil-shop-v108';
import {worldBossBoardViewV108,type WorldBossBoardV108,type WorldBossBoardViewV108,type WorldBossRankingFighterV108,type WorldBossRankingRowV108} from './world-boss-rankings-v108';

export const WORLD_BOSS_SERVICE_V109_LIVE=false as const;
export const WORLD_BOSS_SERVICE_VERSION_V109='wb_service_v109' as const;
export type WorldBossCampTrackV109='fortifications'|'fieldProvisions'|'siegecraft';
export type WorldBossCampLevelsV109=Readonly<Record<WorldBossCampTrackV109,0|1|2>>;
const TRACKS:readonly WorldBossCampTrackV109[]=['fortifications','fieldProvisions','siegecraft'];

/** Additive personal-setup protocol. Legacy shared-tonic reservations have no personalSetup. */
export interface WorldBossPersonalSelectionV113 {readonly characterId:string;readonly companionId:string;readonly loadoutId:string|null;readonly tonicItemId:string|null}
export interface WorldBossPersonalSetupV113 {readonly schema:'wb_personal_v113';readonly fighters:readonly WorldBossPersonalSelectionV113[]}
export interface WorldBossPersonalFrozenV113 extends WorldBossPersonalSetupV113 {readonly saveRevision:number}
export function worldBossPersonalKeyV113(setup:WorldBossPersonalSetupV113|undefined):string{
 return setup?JSON.stringify([setup.schema,setup.fighters.map(f=>[f.characterId,f.companionId,f.loadoutId,f.tonicItemId])]):'';
}
export function worldBossPersonalTonicCostsV113(setup:WorldBossPersonalSetupV113):ReadonlyMap<string,number>{
 const costs=new Map<string,number>();
 for(const member of setup.fighters)if(member.tonicItemId)costs.set(member.tonicItemId,(costs.get(member.tonicItemId)??0)+1);
 return costs;
}
/** Characters verified as owned by the account and frozen for one attempt. */
export interface WorldBossFrozenRosterV109{
 readonly characterIds:readonly string[];
 readonly roles:readonly WorldBossRoleV108[];
 /** Digest of the frozen server-side builds. The fight port must fight exactly these characters. */
 readonly digest:string;
 /** The one tonic the whole party fights under; null without. Paid for when the attempt is reserved. */
 readonly tonicItemId:string|null;
 readonly personalSetup?:WorldBossPersonalFrozenV113;
 /** Class and level of each fighter, in roster order; shown on the rankings. */
 readonly party?:readonly WorldBossRankingFighterV108[];
}
export interface WorldBossReservationV109{
 readonly requestId:string;readonly ordinal:number;readonly phase:WorldBossPhaseV108;readonly seed:string;
 readonly roster:WorldBossFrozenRosterV109;readonly campLevels:WorldBossCampLevelsV109;readonly reservedAtMs:number;
 /** Times the fight of this reservation failed. Absent until the first failure. */
 readonly failures?:number;
 /** Times a worker began this fight, and when the latest one did. Saved BEFORE the fight, so a worker that is killed still counts. */
 readonly starts?:number;readonly startedAtMs?:number;
}
export interface WorldBossChestLootV109{
 readonly resources:readonly {readonly itemId:string;readonly name:string;readonly quantity:number}[];
 readonly gear:null|(Readonly<Record<string,unknown>>&{readonly instanceId:string;readonly slot:string});
}
export interface WorldBossChestReceiptV109 extends WorldBossChestLootV109{
 readonly sourceKey:string;readonly kind:WorldBossChestKindV108;readonly bossId:WorldBossIdV108;readonly openedAtMs:number;
}
export interface WorldBossEventRowV109{
 readonly event:WorldBossEventV108;readonly world:WorldBossWorldV108;readonly campLevels:WorldBossCampLevelsV109;
 /** Featured shop items stay on sale until the next boss awakens. */
 readonly shopClosesAtMs:number;
}
export interface WorldBossAccountRowV109{
 readonly account:WorldBossAccountEventV108;
 readonly reservation:WorldBossReservationV109|null;
 /** Requests that were settled, with their receipts: the latest ones, as many as attempts are kept. */
 readonly attacks:readonly {readonly requestId:string;readonly rosterKey:string;readonly receipt:WorldBossAttemptReceiptV108}[];
 readonly donationRequests:readonly string[];
 readonly chestReceipts:readonly WorldBossChestReceiptV109[];
 /** Set once the event is over: the world revision up to which this account has been paid what it was owed. */
 readonly closedRevision?:number;
}
/** One reward the game's reward ledger must deliver exactly once per key. */
export type WorldBossGrantV109=
 {readonly kind:'chest';readonly loot:WorldBossChestLootV109}|
 {readonly kind:'shop';readonly grant:WorldSigilReceiptV108['grant']}|
 /** The tonic of an attempt that could never be fought, handed back. */
 {readonly kind:'refund';readonly itemId:string;readonly quantity:number};

/**
 * One database transaction scoped to an event and an account. Reads lock the
 * rows they return (account first, then world: always in that order). If the
 * work throws, nothing it wrote may survive.
 */
export interface WorldBossTxV109{
 /** `lock` holds the event row until the transaction ends; used by the settle, which rewrites the world. */
 event(lock?:boolean):Promise<WorldBossEventRowV109|null>;
 account():Promise<WorldBossAccountRowV109|null>;
 wallet():Promise<WorldSigilWalletV108|null>;
 putWorld(world:WorldBossWorldV108):Promise<void>;
 putAccount(row:WorldBossAccountRowV109):Promise<void>;
 putWallet(wallet:WorldSigilWalletV108):Promise<void>;
 putRanking(row:WorldBossRankingRowV108):Promise<void>;
 /** Stores the fight of this attempt and drops the ones older than the attempts that are kept one by one. */
 putReplay(ordinal:number,replay:unknown):Promise<void>;
 /** Queue a reward in the same transaction. A key that is already queued is ignored. */
 enqueueGrant(key:string,grant:WorldBossGrantV109):Promise<void>;
 /**
  * Consume one War Supplies bundle from the account and add it to a camp
  * track; returns the camp levels afterwards. Throws when the account cannot pay.
  */
 contributeSupplies(track:WorldBossCampTrackV109):Promise<WorldBossCampLevelsV109>;
 /**
  * Take ONE tonic of this kind from the account (a character's bag first, then the bank),
  * in this transaction. Throws when the account does not hold one.
  */
 spendTonic(itemId:string):Promise<void>;
 /** Recheck the frozen save revision and atomically spend all personal tonics. */
 reservePersonal?(setup:WorldBossPersonalFrozenV113):Promise<void>;
 /** Gathering slots of this boss's set the account already owns. */
 ownedGatheringSlots(bossId:WorldBossIdV108):Promise<readonly string[]>;
}
export interface WorldBossStoreV109{
 transaction<T>(scope:{eventId:string;accountId:string},work:(tx:WorldBossTxV109)=>Promise<T>):Promise<T>;
 rankings(eventId:string):Promise<readonly WorldBossRankingRowV108[]>;
 /** One row per account: its damage summed over every event of this event's season (one rotation of the bosses). */
 seasonRankings(eventId:string):Promise<readonly WorldBossRankingRowV108[]>;
 /**
  * One page of a board, ranked where the rows live: the top `pageSize`, the viewer's row and the rows around it.
  * A store without it hands over every row (`rankings` / `seasonRankings`) and the page is ranked in memory,
  * which is fine for a test double and too slow for a large event.
  */
 boardPage?(input:{eventId:string;board:WorldBossBoardV108;viewerAccountId:string;pageSize:number}):Promise<WorldBossBoardViewV108>;
 replay(scope:{eventId:string;accountId:string;ordinal:number}):Promise<unknown|null>;
}
export interface WorldBossFightRequestV109{
 readonly eventId:string;readonly accountId:string;readonly bossId:WorldBossIdV108;readonly phase:WorldBossPhaseV108;
 readonly seed:string;readonly ordinal:number;readonly roster:WorldBossFrozenRosterV109;readonly campLevels:WorldBossCampLevelsV109;
}
export interface WorldBossPortsV109{
 readonly store:WorldBossStoreV109;
 /** V115 live policy: only the current boss collection may receive new purchases. */
 readonly collectionOnlyShop?:boolean;
 /** Server clock. */
 nowMs():number;
 /** Secure server entropy; never derived from anything the client sent. */
 seed():string;
 /** Verifies that every character belongs to the account and may fight, then freezes its build. Called inside the reserve transaction. */
 freezeRoster(input:{accountId:string;eventId:string;characterIds:readonly string[];tonicItemId:string|null;personalSetup?:WorldBossPersonalSetupV113}):Promise<WorldBossFrozenRosterV109>;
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
const rankingRow=(account:WorldBossAccountEventV108,displayName:string,party:readonly WorldBossRankingFighterV108[]|undefined):WorldBossRankingRowV108=>({
 ...(party?{party:party.map(f=>({classId:f.classId,level:f.level}))}:{}),
 accountId:account.accountId,displayName,attempts:worldBossAttemptsUsedV108(account),
 creditedDamage:worldBossCreditedTotalV108(account),impact:worldBossImpactTotalV108(account),
 bestAttemptDamage:worldBossBestAttemptV108(account),
 reachedAtMs:account.attempts.length?account.attempts[account.attempts.length-1].settledAtMs:0});

export const WORLD_BOSS_MIN_ROSTER_V109=2 as const;
export interface WorldBossAttackCommandV109{
 readonly accountId:string;readonly eventId:string;
 /** Client-generated idempotency key for this attempt. */
 readonly requestId:string;
 /** Every character of the account, one to five. The runtime fills this in; a client never chooses a smaller party. */
 readonly characterIds:readonly string[];
 /** One tonic for the whole party, or null. */
 readonly tonicItemId?:string|null;
 readonly personalSetup?:WorldBossPersonalSetupV113;
 /** This account tests the mode without the attempt limit. From the gate row, never from the request. */
 readonly unlimitedAttempts?:boolean;
}
export interface WorldBossAttackResultV109{
 readonly receipt:WorldBossAttemptReceiptV108;
 /** True when this request had already been settled and nothing changed. */
 readonly repeated:boolean;
}
/** A pending attempt is released once its fight has failed this many times and it is at least this old. */
export const WORLD_BOSS_STUCK_ATTEMPT_FAILURES_V109=3 as const;
export const WORLD_BOSS_STUCK_ATTEMPT_MS_V109=10*60_000;
/**
 * A worker killed mid-fight (limit, deploy) reports nothing, so its failure is never counted. Starts are: a pending
 * attempt that was begun this many times without an ending, the latest one longer ago than any worker can still be
 * fighting, is released as well.
 */
export const WORLD_BOSS_DEAD_WORKER_STARTS_V109=3 as const;
export const WORLD_BOSS_DEAD_WORKER_MS_V109=90_000;
/** Give a pending attempt back: the slot is free again and its tonic is queued for return. Nothing was fought, so nothing was earned. */
async function releaseAttempt(tx:WorldBossTxV109,scope:{eventId:string;accountId:string},row:WorldBossAccountRowV109,held:WorldBossReservationV109):Promise<void>{
 const tonic=held.roster.tonicItemId;
 if(held.roster.personalSetup){
  for(const [itemId,quantity] of worldBossPersonalTonicCostsV113(held.roster.personalSetup))await tx.enqueueGrant('refund:'+scope.eventId+':'+scope.accountId+':'+held.requestId+':'+held.reservedAtMs+':'+itemId,{kind:'refund',itemId,quantity});
 }else if(tonic!==null)await tx.enqueueGrant('refund:'+scope.eventId+':'+scope.accountId+':'+held.requestId+':'+held.reservedAtMs,{kind:'refund',itemId:tonic,quantity:1});
 await tx.putAccount({...row,reservation:null});
}
/**
 * Spend one attempt. Safe to call again with the same request ID at any point:
 * before the fight it resumes the reservation, afterwards it returns the receipt.
 */
export async function attackWorldBossV109(ports:WorldBossPortsV109,cmd:WorldBossAttackCommandV109):Promise<WorldBossAttackResultV109>{
 const scope=scopeOf(cmd),requestId=request(cmd.requestId);
 const ids=cmd.characterIds;
 if(!Array.isArray(ids)||ids.length>WORLD_BOSS_PARTY_LIMIT_V108||ids.some(id=>typeof id!=='string'||!ID.test(id))||
  new Set(ids).size!==ids.length)fail('invalid_roster');
 const tonicItemId=cmd.tonicItemId??null,personalSetup=cmd.personalSetup;
 if(tonicItemId!==null&&(typeof tonicItemId!=='string'||!/^[A-Z][A-Z0-9_]{2,63}$/.test(tonicItemId)))fail('invalid_tonic');
 const keyOf=(characterIds:readonly string[],tonic:string|null)=>[...characterIds].sort().join(',')+(tonic?'|'+tonic:'');
 type Frozen=NonNullable<Awaited<ReturnType<WorldBossPortsV109['freezeRoster']>>>;
 type Reserved={done:WorldBossAttemptReceiptV108}|{done:null;reservation:WorldBossReservationV109;bossId:WorldBossIdV108}|{done:null;freeze:true}|{done:null;released:true};
 // The party is frozen between two passes, never inside the transaction: freezing reads the save through the
 // connection pool, and a transaction that waits on the pool while holding one of its connections can starve it.
 let frozen:Frozen|null=null;
 const reserve=()=>ports.store.transaction(scope,async(tx):Promise<Reserved>=>{
  // On the committing pass, serialize the phase and camp snapshot with donations and damage.
  const row=await tx.account(),ev=await tx.event(frozen!==null);
  if(!ev)return fail('unknown_event');
  const current=row??emptyRow(ev.event,scope.accountId);
  const done=current.attacks.find(a=>a.requestId===requestId);
  // A request that was already settled, or is waiting to be finished, is answered from what the server recorded.
  // The party and tonic sent with a repeat are ignored: the active character may have changed since, and a
  // restarted app no longer knows which tonic it sent. Refusing here would leave the attempt unfinishable.
  if(done)return {done:done.receipt};
  if(current.reservation){
   // One fight at a time. The pending attempt is finished by repeating ITS request.
   if(current.reservation.requestId!==requestId)fail('attempt_in_progress');
   const held=current.reservation,startedAtMs=ports.nowMs(),starts=held.starts??0;
   if(starts-(held.failures??0)>=WORLD_BOSS_DEAD_WORKER_STARTS_V109&&startedAtMs-(held.startedAtMs??held.reservedAtMs)>=WORLD_BOSS_DEAD_WORKER_MS_V109){
    await releaseAttempt(tx,scope,current,held);
    return {done:null,released:true};
   }
   const reservation:WorldBossReservationV109={...held,starts:starts+1,startedAtMs};
   await tx.putAccount({...current,reservation});
   return {done:null,reservation,bossId:ev.event.bossId};
  }
  // A World Boss is fought by a party: an account needs at least two of its own characters. Checked for a new
  // attempt only, so a pending one can still be finished after a character was deleted.
  if(ids.length<WORLD_BOSS_MIN_ROSTER_V109)fail('two_characters_required');
  const nowMs=ports.nowMs();
  if(nowMs<ev.event.startsAtMs||nowMs>=ev.event.endsAtMs)fail('event_closed');
  if(worldBossAttemptsLeftV108(current.account,cmd.unlimitedAttempts===true)<=0)fail('no_attempts_left');
  if(!frozen)return {done:null,freeze:true};
  const roster=frozen;
  if(personalSetup&&(tonicItemId!==null||!roster.personalSetup||worldBossPersonalKeyV113(roster.personalSetup)!==worldBossPersonalKeyV113(personalSetup)))fail('invalid_frozen_roster');
  if(!personalSetup&&roster.personalSetup)fail('invalid_frozen_roster');
  if(roster.characterIds.join(',')!==ids.join(',')||roster.roles.length!==ids.length||roster.tonicItemId!==tonicItemId||
   roster.roles.some(r=>r!=='tank'&&r!=='damage'&&r!=='support')||!/^[a-f0-9]{64}$/.test(roster.digest))fail('invalid_frozen_roster');
  const seed=ports.seed();
  if(typeof seed!=='string'||seed.length<16||seed.length>128)fail('invalid_seed');
  const reservation:WorldBossReservationV109={requestId,ordinal:worldBossAttemptsUsedV108(current.account)+1,
   phase:worldBossPhaseV108(ev.event,ev.world),seed,
   roster:{characterIds:[...roster.characterIds],roles:[...roster.roles],digest:roster.digest,tonicItemId,...(roster.personalSetup?{personalSetup:roster.personalSetup}:{}),
    ...(roster.party?{party:roster.party.map(f=>({classId:f.classId,level:f.level}))}:{})},
   campLevels:{...ev.campLevels},reservedAtMs:nowMs,starts:1,startedAtMs:nowMs};
  // Paid in the same transaction as the reservation: no reservation, no tonic spent, and never twice.
  if(roster.personalSetup){if(!tx.reservePersonal)return fail('personal_setup_unavailable');await tx.reservePersonal(roster.personalSetup);}
  else if(tonicItemId!==null)await tx.spendTonic(tonicItemId);
  await tx.putAccount({...current,reservation});
  return {done:null,reservation,bossId:ev.event.bossId};
 });
 let reserved=await reserve();
 if(!reserved.done&&'freeze' in reserved){
  frozen=await ports.freezeRoster({accountId:scope.accountId,eventId:scope.eventId,characterIds:[...ids],tonicItemId,...(personalSetup?{personalSetup}:{})})??fail('invalid_frozen_roster');
  reserved=await reserve();
 }
 if(reserved.done)return {receipt:reserved.done,repeated:true};
 if('released' in reserved)return fail('attempt_released');
 if('freeze' in reserved)return fail('reservation_lost');
 const {reservation,bossId}=reserved;
 // Recorded with the attempt: what actually fought, not what a repeat of the request happened to send.
 const rosterKey=keyOf(reservation.roster.characterIds,reservation.roster.tonicItemId)+(reservation.roster.personalSetup?'|'+reservation.roster.digest:'');
 let fought:Awaited<ReturnType<WorldBossPortsV109['fight']>>;
 try{
  fought=await ports.fight({eventId:scope.eventId,accountId:scope.accountId,bossId,phase:reservation.phase,seed:reservation.seed,
   ordinal:reservation.ordinal,roster:reservation.roster,campLevels:reservation.campLevels});
  if(!fought||!fought.result||fought.result.phase!==reservation.phase||
   fought.result.roles.join(',')!==reservation.roster.roles.join(','))fail('fight_mismatch');
 }catch(error){
  // The fight is decided by the reservation alone, so one that fails keeps failing, and while it is pending the
  // account can start nothing else. Count the failure; once it has failed often enough and long enough, give the
  // attempt and its tonic back. Nothing was fought, so nothing was earned: the account ends where it started.
  // Without its frozen party (cleaned up by a refund or by age) it can never be fought: that one goes back at once.
  const lost=error instanceof Error&&error.message==='world_boss_v112_unknown_roster_snapshot';
  const released=await ports.store.transaction(scope,async tx=>{
   const row=await tx.account();
   if(!row?.reservation||row.reservation.requestId!==requestId||row.reservation.seed!==reservation.seed)return false;
   const failures=(row.reservation.failures??0)+1;
   if(!lost&&(failures<WORLD_BOSS_STUCK_ATTEMPT_FAILURES_V109||ports.nowMs()-row.reservation.reservedAtMs<WORLD_BOSS_STUCK_ATTEMPT_MS_V109)){
    await tx.putAccount({...row,reservation:{...row.reservation,failures}});
    return false;
   }
   await releaseAttempt(tx,scope,row,row.reservation);
   return true;
  });
  if(released)return fail('attempt_released');
  throw error;
 }
 const displayName=await ports.displayName(scope.accountId);
 return ports.store.transaction(scope,async tx=>{
  // The event row is locked for the settle: attempts that land together queue here instead of colliding and starting over.
  const row=await tx.account(),ev=await tx.event(true);
  if(!ev||!row)return fail('reservation_lost');
  // A concurrent duplicate of this request may have settled first.
  const done=row.attacks.find(a=>a.requestId===requestId);
  if(done)return {receipt:done.receipt,repeated:true};
  if(!row.reservation||row.reservation.requestId!==requestId||row.reservation.seed!==reservation.seed)fail('reservation_lost');
  // An attempt reserved before the event ended is honoured: it settles inside the event window.
  const nowMs=Math.min(ports.nowMs(),ev.event.endsAtMs-1);
  const settled=settleWorldBossAttemptV108({event:ev.event,world:ev.world,account:row.account,camp:campOf(ev.campLevels),nowMs,
   result:fought.result,chestRoll:ports.chestRoll,
   // An attempt beyond the third was reserved without a limit; it is finished even when the limit has returned since.
   unlimitedAttempts:cmd.unlimitedAttempts===true||reservation.ordinal>WORLD_BOSS_ATTEMPTS_PER_EVENT_V108});
  await tx.putWorld(settled.world);
  await tx.putAccount({...row,account:settled.account,reservation:null,
   attacks:[...row.attacks,{requestId,rosterKey,receipt:settled.receipt}].slice(-WORLD_BOSS_KEPT_ATTEMPTS_V108)});
  await tx.putWallet(creditLedger(await tx.wallet()??newWorldSigilWalletV108(scope.accountId),settled.account));
  await tx.putRanking(rankingRow(settled.account,displayName,reservation.roster.party));
  await tx.putReplay(settled.receipt.ordinal,fought.replay);
  return {receipt:settled.receipt,repeated:false};
 });
}

/** Donate one War Supplies bundle to a camp track: 5 Sigils, at most two per event. */
export async function donateWorldBossSuppliesV109(ports:WorldBossPortsV109,cmd:{accountId:string;eventId:string;requestId:string;
 track:WorldBossCampTrackV109}):Promise<{donations:number;sigilsThisEvent:number;campLevels:WorldBossCampLevelsV109;repeated:boolean}>{
 const scope=scopeOf(cmd),requestId=request(cmd.requestId);
 if(!TRACKS.includes(cmd.track))fail('invalid_track');
 return ports.store.transaction(scope,async tx=>{
  const row=await tx.account(),ev=await tx.event();
  if(!ev)return fail('unknown_event');
  const current=row??emptyRow(ev.event,scope.accountId);
  const view=(account:WorldBossAccountEventV108,campLevels:WorldBossCampLevelsV109,repeated:boolean)=>
   ({donations:account.donations,sigilsThisEvent:worldBossSigilsEarnedV108(account),campLevels,repeated});
  if(current.donationRequests.includes(requestId))return view(current.account,ev.campLevels,true);
  const nowMs=ports.nowMs();
  // Refuse (cap, closed event) before anything is consumed.
  donateWorldBossSuppliesV108({event:ev.event,world:ev.world,account:current.account,camp:campOf(ev.campLevels),nowMs});
  const campLevels=await tx.contributeSupplies(cmd.track);
  if(!campLevels||TRACKS.some(t=>![0,1,2].includes(campLevels[t])))fail('invalid_camp');
  const account=donateWorldBossSuppliesV108({event:ev.event,world:ev.world,account:current.account,camp:campOf(campLevels),nowMs});
  await tx.putAccount({...current,account,donationRequests:[...current.donationRequests,requestId]});
  await tx.putWallet(creditLedger(await tx.wallet()??newWorldSigilWalletV108(scope.accountId),account));
  return view(account,campLevels,false);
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
  await tx.enqueueGrant('chest:'+cmd.sourceKey,{kind:'chest',loot:{resources:receipt.resources,gear:receipt.gear}});
  await tx.putAccount({...row,account,chestReceipts:[...row.chestReceipts,receipt]});
  await tx.putWallet(creditLedger(await tx.wallet()??newWorldSigilWalletV108(scope.accountId),account));
  return {receipt,repeated:false};
 });
}

const shopWindow=(ev:WorldBossEventRowV109):WorldSigilShopWindowV108=>({eventId:ev.event.eventId,featuredBossId:ev.event.bossId,
 opensAtMs:ev.event.startsAtMs,closesAtMs:ev.shopClosesAtMs});
/** Buy one World Sigil shop item. The same request ID returns the original receipt. */
export async function buyWorldSigilItemV109(ports:WorldBossPortsV109,cmd:{accountId:string;eventId:string;requestId:string;
 itemId:string;optionId?:string|null}):Promise<{receipt:WorldSigilReceiptV108;balance:number;repeated:boolean}>{
 const scope=scopeOf(cmd),requestId=request(cmd.requestId);
 return ports.store.transaction(scope,async tx=>{
  await tx.account();
  const ev=await tx.event();
  if(!ev)return fail('unknown_event');
  const wallet=await tx.wallet()??newWorldSigilWalletV108(scope.accountId);
  const bought=purchaseWorldSigilItemV108({wallet,window:shopWindow(ev),nowMs:ports.nowMs(),requestId,itemId:cmd.itemId,optionId:cmd.optionId??null,collectionOnly:ports.collectionOnlyShop});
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
 readonly worldMaxHp:number;readonly remainingHp:number;
 readonly campLevels:WorldBossCampLevelsV109;
 readonly attemptsLeft:number;readonly donationsLeft:number;
 /** Attempts fought so far; `attempts` lists the latest ones only. */
 readonly attemptsUsed:number;
 /** The account tests the mode without the limit of three. */
 readonly unlimitedAttempts:boolean;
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
export async function worldBossOverviewV109(ports:WorldBossPortsV109,cmd:{accountId:string;eventId:string;unlimitedAttempts?:boolean}):Promise<WorldBossOverviewV109>{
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
   wallet=creditLedger(wallet,account);
   await tx.putWallet(wallet);
  }
  const e=ev.event;
  return {eventId:e.eventId,bossId:e.bossId,startsAtMs:e.startsAtMs,endsAtMs:e.endsAtMs,open:nowMs>=e.startsAtMs&&nowMs<e.endsAtMs,
   phase:worldBossPhaseV108(e,ev.world),remainingBps:worldBossRemainingBpsV108(e,ev.world),defeated:ev.world.remainingHp===0,worldMaxHp:e.worldMaxHp,remainingHp:ev.world.remainingHp,
   campLevels:ev.campLevels,attemptsLeft:worldBossAttemptsLeftV108(account,cmd.unlimitedAttempts===true),
   attemptsUsed:worldBossAttemptsUsedV108(account),unlimitedAttempts:cmd.unlimitedAttempts===true,
   donationsLeft:WORLD_BOSS_SIGILS_V108.donationsPerEvent-account.donations,
   sigilsThisEvent:worldBossSigilsEarnedV108(account),sigilCap:WORLD_BOSS_SIGILS_V108.eventCap,
   impactTotal:worldBossImpactTotalV108(account),creditedTotal:worldBossCreditedTotalV108(account),
   pendingRequestId:current.reservation?.requestId??null,
   attempts:current.attacks.map(a=>a.receipt),
   chests:account.chests.map(c=>({sourceKey:c.sourceKey,kind:c.kind,opened:c.opened})),
   walletBalance:wallet.balance,shop:worldSigilShopViewV108(wallet,shopWindow(ev),nowMs,ports.collectionOnlyShop===true)};
 });
}

/** What an account still has to collect or finish in an event that is over. Chests never expire. */
export interface WorldBossEarlierEventV109{
 readonly eventId:string;readonly bossId:WorldBossIdV108;readonly endsAtMs:number;
 readonly pendingRequestId:string|null;
 /** Unopened chests only. */
 readonly chests:readonly {readonly sourceKey:string;readonly kind:WorldBossChestKindV108;readonly opened:false}[];
}
/**
 * Settle an account's standing in an event that is no longer the current one: milestones the realm reached after the
 * account's last visit are paid, then what is left to do is returned, or null when nothing is.
 */
export async function worldBossEarlierEventV109(ports:WorldBossPortsV109,cmd:{accountId:string;eventId:string}):Promise<WorldBossEarlierEventV109|null>{
 const scope=scopeOf(cmd);
 return ports.store.transaction(scope,async tx=>{
  const row=await tx.account(),ev=await tx.event();
  if(!ev||!row)return null;
  const nowMs=ports.nowMs(),account=syncWorldBossAccountV108({event:ev.event,world:ev.world,account:row.account,camp:campOf(ev.campLevels),nowMs});
  if(nowMs>=ev.event.endsAtMs&&row.closedRevision!==ev.world.revision){
   await tx.putAccount({...row,account,closedRevision:ev.world.revision});
   await tx.putWallet(creditLedger(await tx.wallet()??newWorldSigilWalletV108(scope.accountId),account));
  }
  const chests=account.chests.filter(c=>!c.opened).map(c=>({sourceKey:c.sourceKey,kind:c.kind,opened:false as const}));
  if(!chests.length&&!row.reservation)return null;
  return {eventId:ev.event.eventId,bossId:ev.event.bossId,endsAtMs:ev.event.endsAtMs,pendingRequestId:row.reservation?.requestId??null,chests};
 });
}

/** One board of the event with the viewer's own row. Rankings pay no rewards. */
export async function worldBossRankingsV109(ports:WorldBossPortsV109,cmd:{accountId:string;eventId:string;board:WorldBossBoardV108;
 limit?:number}):Promise<WorldBossBoardViewV108>{
 const scope=scopeOf(cmd);
 if(cmd.board!=='damage'&&cmd.board!=='season')fail('invalid_board');
 const pageSize=cmd.limit??50;
 if(!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>200)fail('invalid_page');
 if(ports.store.boardPage)return ports.store.boardPage({eventId:scope.eventId,board:cmd.board,viewerAccountId:scope.accountId,pageSize});
 return worldBossBoardViewV108(cmd.board==='season'?await ports.store.seasonRankings(scope.eventId):await ports.store.rankings(scope.eventId),cmd.board,scope.accountId,pageSize);
}
/** The recorded fight of one of the account's own attempts; null when there is none or it is older than the kept ones. */
export async function worldBossReplayV109(ports:WorldBossPortsV109,cmd:{accountId:string;eventId:string;ordinal:number}):Promise<unknown|null>{
 const scope=scopeOf(cmd);
 if(!Number.isSafeInteger(cmd.ordinal)||cmd.ordinal<1||cmd.ordinal>WORLD_BOSS_TEST_ATTEMPTS_MAX_V108)fail('invalid_ordinal');
 return ports.store.replay({...scope,ordinal:cmd.ordinal});
}
