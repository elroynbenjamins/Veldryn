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
  armored:[{tank:30327,damage:142921,support:48238},{tank:33918,damage:194079,support:55139},{tank:39717,damage:184701,support:54514},{tank:43539,damage:192979,support:59108},{tank:43157,damage:190629,support:55566}],
  exposed:[{tank:41641,damage:154556,support:60102},{tank:44612,damage:220496,support:63658},{tank:46077,damage:219818,support:62794},{tank:49945,damage:222028,support:68298},{tank:50173,damage:220995,support:65531}],
  enraged:[{tank:43778,damage:108168,support:63758},{tank:46832,damage:213020,support:66805},{tank:49193,damage:230407,support:66043},{tank:52604,damage:236822,support:72160},{tank:53222,damage:234869,support:68838}],
 },
 sunscar:{
  armored:[{tank:104736,damage:524218,support:172151},{tank:117957,damage:697099,support:200228},{tank:136716,damage:674996,support:193101},{tank:151883,damage:705157,support:210844},{tank:141944,damage:673107,support:201208}],
  exposed:[{tank:141405,damage:555563,support:214229},{tank:151484,damage:811118,support:230467},{tank:161937,damage:777559,support:227022},{tank:169609,damage:814730,support:247636},{tank:171427,damage:809057,support:236076}],
  enraged:[{tank:148610,damage:370035,support:230367},{tank:158644,damage:788506,support:243121},{tank:168583,damage:836413,support:243194},{tank:179923,damage:861544,support:262035},{tank:169646,damage:825896,support:243078}],
 },
 frostmarch:{
  armored:[{tank:160206,damage:876422,support:298972},{tank:190473,damage:1222742,support:341585},{tank:223637,damage:1159406,support:333354},{tank:247886,damage:1211901,support:364986},{tank:242908,damage:1178982,support:350669}],
  exposed:[{tank:230753,damage:940707,support:380280},{tank:251921,damage:1405362,support:405150},{tank:268196,damage:1361449,support:386429},{tank:290079,damage:1401370,support:425751},{tank:284184,damage:1376836,support:406915}],
  enraged:[{tank:239425,damage:699825,support:398282},{tank:261446,damage:1360768,support:425371},{tank:276228,damage:1207617,support:418431},{tank:272155,damage:1441728,support:457508},{tank:284476,damage:1317938,support:427618}],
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
