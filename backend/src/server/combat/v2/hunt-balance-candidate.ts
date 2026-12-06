/** 2.0 ordinary-hunt balance candidate. One place for the three things the
 * hunt simulator (tools/combat-v2-hunt-sim.mjs) showed do not fit together:
 * class level growth, equipment tier strength, and ordinary hunt enemy stats.
 * Pure functions, no I/O, nothing mounted: releaseEnabled stays false until a
 * balance owner approves the numbers. Shipped mobile monsters are untouched;
 * the enemy function only derives 2.0 stats from them. */
import type {CombatStats} from '../types';
import type {ClassIdV2,RoleV2} from './build-contract';
export type StoryBossIdV2='FALLEN_KNIGHT'|'BOSS_002'|'BOSS_003';
export type HuntBalanceKnobsV2={
 /** Class stat multiplier reached at level 60 (linear from 1 at level 1), per role. */
 classGrowthAt60:Readonly<Record<RoleV2,{maxHp:number;attackPower:number;healingPower:number;defense:number}>>;
 /** Multiplier on candidate equipment primary stats per tier T1..T5. */
 gearTierFactor:readonly [number,number,number,number,number];
 /** Per worn gear tier T1..T5. Damage classes: multiplier on attack power (class and equipment).
  * Tanks and supports: scale on their secondary offense (damage from Defense/HP/ability power),
  * so their attack stat stays below damage classes. Fitted so offense-built tanks clear at
  * ~80% and supports at ~85% of damage classes. */
 attackFactor:Readonly<Record<RoleV2,readonly number[]>>;
 /** Per-class multiplier on attack power on top of the role factor, to even out classes inside a role. */
 classAttackFactor:Readonly<Record<ClassIdV2,number>>;
 /** Level anchors for the enemy multipliers below (ascending). */
 enemyLevels:readonly number[];
 /** Multipliers on shipped monster HP/attack/defense at each anchor level. */
 enemyHp:readonly number[];enemyAttack:readonly number[];enemyDefense:readonly number[];
 /** Multiplier on shipped monster XP per kill at each anchor level. */
 enemyXp:readonly number[];
 /** Multiplier on shipped monster gold per kill at each anchor level (keeps gold per hour at the live rate). */
 enemyGold:readonly number[];
 /** Extra HP/attack/XP/gold for elite (chapter-new) hunts. */
 eliteHp:number;eliteAttack:number;eliteXp:number;eliteGold:number;
 /** Solo story bosses: fought at this level in this gear tier with these core stats. */
 /** Solo story bosses only: share of their own healing and shielding each role keeps when fighting alone (1 = unchanged). Party content is unaffected. */
 soloBossSelfSustainKept:{tank:number;damage:number;support:number};
 /** Solo story bosses: share of life steal healing kept (on top of the self-sustain rule, which already covers it for tanks and supports). */
 soloBossLifestealKept:{tank:number;damage:number;support:number};
 /** Tier-1 offense correction once the third skill slot opens at level 10 (tanks and supports gain far more from it than damage classes). */
 thirdSlotOffenseFactor:{tank:number;support:number};
 /** Strength of the dungeon boss's party-wide wave, as a multiple of its attack. Higher = the healer has a whole party to heal, not only the tank. */
 partyBossWaveCoeff:number;
 /** Four-player dungeon encounters per gear tier T1..T5: a pack of identical monsters and one boss. */
 partyDungeons:readonly {level:number;packSize:number;pack:{maxHp:number;attackPower:number;defense:number};boss:{maxHp:number;attackPower:number;defense:number}}[];
 /** Solo story bosses (kits in story-boss-kit-candidate.ts). woundPctPerTick: share of the fighter's max health the standing wound takes every 2s;
  *  act2/act3DamagePct: extra boss damage from each act; tonicPct: strength of the one preparation tonic a fighter of that level brings;
  *  companion: region rare damage companion at a level typical for the boss. No healing potions. */
 storyBosses:Readonly<Record<StoryBossIdV2,{level:number;gearTier:number;maxHp:number;attackPower:number;defense:number;woundPctPerTick:number;act2DamagePct:number;act3DamagePct:number;tonicPct:number;companionId:string;companionLevel:number}>>;
};
export const HUNT_BALANCE_CANDIDATE_V2:Readonly<{version:string;releaseEnabled:false;knobs:HuntBalanceKnobsV2}>=Object.freeze({
 version:'hunt-balance-candidate-v11',releaseEnabled:false as const,
 // Fitted with the hunt simulator (Q75 common gear, at-level, all 18 specs):
 // every spec wins every hunt; median fight 12s at level 1 rising to ~26s, elites
 // ~35% longer; median HP lost per kill matches the live game (2-5% early, 5-10% late). attackFactor holds the
 // role clear-speed target: offense-built tanks ~80% and supports ~85% of damage
 // classes, with every class inside a role on the same speed (classAttackFactor).
 // enemyXp keeps hours/level on the Launch60 target from level 26; enemyGold keeps
 // gold per hour at the live rate. Story bosses: ~55-75s solo, won by all specs in
 // Q75 common. Party dungeons: packs ~35s, bosses ~90s for tank + 2 damage + support.
 knobs:{
  classGrowthAt60:{
   tank:{maxHp:2.5,attackPower:6,healingPower:2,defense:2},
   damage:{maxHp:3,attackPower:1.5,healingPower:1.5,defense:3},
   support:{maxHp:2.5,attackPower:6,healingPower:2.5,defense:2},
  },
  gearTierFactor:[1,1,1,1,1] as readonly [number,number,number,number,number],
  attackFactor:{tank:[1.97,1.437,1.233,1.249,1.704],damage:[0.6,0.6,0.6,0.6,0.6],support:[2.5,1.32,0.957,1.305,1.884]},
  classAttackFactor:{"IRONWARDEN":0.886,"BASTION":0.998,"DREADGUARD":0.81,"WAYFINDER":0.95,"RAVAGER":0.956,"HEXWEAVER":1.311,"KNIFE_DANCER":0.87,"DAWNKEEPER":1.043,"STONECALLER":0.731},
  enemyLevels:[1,5,12,14,25,34,44,45,58],
  enemyHp:[12.2,6.253,4.921,4.429,1.977,1.828,1.676,2.094,1.227],
  enemyAttack:[0.15,0.1,0.05,0.05,0.02,0.035,0.039,0.045,0.048],
  enemyDefense:[1,1,1,1,1,1,1,1,1],
  enemyXp:[1,1,1,1,1.201,1.56,1.696,1.696,1.299],
  enemyGold:[1.632,1.632,1.632,1.522,0.92,0.74,0.723,0.788,0.5],
  soloBossSelfSustainKept:{tank:0,damage:1,support:0},
  soloBossLifestealKept:{tank:1,damage:.3,support:1},
  thirdSlotOffenseFactor:{tank:.72,support:.53},
  partyBossWaveCoeff:2.2,
  partyDungeons:[
   {level:10,packSize:3,pack:{maxHp:1710,attackPower:18,defense:10},boss:{maxHp:13250,attackPower:33,defense:20}},
   {level:22,packSize:3,pack:{maxHp:2690,attackPower:24,defense:25},boss:{maxHp:21000,attackPower:42,defense:50}},
   {level:32,packSize:3,pack:{maxHp:3550,attackPower:32,defense:50},boss:{maxHp:27000,attackPower:52,defense:80}},
   {level:42,packSize:3,pack:{maxHp:4450,attackPower:40,defense:75},boss:{maxHp:34400,attackPower:68,defense:110}},
   {level:55,packSize:3,pack:{maxHp:6900,attackPower:47,defense:120},boss:{maxHp:53000,attackPower:85,defense:150}},
  ],
  storyBosses:{
   FALLEN_KNIGHT:{level:25,gearTier:2,maxHp:5050,attackPower:1.5,defense:50,woundPctPerTick:1.12,act2DamagePct:.15,act3DamagePct:.3,tonicPct:.05,companionId:'UNIT_004',companionLevel:10},
   BOSS_002:{level:45,gearTier:4,maxHp:9600,attackPower:5,defense:100,woundPctPerTick:.84,act2DamagePct:.15,act3DamagePct:.3,tonicPct:.1,companionId:'UNIT_013',companionLevel:18},
   BOSS_003:{level:60,gearTier:5,maxHp:18100,attackPower:5,defense:130,woundPctPerTick:.78,act2DamagePct:.15,act3DamagePct:.3,tonicPct:.1,companionId:'UNIT_017',companionLevel:25},
  },
  eliteHp:1.35,eliteAttack:0.9,eliteXp:1.158,eliteGold:1.257,
 },
});
/** Candidate level-1 class stats by role (same start as the backend tier matrix). */
export function candidateClassStartStatsV2(role:RoleV2):CombatStats{
 return {
  maxHp:role==='tank'?180:role==='support'?135:115,
  attackPower:role==='damage'?28:role==='tank'?20:18,
  healingPower:role==='support'?29:role==='tank'?12:8,
  defense:role==='tank'?24:role==='support'?15:11,
  accuracy:440,evasion:140,critChance:.05,critMultiplier:1.5,haste:0,
 };
}
const tierIndex=(tier:number)=>{if(!Number.isSafeInteger(tier)||tier<1||tier>5)throw Error('hunt_balance_invalid_tier');return tier-1;};
/** gearTier: the equipment tier worn at this level; omit for the unscaled class curve. */
export function candidateClassStatsAtLevelV2(role:RoleV2,level:number,knobs:HuntBalanceKnobsV2=HUNT_BALANCE_CANDIDATE_V2.knobs,gearTier?:number,classId?:ClassIdV2):CombatStats{
 if(!Number.isSafeInteger(level)||level<1||level>60)throw Error('hunt_balance_invalid_level');
 const start=candidateClassStartStatsV2(role),t=(level-1)/59,g=knobs.classGrowthAt60[role];
 const grow=(k:keyof typeof g)=>start[k]*(1+(g[k]-1)*t);
 const attack=role!=='damage'?1:(gearTier===undefined?1:knobs.attackFactor[role][tierIndex(gearTier)])*(classId?knobs.classAttackFactor[classId]:1);
 return {...start,maxHp:grow('maxHp'),attackPower:grow('attackPower')*attack,healingPower:grow('healingPower'),defense:grow('defense')};
}
/** Multiplier for one equipment primary stat: tier factor, and for attack power the role factor. */
export function candidateGearStatFactorV2(role:RoleV2,tier:number,stat:string,knobs:HuntBalanceKnobsV2=HUNT_BALANCE_CANDIDATE_V2.knobs,classId?:ClassIdV2):number{
 return candidateGearTierFactorV2(tier,knobs)*(stat==='attackPower'&&role==='damage'?knobs.attackFactor[role][tierIndex(tier)]*(classId?knobs.classAttackFactor[classId]:1):1);
}
/** Secondary-offense scale in basis points for a tank or support class at a gear tier; undefined for damage classes. */
export function candidateOffenseScaleBpsV2(role:RoleV2,tier:number,classId:ClassIdV2,knobs:HuntBalanceKnobsV2=HUNT_BALANCE_CANDIDATE_V2.knobs,level?:number):number|undefined{
 if(role==='damage')return undefined;
 const thirdSlot=tier===1&&level!==undefined&&level>=10?knobs.thirdSlotOffenseFactor[role]:1;
 return Math.max(5000,Math.min(40000,Math.round(knobs.attackFactor[role][tierIndex(tier)]*thirdSlot*knobs.classAttackFactor[classId]*10000)));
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
/** 2.0 gold-per-kill multiplier on the shipped monster gold. */
export function candidateHuntGoldScaleV2(level:number,elite:boolean,knobs:HuntBalanceKnobsV2=HUNT_BALANCE_CANDIDATE_V2.knobs):number{
 return interpolate(knobs.enemyLevels,knobs.enemyGold,level)*(elite?knobs.eliteGold:1);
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
