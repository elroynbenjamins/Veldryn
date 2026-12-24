/**
 * World Boss V112 — sizing the shared health pool of one event.
 *
 * `worldMaxHp` is entered when an event is created. This module PROPOSES that number from how many accounts
 * can take part and how hard they are expected to hit; the owner confirms it. Nothing here reads a database
 * or creates an event: the activity numbers are handed in (see `supabase/ops/world-boss-sizing-*.sql`).
 *
 *   eligible accounts x participation x attempts each  =  expected attempts
 *   damage per attempt, per phase  =  MEASURED by fighting a sample of real saves (`measured`), or, without
 *                                     a sample, reference party damage (frozen benchmarks) x an assumed Impact
 *   pool  =  kill share x expected damage
 *
 * The first event has no turnout history, so participation, attempts and Impact are assumptions. From the
 * second event on they come from the previous event's real numbers (`worldBossAssumptionsFromPreviousV112`).
 */
import {WORLD_BOSS_BANDS_V108,WORLD_BOSS_IMPACT_CAP_V108,WORLD_BOSS_PARTY_LIMIT_V108,WORLD_BOSS_ROLE_BENCHMARKS_V108,
 type WorldBossRoleV108} from './world-boss-balance-v108';
import {WORLD_BOSS_ATTEMPTS_PER_EVENT_V108,WORLD_BOSS_PHASE_THRESHOLDS_BPS_V108,WORLD_BOSS_ROTATION_V108,
 type WorldBossIdV108,type WorldBossPhaseV108} from './world-boss-season-v108';

export const WORLD_BOSS_SIZING_VERSION_V112='wb_sizing_v112' as const;
export interface WorldBossSizingAssumptionsV112{
 /** Share of eligible accounts that attack at least once. */
 readonly participationRate:number;
 /** Attempts a participating account spends, of three. */
 readonly attemptsPerParticipant:number;
 /** Impact per attempt of a party at the boss's level band, and of one below it. */
 readonly onBandImpact:number;
 readonly underBandImpact:number;
 /** The boss falls once this share of the expected damage is dealt, so a turnout that much lower still kills it. */
 readonly killShare:number;
}
/** First-event assumptions. Balance values: the owner sets them; later events replace the first four with real numbers. */
export const WORLD_BOSS_SIZING_DEFAULTS_V112:WorldBossSizingAssumptionsV112={
 participationRate:.5,attemptsPerParticipant:2.4,onBandImpact:.9,underBandImpact:.3,killShare:.75};
/** A party counts as on band when its average level is within this many levels of the boss's band. */
export const WORLD_BOSS_SIZING_BAND_MARGIN_V112=5 as const;
/** The latest week and the four-week average may differ by this much before the proposal carries a warning. */
export const WORLD_BOSS_SIZING_TREND_TOLERANCE_V112=.25 as const;

export type WorldBossRoleMixV112=Readonly<Record<WorldBossRoleV108,number>>;
/** Class shares of the nine classes (three tanks, four damage, two supports), used when no real mix is known. */
export const WORLD_BOSS_SIZING_DEFAULT_ROLE_MIX_V112:WorldBossRoleMixV112={tank:3/9,damage:4/9,support:2/9};

export interface WorldBossSizingInputV112{
 readonly bossId:WorldBossIdV108;
 /** Accounts with two or more characters that played in the last seven days. */
 readonly eligibleAccounts:number;
 /** Share of those accounts that bring three characters; the rest bring two. */
 readonly partyOfThreeShare:number;
 /** Share of those accounts whose party is at the boss's level band. */
 readonly onBandShare:number;
 readonly roleMix?:WorldBossRoleMixV112;
 readonly assumptions?:Partial<WorldBossSizingAssumptionsV112>;
 /**
  * Damage per attempt measured by fighting a sample of real saves (`online/world-boss-measure-strength-v112.ts`).
  * When given it REPLACES the level-based estimate: party size, level, role mix and the two Impact assumptions
  * are then not used, because the sample already contains all of them, and gear and builds besides.
  */
 readonly measured?:{readonly damagePerAttempt:Readonly<Record<WorldBossPhaseV108,number>>;readonly averageImpact:number;
  /** Real damage of the previous event against the same measurement of it (tonics, War Camp, who really shows up). */
  readonly scale?:number};
}
export interface WorldBossSizingScenarioV112{
 /** Real turnout as a multiple of the expected one. */
 readonly turnout:number;
 readonly defeated:boolean;
 /** Share of the pool left when the event ends, in basis points. */
 readonly remainingBps:number;
 /** Share of all attempts spent when the boss falls; null when it survives. */
 readonly defeatedAfterShare:number|null;
}
export interface WorldBossSizingProposalV112{
 readonly version:typeof WORLD_BOSS_SIZING_VERSION_V112;
 readonly bossId:WorldBossIdV108;
 readonly assumptions:WorldBossSizingAssumptionsV112;
 readonly expectedParticipants:number;
 readonly expectedAttempts:number;
 readonly averageImpact:number;
 /** Where the damage per attempt comes from: fought sample saves, or the level-band estimate. */
 readonly strengthBasis:'measured'|'level_estimate';
 readonly damagePerAttempt:Readonly<Record<WorldBossPhaseV108,number>>;
 readonly expectedDamage:number;
 readonly worldMaxHp:number;
 readonly scenarios:readonly WorldBossSizingScenarioV112[];
}

