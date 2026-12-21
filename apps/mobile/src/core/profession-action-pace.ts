import type {GameState,SkillId} from './types';
import {characterPermanentMultipliers} from './permanent-boosts';
import {selectedFaithBlessing} from './faith';
import {professionMasteryMultipliers} from './profession-mastery-v40';
import {skillAffinityModifiers} from './class-skill-affinities';
import {forgeLevel,forgeSpeedBonus} from './forge-mastery';
import {earlyActionTimeScale,earlyActionTimeScaleForSkill} from './early-action-pacing';
import {enchantingLevel} from './account-enchanting-progress';

export interface ProfessionActionDefinition{id:string;skillId:SkillId;seconds:number;xp:number;}
export type ProfessionActionMode='batch'|'forge'|'instant';
/** Does not change inputs, output quantity, quality odds, or any combat multiplier. */
export function professionActionPace(state:GameState,recipe:ProfessionActionDefinition,mode:ProfessionActionMode){
 const permanent=characterPermanentMultipliers(state);
 const mastery=professionMasteryMultipliers(recipe.id,state.account.professionMasteryByAction?.[recipe.id]);
 const affinity=skillAffinityModifiers(state.character?.classId,recipe.skillId);
 // Forge keeps its existing XP behavior. Crafting-speed modifiers apply to all timed
 // crafting/processing modes; instant recipes have no duration to reduce.
 // Forging intentionally ignores generic permanent skill XP buffs, but the selected
 // Faith Experience blessing explicitly covers all professions including timed forging.
 const faith=selectedFaithBlessing(state,'experience');
 const forgeXp=faith?.family==='xp'?1+faith.bonus:1;
 const rawXpPerAction=recipe.xp*mastery.xp*(mode==='forge'?forgeXp:permanent.skillXpMultiplier)*affinity.xpMultiplier;
 // Round new Cooking batch rewards after all XP modifiers. Existing reservations retain their saved rate.
 const xpPerAction=recipe.skillId==='cooking'&&mode==='batch'?Math.round(rawXpPerAction/10)*10:rawXpPerAction;
 const speed=mastery.speed*(mode==='instant'?1:permanent.craftingSpeedMultiplier)*affinity.speedMultiplier*(mode==='forge'?1+forgeSpeedBonus(forgeLevel(state)):1);
 // The first levels of a profession run faster than its authored pace. Inputs,
 // outputs and XP per action are untouched; only the wait is shortened.
 // Enchanting is account-wide once its ledger exists: the character row is then
 // frozen, so reading it would leave every alt on the early pace for good.
 const early=recipe.skillId==='enchanting'?earlyActionTimeScale(enchantingLevel(state)):earlyActionTimeScaleForSkill(state.skills,recipe.skillId);
 const rawSeconds=recipe.seconds*early/Math.max(.1,speed);
 const cycleSeconds=mode==='instant'?0:mode==='forge'?Math.max(1,Math.ceil(rawSeconds)):Math.max(1,rawSeconds);
 return {cycleSeconds,xpPerAction,affinity,mastery,speed};
}
