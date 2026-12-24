import {gapText} from './gap-fill';
import type {Language} from './languages';

/** Display-only translation. The original catalog strings remain the inputs to the combat parser.
 * Percentage lists are composed by gap-patterns.ts; conditional prose is looked up as a whole sentence. */
export function equipmentSetBonusText(language:Language,source:string,fallback:(value:string)=>string):string{
 return gapText(language,source)??fallback(source);
}
