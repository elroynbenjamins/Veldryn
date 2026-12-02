/** Candidate profiles for QA and future authenticated enemy-kit authoring.
 * No live enemy mutations. Tier checkpoints are not world travel/gear gates. */
import {ELEMENTS,type Element,type ElementTotals} from './choice-elemental-equipment';
export const CHOICE_ENEMY_ELEMENT_VERSION='choice-enemy-elements-v1' as const;
type Region='asterfall'|'sunscar'|'frostmarch';
type Kind='normal'|'elite'|'boss';
const regions:Readonly<Record<Region,{resists:Element;weakTo:Element}>>={
 asterfall:{resists:'nature',weakTo:'fire'},
 sunscar:{resists:'fire',weakTo:'ice'},
 frostmarch:{resists:'ice',weakTo:'fire'},
};
// Match exact authored boss identity; elemental values are proposed,
// not claims about existing boss weakness/resistance definitions.
const bosses:Readonly<Record<string,{region:Region;resists:Element;weakTo:Element}>>={
 BOSS_EXP_ROOT:{region:'asterfall',resists:'nature',weakTo:'fire'},
 BOSS_EXP_BELL:{region:'asterfall',resists:'shadow',weakTo:'arcane'},
 BOSS_EXP_SOLAR:{region:'sunscar',resists:'fire',weakTo:'ice'},
 BOSS_EXP_SPHINX:{region:'sunscar',resists:'arcane',weakTo:'shadow'},
 BOSS_EXP_BELLBEAST:{region:'frostmarch',resists:'ice',weakTo:'fire'},
 BOSS_EXP_CANTOR:{region:'frostmarch',resists:'ice',weakTo:'nature'},
};
export function candidateEnemyElementsV2(region:Region,tier:number,kind:Kind,bossId?:string){
 if(!Object.hasOwn(regions,region)||!Number.isSafeInteger(tier)||tier<1||tier>5||!['normal','elite','boss'].includes(kind))throw Error('choice_enemy_elements_invalid_context');
 const profile=kind==='boss'&&bossId?bosses[bossId]:regions[region];
 if(!profile||kind==='boss'&&bossId&&(!Object.hasOwn(bosses,bossId)||bosses[bossId].region!==region)||kind!=='boss'&&bossId)throw Error('choice_enemy_elements_boss_identity');
 const base=500+(tier-1)*150;
 const resistance=kind==='normal'?base:kind==='elite'?base+300:base+600;
 const weakness=kind==='normal'?base:kind==='elite'?base+100:base+200;
 const resistanceBps:ElementTotals=Object.freeze({[profile.resists]:resistance,[profile.weakTo]:-weakness});
 if(!ELEMENTS.includes(profile.resists)||!ELEMENTS.includes(profile.weakTo)||profile.resists===profile.weakTo)throw Error('choice_enemy_elements_invalid_profile');
 return Object.freeze({version:CHOICE_ENEMY_ELEMENT_VERSION,region,tier,kind,bossId:bossId??null,resistanceBps,
  weakness:profile.weakTo,resistance:profile.resists,releaseEnabled:false as const});
}
