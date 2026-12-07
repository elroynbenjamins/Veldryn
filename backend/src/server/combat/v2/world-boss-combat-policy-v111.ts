/**
 * Hidden World Boss V111 — the Combat 2.0 numbers World Boss fights with.
 *
 * V110 left the policy slot empty. This is the first real entry. It is NOT a
 * new set of numbers: it is the same compact Combat 2.0 scale the regional
 * story bosses (Sand Tyrant, Frost Wyrm) are balanced on, taken from the same
 * sources, so World Boss and the story bosses agree on what a character is:
 *
 *  - class stats: the role starts and level curve of the regional boss matrix
 *    (`choice-progression-tier-matrix`, `choiceClassStatsAtLevelV2`);
 *  - class abilities and basic attack: the nine server-authored launch kits;
 *  - gear: authored base stats x Forge rarity x quality (Q0 = -25 %, Q50 = +0,
 *    Q100 = +25 %), the multipliers of the Equipment 2.0 roller;
 *  - affixes: the Forge roller's ranges and its roll count per tier and rarity.
 *
 * Not counted in this version: set bonuses and the passive tree. A loader
 * must hand items over without a set family until a later version adds them.
 *
 * World Boss stays closed until the runtime is mounted with `enabled: true`;
 * exporting a policy activates nothing.
 */
import {launchPlayer} from '../content/launch-combat';
import type {CombatStats} from '../types';
import {V2_SERVER_RARITY_BANDS,V2_SERVER_RARITY_BASE_MULTIPLIER} from '../../equipment/equipment-crafting-v2-rolls';
import {CLASS_ROLES_V2,type ClassIdV2,type RoleV2} from './build-contract';
import {choiceClassStatsAtLevelV2} from './choice-progression-class-curve';
import type {ApprovedClassProfileV2} from './class-baseline';
import {EQUIPMENT_AFFIXES_V2,type EquipmentAffixIdV2,type ServerAffixPolicyV2} from './equipment-affixes';
import {equipmentQualityMultiplierV2} from './equipment-scaling-policy';
import {CLASS_NAMES_V2} from './skill-catalog';
import type {WorldBossCombatPolicyV110} from './world-boss-roster-live-v110';

export const WORLD_BOSS_COMBAT_POLICY_VERSION_V111='wb_combat_2_0_compact_v1' as const;
/** Launch level cap of Combat 2.0. */
export const WORLD_BOSS_COMBAT_MAX_LEVEL_V111=60 as const;
/** The curve reaches +10 % at level 75, exactly as the regional boss matrix draws it. */
const CURVE_END_LEVEL=75,CURVE_MAX_GROWTH_BPS=1000;

/** Level-1 class stats by role, the regional boss matrix's `statsFor`. */
export const WORLD_BOSS_ROLE_START_V111:Readonly<Record<RoleV2,Readonly<CombatStats>>>=Object.freeze({
 tank:Object.freeze({maxHp:180,attackPower:20,healingPower:12,defense:24,accuracy:350,evasion:140,critChance:.05,critMultiplier:1.5,haste:0}),
 damage:Object.freeze({maxHp:115,attackPower:28,healingPower:8,defense:11,accuracy:350,evasion:140,critChance:.05,critMultiplier:1.5,haste:0}),
 support:Object.freeze({maxHp:135,attackPower:18,healingPower:29,defense:15,accuracy:350,evasion:140,critChance:.05,critMultiplier:1.5,haste:0}),
});
export function worldBossClassStatsV111(classId:ClassIdV2,level:number):CombatStats{
 if(!Object.prototype.hasOwnProperty.call(CLASS_ROLES_V2,classId)||!Number.isSafeInteger(level)||level<1||level>WORLD_BOSS_COMBAT_MAX_LEVEL_V111)
  throw Error('world_boss_v111_invalid_class_level');
 return choiceClassStatsAtLevelV2(WORLD_BOSS_ROLE_START_V111[CLASS_ROLES_V2[classId]],level,CURVE_END_LEVEL,CURVE_MAX_GROWTH_BPS);
}

