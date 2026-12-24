/**
 * Hidden World Boss V108 — one event, end to end, as a pure state machine.
 *
 * An account spends up to three attempts. Each attempt is ONE fight of one to
 * three of its own characters on the shared Combat 2.0 engine; the fight result
 * is handed to this module, which settles everything that follows from it:
 *
 *   world HP and phase  ->  World Impact  ->  World Sigils  ->  chests
 *
 * The module is deterministic, holds no clock, no storage and no randomness of
 * its own (chest rolls are injected), and imports nothing that needs Node, so
 * the hidden developer preview and a future server transaction run the very
 * same rules. Nothing here is live: no route, table or grant uses it yet.
 */
import {WORLD_BOSS_IMPACT_CAP_V108,WORLD_BOSS_MAX_ROSTER_V108,worldBossCreditedDamageV108,worldBossImpactV108,worldBossRosterBenchmarkV108,
 type WorldBossRoleV108} from './world-boss-balance-v108';

export const WORLD_BOSS_SEASON_V108_LIVE=false as const;
export const WORLD_BOSS_SEASON_VERSION_V108='wb_season_v108' as const;
export type WorldBossIdV108='hollowroot'|'sunscar'|'frostmarch';
export type WorldBossPhaseV108='armored'|'exposed'|'enraged';
export const WORLD_BOSS_ROTATION_V108:readonly WorldBossIdV108[]=['hollowroot','sunscar','frostmarch'];
export const WORLD_BOSS_ATTEMPTS_PER_EVENT_V108=3 as const;
/**
 * Testers may fight without the limit of three (`unlimitedAttempts`, decided by the server from the mode's gate row).
 * Their extra attempts count towards damage, Impact and the world's health, but pay nothing a normal account cannot
 * earn in one event: attack Sigils for the first three attempts, damage-chest rolls up to the Impact three attempts
 * can reach. The stored document keeps the latest attempts one by one and the older ones as totals.
 */
export const WORLD_BOSS_KEPT_ATTEMPTS_V108=20 as const;
/** "Unlimited" still ends somewhere, so that no stored total can overflow. */
export const WORLD_BOSS_TEST_ATTEMPTS_MAX_V108=5000 as const;
/** Worldwide HP thresholds in basis points: Armored above 70%, Exposed above 30%, Enraged below. */
export const WORLD_BOSS_PHASE_THRESHOLDS_BPS_V108=[7000,3000] as const;

/** World Sigil ledger (design v2 section 8). 3x10 + 30 + 30 + 2x5 = 100 per event. */
export const WORLD_BOSS_SIGILS_V108={
 attackVictory:10,attackDefeat:5,
 /** A fight the boss cannot lose still has a winner: the party stands at the end, or it reached this Impact before falling. */
 victoryImpact:.8,
 impactMilestones:[{impact:.8,sigils:5},{impact:1.8,sigils:10},{impact:3,sigils:15}],
 globalMilestones:[{remainingBps:7000,sigils:5},{remainingBps:3000,sigils:10},{remainingBps:0,sigils:15}],
 donation:5,donationsPerEvent:2,eventCap:100,
} as const;

/** Chest rules (V96/V97): three milestone chests and up to three damage chests per event. */
export const WORLD_BOSS_CHESTS_V108={
 milestoneKinds:['donations_goal','three_attempts','community_damage_goal'] as const,
 damageChestChanceBps:1000,maxDamageChests:3,rollModulus:10_000,
 /** World Camp tracks that must reach Tier I for the War Camp Chest. */
 campTracksForDonationChest:2,
 /**
  * World Impact per damage-chest roll. Impact is normalised by party size and
  * role, so one, two and three characters earn rolls at the same pace (V97
  * counted raw damage, which favoured full parties). A reference event of
  * three attempts is about eight rolls.
  */
 impactPerRoll:.35,
} as const;
export type WorldBossChestKindV108='donations_goal'|'three_attempts'|'community_damage_goal'|'personal_damage';

