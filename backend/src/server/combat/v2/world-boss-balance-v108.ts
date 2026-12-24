/**
 * World Boss balance — an account raid of ALL of the player's own characters
 * (one to five), fought on the shared combat engine with their real gear,
 * sets, gems and companions, and one tonic shared by the whole party.
 *
 * Design intent (owner direction, 6 and 21 December 2026):
 *  - A party is every character the account owns. A single character must
 *    still be able to take part and earn rewards.
 *  - The boss is a FIXED threat per boss and worldwide phase. It never scales
 *    to the attackers' gear, level or class, so better builds matter. It does
 *    scale with PARTY SIZE, so every account is under comparable pressure.
 *  - One attempt is one fixed-length fight. The local boss cannot die; damage
 *    dealt before the party falls (or the fight ends) is the contribution.
 *
 * Since V112 the numbers are on the LIVE character scale: the stats the
 * co-op loadout deriver gives a saved character (the same numbers dungeons
 * run on, before any level synchronisation). The bands follow the 2.0 regions:
 * Asterfall 25 / T2, Sunscar 45 / T4, Frostmarch 60 / T5. Every band is
 * authored against the on-band reference character (live Equipment 2.0,
 * Common, quality 50) and measured by `online/tests/world-boss-balance-v112.ts`.
 */
import type {CombatStats} from '../types';
import type {WorldBossAuthoredProfileReviewV2,WorldBossReviewId,WorldBossReviewPhase} from './world-boss-authored-review';

export const WORLD_BOSS_BALANCE_VERSION_V108='wb_balance_v112' as const;
/** Every character an account can own (three since 2.0; older accounts hold up to five). */
export const WORLD_BOSS_MAX_ROSTER_V108=5 as const;
/**
 * How many characters fight in one attempt for now. The engine and the benchmarks cover parties up to
 * WORLD_BOSS_MAX_ROSTER_V108, so raising this later is this one number.
 */
export const WORLD_BOSS_PARTY_LIMIT_V108=3 as const;
/** One attempt: 90 seconds of engine time at 100 ms ticks. Never shown to the player (V58). */
export const WORLD_BOSS_ATTEMPT_DURATION_MS_V108=90_000 as const;
export const WORLD_BOSS_TICK_MS_V108=100 as const;

export interface WorldBossBandV108{
 /** Region level band the boss is authored for; also the level of an on-band reference character. */
 readonly level:number;
 readonly tier:2|4|5;
 /** Attack power in the Exposed (neutral) phase against a party of three. */
 readonly attackPower:number;
 /**
  * Attack multiplier by party size (index = size - 1; three characters = 1). Threat scales with PARTY SIZE only,
  * never with gear, level or class. A lone character has no healer and faces a far lighter boss; from two
  * characters on the party can sustain itself and the boss hits accordingly.
  */
 readonly pressure:readonly number[];
 readonly defense:number;
 readonly accuracy:number;
 readonly evasion:number;
 /** Local Guard pool for a party of three, separate from HP. */
 readonly guardMax:number;
 /** mitigation = defense / (defense + constant), for both sides of this fight. */
 readonly mitigationConstant:number;
 /** hit chance = 75 % + (accuracy - evasion) / scale, for both sides of this fight. */
 readonly accuracyScale:number;
}
/**
 * Tuned so that the on-band reference party (tank, damage, support) holds
 * Armored and Exposed with everyone standing and is worn down late in Enraged.
 * The two constants put the reference tank near 55 % mitigation and a damage
 * dealer near 30 %, the shape the dungeon calibration uses at its own scale.
 */
