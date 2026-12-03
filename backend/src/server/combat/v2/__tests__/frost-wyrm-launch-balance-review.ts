/** Level-60 launch balance diagnostic. Exact Frost Wyrm identity and existing
 * private counterplay kit; candidate numbers, NOT a published enemy or reward.
 * No adaptive tuning by class, quality, CP, or fight result. */
import type {CombatStats} from '../../types';
import {FINAL_STORY_BOSS_V2,SUNSCAR_STORY_BOSS_V2} from '../../../progression/v2/combat-launch-scope';
import {createCompletionBossReviewV2} from './regional-completion-boss-review';
/** Round 2: reduce incoming burst first, preserve boss health and mechanics. */
export const FROST_WYRM_BALANCE_BASE_V2=Object.freeze({
 maxHp:5500,attackPower:45,defense:130,healingPower:0,accuracy:450,evasion:200,
 critChance:0,critMultiplier:1.5,haste:0,
} satisfies CombatStats);
export function frostWyrmLaunchCandidateV2(pressureBps:number){
 if(![8000,10000,12000].includes(pressureBps))throw Error('invalid_frost_wyrm_pressure');
 const factor=pressureBps/10000;
 const base=FROST_WYRM_BALANCE_BASE_V2;
 const stats={...base,maxHp:Math.round(base.maxHp*factor),attackPower:Math.round(base.attackPower*factor),
  defense:Math.round(base.defense*factor)};
 // The historical lvl75 fixture stays untouched. Reuse its mechanics only.
 const historical=createCompletionBossReviewV2('BOSS_003',stats,'mechanics');
 const enemy={...historical.enemy,level:FINAL_STORY_BOSS_V2.targetCombatLevel,
  tags:['qa:frost-wyrm-launch60']};
 return {enemy,pressureBps,preparationTier:FINAL_STORY_BOSS_V2.preparationTier,releaseEnabled:false as const};
}

/** Independent T4 / level45 predecessor, no T5 dependency. */
export const SAND_TYRANT_BALANCE_BASE_V2=Object.freeze({maxHp:4000,attackPower:36,defense:100,healingPower:0,accuracy:450,evasion:200,critChance:0,critMultiplier:1.5,haste:0} satisfies CombatStats);
export function sandTyrantLaunchCandidateV2(pressureBps:number){
 if(![8000,10000,12000].includes(pressureBps))throw Error('invalid_sand_tyrant_pressure');
 const f=pressureBps/10000,b=SAND_TYRANT_BALANCE_BASE_V2;
 const stats={...b,maxHp:Math.round(b.maxHp*f),attackPower:Math.round(b.attackPower*f),defense:Math.round(b.defense*f)};
 const historical=createCompletionBossReviewV2('BOSS_002',stats,'mechanics');
 return {enemy:{...historical.enemy,level:SUNSCAR_STORY_BOSS_V2.targetCombatLevel,tags:['qa:sand-tyrant-launch45']},pressureBps,preparationTier:SUNSCAR_STORY_BOSS_V2.preparationTier,releaseEnabled:false as const};
}