const CLASSES=Object.keys(CLASS_ROLES_V2) as ClassIdV2[];
const profiles=Object.fromEntries(CLASSES.map(classId=>{
 // Ability coefficients do not depend on level; the kit is read once.
 const kit=launchPlayer(CLASS_NAMES_V2[classId],25);
 // Saves made before the level-60 cap can still hold a higher level: such a character fights with level-60 stats.
 const profile:ApprovedClassProfileV2={classId,minLevel:1,maxLevel:100,
  statsAtLevel:level=>worldBossClassStatsV111(classId,Math.min(level,WORLD_BOSS_COMBAT_MAX_LEVEL_V111)),
  basicAttackMs:kit.basicAttackMs,basicAttackCoeff:kit.basicAttackCoeff,abilities:kit.abilities};
 return [classId,profile];
})) as Record<ClassIdV2,ApprovedClassProfileV2>;

const RARITIES=['common','uncommon','rare','epic','legendary','mythic'] as const;
const TIERS=[1,2,3,4,5] as const;
const STATS:readonly (keyof CombatStats)[]=['maxHp','attackPower','healingPower','defense','accuracy','evasion','critChance','critMultiplier','haste'];
/** Sanity ceilings far above anything a legal build reaches; they stop corrupt data, they do not shape balance. */
const ceilings=Object.fromEntries(STATS.map(key=>[key,1e6])) as Record<keyof CombatStats,number>;
const rarityMultipliers=Object.freeze({...V2_SERVER_RARITY_BASE_MULTIPLIER});
/** Roll count per tier and rarity, from the Forge bands (T1-T2 low tier, T3+ high tier). */
const countsByTierRarity=Object.fromEntries(TIERS.flatMap(tier=>V2_SERVER_RARITY_BANDS.map(band=>
 ['T'+tier+':'+band.rarity,tier<=2?band.affixesLowTier:band.affixesHighTier])));
/** One envelope for every roll: the Forge ranges run from 0.2 % (T1 low) to 6.6 % (T5 high). */
const limits=Object.fromEntries((Object.keys(EQUIPMENT_AFFIXES_V2) as EquipmentAffixIdV2[]).map(id=>[id,{min:.001,max:.1}])) as ServerAffixPolicyV2['limits'];

export const WORLD_BOSS_COMBAT_POLICY_V111:WorldBossCombatPolicyV110=Object.freeze({
 version:WORLD_BOSS_COMBAT_POLICY_VERSION_V111,
 classBaseline:{version:WORLD_BOSS_COMBAT_POLICY_VERSION_V111,profiles},
 rarityPolicy:{version:WORLD_BOSS_COMBAT_POLICY_VERSION_V111,order:RARITIES,multipliers:rarityMultipliers},
 basePolicy:{rarityMultipliers,qualityMultiplier:equipmentQualityMultiplierV2,ceilings},
 setsPolicy:{effectsByThreshold:{},ceilings},
 affixPolicy:{limits,countsByTierRarity,maxFinalHaste:1,maxFinalCritChance:1,maxFinalCritMultiplier:10,
  maxAdvancedEffects:{accuracyPp:1,evasionPp:1,penetrationPp:1,wardPp:1,shieldStrengthPct:1,hexPotencyPct:1,
   abilityDamagePct:1,forgeHealingPowerPct:1,tenacityPp:1}},
 setsById:{},
});
/** Every policy a stored roster may name, and the one new attempts are frozen with. */
export const WORLD_BOSS_COMBAT_POLICIES_V111:readonly WorldBossCombatPolicyV110[]=Object.freeze([WORLD_BOSS_COMBAT_POLICY_V111]);
export const WORLD_BOSS_CURRENT_COMBAT_POLICY_VERSION_V111=WORLD_BOSS_COMBAT_POLICY_VERSION_V111;