export interface WorldBossEventV108{
 readonly eventId:string;readonly bossId:WorldBossIdV108;
 readonly startsAtMs:number;readonly endsAtMs:number;
 readonly worldMaxHp:number;
}
export interface WorldBossWorldV108{readonly eventId:string;readonly remainingHp:number;readonly revision:number;}
export interface WorldBossCampV108{readonly tracksAtLeastTier1:number;}
export interface WorldBossSigilEntryV108{readonly key:string;readonly sigils:number;readonly atMs:number;}
export interface WorldBossAttemptRecordV108{
 readonly ordinal:number;readonly phase:WorldBossPhaseV108;readonly roles:readonly WorldBossRoleV108[];
 /** Party credit before clamping to what is left of the world pool. Drives Impact, rankings and damage chests. */
 readonly creditedDamage:number;
 /** HP actually removed from the shared world pool. */
 readonly worldHpDamage:number;
 readonly impact:number;readonly survived:boolean;readonly victory:boolean;
 readonly worldHpBefore:number;readonly worldHpAfter:number;readonly settledAtMs:number;
}
export interface WorldBossChestRecordV108{
 readonly sourceKey:string;readonly kind:WorldBossChestKindV108;readonly earnedAtMs:number;readonly opened:boolean;
}
export interface WorldBossDamageRollV108{readonly ordinal:number;readonly roll:number;readonly hit:boolean;}
/** Totals of attempts that are no longer listed one by one. Only testers without an attempt limit get this far. */
export interface WorldBossOlderAttemptsV108{readonly count:number;readonly creditedDamage:number;readonly impact:number;readonly bestAttemptDamage:number;}
export interface WorldBossAccountEventV108{
 readonly accountId:string;readonly eventId:string;
 /** The latest attempts, oldest first; with `older` in front of them they are all attempts. */
 readonly attempts:readonly WorldBossAttemptRecordV108[];
 readonly older?:WorldBossOlderAttemptsV108;
 readonly donations:number;
 readonly sigils:readonly WorldBossSigilEntryV108[];
 readonly chests:readonly WorldBossChestRecordV108[];
 readonly damageRolls:readonly WorldBossDamageRollV108[];
}
/** The frozen outcome of one Combat 2.0 fight, as produced by the shared engine. */
export interface WorldBossFightResultV108{
 /** Phase the fight was reserved and fought in. */
 readonly phase:WorldBossPhaseV108;
 readonly roles:readonly WorldBossRoleV108[];
 readonly localBossHpLoss:number;
 /** Best local HP loss of the full roster and of every smaller subset under the same seed. */
 readonly matchedSubsetMaximum:number;
 readonly survivors:number;
}
export type WorldBossChestRollV108=(sourceKey:string)=>number;

const ID=/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const whole=(n:unknown,max=1e15):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=max;
const fail=(code:string):never=>{throw Error('world_boss_v108_'+code);};

export function createWorldBossEventV108(input:WorldBossEventV108):{event:WorldBossEventV108;world:WorldBossWorldV108}{
 if(!input||!ID.test(input.eventId)||!WORLD_BOSS_ROTATION_V108.includes(input.bossId)||!whole(input.startsAtMs)||
  !whole(input.endsAtMs)||input.endsAtMs<=input.startsAtMs||!whole(input.worldMaxHp,1e13)||input.worldMaxHp<1)fail('invalid_event');
 const event={eventId:input.eventId,bossId:input.bossId,startsAtMs:input.startsAtMs,endsAtMs:input.endsAtMs,worldMaxHp:input.worldMaxHp};
 return {event,world:{eventId:event.eventId,remainingHp:event.worldMaxHp,revision:1}};
}
export function newWorldBossAccountEventV108(event:WorldBossEventV108,accountId:string):WorldBossAccountEventV108{
 if(!ID.test(accountId))fail('invalid_account');
 return {accountId,eventId:event.eventId,attempts:[],donations:0,sigils:[],chests:[],damageRolls:[]};
}
/** The boss that follows `bossId` in the fixed three-boss rotation. */
export function nextWorldBossV108(bossId:WorldBossIdV108):WorldBossIdV108{
 const i=WORLD_BOSS_ROTATION_V108.indexOf(bossId);
 if(i<0)fail('invalid_event');
 return WORLD_BOSS_ROTATION_V108[(i+1)%WORLD_BOSS_ROTATION_V108.length];
}
export const worldBossRemainingBpsV108=(event:WorldBossEventV108,world:WorldBossWorldV108)=>
 Math.ceil(world.remainingHp*10_000/event.worldMaxHp);
