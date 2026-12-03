/** Review-only display priorities, not CP weights or equip restrictions.
 * All 18 specializations use their actual authored identity, with class
 * role fallback before specialization unlock. Never suppress a stat loss.
 */
import {CLASS_ROLES_V2,type ClassIdV2} from '../combat/v2/build-contract';
import {CLASS_NAMES_V2,specializationIdV2} from '../combat/v2/skill-catalog';
import {SPECIALIZATION_STYLES_V2} from '../combat/v2/specialization-styles';
const roleFocus={
 tank:['maxHp','defense','wardPp','forgeHealingPowerPct'],
 damage:['attackPower','critChance','critMultiplier','abilityDamagePct','penetrationPp'],
 support:['healingPower','forgeHealingPowerPct','forgeHealingPowerPct','haste'],
} as const;
const specFocus:Readonly<Record<string,readonly string[]>>={
 Sentinel:['defense','forgeHealingPowerPct','maxHp'],Warlord:['attackPower','abilityDamagePct','defense'],
 Fortress:['maxHp','defense','forgeHealingPowerPct'],Guardian:['forgeHealingPowerPct','healingPower','defense'],
 Bloodbound:['maxHp','healingPower','forgeHealingPowerPct'],Harbinger:['attackPower','abilityDamagePct','maxHp'],
 Deadeye:['critChance','critMultiplier','accuracyPp'],Pathfinder:['haste','attackPower','accuracyPp'],
 Executioner:['abilityDamagePct','critMultiplier','attackPower'],Berserker:['haste','attackPower','critChance'],
 Cursebinder:['attackPower','abilityDamagePct','haste'],Voidcaller:['attackPower','abilityDamagePct','critChance'],
 Bladedancer:['haste','critChance','attackPower'],Shadowblade:['evasion','evasionPp','defense'],
 Lightbringer:['healingPower','forgeHealingPowerPct','haste'],Sunwarden:['attackPower','abilityDamagePct','forgeHealingPowerPct'],
 Earthwarden:['forgeHealingPowerPct','defense','healingPower'],Runeshaper:['haste','attackPower','healingPower'],
};
export function reviewEquipmentStatFocusQA(classId:ClassIdV2,specId:string|null){
 const role=CLASS_ROLES_V2[classId];if(!role)return null;
 const spec=specId===null?undefined:SPECIALIZATION_STYLES_V2.find(s=>s.classId===classId&&specializationIdV2(classId,s.name)===specId);
 // An unrecognized synthetic/legacy spec must not be presented as a verified one.
 if(specId!==null&&!spec)return null;
 const priorities=spec?specFocus[spec.name]:[];
 if(spec&&!priorities)throw Error('eq2_missing_spec_review_focus');
 return {classId,className:CLASS_NAMES_V2[classId],role,specializationId:specId,specializationName:spec?.name??null,priorityStats:[...new Set([...priorities,...roleFocus[role]])],scope:'display_priority_only' as const};
}