const fail=(code:string):never=>{throw Error('world_boss_v112_sizing_'+code);};
const share=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1;
const PHASES:readonly WorldBossPhaseV108[]=['armored','exposed','enraged'];
const ROLES:readonly WorldBossRoleV108[]=['tank','damage','support'];
/** Share of the pool spent in each phase: Armored down to 70 %, Exposed down to 30 %, Enraged to zero. */
export const WORLD_BOSS_SIZING_PHASE_SHARES_V112:Readonly<Record<WorldBossPhaseV108,number>>={
 armored:1-WORLD_BOSS_PHASE_THRESHOLDS_BPS_V108[0]/10_000,
 exposed:(WORLD_BOSS_PHASE_THRESHOLDS_BPS_V108[0]-WORLD_BOSS_PHASE_THRESHOLDS_BPS_V108[1])/10_000,
 enraged:WORLD_BOSS_PHASE_THRESHOLDS_BPS_V108[1]/10_000};

function assumptionsOf(given?:Partial<WorldBossSizingAssumptionsV112>):WorldBossSizingAssumptionsV112{
 const a={...WORLD_BOSS_SIZING_DEFAULTS_V112,...Object.fromEntries(Object.entries(given??{}).filter(([,v])=>v!==undefined))};
 if(!share(a.participationRate)||a.participationRate===0||!share(a.killShare)||a.killShare===0||
  !Number.isFinite(a.attemptsPerParticipant)||a.attemptsPerParticipant<=0||a.attemptsPerParticipant>WORLD_BOSS_ATTEMPTS_PER_EVENT_V108||
  ![a.onBandImpact,a.underBandImpact].every(n=>Number.isFinite(n)&&n>0&&n<=WORLD_BOSS_IMPACT_CAP_V108))return fail('invalid_assumptions');
 return a;
}
function mixOf(given?:WorldBossRoleMixV112):WorldBossRoleMixV112{
 const mix=given??WORLD_BOSS_SIZING_DEFAULT_ROLE_MIX_V112,total=ROLES.reduce((n,r)=>n+mix[r],0);
 if(!ROLES.every(r=>Number.isFinite(mix[r])&&mix[r]>=0)||!(total>0))return fail('invalid_role_mix');
 return {tank:mix.tank/total,damage:mix.damage/total,support:mix.support/total};
}
/** Reference damage of one attempt at Impact 1.0: a party of `size` with the given role mix. */
export function worldBossSizingPartyBenchmarkV112(bossId:WorldBossIdV108,phase:WorldBossPhaseV108,size:number,roleMix?:WorldBossRoleMixV112):number{
 const row=WORLD_BOSS_ROLE_BENCHMARKS_V108[bossId]?.[phase]?.[size-1],mix=mixOf(roleMix);
 if(!row||size<2||size>WORLD_BOSS_PARTY_LIMIT_V108)return fail('invalid_party');
 return size*ROLES.reduce((n,r)=>n+mix[r]*row[r],0);
}
/** Impact an average attempt is expected to reach, from the share of parties at the boss's level band. */
export function worldBossSizingAverageImpactV112(onBandShare:number,assumptions?:Partial<WorldBossSizingAssumptionsV112>):number{
 const a=assumptionsOf(assumptions);
 if(!share(onBandShare))return fail('invalid_activity');
 return onBandShare*a.onBandImpact+(1-onBandShare)*a.underBandImpact;
}
/** Pool left after `attempts` attempts, walking the phases in order (each phase has its own damage per attempt). */
function poolAfter(worldMaxHp:number,attempts:number,damage:Readonly<Record<WorldBossPhaseV108,number>>):{remaining:number;used:number}{
 let left=attempts,remaining=worldMaxHp;
 for(const phase of PHASES){
  const pool=worldMaxHp*WORLD_BOSS_SIZING_PHASE_SHARES_V112[phase],needed=pool/damage[phase];
  if(left<needed)return {remaining:remaining-left*damage[phase],used:attempts};
  left-=needed;remaining-=pool;
 }
 return {remaining:0,used:attempts-left};
}
/** Round to three significant figures: the proposal is an estimate and should read as one. */
const round3=(n:number)=>{const unit=10**Math.max(0,Math.floor(Math.log10(Math.max(1,n)))-2);return Math.max(1,Math.round(n/unit)*unit);};

