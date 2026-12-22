import {MONSTERS} from '../content/monsters';
import {random01} from './rng';
import {createNativeSustenanceV2,type NativeSustenanceV2} from './native-solo-sustenance-v2';
import {createNativeSoloSupportV2,type NativeSoloSupportV2} from './native-solo-support-v2';
import {createNativeSoloDefenseV2,nativeWardDamageRatioV2,type NativeSoloDefenseV2} from './native-solo-defense-v2';
import {createNativeSoloOffenseV2,nativeSoloNegativeCategoriesV2,nativeDebuffIdsV2,freshNativeDebuffApplicationV2,extendNativeDebuffV2,type NativeSoloOffenseV2} from './native-solo-offense-v2';
import {regionalEnemySecondaryStats,type RegionalEnemySecondaryStats} from './regional-enemy-stats';
import {HUNT_CLASS_TECHNIQUES} from './hunt-active-abilities';
import {assertCompactRuntimeSupportV2,projectCompactRuntimeSupportV2,compactReadySkillV2,compactStrikeScaleV2,compactTargetConditionsV2,compactWayfinderIncomingV2,compactFinalVerdictScaleV2,compactDirectSelfHealV2,compactLifestealRecoveryV2,resolveCompactSupportV2,completeCompactSupportCastV2,compactDotEntriesV2,compactConsumeOwnedDotV2,compactRuptureDamageV2,compactApplyPeriodicV2,compactNextTickAtV2,compactPopTickV2,compactEndlessWeaveV2,compactAbsorbShieldsV2,compactStoreSupportV2,compactGrantShieldV2,compactShieldReflectionV2,compactApplyModifiersV2,compactApplySupportModifiersV2,compactSelfModifierScaleV2,compactDamageModifierV2,compactCriticalBonusV2,compactEvasionBonusV2,compactHasteScaleV2,compactKnifeOutgoingV2,compactWayfinderOutgoingV2,compactWayfinderRecordHitV2,compactKnifeEvadeV2,compactKnifeCriticalV2,compactKnifeCountersV2,compactIronIncomingV2,compactBastionIncomingV2,compactBastionProcV2,compactSupportSpendMultiplierV2,compactStoryHealScaleV2,compactSupportStoryProcV2,compactTotemEntriesV2,compactDreadIncomingV2,compactDreadProcV2,compactDreadRecordThreatV2,compactDreadOutgoingV2,compactStoryDamageTakenProcV2,compactIronProcV2,compactConsumePendingSkillBonusV2,compactConsumeOffenseCapstoneV2,compactTriggerSkillProcV2,compactInterruptWindowV2,compactResourceStateV2,compactGainResourceV2,compactSpendResourceV2,type CompactActiveModifierV2,type CompactPeriodicV2,type CompactTimedSupportStateV2,type CompactSupportCooldownsV2,type CompactSkillProfileV2,type CompactSupportSkillV2,type CompactSkillV2} from './compact-skill-runtime-v2';
import type {ClassId} from './types';
import {legacyTechniqueChannelV2,treeDamageMultiplierV2,treeResistanceMultiplierV2,treeRetaliationDamageV2,type TreeDamageChannelsV2 as TreeDamageChannels,type TreeResistanceChannelsV2 as TreeResistanceChannels,type TreeDamageChannelV2 as TreeDamageChannel} from './stat-tree-stat-projection-v2';

export type StoryBossEventType=
  'battle_start'|'player_hit'|'player_miss'|'boss_hit'|'boss_miss'|'telegraph'|'phase'|'heal'|'class_skill'|'interrupt'|'resource_gain'|'resource_spend'|'victory'|'defeat';

export interface StoryBossEvent{
  atMs:number;
  type:StoryBossEventType;
  label:string;
  abilityId?:string;
  resourceBefore?:number;
  resourceAfter?:number;
  /** True server-resolved player class skill outcome, never a cosmetic cast. */
  skillKind?:'damage'|'shield'|'heal';
  amount?:number;
  critical?:boolean;
  rupture?:{id:string;index:number;ticks:number;coefficient:number};
  playerHp:number;
  bossHp:number;
  phase:1|2|3;
}

export interface FallenKnightPlayerSnapshot{
  name:string;
  classId:string;
  /** Primary combat class skill, as earned by the selected character. */
  classSkillLevel?:number;
  /** Verified class passives; optional to keep old story snapshots compatible. */
  armorPenetration?:number;
  /** Optional frozen tree channels; old receipts have none. */
  treePenetration?:number;
  treeGuardAbilityPower?:number;
  treeHealingFlat?:number;
  treeDamageChannels?:TreeDamageChannels;
  treeResistanceChannels?:TreeResistanceChannels;
  treeRetaliation?:number;
  compactSkills?:CompactSkillProfileV2;
  nativeSoloOffense?:NativeSoloOffenseV2;
  nativeSoloDefense?:NativeSoloDefenseV2;
  nativeSoloSupport?:NativeSoloSupportV2;
  nativeSustenance?:NativeSustenanceV2;
  nativeBaseWard?:number;
  hexPotency?:number;
  classHealingMultiplier?:number;
  maxHp:number;
  currentHp:number;
  attack:number;
  /** Attack-scale throughput for this class (Defense/HP-led for Tanks).
   * Optional so older story snapshots still replay; falls back to attack. */
  offense?:number;
  defense:number;
  power:number;
  accuracy:number;
  evasion:number;
  critChance:number;
  critMultiplier:number;
  haste:number;
  damageMultiplier:number;
  actionSpeedMultiplier:number;
  incomingDamageMultiplier:number;
  /** Legacy compatibility; boss encounters never drink healing potions. */
  potionHeal?:number;
  /** Legacy compatibility; boss encounters never drink healing potions. */
  potionQuantity?:number;
  autoEatThresholdPct:number;
  /** Buff tonic healing strength (1 = no tonic). Scales class restoration only. */
  /** Harmony tonic ability power fraction (0.25 = +25%). */
  tonicAbilityPower?:number;
  /** Gear Ability Damage fraction (weapon/equipment rolls); scales class skill damage only, as in hunts. */
  gearAbilityDamage?:number;
  tonicHealingMultiplier?:number;
  /** Buff tonic shield strength (1 = no tonic). Scales class guard prevention only. */
  tonicShieldMultiplier?:number;
}

export interface StoryBossBattleResult{
  bossId:string;
  bossName:string;
  mode:'story'|'rematch';
  won:boolean;
  durationMs:number;
  bossMaxHp:number;
  playerMaxHp:number;
  finalBossHp:number;
  finalPlayerHp:number;
  /** Compatibility field; food is never consumed by a boss encounter. */
  foodConsumed:number;
  /** Compatibility field; healing potions are never consumed by a boss encounter. */
  potionConsumed:number;
  phasesReached:(1|2|3)[];
  events:StoryBossEvent[];
  player:{
    hitChance:number;
    critChance:number;
    attackIntervalMs:number;
  };
  boss:{
    accuracy:number;
    evasion:number;
    critChance:number;
    critMultiplier:number;
    haste:number;
  };
}

const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
const FALLEN_KNIGHT_MAX_DURATION_MS=100_000;
/** Boss fights allow no healing potions; a buff tonic is the only boss consumable. */
export const FALLEN_KNIGHT_MAX_POTION_UNITS=0;
/** Legacy compatibility: no food charges are permitted in boss encounters. */
export const FALLEN_KNIGHT_MAX_FOOD_UNITS=0;

function mitigation(defense:number){
  return clamp(defense/Math.max(1,defense+110),0,.72);
}

/** Fallen Knight class-skill kits. damageShare: share of the class's boss damage
 * that comes from its skill strikes (plain strikes are scaled by 1-damageShare).
 * guard / followupGuard: share of the answered boss hit prevented. heal: share of
 * the answered hit restored. recoverPrevented: share of the prevented damage
 * restored. strikeTune corrects the cast-cadence estimate per class. pressure scales
 * the boss's hits on this class so every class lands near the same win rate. */