export const worldBossDefeatedV108=(world:WorldBossWorldV108)=>world.remainingHp===0;
/** Worldwide phase. A defeated boss keeps fighting as an Enraged Residual Echo that no longer loses world HP. */
export function worldBossPhaseV108(event:WorldBossEventV108,world:WorldBossWorldV108):WorldBossPhaseV108{
 const bps=worldBossRemainingBpsV108(event,world);
 return bps>WORLD_BOSS_PHASE_THRESHOLDS_BPS_V108[0]?'armored':bps>WORLD_BOSS_PHASE_THRESHOLDS_BPS_V108[1]?'exposed':'enraged';
}
export const worldBossSigilsEarnedV108=(account:WorldBossAccountEventV108)=>account.sigils.reduce((n,e)=>n+e.sigils,0);
/** Attempts fought in this event, listed or not. */
export const worldBossAttemptsUsedV108=(account:WorldBossAccountEventV108)=>(account.older?.count??0)+account.attempts.length;
const roundCents=(n:number)=>Math.round(n*100)/100;
export const worldBossImpactTotalV108=(account:WorldBossAccountEventV108)=>
 roundCents(account.attempts.reduce((n,a)=>n+a.impact,account.older?.impact??0));
export const worldBossCreditedTotalV108=(account:WorldBossAccountEventV108)=>account.attempts.reduce((n,a)=>n+a.creditedDamage,account.older?.creditedDamage??0);
export const worldBossBestAttemptV108=(account:WorldBossAccountEventV108)=>Math.max(account.older?.bestAttemptDamage??0,...account.attempts.map(a=>a.creditedDamage));
/** Attempts left; without a limit there is always one more. Never negative: a tester may have used more than three when the limit returns. */
export const worldBossAttemptsLeftV108=(account:WorldBossAccountEventV108,unlimited=false)=>{
 const used=worldBossAttemptsUsedV108(account);
 return unlimited?Math.min(Math.max(1,WORLD_BOSS_ATTEMPTS_PER_EVENT_V108-used),WORLD_BOSS_TEST_ATTEMPTS_MAX_V108-used):Math.max(0,WORLD_BOSS_ATTEMPTS_PER_EVENT_V108-used);
};
/** Moves attempts beyond the kept ones into the totals. */
function boundAttempts(account:WorldBossAccountEventV108):WorldBossAccountEventV108{
 const over=account.attempts.length-WORLD_BOSS_KEPT_ATTEMPTS_V108;
 if(over<=0)return account;
 const folded={...account,attempts:account.attempts.slice(0,over)};
 return {...account,attempts:account.attempts.slice(over),older:{count:worldBossAttemptsUsedV108(folded),creditedDamage:worldBossCreditedTotalV108(folded),
  impact:worldBossImpactTotalV108(folded),bestAttemptDamage:worldBossBestAttemptV108(folded)}};
}
/** Damage-chest rolls three attempts at the Impact cap can earn; nobody rolls more often in one event. */
const MAX_DAMAGE_ROLLS=Math.floor(Math.round(WORLD_BOSS_IMPACT_CAP_V108*WORLD_BOSS_ATTEMPTS_PER_EVENT_V108*100)/Math.round(WORLD_BOSS_CHESTS_V108.impactPerRoll*100));