export function sizeWorldBossEventV112(input:WorldBossSizingInputV112):WorldBossSizingProposalV112{
 if(!input||!WORLD_BOSS_ROTATION_V108.includes(input.bossId)||!Number.isFinite(input.eligibleAccounts)||input.eligibleAccounts<1||
  input.eligibleAccounts>1e8||!share(input.partyOfThreeShare)||!share(input.onBandShare))return fail('invalid_activity');
 const assumptions=assumptionsOf(input.assumptions),m=input.measured,scale=m?.scale??1;
 if(m&&(!PHASES.every(phase=>Number.isFinite(m.damagePerAttempt?.[phase])&&m.damagePerAttempt[phase]>0)||!Number.isFinite(m.averageImpact)||
  m.averageImpact<0||!Number.isFinite(scale)||scale<.5||scale>2))return fail('invalid_strength');
 const averageImpact=m?Math.min(WORLD_BOSS_IMPACT_CAP_V108,m.averageImpact*scale):worldBossSizingAverageImpactV112(input.onBandShare,assumptions);
 const damagePerAttempt=Object.fromEntries(PHASES.map(phase=>[phase,Math.max(1,Math.round(m?m.damagePerAttempt[phase]*scale:averageImpact*(
  (1-input.partyOfThreeShare)*worldBossSizingPartyBenchmarkV112(input.bossId,phase,2,input.roleMix)+
  input.partyOfThreeShare*worldBossSizingPartyBenchmarkV112(input.bossId,phase,3,input.roleMix))))])) as Record<WorldBossPhaseV108,number>;
 const expectedParticipants=input.eligibleAccounts*assumptions.participationRate;
 const expectedAttempts=expectedParticipants*assumptions.attemptsPerParticipant;
 // A pool P takes P x sum(share / damage) attempts, so the attempts on hand are worth this much damage.
 const expectedDamage=expectedAttempts/PHASES.reduce((n,phase)=>n+WORLD_BOSS_SIZING_PHASE_SHARES_V112[phase]/damagePerAttempt[phase],0);
 const worldMaxHp=round3(assumptions.killShare*expectedDamage);
 if(worldMaxHp>1e13)return fail('pool_too_large');
 const scenarios=[.5,.75,1,1.5,2].map(turnout=>{
  const all=expectedAttempts*turnout,after=poolAfter(worldMaxHp,all,damagePerAttempt),defeated=after.remaining<=0;
  return {turnout,defeated,remainingBps:Math.max(0,Math.ceil(after.remaining*10_000/worldMaxHp)),
   defeatedAfterShare:defeated?Math.round(after.used/all*100)/100:null};
 });
 return {version:WORLD_BOSS_SIZING_VERSION_V112,bossId:input.bossId,assumptions,expectedParticipants:Math.round(expectedParticipants),
  expectedAttempts:Math.round(expectedAttempts),averageImpact:Math.round(averageImpact*100)/100,strengthBasis:m?'measured':'level_estimate',damagePerAttempt,
  expectedDamage:Math.round(expectedDamage),worldMaxHp,scenarios};
}

