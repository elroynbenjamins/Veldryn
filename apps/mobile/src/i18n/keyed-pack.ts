import {gapText} from './gap-fill';
import type {Language} from './languages';
import {PT_BR_ROWS} from './pt-br';
import {ZH_ROWS} from './zh';

/** Languages whose texts live in one pack keyed by the exact English text, instead of a column in every catalog. */
const PACKS={pt:PT_BR_ROWS,zh:ZH_ROWS} satisfies Partial<Record<Language,Readonly<Record<string,string>>>>;
export type PackLanguage=keyof typeof PACKS;

export function isPackLanguage(language:Language):language is PackLanguage{return language==='pt'||language==='zh';}
/** The row of exactly this English text in the pack, or undefined. */
export function packRow(language:PackLanguage,source:string):string|undefined{
 const rows=PACKS[language];
 return Object.prototype.hasOwnProperty.call(rows,source)?rows[source]:undefined;
}
/** The text in a language with a pack. Unknown text (player, server or not yet translated) falls back to English. */
export function packText(language:PackLanguage,source:string):string{return packRow(language,source)??gapText(language,source)??source;}
