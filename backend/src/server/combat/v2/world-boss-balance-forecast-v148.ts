/** Operator-only planning arithmetic, not telemetry or automatic HP tuning.
 * Uses the existing measured role benchmarks and explicit assumptions.
 * Never changes a provisioned event, its counters, combat or rewards. */
import {worldBossRosterBenchmarkV108,type WorldBossRoleV108} from './world-boss-balance-v108';
import type {WorldBossIdV108,WorldBossPhaseV108} from './world-boss-season-v108';
import {firstWorldBossHpTargetV121,campGoalsForPopulationV121,PERSONAL_DONATION_TARGET_V148} from './world-boss-contribution-policy-v121';
export const WORLD_BOSS_BALANCE_FORECAST_V148_LIVE=false as const;
type Cohort={accounts:number;attemptsPerAccount:1|2|3;roles:readonly WorldBossRoleV108[];phase:WorldBossPhaseV108;damageMultiplier:number};
const fail=():never=>{throw Error('world_boss_v110_invalid_balance_forecast');};
export function forecastWorldBossBalanceV148(input:{bossId:WorldBossIdV108;expectedContributors:number;cohorts:readonly Cohort[]}){
 if(!['hollowroot','sunscar','frostmarch'].includes(input.bossId)||!Array.isArray(input.cohorts)||!input.cohorts.length||input.cohorts.length>100)return fail();
 let accounts=0,attempts=0,forecast=0;
 const groups=input.cohorts.map(c=>{
  if(!Number.isSafeInteger(c.accounts)||c.accounts<1||c.accounts>100000||
   ![1,2,3].includes(c.attemptsPerAccount)||!Array.isArray(c.roles)||c.roles.length<1||c.roles.length>3||
   c.roles.some(r=>!['tank','damage','support'].includes(r))||!['armored','exposed','enraged'].includes(c.phase)||
   !Number.isFinite(c.damageMultiplier)||c.damageMultiplier<=0||c.damageMultiplier>10)return fail();
  const benchmark=worldBossRosterBenchmarkV108(input.bossId,c.phase,c.roles);
  const groupAttempts=c.accounts*c.attemptsPerAccount;
  const damage=Math.floor(groupAttempts*benchmark*c.damageMultiplier);
  accounts+=c.accounts;attempts+=groupAttempts;forecast+=damage;
  return {accounts:c.accounts,attempts:groupAttempts,benchmarkDamagePerAttempt:benchmark,forecastDamage:damage};
 });
 if(!Number.isSafeInteger(forecast)||forecast<1||forecast>8000000000000||accounts>100000)return fail();
 const goals=campGoalsForPopulationV121(input.expectedContributors);
 const communityCapacity=goals[4]*3,personalDemand=input.expectedContributors*PERSONAL_DONATION_TARGET_V148;
 return {bossId:input.bossId,assumptionsOnly:true as const,accounts,attempts,groups,forecastDamage:forecast,
  initialChallengeHp:firstWorldBossHpTargetV121(forecast),communityCapacity,personalDemand,
  personalDemandBeyondCommunityCapacity:Math.max(0,personalDemand-communityCapacity)};
}
