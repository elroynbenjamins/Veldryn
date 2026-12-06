import type {CombatantDefinition} from './types';

/** Harmony tonics grant ability power: a frozen multiplier on everything a
 * combatant's own authored class abilities do (damage, including their DoT
 * ticks, heals and shields). BASIC attacks and anything not cast from the
 * combatant's own ability list never borrow it. */
export function alchemyAbilityMultiplier(definition:CombatantDefinition,abilityId:string):number{
 const ability=definition.alchemyModifiers?.ability;
 if(ability===undefined||ability===1||abilityId==='BASIC')return 1;
 if(!Number.isFinite(ability)||ability<1||ability>1.5)return 1;
 return definition.abilities.some(a=>a.id===abilityId)?ability:1;
}