export interface FallenKnightSkillKit{damageShare:number;guard?:number;followupGuard?:number;heal?:number;recoverPrevented?:number;strikeTune?:number;pressure?:number;resilience?:number}
// pressure and resilience (with base HP 72000, 92448 effective) are tuned on
// Equipment 2.0 gear at level 25: each class wins ~10/12 with common Q50 T2 and its
// best tier-1 tonic, 6-8/12 at common Q25 T2, and 0/12 at common T1 (measured over 48
// seeds; see tests/fallen-knight-gear-food.ts). Equipment 2.0 roles differ widely
// (damage classes ~130 HP, tanks ~400 HP and 105 defense), hence the pressure spread.
// resilience divides the fighter's damage so damage classes fight about as long as
// tanks: every class takes roughly 32-36 seconds in matching gear.
//
// The Tank and Support divisors differ from their pre-2.0 values because of per-class
// combat scaling (CLASS_COMBAT_SCALING): their strikes read a Defense/HP-led offense,
// and Equipment 2.0 gear carries far more HP per point of Attack than the regional
// gear the scaling is normalized on (H/A ~10-16 here against ~4-6 there). Under the
// multiplicative form that mismatch raises raw boss output by 1.34-1.61x for Tanks
// and 1.07-1.24x for Supports, and these divisors cancel it, holding the measured
// win bands while Defense and HP -- not Attack -- are what their boss damage comes
// from. They are set where both the Q50 and Q25 bands hold rather than where they
// cancel the offense change exactly, because resilience divides final damage while
// the offense change lands before the armour subtraction.
//
// Dawnkeeper's Frost Wyrm `pressure` is also slightly above the others': its heal
// makes survival rather than damage the binding constraint in that fight, so no
// resilience value alone brings its win rate into band.
//
// Damage-class divisors are unchanged because their offense is still exactly Attack.
// Recalibration, 2026-12-14: Dawnkeeper resilience 1.2075 -> 1.16, pressure unchanged.
// It was the only class to miss a Fallen Knight band (Q25 5.50 of 12 against 6-8); the
// other eight held, Stonecaller included. Verified on the 48 reference seeds and 192
// further seeds, because nearby pairs that pass 48 drift out on the wider sample. Its
// Q50 sits at the top of the 9-11 band and cannot be brought down without taking Q25
// back under 6, for the gear-insensitivity reason recorded just above.
//
// Recalibration, 2026-12-22: both Frost Wyrm tables, every class. The story-lane
// talent and capstone work of 2026-12-17..19 gave each class real effects the boss
// engine had been ignoring, and the fight fell out of band across the board: at
// common Q50 T5 every class won 11-12 of 12 against the 9-11 target, and at Q25
// 8.75-12 against 6-8, with Ravager and Hexweaver clearing 12/12 in quality-25 gear.
// Both suites still pass at d30293945, the commit before that work.
//
// Boss HP is deliberately unchanged: raising it pushes fights past the 45s ceiling
// and does nothing to Hexweaver, which still wins 12/12 at +80% HP because survival,
// not damage, is its binding constraint. The per-class pair is the designed lever, so
// pressure and resilience were re-derived together against every band the suites
// assert -- Q50 9-11, Q25 6-8, bare T5 <=5 and <=Q50-5, T4 0/12, 28-45s fights.
// Bastion keeps its level-70 pressure and Ironwarden its level-60 pressure; every
// other value moved.
//
// Fitting to the committed 48 seeds alone overfits: the first pass that satisfied all
// five bands there drifted out of them in 9 of the 18 slots on 192 further seeds. The
// values above were therefore re-derived to hold the bands on the 48 and on the full
// 240-seed union together, targeting band centres so subsample noise cannot tip a slot
// out. Fifteen slots clear both samples with margin.
//
// Three do not, and are pinned at the least fragile pair found rather than a centred
// one. Hexweaver lands on the band edges at both levels on the committed seeds -- Q50
// 11 and Q25 6 exactly -- and reads Q50 11.60 on the 240, so it is over the top of the
// band on the wider sample at both levels. Shifting either value by even half a percent
// drops a committed band: its sustain holds Q50 pinned at 12 until pressure rises far
// enough to take Q25 straight through the floor, so no interior point exists. This is
// the gear-insensitivity recorded for it just above, and it stands here too. Dreadguard
// at level 70 clears the committed seeds but reads Q25 4.80 on the 240, its gap between
// Q50 and Q25 being about 5 where other classes sit near 3. Dreadguard at level 60 and
// every other slot hold both samples.
//
// So treat a change to Hexweaver sustain or Dreadguard threat as a retune of this
// fight, and re-verify on both samples, not on the 48 alone.
// Calibration candidate, 2026-12-09: pressure/resilience only; verified against
// 48 reference and 192 additional seeds at level 25. Full regression and fresh
// independent confirmation remain release gates. Class technique behavior unchanged.
export const FALLEN_KNIGHT_SKILL_KITS:Readonly<Record<ClassId,FallenKnightSkillKit>>={
  IRONWARDEN:{damageShare:.08,guard:.55,pressure:2.58,resilience:1.024},
  BASTION:{damageShare:.06,guard:.42,followupGuard:.16,pressure:2.4832,resilience:1.089},
  DREADGUARD:{damageShare:.10,guard:.45,recoverPrevented:.3,pressure:2.1339,resilience:1.1978},
  WAYFINDER:{damageShare:.33,strikeTune:1.2,pressure:0.396,resilience:1.935},
  RAVAGER:{damageShare:.30,strikeTune:1.12,pressure:0.4063,resilience:1.995},
  HEXWEAVER:{damageShare:.35,pressure:0.4305,resilience:1.98},
  KNIFE_DANCER:{damageShare:.35,strikeTune:1.18,pressure:0.4202,resilience:2.1},
  DAWNKEEPER:{damageShare:.18,heal:.8,pressure:1.99,resilience:1.16},
  STONECALLER:{damageShare:.26,guard:.5,recoverPrevented:.2,pressure:1.68,resilience:1.2915},
};

/** Share of a class's damage that comes from its class skill (0 for unknown classes). */
export function classSkillDamageShare(classId:string):number{
  return Object.prototype.hasOwnProperty.call(FALLEN_KNIGHT_SKILL_KITS,classId)?FALLEN_KNIGHT_SKILL_KITS[classId as ClassId].damageShare:0;
}

/** One boss strike in the fixed rotation: every sixth attack is the collapse,
 * every other third attack is the heavy strike, the rest are basic strikes. */
export interface StoryBossStrike{id:string;label:string;coeff:number;telegraphMs:number;damageChannel?:TreeDamageChannel;interruptible?:boolean}
/** A solo boss on the 2.0 story-boss engine. Stats use the compact monster scale. */
export interface StoryBossEncounter{
  id:string;name:string;level:number;hp:number;attack:number;defense:number;
  secondary:RegionalEnemySecondaryStats;
  maxDurationMs:number;
  /** Boss HP fractions that open phase II and phase III. */
  phase2At:number;phase3At:number;
  /** Per-class scale on the boss's hits; lands every class in the same win band. */
  pressure:Readonly<Record<ClassId,number>>;
  /** Per-class divisor on the fighter's damage. Damage classes would otherwise end the
   * fight in half the time a tank needs; this keeps every class near the same length. */
  resilience:Readonly<Record<ClassId,number>>;
  basic:StoryBossStrike;heavy:StoryBossStrike;collapse:StoryBossStrike;
  text:{start:string;phase2Id:string;phase2Telegraph:string;phase2Label:string;phase3Id:string;phase3Telegraph:string;phase3Label:string;
    enrageId:string;enrageTelegraph:string;enrageLabel:string;victory:string;defeat:string};
}
export type FallenKnightBattleResult=StoryBossBattleResult&{bossId:'FALLEN_KNIGHT';bossName:'Fallen Knight'};
const classPressure=(pick:(kit:FallenKnightSkillKit)=>number)=>Object.fromEntries(Object.entries(FALLEN_KNIGHT_SKILL_KITS).map(([id,kit])=>[id,pick(kit)])) as Record<ClassId,number>;

export function fallenKnightEncounter():StoryBossEncounter{
  const monster=MONSTERS.find(row=>row.id==='FALLEN_KNIGHT');
  if(!monster)throw new Error('fallen_knight_missing');
  return {id:'FALLEN_KNIGHT',name:'Fallen Knight',level:monster.level,hp:monster.hp,attack:monster.attack,defense:monster.defense,
    secondary:regionalEnemySecondaryStats(monster),maxDurationMs:FALLEN_KNIGHT_MAX_DURATION_MS,phase2At:.65,phase3At:.30,
    pressure:classPressure(kit=>kit.pressure??1),resilience:classPressure(kit=>kit.resilience??1),
    basic:{id:'FALLEN_SLASH',label:'Fallen Slash',coeff:1,telegraphMs:0},
    heavy:{id:'OATHBREAKER',label:'Oathbreaker',coeff:1.62,telegraphMs:900,interruptible:true},
    collapse:{id:'OATHGLASS_COLLAPSE',label:'Oathglass Collapse',coeff:1.38,telegraphMs:1250,damageChannel:'arcane'},
    text:{start:'The Fallen Knight raises the oathglass blade.',
      phase2Id:'OATHGLASS_WARD',phase2Telegraph:'Oathglass Ward forming',phase2Label:'PHASE II · Oathglass Ward',
      phase3Id:'LAST_OATH',phase3Telegraph:'The Last Oath ignites',phase3Label:'PHASE III · Last Oath',
      enrageId:'OATHGLASS_ENRAGE',enrageTelegraph:'The oathglass blade overloads.',enrageLabel:'Oathglass Rupture',
      victory:'The Fallen Knight falls.',defeat:'You are forced back from the oathglass road.'}};
}

/** The Sand Tyrant (Sunscar, level 45) on the same engine and class kits as the
 * Fallen Knight. By Sunscar a character is expected to bring more than gear: the
 * reference preparation is common Q50 T4 Equipment 2.0 gear enchanted to +2, five
 * Grade II stat gems, a levelled rare companion and one tier-2 buff tonic (spent by
 * the server with the attempt). Measured at level 45 over 48 seeds
 * (tests/sand-tyrant-gear-balance.ts): that preparation with its best tonic wins
 * 10-11/12 per class, the same at Q25 6-8/12, bare T4 gear without enchants, gems,
 * companion or tonic at most 4/12, and T3 gear 0/12 even with every extra. Fights
 * last roughly 32-38 seconds for every class.
 *
 * Recalibration, 2026-12-14: Dawnkeeper and Stonecaller only. Both missed the Q25
 * band (3.75 and 3.50 of 12) and Stonecaller also the Q50 band (7.50); the other
 * seven classes held both. Base Attack is not the lever -- sweeping Dawnkeeper 14 to
 * 20 moved Q25 only 3.75 to 4.50, and Stonecaller has the third-highest Attack of
 * any class and scored worst. At the previous low-pressure setting no pressure and
 * resilience pair satisfies both of Dawnkeeper bands at once: with Q50 held at its
 * ceiling the best reachable Q25 is about 5.25, because its heal makes the outcome
 * gear-insensitive (the same reason recorded for its Frost Wyrm pressure above).
 * Raising pressure while lowering resilience -- a sharper fight that is decided
 * sooner -- restores the gear sensitivity the bands measure. Stonecaller needed
 * pressure alone. Both verified on the 48 reference seeds and 192 further seeds;
 * several pairs that pass 48 drift above the Q50 ceiling on the wider sample.
 *
 * These bands are measured with NO stat tree and no Skills 2.0 profile, and that is
 * deliberate: a full 44-point tree wins 11.25-12 of 12 at BOTH Q25 and Q50, which
 * erases the gear-quality signal the bands exist to measure. Do not "fix" the tests
 * by supplying a tree. A real player therefore clears Sunscar far more comfortably
 * than these numbers suggest; they rate the gear, not the character. */