/** What `supabase/ops/world-boss-sizing-activity-preview.sql` returns. Counts only; no account is named. */
export interface WorldBossSizingActivityV112{
 /** Eligible accounts (two or more characters) active in each of the last four seven-day windows, latest first. */
 readonly weeklyEligible:readonly number[];
 /** Of the latest week's eligible accounts: how many hold three or more characters. */
 readonly partyOfThree:number;
 /** Of the latest week's eligible accounts: count by the party's average level, in steps of five (key = lower bound). */
 readonly levelBuckets:Readonly<Record<string,number>>;
 /** Class of every party character of the latest week's eligible accounts. */
 readonly classes:Readonly<Record<string,number>>;
}
export interface WorldBossSizingActivitySummaryV112{
 readonly eligibleAccounts:number;readonly partyOfThreeShare:number;readonly onBandShare:number;readonly roleMix:WorldBossRoleMixV112;
 readonly fourWeekAverage:number;
 /** Set when the latest week and the four-week average disagree: look before trusting either. */
 readonly trendWarning:boolean;
}
const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
export function summariseWorldBossActivityV112(raw:WorldBossSizingActivityV112,bossId:WorldBossIdV108,
 roleOf:(classId:string)=>WorldBossRoleV108):WorldBossSizingActivitySummaryV112{
 const band=WORLD_BOSS_BANDS_V108[bossId];
 if(!band||!raw||!Array.isArray(raw.weeklyEligible)||raw.weeklyEligible.length<1||!raw.weeklyEligible.every(count)||!count(raw.partyOfThree)||
  !raw.levelBuckets||!raw.classes||!Object.values(raw.levelBuckets).every(count)||!Object.values(raw.classes).every(count))return fail('invalid_activity');
 const eligibleAccounts=raw.weeklyEligible[0];
 if(eligibleAccounts<1||raw.partyOfThree>eligibleAccounts)return fail('invalid_activity');
 const bucketed=Object.values(raw.levelBuckets).reduce((n,v)=>n+v,0);
 // A bucket holds five levels from its lower bound; it is on band when all of it is within the margin.
 const onBand=Object.entries(raw.levelBuckets).reduce((n,[low,v])=>n+(Number(low)>=band.level-WORLD_BOSS_SIZING_BAND_MARGIN_V112?v:0),0);
 const mix:Record<WorldBossRoleV108,number>={tank:0,damage:0,support:0};
 for(const [classId,n] of Object.entries(raw.classes))mix[roleOf(classId)]+=n;
 const known=ROLES.reduce((n,r)=>n+mix[r],0);
 const fourWeekAverage=raw.weeklyEligible.reduce((n,v)=>n+v,0)/raw.weeklyEligible.length;
 return {eligibleAccounts,partyOfThreeShare:raw.partyOfThree/eligibleAccounts,onBandShare:bucketed?onBand/bucketed:0,
  roleMix:known?mixOf(mix):WORLD_BOSS_SIZING_DEFAULT_ROLE_MIX_V112,fourWeekAverage:Math.round(fourWeekAverage),
  trendWarning:Math.abs(eligibleAccounts-fourWeekAverage)>WORLD_BOSS_SIZING_TREND_TOLERANCE_V112*Math.max(1,fourWeekAverage)};
}

/** What `supabase/ops/world-boss-sizing-previous-event-preview.sql` returns for the event that ended last. */
export interface WorldBossSizingPreviousEventV112{
 readonly eventId:string;readonly bossId:WorldBossIdV108;
 readonly worldMaxHp:number;readonly remainingHp:number;
 readonly participants:number;readonly attempts:number;
 /** Sum of every participant's Impact. */
 readonly impact:number;
 /** Sum of every participant's credited damage. */
 readonly creditedDamage?:number;
 /** Eligible accounts in the seven days before that event started; null when those days are no longer stored. */
 readonly eligibleBefore:number|null;
}
/**
 * Real turnout replaces the first-event guesses. Participation and attempts carry over as measured. Impact does
 * not carry over directly (the next boss sits at another level band), so the two Impact assumptions are scaled
 * by how far the previous event's real Impact was from what the same assumptions predicted for it.
 */
