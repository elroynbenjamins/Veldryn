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
 * Since V111 every number is on the compact Combat 2.0 scale of the registered
 * World Boss combat policy (`world-boss-combat-policy-v111`): the same class
 * stats and gear budgets the regional story bosses are balanced on. The bands
 * follow the 2.0 regions: Asterfall 25 / T2, Sunscar 45 / T4, Frostmarch 60 / T5.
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
 readonly tier:2|4|5;
 /** Attack power in the Exposed (neutral) phase. */
 readonly attackPower:number;
 readonly defense:number;
 /** Local Guard pool, separate from HP. */
 readonly guardMax:number;
}
/**
 * Tuned so that the reference party in the common preparation (common, quality
 * 50, on-band tier) holds Armored and Exposed with everyone standing, falls
 * late in Enraged, and a strong build (rare, quality 75) survives Enraged.
 */
export const WORLD_BOSS_BANDS_V108:Readonly<Record<WorldBossReviewId,WorldBossBandV108>>={
 hollowroot:{level:25,tier:2,attackPower:54,defense:27,guardMax:600},
 sunscar:{level:45,tier:4,attackPower:84,defense:40,guardMax:1000},
 frostmarch:{level:60,tier:5,attackPower:104,defense:50,guardMax:1200},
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
export const WORLD_BOSS_ROSTER_PRESSURE_V108:readonly [number,number,number]=[0.3,0.65,1];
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
 const stats:CombatStats={maxHp:LOCAL_HP,attackPower:Math.round(band.attackPower*p.attack*WORLD_BOSS_ROSTER_PRESSURE_V108[sizeIndex(rosterSize)]*pressure*100)/100,healingPower:0,
  defense:Math.round(band.defense*p.defense),accuracy:450,evasion:200,critChance:.05,critMultiplier:1.5,haste:0};
 return {bossId,phase,level:band.level,stats,localShieldAmount:0};
}
/**
 * Defense constant of the compact Combat 2.0 scale: mitigation = defense / (defense + constant).
 * The engine's default (1200) belongs to the old large-number scale and would make
 * every compact defense value worth under 10 %. 30 + 2 x level is the constant the
 * compact class and Forge calibration uses; it is fixed per boss, never per attacker.
 */
export function worldBossMitigationConstantV108(bossId:WorldBossReviewId):number{
 const band=WORLD_BOSS_BANDS_V108[bossId];
 if(!band)throw Error('world_boss_v108_unknown_profile');
 return 30+2*band.level;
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
 * two or three (index 0..2), measured on the engine in the common preparation
 * (solo; tank+damage and damage+support; tank+damage+support) and frozen here.
 * The V108 balance test regenerates and compares every cell.
 */
export const WORLD_BOSS_ROLE_BENCHMARKS_V108:Readonly<Record<WorldBossReviewId,Readonly<Record<WorldBossReviewPhase,
 readonly [WorldBossRoleBenchmarkV108,WorldBossRoleBenchmarkV108,WorldBossRoleBenchmarkV108]>>>>={
 hollowroot:{
  armored:[{tank:730,damage:4970,support:920},{tank:880,damage:6220,support:1160},{tank:870,damage:6070,support:1050}],
  exposed:[{tank:880,damage:4460,support:1090},{tank:940,damage:6390,support:1230},{tank:910,damage:6740,support:1240}],
  enraged:[{tank:990,damage:3470,support:1120},{tank:700,damage:4120,support:1270},{tank:590,damage:4190,support:900}],
 },
 sunscar:{
  armored:[{tank:1080,damage:8800,support:1550},{tank:1390,damage:10580,support:1820},{tank:1350,damage:9970,support:1700}],
  exposed:[{tank:1340,damage:7860,support:1880},{tank:1530,damage:10900,support:1980},{tank:1490,damage:11780,support:2010}],
  enraged:[{tank:1480,damage:5870,support:2040},{tank:1060,damage:6800,support:2140},{tank:990,damage:8480,support:1660}],
 },
 frostmarch:{
  armored:[{tank:750,damage:10080,support:990},{tank:1120,damage:13480,support:1460},{tank:1070,damage:17350,support:1460}],
  exposed:[{tank:980,damage:11230,support:1300},{tank:1140,damage:14270,support:1640},{tank:1260,damage:18810,support:1760}],
  enraged:[{tank:1150,damage:7800,support:1450},{tank:910,damage:8400,support:1610},{tank:820,damage:11460,support:1530}],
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