function check(event:WorldBossEventV108,world:WorldBossWorldV108,account:WorldBossAccountEventV108,camp:WorldBossCampV108,nowMs:number){
 if(!event||!world||!account||world.eventId!==event.eventId||account.eventId!==event.eventId||
  !whole(world.remainingHp)||world.remainingHp>event.worldMaxHp||!whole(world.revision)||
  !camp||!whole(camp.tracksAtLeastTier1,3)||!whole(nowMs))fail('invalid_state');
}
const chestKey=(account:WorldBossAccountEventV108,suffix:string)=>'wb108:'+account.eventId+':'+account.accountId+':'+suffix;

/**
 * Everything an account is owed that does not need a new fight: global HP
 * milestone Sigils (the world may have moved because of other players) and
 * the milestone chests. Idempotent: every entry has a unique key.
 */
function applyStanding(event:WorldBossEventV108,world:WorldBossWorldV108,account:WorldBossAccountEventV108,
 camp:WorldBossCampV108,nowMs:number):WorldBossAccountEventV108{
 const sigils=[...account.sigils],chests=[...account.chests];
 const has=(key:string)=>sigils.some(e=>e.key===key);
 let room=WORLD_BOSS_SIGILS_V108.eventCap-sigils.reduce((n,e)=>n+e.sigils,0);
 const pay=(key:string,amount:number)=>{
  if(has(key))return;
  const granted=Math.min(amount,Math.max(0,room));
  if(granted<=0)return;
  sigils.push({key,sigils:granted,atMs:nowMs});room-=granted;
 };
 const impact=worldBossImpactTotalV108(account);
 for(const m of WORLD_BOSS_SIGILS_V108.impactMilestones)if(impact>=m.impact)pay('impact_'+m.impact,m.sigils);
 // Global milestones and the community chest need at least one completed attempt of your own.
 const used=worldBossAttemptsUsedV108(account),qualified=used>=1,bps=worldBossRemainingBpsV108(event,world);
 if(qualified)for(const m of WORLD_BOSS_SIGILS_V108.globalMilestones)if(bps<=m.remainingBps)pay('global_'+m.remainingBps,m.sigils);
 const earn=(kind:WorldBossChestKindV108,suffix:string)=>{
  const sourceKey=chestKey(account,suffix);
  if(!chests.some(c=>c.sourceKey===sourceKey))chests.push({sourceKey,kind,earnedAtMs:nowMs,opened:false});
 };
 if(account.donations>=1&&camp.tracksAtLeastTier1>=WORLD_BOSS_CHESTS_V108.campTracksForDonationChest)earn('donations_goal','donations_goal');
 if(used>=WORLD_BOSS_ATTEMPTS_PER_EVENT_V108)earn('three_attempts','three_attempts');
 if(qualified&&bps<=WORLD_BOSS_PHASE_THRESHOLDS_BPS_V108[1])earn('community_damage_goal','community_damage_goal');
 return {...account,sigils,chests};
}
/** Re-read the event for an account: pays anything newly owed because the world moved. */
export function syncWorldBossAccountV108(input:{event:WorldBossEventV108;world:WorldBossWorldV108;
 account:WorldBossAccountEventV108;camp:WorldBossCampV108;nowMs:number}):WorldBossAccountEventV108{
 check(input.event,input.world,input.account,input.camp,input.nowMs);
 return applyStanding(input.event,input.world,input.account,input.camp,input.nowMs);
}

