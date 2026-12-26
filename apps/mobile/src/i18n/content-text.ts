import {guildNavigationContentText} from './guild-navigation-ui';
import {useCallback} from 'react';
import {accountText} from './account';
import {storeComparisonText} from './store-comparison';
import {storePackageText} from './store-package';
import {companionContent} from './companions';
import {ITEMS} from '../content/items';
import {RECIPES} from '../content/skills';
import {localizedRecipeName} from './crafting-recipe-names';
import {craftingDetailContent} from './crafting-details';
import {creationText} from './creation';
import {composedText,gapRow,measuredText,numberedText,registerCatalogs,sentenceText} from './gap-fill';
import {localizeGameplay} from './gameplay';
import {gearName} from './gear-names';
import {itemDetailContent} from './item-details';
import type {Language} from './languages';
import {profileText} from './profile';
import {progressionText} from './progression';
import {questJournalText} from './quest-journal-ui';
import {journalAchievementDisplayTitle} from './recent-screens';
import {textA} from './screen-copy-a';
import {textB} from './screen-copy-b';
import {textC} from './screen-copy-c';
import {textD} from './screen-copy-d';
import {socialLabel} from './social';
import {localizedItemName} from './starter-item-names';
import {interpolateTranslation,type TranslationParams} from './translator';
import {useGameLanguage} from './GameLanguageProvider';

type Lookup=(language:Language,source:string)=>string;
const itemContent:Lookup=(language,source)=>itemDetailContent(language,source,value=>localizeGameplay(language,value));
/** Item and recipe names are translated by id; composed texts such as "Collect Moss Fiber" only carry the name. */
let namedContent:Map<string,(language:Language)=>string>|undefined;
const contentName:Lookup=(language,source)=>{
 namedContent??=new Map([...RECIPES.map(recipe=>[recipe.name,(target:Language)=>localizedRecipeName(target,recipe)] as const),...ITEMS.map(item=>[item.name,(target:Language)=>localizedItemName(target,item.id)] as const)]);
 return namedContent.get(source)?.(language)??source;
};
/** Gear this version does not know yet: a newer server, a preview. */
const gearContent:Lookup=(language,source)=>gearName(language,source)??source;
/** Asked in this order. Companion copy is last because it also rewrites upper-case labels. */
const LOOKUPS:readonly Lookup[]=[
 guildNavigationContentText,
 localizeGameplay,itemContent,(language,source)=>craftingDetailContent(language,source,value=>value??''),
 storePackageText,storeComparisonText,accountText,progressionText,profileText,journalAchievementDisplayTitle,textA,textB,textC,textD,creationText,questJournalText,socialLabel,contentName,gearContent,companionContent,
];
/** The translation of an authored English text from whichever catalog holds it, or undefined.
 * For content fields and error sentences that several screens share; a screen's own literals use its own catalog. */
export const knownText=registerCatalogs((language,source)=>{
 if(!source)return undefined;
 const row=gapRow(language,source)??numberedText(language,source)??sentenceText(language,source)??measuredText(language,source);
 if(row!==undefined)return row;
 for(const lookup of LOOKUPS){const translated=lookup(language,source);if(translated&&translated!==source&&translated!==composedText(language,source))return translated;}
 return composedText(language,source);
},(language,name)=>{const shown=contentName(language,name);return shown===name?undefined:shown;});
/** Authored content (names, descriptions, effects, requirements) in the player's language; unknown text stays English. */
export function contentText(language:Language,source:string|undefined,params:TranslationParams={}):string{
 return source?interpolateTranslation(knownText(language,source)??source,params):'';
}
export function useContentText():(source:string|undefined,params?:TranslationParams)=>string{
 const language=useGameLanguage();
 return useCallback((source:string|undefined,params:TranslationParams={})=>contentText(language,source,params),[language]);
}