export function worldBossAssumptionsFromPreviousV112(previous:WorldBossSizingPreviousEventV112,
 predicted:{eligibleAccounts:number;averageImpact:number},base?:Partial<WorldBossSizingAssumptionsV112>):WorldBossSizingAssumptionsV112{
 const a=assumptionsOf(base);
 if(!previous||!count(previous.participants)||previous.participants<1||!count(previous.attempts)||previous.attempts<previous.participants||
  previous.attempts>previous.participants*WORLD_BOSS_ATTEMPTS_PER_EVENT_V108||!Number.isFinite(previous.impact)||previous.impact<0||
  !(predicted.eligibleAccounts>=1)||!(predicted.averageImpact>0))return fail('invalid_previous_event');
 const eligible=previous.eligibleBefore&&previous.eligibleBefore>=1?previous.eligibleBefore:predicted.eligibleAccounts;
 // Held inside a factor of two: one unusual event must not swing the next pool further than that.
 const scale=Math.min(2,Math.max(.5,previous.impact/previous.attempts/predicted.averageImpact));
 const impact=(n:number)=>Math.round(Math.min(WORLD_BOSS_IMPACT_CAP_V108,Math.max(.05,n*scale))*100)/100;
 return {participationRate:Math.round(Math.min(1,Math.max(.01,previous.participants/eligible))*1000)/1000,
  attemptsPerParticipant:Math.round(previous.attempts/previous.participants*100)/100,
  onBandImpact:impact(a.onBandImpact),underBandImpact:impact(a.underBandImpact),killShare:a.killShare};
}

/** What `online/world-boss-measure-strength-v112.ts` writes: a sample of real parties fought on the engine. Averages only. */
export const WORLD_BOSS_SIZING_STRENGTH_SCHEMA_V112='wb_sizing_strength_v112' as const;
export interface WorldBossSizingBossStrengthV112{
 readonly damagePerAttempt:Readonly<Record<WorldBossPhaseV108,{readonly mean:number;readonly p10:number;readonly median:number;readonly p90:number}>>;
 readonly averageImpact:number;
}
export interface WorldBossSizingStrengthV112{
 readonly schema:typeof WORLD_BOSS_SIZING_STRENGTH_SCHEMA_V112;
 readonly measuredParties:number;
 /** Saves that could not be compiled into a party, and saves with a single character (outside the audience). */
 readonly skippedSaves:number;readonly singleCharacterSaves:number;
 readonly averagePartySize:number;readonly averageCombatPower:number;readonly averageLevel:number;
 readonly bosses:Readonly<Partial<Record<WorldBossIdV108,WorldBossSizingBossStrengthV112>>>;
}
/** Fewer measured parties than this and the averages are too noisy to size an event on without a warning. */
export const WORLD_BOSS_SIZING_MIN_SAMPLE_V112=30 as const;
export function worldBossMeasuredStrengthV112(strength:WorldBossSizingStrengthV112,bossId:WorldBossIdV108):
 {damagePerAttempt:Record<WorldBossPhaseV108,number>;averageImpact:number}{
 const boss=strength?.schema===WORLD_BOSS_SIZING_STRENGTH_SCHEMA_V112?strength.bosses?.[bossId]:undefined;
 if(!boss||!count(strength.measuredParties)||strength.measuredParties<1||
  !PHASES.every(phase=>Number.isFinite(boss.damagePerAttempt?.[phase]?.mean)&&boss.damagePerAttempt[phase].mean>0))return fail('invalid_strength');
 return {damagePerAttempt:{armored:boss.damagePerAttempt.armored.mean,exposed:boss.damagePerAttempt.exposed.mean,enraged:boss.damagePerAttempt.enraged.mean},
  averageImpact:boss.averageImpact};
}
/**
 * How the previous event's real damage per attempt compares with the measurement of that same boss. The
 * measurement fights without a tonic or the War Camp and samples every eligible account, so the real figure
 * differs; the ratio carries that difference to the next boss. Held inside a factor of two.
 */
export function worldBossStrengthScaleFromPreviousV112(previous:WorldBossSizingPreviousEventV112,
 measuredPrevious:{damagePerAttempt:Readonly<Record<WorldBossPhaseV108,number>>}):number{
 if(!previous||!count(previous.attempts)||previous.attempts<1||!Number.isFinite(previous.creditedDamage)||(previous.creditedDamage as number)<0)
  return fail('invalid_previous_event');
 // The same phase weighting the pool uses: attempts are spread over the phases by how long each one lasts.
 const predicted=1/PHASES.reduce((n,phase)=>n+WORLD_BOSS_SIZING_PHASE_SHARES_V112[phase]/measuredPrevious.damagePerAttempt[phase],0);
 if(!(predicted>0))return fail('invalid_strength');
 return Math.round(Math.min(2,Math.max(.5,(previous.creditedDamage as number)/previous.attempts/predicted))*100)/100;
}