export const SAND_TYRANT_ENCOUNTER:StoryBossEncounter={
  id:'BOSS_002',name:'The Sand Tyrant',level:45,hp:200000,attack:120,defense:60,
  secondary:{accuracy:.93,evasion:.05,critChance:.08,critMultiplier:1.6,haste:.03},
  maxDurationMs:100_000,phase2At:.66,phase3At:.33,
  pressure:{IRONWARDEN:5.5569,BASTION:5.6375,DREADGUARD:4.9251,WAYFINDER:0.5461,RAVAGER:0.5351,HEXWEAVER:0.735,KNIFE_DANCER:0.5791,DAWNKEEPER:4.55,STONECALLER:2.30},
  resilience:{IRONWARDEN:0.9692,BASTION:1.01,DREADGUARD:1.0271,WAYFINDER:1.65,RAVAGER:1.7914,HEXWEAVER:1.7177,KNIFE_DANCER:1.845,DAWNKEEPER:1.14,STONECALLER:1.3453},
  basic:{id:'TYRANT_STRIKE',label:'Tyrant Strike',coeff:1,telegraphMs:0},
  heavy:{id:'TYRANT_CHARGE',label:'Tyrant Charge',coeff:1.62,telegraphMs:900,interruptible:true},
  collapse:{id:'SOLAR_PILLAR',label:'Solar Pillar',coeff:1.38,telegraphMs:1250,damageChannel:'fire'},
  text:{start:'The Sand Tyrant rises from the dunes.',
    phase2Id:'CROWN_OF_PILLARS',phase2Telegraph:'Crown of Pillars rising',phase2Label:'PHASE II · Crown of Pillars',
    phase3Id:'TYRANT_SANDSTORM',phase3Telegraph:'The Tyrant Sandstorm closes in',phase3Label:'PHASE III · Tyrant Sandstorm',
    enrageId:'SANDSTORM_COLLAPSE',enrageTelegraph:'The sandstorm collapses inward.',enrageLabel:'Sandstorm Collapse',
    victory:'The Sand Tyrant falls.',defeat:'The sandstorm drives you back from the Crown.'},
};

/** The Frost Wyrm (Frostmarch, level 70) closes chapter 2 on the same engine and
 * class kits as the Fallen Knight and the Sand Tyrant. Frostmarch raises the
 * preparation again: the reference loadout is common Q50 T5 Equipment 2.0 gear
 * enchanted to +3, five Grade III stat gems, a levelled Frostmarch companion and one
 * tier-3 buff tonic (spent by the server with the attempt). Measured at level 70 over
 * 48 seeds (tests/frost-wyrm-gear-balance.ts): that preparation with its best tonic
 * wins 10.25-11/12 per class, 6.5-8/12 at Q25, bare T5 gear without enchants,
 * gems, companion or tonic at most 2.25/12, and T4 gear 0/12 even with every extra.
 * Fights last roughly 29-40 seconds for every class. Phase gates follow the authored
 * Frostmarch boss: Airborne Hunt at 68% and Wyrmstorm at 32%. */
/** Existing unresolved receipts carry no explicit calibration version. Preserve
 * the exact pre-calibration encounter coefficients for those frozen snapshots. */
export const REGIONAL_STORY_BOSS_BALANCE_VERSION='regional-story-boss-20261209-v2' as const;
export const SAND_TYRANT_PRE_CALIBRATION_ENCOUNTER:StoryBossEncounter={
 ...SAND_TYRANT_ENCOUNTER,
 pressure:{IRONWARDEN:4.42,BASTION:5.5,DREADGUARD:3.45,WAYFINDER:.508,RAVAGER:.52,HEXWEAVER:.515,KNIFE_DANCER:.565,DAWNKEEPER:4.18,STONECALLER:2.71},
 resilience:{IRONWARDEN:1.3,BASTION:1.01,DREADGUARD:1.19,WAYFINDER:1.65,RAVAGER:1.65,HEXWEAVER:1.8,KNIFE_DANCER:1.8,DAWNKEEPER:1.18,STONECALLER:1.11},
};

export const FROST_WYRM_ENCOUNTER:StoryBossEncounter={
  id:'BOSS_003',name:'Frost Wyrm',level:70,hp:340000,attack:196,defense:96,
  secondary:{accuracy:.90,evasion:.20,critChance:.14,critMultiplier:1.75,haste:.05},
  maxDurationMs:100_000,phase2At:.68,phase3At:.32,
  pressure:{IRONWARDEN:3.9801,BASTION:4.233,DREADGUARD:4.36,WAYFINDER:.3715,RAVAGER:.3858,HEXWEAVER:.49,KNIFE_DANCER:.372,DAWNKEEPER:3.6127,STONECALLER:1.82},
  resilience:{IRONWARDEN:.9196,BASTION:.869,DREADGUARD:.82,WAYFINDER:1.6893,RAVAGER:1.6285,HEXWEAVER:1.9,KNIFE_DANCER:1.9711,DAWNKEEPER:.8749,STONECALLER:1.066},
  basic:{id:'FROST_FANG',label:'Frost Fang',coeff:1,telegraphMs:0},
  heavy:{id:'WYRM_DIVE',label:'Wyrm Dive',coeff:1.62,telegraphMs:900,interruptible:true},
  collapse:{id:'FROST_BREATH',label:'Frost Breath',coeff:1.38,telegraphMs:1250,damageChannel:'ice'},
  text:{start:'The Frost Wyrm uncoils from the Wyrmspine roost.',
    phase2Id:'AIRBORNE_HUNT',phase2Telegraph:'The Wyrm takes to the air',phase2Label:'PHASE II · Airborne Hunt',
    phase3Id:'WYRMSTORM',phase3Telegraph:'The Wyrmstorm closes in',phase3Label:'PHASE III · Wyrmstorm',
    enrageId:'ICE_PRISON_COLLAPSE',enrageTelegraph:'Every Ice Prison collapses at once.',enrageLabel:'Ice Prison Collapse',
    victory:'The Frost Wyrm falls.',defeat:'The Wyrmstorm drives you off the Wyrmspine.'},
};

// Level-60 review only; not selected by the legacy runtime or reservations.
export const FROST_WYRM_LAUNCH60_CALIBRATION_CANDIDATE:StoryBossEncounter={
  id:'BOSS_003',name:'Frost Wyrm',level:60,hp:340000,attack:196,defense:96,
  secondary:{accuracy:.90,evasion:.20,critChance:.14,critMultiplier:1.75,haste:.05},
  maxDurationMs:100_000,phase2At:.68,phase3At:.32,
  pressure:{IRONWARDEN:4.2097,BASTION:4.6687,DREADGUARD:3.7172,WAYFINDER:0.3782,RAVAGER:0.409,HEXWEAVER:0.5,KNIFE_DANCER:0.4207,DAWNKEEPER:3.6302,STONECALLER:1.8175},
  resilience:{IRONWARDEN:0.8448,BASTION:0.7466,DREADGUARD:0.8946,WAYFINDER:1.6416,RAVAGER:1.5436,HEXWEAVER:1.84,KNIFE_DANCER:1.6969,DAWNKEEPER:0.8287,STONECALLER:1.0225},
  basic:{id:'FROST_FANG',label:'Frost Fang',coeff:1,telegraphMs:0},
  heavy:{id:'WYRM_DIVE',label:'Wyrm Dive',coeff:1.62,telegraphMs:900,interruptible:true},
  collapse:{id:'FROST_BREATH',label:'Frost Breath',coeff:1.38,telegraphMs:1250,damageChannel:'ice'},
  text:{start:'The Frost Wyrm uncoils from the Wyrmspine roost.',
    phase2Id:'AIRBORNE_HUNT',phase2Telegraph:'The Wyrm takes to the air',phase2Label:'PHASE II · Airborne Hunt',
    phase3Id:'WYRMSTORM',phase3Telegraph:'The Wyrmstorm closes in',phase3Label:'PHASE III · Wyrmstorm',
    enrageId:'ICE_PRISON_COLLAPSE',enrageTelegraph:'Every Ice Prison collapses at once.',enrageLabel:'Ice Prison Collapse',
    victory:'The Frost Wyrm falls.',defeat:'The Wyrmstorm drives you off the Wyrmspine.'},
};

export function simulateFallenKnightStoryBattle(player:FallenKnightPlayerSnapshot,seed:string,mode:'story'|'rematch'='story'):FallenKnightBattleResult{
  return simulateStoryBossBattle(fallenKnightEncounter(),player,seed,mode) as FallenKnightBattleResult;
}

