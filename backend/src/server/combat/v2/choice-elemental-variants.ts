/** Candidate authored elemental variants for the private choice-enabled path.
 * No new hits, damage coefficients, status effects, class roles or live routes.
 * Only exact selected variant IDs are eligible; unknown variants are unchanged. */
import type {AbilityDefinition,DamageType} from '../types';
import {variantIdV2} from './skill-catalog';
import type {ClassIdV2} from './build-contract';
type Conversion={classId:ClassIdV2;skill:string;variant:string;channel:Exclude<DamageType,'physical'|'true'>;kind:'damage'|'dot'};
export const CHOICE_ELEMENTAL_VARIANTS_V2:readonly Readonly<Conversion>[]=Object.freeze(([
 {classId:'IRONWARDEN',skill:'Rune Bash',variant:'Breaker Rune',channel:'arcane',kind:'damage'},
 {classId:'BASTION',skill:'Citadel Slam',variant:'Quake',channel:'nature',kind:'damage'},
 {classId:'DREADGUARD',skill:'Dread Challenge',variant:'Terror Call',channel:'shadow',kind:'damage'},
 {classId:'DREADGUARD',skill:'Binding Chain',variant:'Barbed Chain',channel:'shadow',kind:'damage'},
 {classId:'DREADGUARD',skill:'Soul Rend',variant:'Terror Rend',channel:'shadow',kind:'damage'},
 {classId:'DREADGUARD',skill:'Harbinger Strike',variant:'Unnerving',channel:'shadow',kind:'damage'},
 {classId:'WAYFINDER',skill:'Windshot',variant:'Gale',channel:'nature',kind:'damage'},
 {classId:'WAYFINDER',skill:'Perfect Quarry',variant:'Hunting Party',channel:'nature',kind:'damage'},
 {classId:'WAYFINDER',skill:'Twin Arrows',variant:'Twin Fang',channel:'nature',kind:'damage'},
 {classId:'WAYFINDER',skill:'Heartseeker',variant:'Hawkeye',channel:'nature',kind:'damage'},
 {classId:'WAYFINDER',skill:'Hunter Mark',variant:'Trapper',channel:'ice',kind:'damage'},
 {classId:'WAYFINDER',skill:'Snare Shot',variant:'Binding',channel:'ice',kind:'damage'},
 {classId:'RAVAGER',skill:'Sunder Blow',variant:'Seismic',channel:'nature',kind:'damage'},
 {classId:'KNIFE_DANCER',skill:'Scarlet Loop',variant:'Shadow Arc',channel:'shadow',kind:'damage'},
 {classId:'KNIFE_DANCER',skill:'Feintstep',variant:'Ghoststep',channel:'shadow',kind:'damage'},
 {classId:'KNIFE_DANCER',skill:'Blade Flurry',variant:'Shadow',channel:'shadow',kind:'damage'},
 {classId:'KNIFE_DANCER',skill:'Twin Fang',variant:'Venom',channel:'nature',kind:'dot'},
 {classId:'DAWNKEEPER',skill:'Sun Smite',variant:'Searing',channel:'fire',kind:'damage'},
 {classId:'DAWNKEEPER',skill:'Sun Smite',variant:'Merciful',channel:'fire',kind:'damage'},
 {classId:'DAWNKEEPER',skill:'Sun Smite',variant:'Dazzling',channel:'fire',kind:'damage'},
] satisfies Conversion[]).map(x=>Object.freeze(x)));
export function applyChoiceElementalVariantV2(classId:ClassIdV2,variantId:string,ability:AbilityDefinition):AbilityDefinition{
 const rule=CHOICE_ELEMENTAL_VARIANTS_V2.find(r=>r.classId===classId&&variantIdV2(r.classId,r.skill,r.variant)===variantId);
 if(!rule)return ability;
 if(ability.name!==rule.skill)throw Error('choice_elemental_variant_identity');
 let converted=0;
 const effects=ability.effects.map(e=>{
  if(e.kind!==rule.kind||(e.damageType!==undefined&&e.damageType!=='physical'))return e;
  converted++;return {...e,damageType:rule.channel};
 });
 if(!converted)throw Error('choice_elemental_variant_missing_physical_effect');
 return {...ability,effects};
}