export const WORLD_BOSS_BANDS_V108:Readonly<Record<WorldBossReviewId,WorldBossBandV108>>={
 hollowroot:{level:25,tier:2,attackPower:1500,pressure:[0.14,0.76,1.36,1.28,1.71],defense:1700,accuracy:440,evasion:700,guardMax:60_000,mitigationConstant:5_000,accuracyScale:1_736},
 sunscar:{level:45,tier:4,attackPower:5000,pressure:[0.094,0.6,2.28,2.09,2.75],defense:6300,accuracy:880,evasion:1450,guardMax:220_000,mitigationConstant:19_000,accuracyScale:3_416},
 frostmarch:{level:60,tier:5,attackPower:8500,pressure:[0.096,0.585,1.9,1.67,2],defense:10300,accuracy:1200,evasion:2000,guardMax:400_000,mitigationConstant:31_000,accuracyScale:4_648},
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
 * Share of a hit that still reaches the boss while its Guard stands. Without it a party that cannot
 * break the Guard (under-level, lightly geared) would deal exactly nothing.
 */
export const WORLD_BOSS_GUARD_PASS_THROUGH_V108=.35 as const;
/** The Guard grows with the party, so every party size breaks it at a comparable pace. Index = party size - 1. */
export const WORLD_BOSS_ROSTER_GUARD_V108:readonly number[]=[.34,.67,1,1.33,1.67];
const sizeIndex=(rosterSize:number)=>{
 if(!Number.isSafeInteger(rosterSize)||rosterSize<1||rosterSize>WORLD_BOSS_MAX_ROSTER_V108)throw Error('world_boss_v108_invalid_roster_size');
 return rosterSize-1;
};
/** Local HP is a slice of the world pool large enough that no party can empty it in one attempt. */
const LOCAL_HP=5_000_000_000;

export function worldBossLocalProfileV108(bossId:WorldBossReviewId,phase:WorldBossReviewPhase,
 rosterSize:number,pressure=1):WorldBossAuthoredProfileReviewV2{
 const band=WORLD_BOSS_BANDS_V108[bossId],p=WORLD_BOSS_PHASES_V108[phase];
 if(!band||!p||!Number.isFinite(pressure)||pressure<=0||pressure>10)throw Error('world_boss_v108_unknown_profile');
 const stats:CombatStats={maxHp:LOCAL_HP,attackPower:Math.round(band.attackPower*p.attack*band.pressure[sizeIndex(rosterSize)]*pressure*100)/100,healingPower:0,
  defense:Math.round(band.defense*p.defense),accuracy:band.accuracy,evasion:band.evasion,critChance:.05,critMultiplier:1.5,haste:0};
 return {bossId,phase,level:band.level,stats,localShieldAmount:0};
}
/** Fixed per boss, never per attacker: the constant the on-band reference character is measured with. */
export function worldBossMitigationConstantV108(bossId:WorldBossReviewId):number{
 const band=WORLD_BOSS_BANDS_V108[bossId];
 if(!band)throw Error('world_boss_v108_unknown_profile');
 return band.mitigationConstant;
}
export function worldBossAccuracyScaleV108(bossId:WorldBossReviewId):number{
 const band=WORLD_BOSS_BANDS_V108[bossId];
 if(!band)throw Error('world_boss_v108_unknown_profile');
 return band.accuracyScale;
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
 * Reference HP damage ONE character of each role contributes in a party of one
 * to five (index 0..4), measured on the engine with on-band reference characters
 * and frozen here. `online/tests/world-boss-balance-v112.ts` regenerates and
 * compares every cell (WB_WRITE_BENCHMARKS=1 rewrites the block below).
 */
export const WORLD_BOSS_ROLE_BENCHMARKS_V108:Readonly<Record<WorldBossReviewId,Readonly<Record<WorldBossReviewPhase,
 readonly WorldBossRoleBenchmarkV108[]>>>>={
 // BENCHMARKS:BEGIN
 hollowroot:{
  armored:[{tank:30327,damage:119244,support:41501},{tank:33305,damage:161057,support:48153},{tank:38619,damage:154028,support:47246},{tank:43078,damage:160659,support:52203},{tank:41803,damage:159821,support:51186}],
  exposed:[{tank:41641,damage:130386,support:52798},{tank:44295,damage:186075,support:55723},{tank:46082,damage:184384,support:55646},{tank:50134,damage:186688,support:60573},{tank:49641,damage:186913,support:60885}],
  enraged:[{tank:43778,damage:91034,support:56031},{tank:46638,damage:103402,support:59184},{tank:48917,damage:194089,support:58033},{tank:45709,damage:182024,support:63902},{tank:52624,damage:198468,support:64069}],
 },
 sunscar:{
  armored:[{tank:104736,damage:429401,support:145584},{tank:115705,damage:567773,support:174695},{tank:134246,damage:552247,support:164896},{tank:149433,damage:575400,support:183389},{tank:144920,damage:568352,support:184520}],
  exposed:[{tank:141405,damage:460618,support:185997},{tank:150049,damage:672397,support:202364},{tank:153918,damage:632560,support:197610},{tank:167861,damage:675592,support:216030},{tank:168636,damage:671404,support:217094}],
  enraged:[{tank:148610,damage:305965,support:200016},{tank:157297,damage:566610,support:213083},{tank:161602,damage:681394,support:208347},{tank:159720,damage:656126,support:218249},{tank:169084,damage:682709,support:224996}],
 },
 frostmarch:{
  armored:[{tank:160206,damage:715667,support:253085},{tank:183501,damage:995008,support:298370},{tank:217303,damage:942067,support:285455},{tank:245803,damage:988540,support:316900},{tank:236977,damage:961057,support:320516}],
  exposed:[{tank:230753,damage:777931,support:331224},{tank:247729,damage:1165592,support:349260},{tank:265974,damage:1123095,support:345823},{tank:284670,damage:1160063,support:371072},{tank:284303,damage:1136657,support:377216}],
  enraged:[{tank:239425,damage:577953,support:346833},{tank:257805,damage:1078015,support:368321},{tank:276154,damage:700819,support:365429},{tank:261116,damage:1166382,support:396302},{tank:268283,damage:1043895,support:390939}],
 },
 // BENCHMARKS:END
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
