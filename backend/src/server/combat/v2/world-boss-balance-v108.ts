/**
 * Hidden World Boss V108 — balance policy for an account raid of ONE to THREE
 * of the player's own characters, fought on the shared Combat 2.0 engine.
 *
 * Design intent (owner direction, 6 December 2026):
 *  - A party is 1-3 owned characters. Two or three is the expected party; a
 *    single character must still be able to take part and earn rewards.
 *  - The boss is a FIXED threat per boss and worldwide phase. It never scales
 *    to the attackers, so better builds and better parties matter.
 *  - One attempt is one fixed-length fight. The local boss cannot die; damage
 *    dealt before the party falls (or the fight ends) is the contribution.
 *
 * Every number here is a hidden candidate measured by
 * `__tests__/world-boss-balance-v108.ts`; nothing is live and nothing pays.
 */
import type {CombatStats} from '../types';
import type {WorldBossAuthoredProfileReviewV2,WorldBossReviewId,WorldBossReviewPhase} from './world-boss-authored-review';

export const WORLD_BOSS_BALANCE_V108_LIVE=false as const;
export const WORLD_BOSS_BALANCE_VERSION_V108='wb_balance_v108' as const;
export const WORLD_BOSS_MAX_ROSTER_V108=3 as const;
/** One attempt: 90 seconds of engine time at 100 ms ticks. Never shown to the player (V58). */
export const WORLD_BOSS_ATTEMPT_DURATION_MS_V108=90_000 as const;
export const WORLD_BOSS_TICK_MS_V108=100 as const;

export interface WorldBossBandV108{
 /** Region level band the boss is authored for; also the fixture level of an on-band character. */
 readonly level:number;
 readonly tier:2|3|4;
 /** Attack power in the Exposed (neutral) phase. */
 readonly attackPower:number;
 readonly defense:number;
 /** Local Guard pool, separate from HP. */
 readonly guardMax:number;
}
/**
 * Attack power grows faster than level because higher gear tiers add more
 * mitigation: these values give the same party similar survival in every region.
 */
export const WORLD_BOSS_BANDS_V108:Readonly<Record<WorldBossReviewId,WorldBossBandV108>>={
 hollowroot:{level:25,tier:2,attackPower:900,defense:420,guardMax:6_000},
 sunscar:{level:40,tier:3,attackPower:1_656,defense:670,guardMax:9_600},
 frostmarch:{level:60,tier:4,attackPower:3_132,defense:1_000,guardMax:14_400},
};
/**
 * Phase identity: Armored is the safest but the Guard is full and the boss
 * takes less; Exposed is neutral; Enraged hits hardest but is easiest to hurt.
 */
export const WORLD_BOSS_PHASES_V108:Readonly<Record<WorldBossReviewPhase,{attack:number;defense:number;localShieldShare:number}>>={
 armored:{attack:.85,defense:1.35,localShieldShare:1},
 exposed:{attack:1,defense:1,localShieldShare:.5},
 enraged:{attack:1.22,defense:.8,localShieldShare:.5},
};
/**
 * Threat scales with PARTY SIZE only (never with gear, level or class): a lone
 * character faces a lighter boss and a smaller Guard than a full party of
 * three, so every party size is under comparable pressure.
 */
export const WORLD_BOSS_ROSTER_PRESSURE_V108:readonly [number,number,number]=[.4,.75,1];
export const WORLD_BOSS_ROSTER_GUARD_V108:readonly [number,number,number]=[.34,.67,1];
const sizeIndex=(rosterSize:number)=>{
 if(!Number.isSafeInteger(rosterSize)||rosterSize<1||rosterSize>WORLD_BOSS_MAX_ROSTER_V108)throw Error('world_boss_v108_invalid_roster_size');
 return rosterSize-1;
};
/** Local HP is a slice of the world pool large enough that no party can empty it in one attempt. */
const LOCAL_HP=50_000_000;

export function worldBossLocalProfileV108(bossId:WorldBossReviewId,phase:WorldBossReviewPhase,
 rosterSize:number,pressure=1):WorldBossAuthoredProfileReviewV2{
 const band=WORLD_BOSS_BANDS_V108[bossId],p=WORLD_BOSS_PHASES_V108[phase];
 if(!band||!p||!Number.isFinite(pressure)||pressure<=0||pressure>10)throw Error('world_boss_v108_unknown_profile');
 const stats:CombatStats={maxHp:LOCAL_HP,attackPower:Math.round(band.attackPower*p.attack*WORLD_BOSS_ROSTER_PRESSURE_V108[sizeIndex(rosterSize)]*pressure),healingPower:0,
  defense:Math.round(band.defense*p.defense),accuracy:1600,evasion:100,critChance:.05,critMultiplier:1.5,haste:0};
 return {bossId,phase,level:band.level,stats,localShieldAmount:0};
}
export function worldBossGuardMaxV108(bossId:WorldBossReviewId,rosterSize:number):number{
 const band=WORLD_BOSS_BANDS_V108[bossId];
 if(!band)throw Error('world_boss_v108_unknown_profile');
 return Math.round(band.guardMax*WORLD_BOSS_ROSTER_GUARD_V108[sizeIndex(rosterSize)]);
}