/** The 2.0 solo boss fight: class skill kits, one buff tonic, no food or healing potions. */
export function simulateStoryBossBattle(boss:StoryBossEncounter,player:FallenKnightPlayerSnapshot,seed:string,mode:'story'|'rematch'='story'):StoryBossBattleResult{
  const monster=boss,bossSecondary=boss.secondary,maxDurationMs=boss.maxDurationMs;
  const bossMaxHp=monster.hp,playerMaxHp=Math.max(1,Math.round(player.maxHp));
  const gems=createNativeSoloOffenseV2(player.nativeSoloOffense,0,'boss');
  const defenseGems=createNativeSoloDefenseV2(player.nativeSoloDefense);
  const supportGems=createNativeSoloSupportV2(player.nativeSoloSupport);
  const supportOutput=(at:number)=>player.nativeSoloSupport?supportGems.output(at):undefined;
  const authoredShieldCap=(at:number)=>player.nativeSoloSupport?supportGems.authoredStorageCap(at,playerMaxHp):undefined;
  let bossHp=bossMaxHp,playerHp=clamp(Math.round(player.currentHp||playerMaxHp),1,playerMaxHp);
  let phase=1,phaseWardUntilMs=0,rngIndex=0,bossAttackCount=0;
  // Integer HP gates. Story hits clamp to these exact values, so phase entry must
  // compare against the same integers: a ratio check (bossHp/max<=.65) never
  // fires when max*.65 is fractional and would freeze the boss at the gate.
  const phase2GateHp=Math.ceil(bossMaxHp*boss.phase2At),phase3GateHp=Math.ceil(bossMaxHp*boss.phase3At);
  // Boss techniques use the same authored identities as ordinary hunts and
  // dungeons, but cooldowns are anchored to this encounter's own clock.
  const classId=Object.prototype.hasOwnProperty.call(HUNT_CLASS_TECHNIQUES,player.classId)?player.classId as ClassId:undefined;
  const compactSkills=player.compactSkills?projectCompactRuntimeSupportV2(player.compactSkills,'story').profile:undefined;
  const compactReadyAt=new Map<string,number>();
  const compactSupportReady:CompactSupportCooldownsV2={};
  const timedSupport:CompactTimedSupportStateV2={shields:[],hots:[]};
  const compactDots:CompactPeriodicV2[]=[];
  const totemPulses:CompactPeriodicV2[]=[];
  const trackRupture=compactSkills?.direct.some(skill=>skill.consumeOwnedDotFraction)===true;
  const weave=compactSkills?.offenseCapstoneTimeline===true&&compactSkills.capstoneId==='v2:capstone:hexweaver:endless_weave';
  const compactModifiers:CompactActiveModifierV2[]=[];
  const classResource=compactResourceStateV2(compactSkills);
  let interruptedBossAttack=0;
  const classAbility=!compactSkills&&classId?HUNT_CLASS_TECHNIQUES[classId]:undefined;
  const classRank=Number.isFinite(player.classSkillLevel)?Math.max(1,Math.min(100,Math.floor(player.classSkillLevel!))):1;
  const classScale=1+.3*(classRank-1)/99;
  const armorBreak=classId==='RAVAGER'?clamp(player.armorPenetration??0,0,.05):0;
  const treePenetration=clamp(player.treePenetration??0,0,.2);
  const treeGuardPower=1+clamp(player.treeGuardAbilityPower??0,0,.5);
  const treeHealingFlat=clamp(player.treeHealingFlat??0,0,100);
  const treeOutgoing=(channel:TreeDamageChannel)=>treeDamageMultiplierV2(player.treeDamageChannels,channel);
  const treeIncoming=(channel:TreeDamageChannel)=>treeResistanceMultiplierV2(player.treeResistanceChannels,channel);
  const retaliation=clamp(player.treeRetaliation??0,0,.12);
  const retaliationHistory:Array<{atMs:number;amount:number}>=[];
  const hexPower=classId==='HEXWEAVER'?clamp(player.hexPotency??0,0,.05):0;
  const classHealingScale=clamp(player.classHealingMultiplier??1,1,1.2);
  // Ability power (Harmony tonics) scales everything a class skill does: the
  // per-cast strike bonus and its caps, hex marks, sun strikes, the Knife Dancer
  // speed-up, guards and restoration. Retired healing/shield multipliers are ignored.
  const abilityPower=1+clamp(player.tonicAbilityPower??0,0,1);
  const ap=abilityPower;
  // Gear Ability Damage stacks with Harmony on skill damage only; gear Healing
  // Power already reaches restoration through classHealingMultiplier.
  const skillDamage=ap*(1+clamp(player.gearAbilityDamage??0,0,.5));
  const playerAttackIntervalMs=clamp(Math.round(2350/Math.max(.65,(1+player.haste)*player.actionSpeedMultiplier)),900,3200);
  let nextClassReadyAtMs=0,fortressFollowup=false,skillStrikePending=false;
  // Class skills are their own actions. Each class gets a target share of its
  // damage from skill strikes; plain strikes are scaled by (1-share), so total
  // output with no Ability Power matches the old fight. Defensive classes
  // also guard or heal the boss hit they answer.
  const kit=classId?{...FALLEN_KNIGHT_SKILL_KITS[classId],pressure:boss.pressure[classId]}:undefined;
  const bossResilience=Math.max(.1,classId?boss.resilience[classId]??1:1);
  const skillStrikeShare=kit?.damageShare??0,plainStrikeScale=1-skillStrikeShare;
  // Landed strikes per cast: offensive casts fire on the first landed strike
  // after the cooldown; defensive casts answer a boss hit, then charge the
  // next landed strike.
  const castEveryMs=classAbility?Math.ceil(classAbility.cooldownSeconds*1000/(kit?.guard||kit?.heal?2850:1))*(kit?.guard||kit?.heal?2850:1):0;
  const strikesPerCast=Math.max(1,castEveryMs/playerAttackIntervalMs);
  const skillStrikeCoeff=skillStrikeShare*strikesPerCast*(kit?.strikeTune??1);
  const phasesReached:(1|2|3)[]=[1],events:StoryBossEvent[]=[];
  const playerHitChance=clamp(player.accuracy-bossSecondary.evasion,.55,.99);
  let nextPlayerAt=650,nextBossAt=1800;
  let pendingSupport:{skill:CompactSupportSkillV2;completesAt:number}|undefined;
  let pendingDirect:CompactSkillV2|undefined;
  const push=(event:Omit<StoryBossEvent,'playerHp'|'bossHp'|'phase'>)=>events.push({...event,playerHp:Math.max(0,Math.round(playerHp)),bossHp:Math.max(0,Math.round(bossHp)),phase:phase as 1|2|3});
  push({atMs:0,type:'battle_start',label:boss.text.start});
  const resourceEvent=(type:'resource_gain'|'resource_spend',atMs:number,id:string,change:{before:number;after:number}|undefined)=>{
    if(change&&classResource)push({atMs,type,label:classResource.resource,abilityId:id,resourceBefore:change.before,resourceAfter:change.after});
  };
  const dreadProc=(atMs:number,trigger:Parameters<typeof compactDreadProcV2>[3],ctx:{spent?:number;amount?:number}={})=>{
    if(!compactSkills?.dreadStoryTimeline||bossHp<=0||playerHp<=0)return;
    const recovery=compactDreadProcV2(classResource,compactModifiers,atMs,trigger,{...ctx,hp:playerHp,maxHp:playerMaxHp});
    if(recovery>0){playerHp+=recovery;compactDreadRecordThreatV2(classResource,recovery);push({atMs,type:'heal',label:'Blood Oath',abilityId:'V2_CAPSTONE:blood_oath',skillKind:'heal',amount:recovery});}
  };
  const gain=(trigger:Parameters<typeof compactGainResourceV2>[1],atMs:number,id:string)=>{
    if(trigger==='taunt'||trigger==='direct_hit'||trigger==='periodic_hit'||trigger==='effective_heal')compactDreadRecordThreatV2(classResource,1);
    const change=compactGainResourceV2(classResource,trigger,atMs,id);
    resourceEvent('resource_gain',atMs,id,change);
    if(change){dreadProc(atMs,'gain');if(classResource?.resource==='fury'&&classResource.offenseCapstoneTimeline)compactTriggerSkillProcV2(classResource,'gain',atMs,{modifiers:compactModifiers});}
  };

  const bastionShield=(atMs:number,skill:CompactSupportSkillV2,amount:number)=>{
    if(!compactSkills?.bastionStoryTimeline||playerHp<=0||bossHp<=0||amount<=0)return;
    const proc=compactBastionProcV2(classResource,compactModifiers,atMs,'shield',{amount,maxHp:playerMaxHp,partyShield:skill.effects.some(e=>e.kind==='shield'&&e.partyShield)});
    if(proc)compactGrantShieldV2(timedSupport,proc,proc.budget,playerMaxHp,authoredShieldCap(atMs));
  };
  const enterPhase=(atMs:number,next:2|3)=>{
    phase=next;phasesReached.push(next);gems.bossPhase(atMs);
    if(next===2){
      phaseWardUntilMs=atMs+7000;
      push({atMs:Math.max(0,atMs-220),type:'telegraph',label:boss.text.phase2Telegraph,abilityId:boss.text.phase2Id});
      push({atMs:atMs+30,type:'phase',label:boss.text.phase2Label});
    }else{
      push({atMs:Math.max(0,atMs-220),type:'telegraph',label:boss.text.phase3Telegraph,abilityId:boss.text.phase3Id});
      push({atMs:atMs+30,type:'phase',label:boss.text.phase3Label});
    }
  };

  // Independent capstone attack: no resource gain, no recursive proc, and
  // the exact same story phase gate as other authored damage.
  const ironProc=(atMs:number,trigger:Parameters<typeof compactIronProcV2>[3],ctx:Parameters<typeof compactIronProcV2>[4]={})=>{
    if(!compactSkills?.guardTauntTimeline||bossHp<=0||playerHp<=0)return;
    const proc=compactIronProcV2(classResource,compactModifiers,atMs,trigger,ctx);
    if(!proc)return;
    const rollSeed=seed+':'+proc.id;
    if(random01(rollSeed+':accuracy',atMs)>=playerHitChance){push({atMs,type:'player_miss',label:proc.name+' misses.',abilityId:proc.id});return;}
    const critical=random01(rollSeed+':critical',atMs)<clamp(player.critChance+compactCriticalBonusV2(compactModifiers,atMs,'outgoing'),0,.75);
    const variance=.94+random01(rollSeed+':variance',atMs)*.12;
    const base=Math.max(1,player.power*38+(player.offense??player.attack)*14-monster.defense*(1-armorBreak)*(1-treePenetration)*15);
    const ward=atMs<phaseWardUntilMs ? .86+.14*treePenetration : 1;
    const scale=compactStrikeScaleV2({id:proc.id,name:proc.name,priority:0,cooldownMs:12000,damage:[{coeff:proc.coeff,channel:'physical'}]},player.treeDamageChannels,clamp(player.gearAbilityDamage??0,0,.5),bossHp/bossMaxHp)*ap;
    const raw=base*variance*player.damageMultiplier*(1+hexPower)*ward*(critical?player.critMultiplier:1)/bossResilience*compactDamageModifierV2(compactModifiers,atMs,'outgoing')*plainStrikeScale*scale;
    const gate=mode==='story'&&phase===1?phase2GateHp:mode==='story'&&phase===2?phase3GateHp:0;
    const amount=Math.max(0,Math.min(bossHp-gate,Math.max(1,Math.round(raw*gems.multiplier(atMs,bossHp,bossMaxHp,false,player.nativeSoloOffense?.ruin?nativeSoloNegativeCategoriesV2(compactModifiers,compactDots,atMs,player.nativeSoloOffense?.ruin?.rank===3):undefined)))));
    if(amount>0){bossHp-=amount;gems.directHit(atMs,critical,false);push({atMs,type:'player_hit',label:proc.name,abilityId:proc.id,skillKind:'damage',amount,critical});}
    if(phase===1&&bossHp<=phase2GateHp&&bossHp>0)enterPhase(atMs,2);
    else if(phase===2&&bossHp<=phase3GateHp&&bossHp>0)enterPhase(atMs,3);
  };
  const applyGemHeal=(at:number,attempted:number,actual:number)=>{
    if(!player.nativeSoloSupport||playerHp<=0||bossHp<=0)return;
    const result=supportGems.directHeal(at,attempted,actual,playerMaxHp,timedSupport.shields.reduce((n,s)=>n+s.remaining,0));
    if(result.barrier>0)push({atMs:at,type:'class_skill',label:'Mercy',skillKind:'shield',amount:result.barrier});
  };
  const supportProc=(atMs:number,trigger:Parameters<typeof compactSupportStoryProcV2>[3],ctx:{amount?:number;spent?:number}={})=>{if(playerHp>0&&bossHp>0)compactSupportStoryProcV2(classResource,compactModifiers,atMs,trigger,ctx);};
  let now=0;
  while(now<maxDurationMs&&bossHp>0&&playerHp>0){
    // Timed effects are real scheduled actions. Heal first on equal timestamps,
    // then damage, then ordinary swings; never process beyond the time limit.
    const nextHotAt=compactNextTickAtV2(timedSupport.hots),nextDotAt=compactNextTickAtV2(compactDots);
    const nextGemHotAt=supportGems.nextTick();
    const nextTotemAt=compactNextTickAtV2(totemPulses);
    const tickAt=Math.min(nextHotAt,nextDotAt,nextGemHotAt,nextTotemAt);
    if(tickAt<=Math.min(nextPlayerAt,nextBossAt,pendingSupport?.completesAt??Infinity,maxDurationMs)){
      now=tickAt;
      if(nextTotemAt===tickAt){
        const tick=compactPopTickV2(totemPulses,now)!;
        const gate=mode==='story'&&phase===1?phase2GateHp:mode==='story'&&phase===2?phase3GateHp:0;
        const amount=Math.max(0,Math.min(bossHp-gate,Math.max(1,Math.round(tick.amount*compactDamageModifierV2(compactModifiers,now,'outgoing')*(now<phaseWardUntilMs?.86+.14*treePenetration:1)))));
        if(amount>0){bossHp-=amount;push({atMs:now,type:'player_hit',label:tick.name,abilityId:tick.id,skillKind:'damage',amount});}
        if(!totemPulses.length)supportProc(now,'totem_expires');
        if(phase===1&&bossHp<=phase2GateHp&&bossHp>0)enterPhase(now,2);
        else if(phase===2&&bossHp<=phase3GateHp&&bossHp>0)enterPhase(now,3);
      }else if(nextGemHotAt<=nextHotAt&&nextGemHotAt<=nextDotAt){
        const healed=supportGems.tick(now,playerHp,playerMaxHp);
        if(healed>0){playerHp+=healed;push({atMs:now,type:'heal',label:'Mercy: Renewal',amount:healed});}
      }else if(nextHotAt<=nextDotAt){
        const tick=compactPopTickV2(timedSupport.hots,now)!;
        const amount=Math.min(playerMaxHp-playerHp,tick.amount*compactSelfModifierScaleV2(compactSkills,compactModifiers,now,'healing_received'));
        if(amount>0){playerHp+=amount;push({atMs:now,type:'class_skill',label:tick.name,abilityId:tick.id,skillKind:'heal',amount});if(!compactSkills?.supportStoryTimeline)gain('effective_heal',now,tick.id);}
      }else{
        const tick=compactPopTickV2(compactDots,now,weave)!;
        const gate=mode==='story'&&phase===1?phase2GateHp:mode==='story'&&phase===2?phase3GateHp:0;
        const amount=Math.min(bossHp-gate,Math.max(1,Math.round(tick.amount*compactDamageModifierV2(compactModifiers,now,'outgoing')*(now<phaseWardUntilMs?.86+.14*treePenetration:1)*gems.multiplier(now,bossHp,bossMaxHp,true,player.nativeSoloOffense?.ruin?nativeSoloNegativeCategoriesV2(compactModifiers,compactDots,now,player.nativeSoloOffense?.ruin?.rank===3):undefined))));
        if(amount>0){bossHp-=amount;push({atMs:now,type:'player_hit',label:tick.name,abilityId:tick.id,skillKind:'damage',amount});gain('periodic_hit',now,tick.id);}
        if(phase===1&&bossHp<=phase2GateHp&&bossHp>0)enterPhase(now,2);
        else if(phase===2&&bossHp<=phase3GateHp&&bossHp>0)enterPhase(now,3);
      }
      continue;
    }
    if(pendingSupport&&pendingSupport.completesAt<=Math.min(nextPlayerAt,nextBossAt,maxDurationMs)){
      now=pendingSupport.completesAt;
      const skill=pendingSupport.skill;pendingSupport=undefined;
      const healScale=compactStoryHealScaleV2(classResource,skill.effects.some(e=>e.kind==='heal'),true);
      const spent=compactSpendResourceV2(classResource,skill.resourceSpend);
      resourceEvent('resource_spend',now,skill.id,spent.change);
      if(spent.spent)supportProc(now,'spend',{spent:spent.spent});
      const completed=completeCompactSupportCastV2(skill,{atMs:now,hp:playerHp,maxHp:playerMaxHp,healingBase:player.attack*.35+treeHealingFlat,healingMultiplier:classHealingScale*ap*(1+gems.cadenceBonus(now,'support')),shieldBase:playerMaxHp*.04,shieldMultiplier:ap*(1+clamp(player.gearAbilityDamage??0,0,.5))*(1+gems.cadenceBonus(now,'support')),spendScale:spent.scale,queuedHealScale:healScale,receivedHealScale:compactSelfModifierScaleV2(compactSkills,compactModifiers,now,'healing_received'),nativeSupport:supportOutput(now)});
      const stored=compactStoreSupportV2(timedSupport,completed,playerMaxHp,authoredShieldCap(now));
      if(skill.effects.some(e=>e.kind==='shield'))defenseGems.defensive(now,'ability');
      if(stored>0){gain('shield_granted',now,skill.id);bastionShield(now,skill,stored);}
      if(completed.healing>0){playerHp+=completed.healing;push({atMs:now,type:'class_skill',label:skill.name,abilityId:skill.id,skillKind:'heal',amount:completed.healing});gain('effective_heal',now,skill.id);supportProc(now,'heal',{amount:completed.healing});}
      applyGemHeal(now,completed.attemptedHealing??completed.healing,completed.healing);
      compactApplySupportModifiersV2(compactModifiers,skill,now);
      supportGems.completeAction(now,true,(completed.attemptedHealing??completed.healing)>0||stored>0);
      gems.completeAbility(now,skill.id,'support',(completed.attemptedHealing??completed.healing)>0||stored>0||completed.hots.length>0);
      nextPlayerAt=now+Math.round(playerAttackIntervalMs/((compactSkills?.supportStoryTimeline?compactHasteScaleV2(compactModifiers,now,classResource):1)+supportGems.haste(now)));
      continue;
    }
    if(compactSkills&&Math.min(nextPlayerAt,nextBossAt)>maxDurationMs)break;
    if(nextPlayerAt<=nextBossAt){
      now=nextPlayerAt;
      const upcoming=bossAttackCount+1,upcomingStrike=upcoming%6===0?boss.collapse:upcoming%3===0?boss.heavy:boss.basic;
      const targetCasting=interruptedBossAttack!==upcoming&&compactInterruptWindowV2(upcomingStrike,nextBossAt,now);
      const completing=pendingDirect!==undefined;
      const selected=pendingDirect??(compactSkills?compactReadySkillV2(compactSkills,compactReadyAt,now,targetCasting):undefined);
      if(!completing&&selected){
        compactReadyAt.set(selected.id,now+Math.round(selected.cooldownMs/(compactHasteScaleV2(compactModifiers,now,classResource)+gems.haste(now)+supportGems.haste(now))));
        if(selected.castTimeMs){
          pendingDirect=selected;
          nextPlayerAt=now+selected.castTimeMs;
          continue;
        }
      }
      pendingDirect=undefined;
      const queued=compactConsumeOffenseCapstoneV2(classResource,selected);
      const directHealScale=compactStoryHealScaleV2(classResource,!!selected?.selfHealCoeff,true);
      const spent=compactSpendResourceV2(classResource,selected?.resourceSpend);
      if(spent.spent&&classResource?.offenseCapstoneTimeline)compactTriggerSkillProcV2(classResource,'spend',now,{spent:spent.spent,modifiers:compactModifiers});
      if(selected)resourceEvent('resource_spend',now,selected.id,spent.change);
      if(spent.spent){ironProc(now,'spend',{spent:spent.spent});dreadProc(now,'spend',{spent:spent.spent});supportProc(now,'spend',{spent:spent.spent});}
      // Canonical Dread Challenge taunts before its damage roll.
      if(compactSkills?.dreadStoryTimeline&&selected?.taunt&&bossHp>0)gain('taunt',now,selected.id);
      if(compactSkills?.bastionStoryTimeline&&selected?.taunt&&bossHp>0)compactBastionProcV2(classResource,compactModifiers,now,'taunt');
      if(bossHp<=0)break;
      const knifeTalents=compactSkills?.knifeTalentTimeline===true;
      const queuedDamage=classResource?.offenseCapstoneTimeline?queued.damageScale:knifeTalents&&selected?.damage.length?compactConsumePendingSkillBonusV2(classResource,'damage'):1;
      const beforeDebuffs=player.nativeSoloOffense?.opportunist?nativeDebuffIdsV2(compactModifiers,compactDots,now):[];
      if(selected?.totem){
        const base=Math.max(1,player.power*38+(player.offense??player.attack)*14-monster.defense*(1-armorBreak)*(1-treePenetration)*15);
        totemPulses.splice(0,totemPulses.length,...compactTotemEntriesV2(selected,now,base*player.damageMultiplier*(1+hexPower)*plainStrikeScale/bossResilience,player.treeDamageChannels,ap));
      }
      const hit=random01(seed,rngIndex++)<=playerHitChance;
      if(!hit){
        push({atMs:now,type:'player_miss',label:'Your strike misses.',abilityId:'PLAYER_STRIKE'});
      }else{
        const critical=random01(seed,rngIndex++)<clamp(player.critChance+compactCriticalBonusV2(compactModifiers,now,'outgoing'),0,.75);
        const variance=.94+random01(seed,rngIndex++)*.12;
        const bossWard=now<phaseWardUntilMs ? .86+.14*treePenetration : 1;
        // Reads the class's scaled offense, not raw Attack: a Tank's Defense and HP
        // pool is what drives its strikes. See CLASS_COMBAT_SCALING.
        const base=Math.max(1,player.power*38+(player.offense??player.attack)*14-monster.defense*(1-armorBreak)*(1-treePenetration)*15);
        const offensive=!!classAbility&&now>=nextClassReadyAtMs&&!kit?.guard&&!kit?.heal;
        const strikeDamage=base*variance*player.damageMultiplier*(1+hexPower)*bossWard*(critical?player.critMultiplier:1)/bossResilience*compactDamageModifierV2(compactModifiers,now,'outgoing');
        let rupture:ReturnType<typeof compactConsumeOwnedDotV2>=undefined;
        const resolve=(raw:number,primaryAction=true,authoredDamage=false)=>{
          const rawDamage=raw*gems.multiplier(now,bossHp,bossMaxHp,false,player.nativeSoloOffense?.ruin?nativeSoloNegativeCategoriesV2(compactModifiers,compactDots,now,player.nativeSoloOffense?.ruin?.rank===3):undefined)*(1+defenseGems.retaliationBonus(now,authoredDamage)+(primaryAction?gems.opportunistBonus(now):0)+(authoredDamage?gems.cadenceBonus(now,'offense'):0));
          const ruptureCast=primaryAction&&authoredDamage&&!!selected?.consumeOwnedDotFraction;
          if(ruptureCast){
            gems.consumeOpportunist(now,critical,(id,ms)=>extendNativeDebuffV2(id,ms,now,compactModifiers,compactDots));
            rupture=compactConsumeOwnedDotV2(compactDots,now,selected,true);
          }
          const derived=ruptureCast&&rupture?compactRuptureDamageV2(base*player.damageMultiplier*(1+hexPower)*plainStrikeScale/bossResilience*bossWard,rupture.coefficient,selected!.damage[0].channel,player.treeDamageChannels):0;
          let nextBossHp=Math.max(0,bossHp-Math.max(1,Math.round(rawDamage+derived)));
          if(mode==='story'&&phase===1&&nextBossHp<=phase2GateHp)nextBossHp=Math.max(1,phase2GateHp);
          else if(mode==='story'&&phase===2&&nextBossHp<=phase3GateHp)nextBossHp=Math.max(1,phase3GateHp);
          const dealt=Math.max(1,bossHp-nextBossHp);
          if(nextBossHp<bossHp){if(primaryAction&&!ruptureCast)gems.consumeOpportunist(now,critical,(id,ms)=>extendNativeDebuffV2(id,ms,now,compactModifiers,compactDots));gems.directHit(now,critical,primaryAction);const heal=defenseGems.consumeRetaliation(now,playerHp,playerMaxHp,authoredDamage);if(heal>0){playerHp+=heal;push({atMs:now,type:'heal',label:'Retaliation',amount:heal});}}
          bossHp=nextBossHp;
          return dealt;
        };
        const scale=compactSkills?compactStrikeScaleV2(selected,player.treeDamageChannels,clamp(player.gearAbilityDamage??0,0,.5),bossHp/bossMaxHp,(knifeTalents||compactSkills?.classId==='WAYFINDER')&&critical?player.critMultiplier:undefined,queued.critBonus,true,compactTargetConditionsV2(compactModifiers,now))*compactFinalVerdictScaleV2(compactSkills,bossHp/bossMaxHp,true)*(selected?ap:1):treeOutgoing('physical');
        if(scale>0){
          const reactive=(knifeTalents?compactKnifeOutgoingV2(classResource):compactWayfinderOutgoingV2(classResource))*compactDreadOutgoingV2(classResource);
          const beforeBossHp=bossHp,amount=resolve(strikeDamage*plainStrikeScale*scale*spent.scale*queuedDamage*reactive,true,!!selected?.damage.length);
          push({atMs:now,type:'player_hit',label:selected?.name??(critical?'Critical strike!':'Strike'),abilityId:selected?.id??'PLAYER_STRIKE',...(selected?{skillKind:'damage' as const}:{}),...(rupture?{rupture}:{}),amount,critical});
          if(selected?.lifestealPct){const restored=compactLifestealRecoveryV2(selected.lifestealPct,{hp:playerHp,maxHp:playerMaxHp,actualDamage:beforeBossHp-bossHp});if(restored>0){playerHp+=restored;push({atMs:now,type:'heal',label:selected.name+' lifesteal',abilityId:'V2_LIFESTEAL:'+selected.id,skillKind:'heal',amount:restored});}}
          if(bossHp<beforeBossHp){if(weave)compactEndlessWeaveV2(classResource,compactDots,now,selected);compactWayfinderRecordHitV2(classResource);gain('direct_hit',now,selected?.id??'BASIC');ironProc(now,'hit',{abilityName:selected?.name});if(classResource?.offenseCapstoneTimeline)compactTriggerSkillProcV2(classResource,'hit',now,{modifiers:compactModifiers});if(knifeTalents){compactTriggerSkillProcV2(classResource,'hit',now);if(critical)compactKnifeCriticalV2(classResource,compactModifiers,now);}}
        }
        // A DoT snapshots the noncritical, pre-phase-ward strike basis;
        // phase ward is evaluated at the real tick, not twice at cast.
        if(selected&&bossHp>0)compactApplyPeriodicV2(compactDots,compactDotEntriesV2(selected,now,base*player.damageMultiplier*(1+hexPower)*plainStrikeScale/bossResilience,player.treeDamageChannels,ap,!!player.nativeSoloOffense?.opportunist,trackRupture));
        if(selected?.interrupt&&targetCasting&&bossHp>0&&compactSkills?.classId!=='IRONWARDEN'&&!compactSkills?.dreadStoryTimeline&&!compactSkills?.bastionStoryTimeline){interruptedBossAttack=upcoming;push({atMs:now+1,type:'interrupt',label:selected.name,abilityId:selected.id});gain('interrupt',now,selected.id);}
        // A skill strike is its own hit: offensive classes on cooldown, defensive
        // classes on the first landed strike after their guard or heal.
        if((offensive||skillStrikePending)&&bossHp>0&&skillStrikeCoeff>0){
          const skillAmount=resolve(strikeDamage*skillStrikeCoeff*classScale*skillDamage*treeOutgoing(legacyTechniqueChannelV2(classAbility?.id)),false,true);
          push({atMs:now+1,type:'player_hit',label:classAbility!.name,abilityId:classAbility!.id,skillKind:'damage',amount:skillAmount,critical});
        }
        skillStrikePending=false;
        if(offensive)nextClassReadyAtMs=now+Math.round(classAbility!.cooldownSeconds*1000);
        if(phase===1&&bossHp<=phase2GateHp&&bossHp>0)enterPhase(now,2);
        else if(phase===2&&bossHp<=phase3GateHp&&bossHp>0)enterPhase(now,3);
      }
      if(selected&&(selected.selfShieldCoeff||selected.taunt||selected.modifiers?.some(m=>m.subject==='self'&&m.tag==='damage_taken'&&m.value<0)))defenseGems.defensive(now,'ability');
      const category=selected?.damage.length?'offense':selected&&(selected.selfShieldCoeff||selected.selfHealCoeff||selected.taunt)?'support':'neutral';
      const cadence=selected&&category==='support'?gems.cadenceBonus(now,'support'):0;
      const gemOutput=supportOutput(now);
      let directSupportQualified=false;
      if(selected?.selfShieldCoeff){
        const granted=compactGrantShieldV2(timedSupport,selected,playerMaxHp*.04*selected.selfShieldCoeff*spent.scale*ap*(1+clamp(player.gearAbilityDamage??0,0,.5))*(gemOutput?.shieldScale??1)*(1+cadence),playerMaxHp,authoredShieldCap(now));
        directSupportQualified=granted>0;
        if(granted>0)gain('shield_granted',now,selected.id);
      }
      if(selected?.selfHealCoeff){
        const healInput={hp:playerHp,maxHp:playerMaxHp,healingBase:player.attack*.35+treeHealingFlat,healingMultiplier:classHealingScale*ap*(gemOutput?.directHealScale??1)*(1+cadence)*compactSelfModifierScaleV2(compactSkills,compactModifiers,now,'healing_received')};
        const restored=compactDirectSelfHealV2(selected.selfHealCoeff*spent.scale*directHealScale,healInput);
        const attempted=Math.min(playerMaxHp*.35,Math.max(0,healInput.healingBase)*healInput.healingMultiplier*selected.selfHealCoeff*spent.scale*directHealScale);
        directSupportQualified=directSupportQualified||attempted>0;
        if(restored>0){playerHp+=restored;push({atMs:now,type:'class_skill',label:selected.name,abilityId:selected.id,skillKind:'heal',amount:restored});gain('effective_heal',now,selected.id);supportProc(now,'heal',{amount:restored});}
        applyGemHeal(now,attempted,restored);
      }
      if(selected?.selfShieldCoeff||selected?.selfHealCoeff)supportGems.completeAction(now,true,directSupportQualified);
      if(selected){
        // A taunt or interrupt is a separate authored control effect, not a
        // damage-hit reward. Guard Marks are deduplicated by cast/trigger.
        if((compactSkills?.classId==='IRONWARDEN'||compactSkills?.dreadStoryTimeline||compactSkills?.bastionStoryTimeline)&&selected.interrupt&&targetCasting&&bossHp>0){interruptedBossAttack=upcoming;push({atMs:now+1,type:'interrupt',label:selected.name,abilityId:selected.id});gain('interrupt',now,selected.id);ironProc(now,'interrupt');dreadProc(now,'interrupt');compactBastionProcV2(classResource,compactModifiers,now,'interrupt');}
        compactApplyModifiersV2(compactModifiers,selected,now,hit);if(selected.taunt&&bossHp>0&&!compactSkills?.dreadStoryTimeline){gain('taunt',now,selected.id);ironProc(now,'taunt');}
      }
      if(player.nativeSoloOffense?.opportunist){const fresh=freshNativeDebuffApplicationV2(beforeDebuffs,compactModifiers,compactDots,now);if(fresh)gems.freshDebuff(now,fresh);}
      if(selected)gems.completeAbility(now,selected.id,category,hit||category==='support');
      nextPlayerAt+=Math.max(900,Math.round(playerAttackIntervalMs/(compactHasteScaleV2(compactModifiers,now,classResource)+gems.haste(now)+supportGems.haste(now))));
      continue;
    }

    now=nextBossAt;bossAttackCount++;
    const phaseHaste=phase===3?.18:phase===2?.07:0;
    const attackInterval=clamp(Math.round(2850/(1+bossSecondary.haste+phaseHaste)),1450,3400);
    const strike=bossAttackCount%6===0?boss.collapse:bossAttackCount%3===0?boss.heavy:boss.basic;
    const abilityId=strike.id,label=strike.label,coeff=strike.coeff,telegraph=strike.telegraphMs;
    if(telegraph)push({atMs:Math.max(0,now-telegraph),type:'telegraph',label:`${label} incoming`,abilityId});
    if(interruptedBossAttack===bossAttackCount){nextBossAt+=attackInterval;continue;}

    const bossAccuracy=clamp(bossSecondary.accuracy+(phase===3?.025:0),.55,.99);
    const bossHitChance=clamp(bossAccuracy-player.evasion-compactEvasionBonusV2(compactModifiers,now),.55,.99);
    if(random01(seed,rngIndex++)>bossHitChance){
      push({atMs:now,type:'boss_miss',label:`${label} misses.`,abilityId});gain('evade',now,abilityId);
      if(compactSkills?.knifeTalentTimeline){
        compactKnifeEvadeV2(classResource);
        for(const proc of compactKnifeCountersV2(classResource,compactModifiers,now)){
          if(bossHp<=0)break;
          const rollSeed=seed+':counter:'+proc.id;
          const hit=random01(rollSeed+':accuracy',bossAttackCount)<playerHitChance;
          if(!hit){push({atMs:now,type:'player_miss',label:proc.name+' misses.',abilityId:proc.id});continue;}
          const critical=random01(rollSeed+':critical',bossAttackCount)<clamp(player.critChance+compactCriticalBonusV2(compactModifiers,now,'outgoing'),0,.75);
          const variance=.94+random01(rollSeed+':variance',bossAttackCount)*.12;
          const base=Math.max(1,player.power*38+(player.offense??player.attack)*14-monster.defense*(1-armorBreak)*(1-treePenetration)*15);
          const ward=now<phaseWardUntilMs ? .86+.14*treePenetration : 1;
          const scale=compactStrikeScaleV2({id:proc.id,name:proc.name,priority:0,cooldownMs:10000,damage:[{coeff:proc.coeff,channel:'physical'}]},player.treeDamageChannels,clamp(player.gearAbilityDamage??0,0,.5),bossHp/bossMaxHp)*ap;
          const raw=base*variance*player.damageMultiplier*(1+hexPower)*ward*(critical?player.critMultiplier:1)/bossResilience*compactDamageModifierV2(compactModifiers,now,'outgoing')*plainStrikeScale*scale;
          const gate=mode==='story'&&phase===1?phase2GateHp:mode==='story'&&phase===2?phase3GateHp:0;
          const amount=Math.max(0,Math.min(bossHp-gate,Math.max(1,Math.round(raw*gems.multiplier(now,bossHp,bossMaxHp,false,player.nativeSoloOffense?.ruin?nativeSoloNegativeCategoriesV2(compactModifiers,compactDots,now,player.nativeSoloOffense?.ruin?.rank===3):undefined)))));
          if(amount>0){bossHp-=amount;gems.directHit(now,critical,false);push({atMs:now,type:'player_hit',label:proc.name,abilityId:proc.id,skillKind:'damage',amount,critical});}
          if(phase===1&&bossHp<=phase2GateHp&&bossHp>0)enterPhase(now,2);
          else if(phase===2&&bossHp<=phase3GateHp&&bossHp>0)enterPhase(now,3);
        }
      }
    }else{
      const bossCritChance=clamp(bossSecondary.critChance+(phase===3?.08:0)+compactCriticalBonusV2(compactModifiers,now,'incoming'),0,.55);
      const critical=random01(seed,rngIndex++)<bossCritChance;
      const variance=.95+random01(seed,rngIndex++)*.10;
      const raw=monster.attack*.29+monster.level*.14;
      const phaseDamage=phase===3?1.18:phase===2?1.06:1;
      const armor=defenseGems.armor(now);
      const incoming=Math.max(1,Math.round(raw*(1-mitigation(player.defense*(1+armor)*compactSelfModifierScaleV2(compactSkills,compactModifiers,now,'defense_pct')))*nativeWardDamageRatioV2(player.nativeBaseWard??0,armor)*(1-defenseGems.reduction(now))*coeff*phaseDamage*variance*player.incomingDamageMultiplier*(kit?.pressure??1)*(critical?bossSecondary.critMultiplier:1)*treeIncoming(strike.damageChannel??'physical')*compactDamageModifierV2(compactModifiers,now,'incoming')*compactIronIncomingV2(classResource,timedSupport.shields.some(s=>s.remaining>0))*compactWayfinderIncomingV2(compactSkills,compactModifiers,now)*compactBastionIncomingV2(classResource,playerHp,playerMaxHp)));
      let amount=Math.round(compactDreadIncomingV2(classResource,incoming,playerHp,playerMaxHp)),prevented=0,restored=0;
      const defensive=!!classAbility&&now>=nextClassReadyAtMs&&!!(kit?.guard||kit?.heal);
      // Existing mitigation applies first; an active class guard protects one
      // actual boss hit, with at most one smaller Bastion follow-up.
      if(defensive&&kit!.guard){
        amount=Math.max(1,incoming-Math.round(incoming*Math.min(.8,kit!.guard*classScale*ap*treeGuardPower)));
        prevented=incoming-amount;
        if(kit!.followupGuard)fortressFollowup=true;
      }else if(fortressFollowup&&kit?.followupGuard&&!defensive){
        amount=Math.max(1,incoming-Math.round(incoming*Math.min(.8,kit.followupGuard*classScale*ap*treeGuardPower)));
        prevented=incoming-amount;
        fortressFollowup=false;
      }
      const absorbed=compactSkills&&(compactSkills.timedSupport||compactSkills.direct.some(s=>s.selfShieldCoeff))?compactAbsorbShieldsV2(timedSupport,amount,playerMaxHp,authoredShieldCap(now)):undefined;
      if(absorbed)amount=absorbed.damage;
      const gemAbsorbed=supportGems.absorb(now,amount);amount=gemAbsorbed.damage;
      if(gemAbsorbed.blocked>0)push({atMs:now,type:'class_skill',label:'Mercy',skillKind:'shield',amount:gemAbsorbed.blocked});
      const candidate=compactSkills&&!pendingSupport&&!pendingDirect?resolveCompactSupportV2(compactSkills,compactSupportReady,{atMs:now,hp:playerHp,maxHp:playerMaxHp,incoming:amount,baseHealing:0,healingBase:player.attack*.35+treeHealingFlat,healingMultiplier:classHealingScale*ap*(1+gems.cadenceBonus(now,'support')),shieldBase:playerMaxHp*.04,shieldMultiplier:ap*(1+clamp(player.gearAbilityDamage??0,0,.5))*(1+gems.cadenceBonus(now,'support')),resourceStacks:classResource?.stacks,spendMultiplier:compactSupportSpendMultiplierV2(classResource),queuedHealScale:compactStoryHealScaleV2(classResource,true),receivedHealScale:compactSelfModifierScaleV2(compactSkills,compactModifiers,now,'healing_received'),nativeSupport:supportOutput(now)}):undefined;
      // Casted support never changes the triggering hit; schedule only if
      // the player survives it. Boss swings and periodic effects continue.
      const delayed=candidate&&(candidate.skill.castTimeMs??0)>0?candidate:undefined;
      const support=delayed?undefined:candidate;
      if(delayed&&playerHp>amount){
        const skill=delayed.skill;
        pendingSupport={skill,completesAt:now+skill.castTimeMs!};
        compactSupportReady[skill.id]=now+skill.cooldownMs;
        nextPlayerAt=Math.max(nextPlayerAt,pendingSupport.completesAt);
      }
      let bastionBlocks:{id:string;name:string;amount:number}[]=[];
      if(support){compactStoryHealScaleV2(classResource,support.skill.effects.some(e=>e.kind==='heal'),true);const spentSupport=compactSpendResourceV2(classResource,support.skill.resourceSpend);resourceEvent('resource_spend',now,support.skill.id,spentSupport.change);if(spentSupport.spent){ironProc(now,'spend',{spent:spentSupport.spent});supportProc(now,'spend',{spent:spentSupport.spent});}amount=support.damage;compactSupportReady[support.skill.id]=support.readyAtMs;const stored=compactSkills?.timedSupport?compactStoreSupportV2(timedSupport,support,playerMaxHp,authoredShieldCap(now)):0;
        if(support.blocked+stored>0){gain('shield_granted',now,support.skill.id);bastionShield(now,support.skill,support.blocked+stored);
          // The support response is the original pre-hit shield. A derived
          // capstone layer may absorb only its actual remaining damage.
          if(compactSkills?.bastionStoryTimeline&&amount>0){const extra=compactAbsorbShieldsV2(timedSupport,amount,playerMaxHp,authoredShieldCap(now));amount=extra.damage;bastionBlocks=extra.blocked;}
        }
      }
      const actualHpLost=Math.min(playerHp,amount),beforeHp=playerHp;
      playerHp=Math.max(0,playerHp-amount);
      defenseGems.damageTaken(now,beforeHp,playerHp,playerMaxHp);
      if(prevented>0||support?.blocked||absorbed?.blocked.length)defenseGems.defensive(now,'block');
      if(defensive&&kit?.guard||support?.skill.effects.some(e=>e.kind==='shield'))defenseGems.defensive(now,'ability');
      push({atMs:now,type:'boss_hit',label,abilityId,amount,critical});
      if(actualHpLost>0){
        gain('damage_taken',now,abilityId);ironProc(now,'damage_taken',{hpFraction:playerHp/playerMaxHp});dreadProc(now,'damage_taken',{amount:actualHpLost});
        const secondWind=compactStoryDamageTakenProcV2(classResource,now,{beforeHp,hp:playerHp,maxHp:playerMaxHp,amount:actualHpLost});
        if(secondWind>0){playerHp+=secondWind;push({atMs:now,type:'heal',label:'Second Wind',abilityId:'V2_PASSIVE:second_wind',skillKind:'heal',amount:secondWind});}
      }
      if((absorbed?.blocked.length??0)>0||(support?.blocked??0)>0||bastionBlocks.length>0)gain('shield_absorb',now,abilityId);
      for(const block of [...(absorbed?.blocked??[]),...bastionBlocks])push({atMs:now+1,type:'class_skill',label:block.name,abilityId:block.id,skillKind:'shield',amount:block.amount});
      if(support){
        if(support.blocked>0)push({atMs:now+1,type:'class_skill',label:support.skill.name,abilityId:support.skill.id,skillKind:'shield',amount:support.blocked});
        if(playerHp>0){const healed=Math.min(playerMaxHp-playerHp,support.healing);if(healed>0){playerHp+=healed;push({atMs:now+2,type:'class_skill',label:support.skill.name,abilityId:support.skill.id,skillKind:'heal',amount:healed});gain('effective_heal',now,support.skill.id);supportProc(now,'heal',{amount:healed});}
          applyGemHeal(now,support.attemptedHealing??support.healing,healed);
          compactApplySupportModifiersV2(compactModifiers,support.skill,now);
          supportGems.completeAction(now,true,(support.attemptedHealing??support.healing)>0||support.blocked+support.remainingShield>0);
          gems.completeAbility(now,support.skill.id,'support',(support.attemptedHealing??support.healing)>0||support.blocked+support.remainingShield>0||support.hots.length>0);}
      }else if(defensive){
        // Heals restore a share of the hit taken (Dawnkeeper) or of the damage
        // the guard prevented (Dreadguard, Stonecaller; already ability-scaled).
        const healBudget=kit!.heal?Math.floor(amount*Math.min(1.5,kit!.heal*classScale*classHealingScale*ap))+Math.floor(treeHealingFlat*ap)
          :Math.floor(prevented*(kit!.recoverPrevented??0)*classScale*classHealingScale)+(prevented>0&&(kit!.recoverPrevented??0)>0?Math.floor(treeHealingFlat*ap):0);
        if(playerHp>0&&healBudget>0){
          restored=Math.max(0,Math.min(playerMaxHp-playerHp,healBudget));
          if(restored>0)playerHp+=restored;
        }
        if(prevented>0||restored>0){
          nextClassReadyAtMs=now+Math.round(classAbility!.cooldownSeconds*1000);
          skillStrikePending=true;
          push({atMs:now+1,type:'class_skill',label:classAbility!.name,
            abilityId:classAbility!.id,skillKind:prevented>0?'shield':'heal',
            amount:prevented>0?prevented:restored});
          // Shield and recovery are one real cast, not two cooldown uses.
          if(prevented>0&&restored>0)
            push({atMs:now+2,type:'class_skill',label:classAbility!.name,
              abilityId:classAbility!.id,skillKind:'heal',amount:restored});
        }
      }else if(prevented>0&&classId==='BASTION'){
        // A residual fortress layer is protective, not a second ability cast.
        push({atMs:now+1,type:'class_skill',label:classAbility!.name,
          abilityId:classAbility!.id,skillKind:'shield',amount:prevented});
      }
      // Oathwall reflection uses only the absorbed portion of its own
      // shield. It does not roll accuracy, award resources or trigger procs.
      if(compactSkills?.classId==='IRONWARDEN'&&bossHp>0){
        const reflectBlocks=[...(absorbed?.blocked??[]),...(support&&support.blocked>0?[{id:support.skill.id,name:support.skill.name,amount:support.blocked}]:[])];
        for(const block of reflectBlocks){
          const gate=mode==='story'&&phase===1?phase2GateHp:mode==='story'&&phase===2?phase3GateHp:0;
          const reflected=Math.max(0,Math.min(bossHp-gate,Math.floor(compactShieldReflectionV2(compactSkills,block.id,block.amount))));
          if(reflected<=0)continue;
          bossHp-=reflected;push({atMs:now+2,type:'player_hit',label:'Reflective Oath',abilityId:'V2_SHIELD_REFLECT:'+block.id,skillKind:'damage',amount:reflected});
          if(phase===1&&bossHp<=phase2GateHp&&bossHp>0)enterPhase(now+2,2);
          else if(phase===2&&bossHp<=phase3GateHp&&bossHp>0)enterPhase(now+2,3);
        }
      }
      // Mirror the existing V2 passive retaliation lane: HP lost plus max-HP
      // scaling and a rolling five-second regional-boss budget. No proc on a
      // miss, lethal hit, heal, or shield-only event; never bypass story gates.
      if(retaliation>0&&playerHp>0&&actualHpLost>0&&bossHp>0){
        while(retaliationHistory.length&&now-retaliationHistory[0].atMs>=5000)retaliationHistory.shift();
        const gate=mode==='story'&&phase===1?phase2GateHp:mode==='story'&&phase===2?phase3GateHp:0;
        const reflected=Math.floor(treeRetaliationDamageV2({fraction:retaliation,actualHpLost,defenderMaxHp:playerMaxHp,attackerMaxHp:bossMaxHp,attackerHp:bossHp-gate,atMs:now,history:retaliationHistory,regionalBoss:true}));
        if(reflected>0){
          bossHp-=reflected;
          retaliationHistory.push({atMs:now,amount:reflected});
          push({atMs:now+3,type:'player_hit',label:'Damage Retaliation',abilityId:'TREE_RETALIATION',amount:reflected});
          if(phase===1&&bossHp<=phase2GateHp&&bossHp>0)enterPhase(now+3,2);
          else if(phase===2&&bossHp<=phase3GateHp&&bossHp>0)enterPhase(now+3,3);
        }
      }
    }
    nextBossAt+=attackInterval;
  }

  if(bossHp>0&&playerHp>0){
    now=maxDurationMs;
    push({atMs:now-900,type:'telegraph',label:boss.text.enrageTelegraph,abilityId:boss.text.enrageId});
    const amount=Math.max(playerHp,Math.round(playerMaxHp*.75));
    playerHp=0;
    push({atMs:now,type:'boss_hit',label:boss.text.enrageLabel,abilityId:boss.text.enrageId,amount});
  }

  const won=bossHp<=0&&playerHp>0;
  if(won&&player.nativeSustenance){const reward=createNativeSustenanceV2(player.nativeSustenance).kill(now,playerHp,playerMaxHp,true);playerHp+=reward.heal;if(reward.heal>0)push({atMs:now,type:'heal',label:'Sustenance',amount:reward.heal});}
  push({atMs:Math.min(maxDurationMs,now+450),type:won?'victory':'defeat',label:won?boss.text.victory:boss.text.defeat});
  events.sort((a,b)=>a.atMs-b.atMs||a.type.localeCompare(b.type));
  return {
    bossId:boss.id,bossName:boss.name,mode,won,
    durationMs:Math.min(maxDurationMs,now+450),
    bossMaxHp,playerMaxHp,finalBossHp:Math.max(0,Math.round(bossHp)),finalPlayerHp:Math.max(0,Math.round(playerHp)),foodConsumed:0,potionConsumed:0,
    phasesReached,events,
    player:{hitChance:playerHitChance,critChance:clamp(player.critChance,0,.75),attackIntervalMs:playerAttackIntervalMs},
    boss:{accuracy:bossSecondary.accuracy,evasion:bossSecondary.evasion,critChance:bossSecondary.critChance,critMultiplier:bossSecondary.critMultiplier,haste:bossSecondary.haste},
  };
}
