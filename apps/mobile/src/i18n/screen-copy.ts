import {earlyLocaleText} from './early-locales';
import {gapText} from './gap-fill';
import type {Language} from './languages';
import {interpolateTranslation,type TranslationParams} from './translator';

/** One translation per language in COLUMN order; Chinese comes from its pack through earlyLocaleText. */
export type ScreenCopyRow=readonly [de:string,es:string,nl:string,it:string,fr:string,ru:string,tr:string,id:string,pt:string];

const COLUMN:Record<Exclude<Language,'en'|'zh'>,number>={de:0,es:1,nl:2,it:3,fr:4,ru:5,tr:6,id:7,pt:8};

/** Screen copy keyed by its exact English source. A row wins over the shared dictionaries
 * because it was written for that screen; the shared gap rows come last and unknown text stays English. */
export function createScreenCopy(rows:Readonly<Record<string,ScreenCopyRow>>){
 return (language:Language,source:string,params?:TranslationParams):string=>{
  const row=language!=='en'&&language!=='zh'&&Object.prototype.hasOwnProperty.call(rows,source)?rows[source]:undefined;
  return interpolateTranslation(row?row[COLUMN[language as keyof typeof COLUMN]]:earlyLocaleText(language,source)??gapText(language,source)??source,params);
 };
}