/**
 * World HP credit for one attempt.
 *
 * The party fights ONE boss together, so its local HP loss is already a party
 * total. Credit is that total, floored by the best result any smaller subset
 * of the same frozen characters achieved under the same seed: bringing an
 * extra character can never lower what the account is credited with.
 */
export function worldBossCreditedDamageV108(fullRosterLocalHpLoss:number,matchedSubsetMaximum:number):number{
 if(![fullRosterLocalHpLoss,matchedSubsetMaximum].every(n=>Number.isFinite(n)&&n>=0&&n<=1e12)||
  matchedSubsetMaximum<fullRosterLocalHpLoss-1e-6)throw Error('world_boss_v108_invalid_credit');
 return Math.floor(matchedSubsetMaximum);
}

/**
 * World Impact per attempt: credited damage against the benchmark for the
 * SAME boss, phase and roster size, clamped to 0..1.4 (design v2 section 5).
 * Normalising by roster size keeps the Sigil milestones equally reachable for
 * a one-character account and a three-character account.
 */
export const WORLD_BOSS_IMPACT_CAP_V108=1.4 as const;
export type WorldBossRoleV108='tank'|'damage'|'support';
export type WorldBossRoleBenchmarkV108=Readonly<Record<WorldBossRoleV108,number>>;
/**
 * Reference HP damage ONE character of each role contributes in a party of one,
 * two or three (index 0..2), measured on the engine with on-band common gear
 * (solo; tank+damage and damage+support; tank+damage+support) and frozen here.
 * The V108 balance test regenerates and compares every cell.
 */
export const WORLD_BOSS_ROLE_BENCHMARKS_V108:Readonly<Record<WorldBossReviewId,Readonly<Record<WorldBossReviewPhase,
 readonly [WorldBossRoleBenchmarkV108,WorldBossRoleBenchmarkV108,WorldBossRoleBenchmarkV108]>>>>={
 hollowroot:{
  armored:[{tank:8400,damage:26300,support:4800},{tank:8900,damage:56500,support:6600},{tank:10700,damage:57800,support:6500}],
  exposed:[{tank:10000,damage:23500,support:6100},{tank:8300,damage:53000,support:7700},{tank:11200,damage:68300,support:7300}],
  enraged:[{tank:12100,damage:20200,support:7200},{tank:5900,damage:28300,support:7800},{tank:8700,damage:53600,support:7600}],
 },
 sunscar:{
  armored:[{tank:10500,damage:31800,support:6100},{tank:13200,damage:74200,support:8500},{tank:12200,damage:75200,support:8100}],
  exposed:[{tank:13600,damage:37400,support:8900},{tank:14400,damage:66700,support:10200},{tank:15200,damage:81000,support:10100}],
  enraged:[{tank:14900,damage:23300,support:9500},{tank:9000,damage:57500,support:11100},{tank:15900,damage:93100,support:11000}],
 },
 frostmarch:{
  armored:[{tank:10800,damage:40200,support:6700},{tank:14300,damage:87200,support:11100},{tank:14000,damage:82400,support:11000}],
  exposed:[{tank:15500,damage:45000,support:10500},{tank:17500,damage:101000,support:13800},{tank:17300,damage:103300,support:13600}],
  enraged:[{tank:19100,damage:43200,support:12700},{tank:12400,damage:83900,support:14200},{tank:19300,damage:112200,support:14100}],
 },
};
/** Impact benchmark of a roster: the sum of its members' role references at that party size. */
export function worldBossRosterBenchmarkV108(bossId:WorldBossReviewId,phase:WorldBossReviewPhase,roles:readonly WorldBossRoleV108[]):number{
 const row=WORLD_BOSS_ROLE_BENCHMARKS_V108[bossId]?.[phase]?.[sizeIndex(roles.length)];
 if(!row||roles.some(role=>!(role in row)))throw Error('world_boss_v108_unknown_profile');
 return roles.reduce((sum,role)=>sum+row[role],0);
}
export function worldBossImpactV108(creditedDamage:number,benchmark:number):number{
 if(!Number.isFinite(creditedDamage)||creditedDamage<0||!Number.isFinite(benchmark)||benchmark<=0)
  throw Error('world_boss_v108_invalid_impact');
 return Math.round(Math.min(WORLD_BOSS_IMPACT_CAP_V108,creditedDamage/benchmark)*100)/100;
}