export interface WorldBossAttemptReceiptV108{
 readonly ordinal:number;readonly phaseBefore:WorldBossPhaseV108;readonly phaseAfter:WorldBossPhaseV108;
 readonly creditedDamage:number;readonly worldHpDamage:number;readonly worldHpBefore:number;readonly worldHpAfter:number;
 readonly residualEcho:boolean;readonly killingBlow:boolean;
 readonly impact:number;readonly impactTotal:number;readonly survived:boolean;readonly victory:boolean;
 readonly sigilsEarned:readonly WorldBossSigilEntryV108[];readonly sigilsTotal:number;
 readonly chestsEarned:readonly WorldBossChestRecordV108[];
 readonly damageRolls:readonly WorldBossDamageRollV108[];
 readonly attemptsLeft:number;
}
/**
 * Settle one finished fight. Fails closed (nothing changes) when the event is
 * not open, the account has no attempt left or the result is malformed.
 */
export function settleWorldBossAttemptV108(input:{event:WorldBossEventV108;world:WorldBossWorldV108;
 account:WorldBossAccountEventV108;camp:WorldBossCampV108;nowMs:number;result:WorldBossFightResultV108;
 chestRoll:WorldBossChestRollV108;
 /** Server-side only: this account tests the mode and has no attempt limit. */
 unlimitedAttempts?:boolean}):{world:WorldBossWorldV108;account:WorldBossAccountEventV108;receipt:WorldBossAttemptReceiptV108}{
 const {event,world,account,camp,nowMs,result}=input,unlimited=input.unlimitedAttempts===true;
 check(event,world,account,camp,nowMs);
 if(nowMs<event.startsAtMs||nowMs>=event.endsAtMs)fail('event_closed');
 if(worldBossAttemptsLeftV108(account,unlimited)<=0)fail('no_attempts_left');
 if(!result||!['armored','exposed','enraged'].includes(result.phase)||!Array.isArray(result.roles)||
  result.roles.length<1||result.roles.length>WORLD_BOSS_MAX_ROSTER_V108||
  !whole(result.survivors,WORLD_BOSS_MAX_ROSTER_V108)||result.survivors>result.roles.length||
  typeof input.chestRoll!=='function')fail('invalid_result');
 const ordinal=worldBossAttemptsUsedV108(account)+1;
 const creditedDamage=worldBossCreditedDamageV108(result.localBossHpLoss,result.matchedSubsetMaximum);
 const impact=worldBossImpactV108(creditedDamage,worldBossRosterBenchmarkV108(event.bossId,result.phase,result.roles));
 const worldHpDamage=Math.min(creditedDamage,world.remainingHp);
 const after:WorldBossWorldV108={eventId:world.eventId,remainingHp:world.remainingHp-worldHpDamage,revision:world.revision+1};
 const survived=result.survivors>=1,victory=survived||impact>=WORLD_BOSS_SIGILS_V108.victoryImpact;
 const attempt:WorldBossAttemptRecordV108={ordinal,phase:result.phase,roles:[...result.roles],creditedDamage,worldHpDamage,impact,survived,victory,
  worldHpBefore:world.remainingHp,worldHpAfter:after.remainingHp,settledAtMs:nowMs};
 // Attack payout first, so the cap can never swallow it behind a milestone.
 const attackSigils=victory?WORLD_BOSS_SIGILS_V108.attackVictory:WORLD_BOSS_SIGILS_V108.attackDefeat;
 const room=WORLD_BOSS_SIGILS_V108.eventCap-worldBossSigilsEarnedV108(account);
 const sigils=[...account.sigils];
 if(room>0&&ordinal<=WORLD_BOSS_ATTEMPTS_PER_EVENT_V108)sigils.push({key:'attack_'+ordinal,sigils:Math.min(attackSigils,room),atMs:nowMs});
 // Damage chests: one 10% roll per fixed slice of World Impact, at most three chests.
 const impactCents=Math.round((worldBossImpactTotalV108(account)+impact)*100);
 const crossed=Math.min(MAX_DAMAGE_ROLLS,Math.floor(impactCents/Math.round(WORLD_BOSS_CHESTS_V108.impactPerRoll*100)));
 const damageRolls=[...account.damageRolls],chests=[...account.chests];
 let wins=damageRolls.filter(r=>r.hit).length;
 for(let n=damageRolls.length+1;n<=crossed&&wins<WORLD_BOSS_CHESTS_V108.maxDamageChests;n++){
  const sourceKey=chestKey(account,'damage_'+n),roll=input.chestRoll(sourceKey);
  if(!whole(roll,WORLD_BOSS_CHESTS_V108.rollModulus-1))fail('invalid_chest_roll');
  const hit=roll<WORLD_BOSS_CHESTS_V108.damageChestChanceBps;
  damageRolls.push({ordinal:n,roll,hit});
  if(hit){wins++;chests.push({sourceKey,kind:'personal_damage',earnedAtMs:nowMs,opened:false});}
 }
 const next=applyStanding(event,after,boundAttempts({...account,attempts:[...account.attempts,attempt],sigils,chests,damageRolls}),camp,nowMs);
 const oldKeys=new Set(account.sigils.map(e=>e.key)),oldChests=new Set(account.chests.map(c=>c.sourceKey));
 return {world:after,account:next,receipt:{ordinal,phaseBefore:worldBossPhaseV108(event,world),phaseAfter:worldBossPhaseV108(event,after),
  creditedDamage,worldHpDamage,worldHpBefore:world.remainingHp,worldHpAfter:after.remainingHp,
  residualEcho:world.remainingHp===0,killingBlow:world.remainingHp>0&&after.remainingHp===0,
  impact,impactTotal:worldBossImpactTotalV108(next),survived,victory,
  sigilsEarned:next.sigils.filter(e=>!oldKeys.has(e.key)),sigilsTotal:worldBossSigilsEarnedV108(next),
  chestsEarned:next.chests.filter(c=>!oldChests.has(c.sourceKey)),
  damageRolls:damageRolls.slice(account.damageRolls.length),attemptsLeft:worldBossAttemptsLeftV108(next,unlimited)}};
}
/** Other accounts' committed damage moves the shared pool between your own attempts. */
export function applyWorldBossCommunityDamageV108(event:WorldBossEventV108,world:WorldBossWorldV108,damage:number):WorldBossWorldV108{
 if(!event||!world||world.eventId!==event.eventId||!whole(damage)||!whole(world.remainingHp))fail('invalid_state');
 return {eventId:world.eventId,remainingHp:Math.max(0,world.remainingHp-damage),revision:world.revision+1};
}
/** One War Supplies bundle: 5 Sigils, at most two per event. Resource consumption is the caller's transaction. */
export function donateWorldBossSuppliesV108(input:{event:WorldBossEventV108;world:WorldBossWorldV108;
 account:WorldBossAccountEventV108;camp:WorldBossCampV108;nowMs:number}):WorldBossAccountEventV108{
 const {event,world,account,camp,nowMs}=input;
 check(event,world,account,camp,nowMs);
 if(nowMs<event.startsAtMs||nowMs>=event.endsAtMs)fail('event_closed');
 if(account.donations>=WORLD_BOSS_SIGILS_V108.donationsPerEvent)fail('donation_cap');
 const donations=account.donations+1;
 const room=WORLD_BOSS_SIGILS_V108.eventCap-worldBossSigilsEarnedV108(account);
 const sigils=room>0?[...account.sigils,{key:'donation_'+donations,sigils:Math.min(WORLD_BOSS_SIGILS_V108.donation,room),atMs:nowMs}]:[...account.sigils];
 return applyStanding(event,world,{...account,donations,sigils},camp,nowMs);
}
/** Mark an earned chest as opened exactly once. The loot itself is resolved by the chest engine. */
export function markWorldBossChestOpenedV108(account:WorldBossAccountEventV108,sourceKey:string):WorldBossAccountEventV108{
 const chest=account.chests.find(c=>c.sourceKey===sourceKey);
 if(!chest)fail('unknown_chest');
 if(chest!.opened)fail('chest_already_opened');
 return {...account,chests:account.chests.map(c=>c.sourceKey===sourceKey?{...c,opened:true}:c)};
}
