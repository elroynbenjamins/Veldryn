/** 2.0 ordinary-hunt balance candidate. One place for the three things the
 * hunt simulator (tools/combat-v2-hunt-sim.mjs) showed do not fit together:
 * class level growth, equipment tier strength, and ordinary hunt enemy stats.
 * Pure functions, no I/O, nothing mounted: releaseEnabled stays false until a
 * balance owner approves the numbers. Shipped mobile monsters are untouched;
 * the enemy function only derives 2.0 stats from them. */
import type {CombatStats} from '../types';
import type {RoleV2} from './build-contract';
export type HuntBalanceKnobsV2={
 /** Class stat multiplier reached at level 60 (linear from 1 at level 1), per role. */
 classGrowthAt60:Readonly<Record<RoleV2,{maxHp:number;attackPower:number;healingPower:number;defense:number}>>;
 /** Multiplier on candidate equipment primary stats per tier T1..T5. */
 gearTierFactor:readonly [number,number,number,number,number];
 /** Multiplier on a role's attack power (class and equipment) per worn gear tier T1..T5.
  * Fitted so offense-built tanks clear at ~80% and supports at ~85% of damage classes. */
 attackFactor:Readonly<Record<RoleV2,readonly number[]>>;
 /** Level anchors for the enemy multipliers below (ascending). */
 enemyLevels:readonly number[];
 /** Multipliers on shipped monster HP/attack/defense at each anchor level. */
 enemyHp:readonly number[];enemyAttack:readonly number[];enemyDefense:readonly number[];
 /** Multiplier on shipped monster XP per kill at each anchor level. */
 enemyXp:readonly number[];
 /** Extra HP/attack/XP for elite (chapter-new) hunts. */
 eliteHp:number;eliteAttack:number;eliteXp:number;
};
export const HUNT_BALANCE_CANDIDATE_V2:Readonly<{version:string;releaseEnabled:false;knobs:HuntBalanceKnobsV2}>=Object.freeze({
 version:'hunt-balance-candidate-v4',releaseEnabled:false as const,
 // Fitted with the hunt simulator (Q75 common gear, at-level, all 18 specs):
 // every spec wins every hunt; median fight 12s at level 1 rising to ~26s, elites
 // ~35% longer; median HP lost per kill matches the live game (2-5% early, 5-10% late). attackFactor holds the
 // role clear-speed target: offense-built tanks ~80% and supports ~85% of damage
 // classes. enemyXp keeps hours/level on the Launch60 target from level 26.
 knobs:{
  classGrowthAt60:{
   tank:{maxHp:2.5,attackPower:6,healingPower:2,defense:2},
   damage:{maxHp:3,attackPower:1.5,healingPower:1.5,defense:3},
   support:{maxHp:2.5,attackPower:6,healingPower:2.5,defense:2},
  },
  gearTierFactor:[1,1,1,1,1] as readonly [number,number,number,number,number],
  attackFactor:{tank:[1.731,1.434,1.203,1.333,1.545],damage:[0.6,0.6,0.6,0.6,0.6],support:[2.117,1.23,0.983,1.32,1.925]},
  enemyLevels:[1,5,12,14,25,34,44,45,58],
  enemyHp:[11.504,6.846,5.249,4.695,2.048,1.824,1.895,2.241,1.259],
  enemyAttack:[0.15,0.1,0.05,0.05,0.02,0.035,0.039,0.045,0.048],
  enemyDefense:[1,1,1,1,1,1,1,1,1],
  enemyXp:[1,1,1,1,1.16,1.52,1.75,1.75,1.36],
  eliteHp:1.35,eliteAttack:0.9,eliteXp:1.25,
 },
});
/** Candidate level-1 class stats by role (same start as the backend tier matrix). */
export function candidateClassStartStatsV2(role:RoleV2):CombatStats{
 return {
  maxHp:role==='tank'?180:role==='support'?135:115,
  attackPower:role==='damage'?28:role==='tank'?20:18,
  healingPower:role==='support'?29:role==='tank'?12:8,
  defense:role==='tank'?24:role==='support'?15:11,
  accuracy:350,evasion:140,critChance:.05,critMultiplier:1.5,haste:0,
 };
}
const tierIndex=(tier:number)=>{if(!Number.isSafeInteger(tier)||tier<1||tier>5)throw Error('hunt_balance_invalid_tier');return tier-1;};
/** gearTier: the equipment tier worn at this level; omit for the unscaled class curve. */
export function candidateClassStatsAtLevelV2(role:RoleV2,level:number,knobs:HuntBalanceKnobsV2=HUNT_BALANCE_CANDIDATE_V2.knobs,gearTier?:number):CombatStats{
 if(!Number.isSafeInteger(level)||level<1||level>60)throw Error('hunt_balance_invalid_level');
 const start=candidateClassStartStatsV2(role),t=(level-1)/59,g=knobs.classGrowthAt60[role];
 const grow=(k:keyof typeof g)=>start[k]*(1+(g[k]-1)*t);
 const attack=gearTier===undefined?1:knobs.attackFactor[role][tierIndex(gearTier)];
 return {...start,maxHp:grow('maxHp'),attackPower:grow('attackPower')*attack,healingPower:grow('healingPower'),defense:grow('defense')};
}
/** Multiplier for one equipment primary stat: tier factor, and for attack power the role factor. */
export function candidateGearStatFactorV2(role:RoleV2,tier:number,stat:string,knobs:HuntBalanceKnobsV2=HUNT_BALANCE_CANDIDATE_V2.knobs):number{
 return candidateGearTierFactorV2(tier,knobs)*(stat==='attackPower'?knobs.attackFactor[role][tierIndex(tier)]:1);
}
export function candidateGearTierFactorV2(tier:number,knobs:HuntBalanceKnobsV2=HUNT_BALANCE_CANDIDATE_V2.knobs):number{
 if(!Number.isSafeInteger(tier)||tier<1||tier>5)throw Error('hunt_balance_invalid_tier');
 return knobs.gearTierFactor[tier-1];
}
function interpolate(levels:readonly number[],values:readonly number[],level:number):number{
 if(levels.length<2||levels.length!==values.length)throw Error('hunt_balance_invalid_anchors');
 if(level<=levels[0])return values[0];
 for(let i=1;i<levels.length;i++)if(level<=levels[i]){
  const t=(level-levels[i-1])/(levels[i]-levels[i-1]);return values[i-1]+(values[i]-values[i-1])*t;
 }
 return values[values.length-1];
}
/** 2.0 XP-per-kill multiplier on the shipped monster XP, so longer fights keep the level pace. */
export function candidateHuntXpScaleV2(level:number,elite:boolean,knobs:HuntBalanceKnobsV2=HUNT_BALANCE_CANDIDATE_V2.knobs):number{
 return interpolate(knobs.enemyLevels,knobs.enemyXp,level)*(elite?knobs.eliteXp:1);
}
/** 2.0 stats for an ordinary hunt enemy, derived from the shipped monster so
 * each keeps its identity (a heavy-armour monster stays heavy). */
export function candidateHuntEnemyStatsV2(input:{level:number;elite:boolean;hp:number;attack:number;defense:number},knobs:HuntBalanceKnobsV2=HUNT_BALANCE_CANDIDATE_V2.knobs){
 const {level,elite,hp,attack,defense}=input;
 if(!Number.isSafeInteger(level)||level<1||level>60||![hp,attack,defense].every(n=>Number.isFinite(n)&&n>0))throw Error('hunt_balance_invalid_enemy');
 const at=(v:readonly number[])=>interpolate(knobs.enemyLevels,v,level);
 return {
  maxHp:Math.round(hp*at(knobs.enemyHp)*(elite?knobs.eliteHp:1)),
  attackPower:Math.round(attack*at(knobs.enemyAttack)*(elite?knobs.eliteAttack:1)*10)/10,
  defense:Math.round(defense*at(knobs.enemyDefense)*10)/10,
 };
}
