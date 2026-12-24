import {withIndonesian} from './indonesian';
import type {Language} from './languages';

/** Narrow, authored crafting metadata; never treat player-provided text as a template. */
export const equipmentMaterialMetadataRows=withIndonesian({
 en:'{tiers} crafting material',
 de:'{tiers}-Handwerksmaterial',
 es:'Material de fabricación {tiers}',
 nl:'{tiers}-maakmateriaal',
 it:'Materiale di creazione {tiers}',
 fr:'Matériau de fabrication {tiers}',
 ru:'Материал для изготовления {tiers}',
 tr:'{tiers} üretim malzemesi',
 pt:'Material de criação {tiers}',
} as const) satisfies Record<Language,string>;

export function equipmentMaterialMetadataText(language:Language,source:string):string|undefined{
 // Accept the retired authored metadata as well as current copy without displaying the version.
 const match=/^(?:EQUIPMENT 2\.0 · )?(T[1-9](?:(?:\/|–)T[1-9])*)(?: MATERIAL| crafting material)$/.exec(source);
 if(!match)return undefined;
 return equipmentMaterialMetadataRows[language].replace('{tiers}',match[1]);
}
