import type {Language} from './languages';
import {earlyLocaleText} from './early-locales';
import {gapRow,gapText,sentenceText} from './gap-fill';
import {chineseDuration} from './duration-format';

export type TranslationParams=Record<string,string|number>;

/** English templates carry one plural form. A count of exactly one reads "1 member", not
 * "1 members". Other languages use their own words, so these nouns do not match them. */
const ENGLISH_SINGULAR:Readonly<Record<string,string>>={'open spots':'open spot','available party slots':'available party slot',characters:'character',members:'member',contributors:'contributor',enemies:'enemy',attempts:'attempt',rewards:'reward',results:'result'};
const SINGULAR_PATTERN=new RegExp('\\{count\\} ('+Object.keys(ENGLISH_SINGULAR).join('|')+')\\b','g');
const singularize=(message:string,params:TranslationParams)=>Number(params.count)===1?message.replace(SINGULAR_PATTERN,(_match,noun:string)=>'{count} '+ENGLISH_SINGULAR[noun]):message;

/** What a screen has put together for a sentence: "5h 3m" gets Chinese time units, and a list of Chinese words the list comma. */
const chineseValue=(value:string)=>chineseDuration(value).replace(/([\u4e00-\u9fff）]), (?=[\d\u4e00-\u9fff])/g,'$1、');

/** Replace only catalog placeholders; interpolated names are never translated. */
export function interpolateTranslation(message:string,params:TranslationParams={}):string{
 // Only Chinese texts hold these characters.
 const chinese=/[\u4e00-\u9fff]/.test(message);
 return singularize(message,params).replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g,(placeholder,key:string)=>
  !Object.prototype.hasOwnProperty.call(params,key)?placeholder:chinese&&!/name|player/i.test(key)?chineseValue(String(params[key])):String(params[key]));
}

export function createTranslator<K extends string>(catalogs:Partial<Record<Language,Partial<Record<K,string>>>>){
 return (language:Language,key:K,params:TranslationParams={}):string=>{
  const read=(catalog:Partial<Record<K,string>>|undefined)=>catalog&&Object.prototype.hasOwnProperty.call(catalog,key)&&typeof catalog[key]==='string'?catalog[key]:undefined;
  const english=read(catalogs.en);
  const source=english??key,translated=(english?earlyLocaleText(language,english):undefined)??read(catalogs[language])??source;
  return interpolateTranslation(translated===source?gapText(language,source)??source:translated,params);
 };
}

/** For translators keyed by English text: use the gap rows when `result` is still that English text,
 * and the whole-sentence row when a word pattern translated only the beginning of a sentence. */
export function fillGap(language:Language,source:string,result:string,params:TranslationParams={}):string{
 if(language==='en')return result;
 // One Chinese text per English text: its own row is always better than what a catalog's word pattern made of it.
 const row=language==='zh'?gapRow(language,source):undefined;
 if(row!==undefined)return interpolateTranslation(row,params);
 const gap=result===interpolateTranslation(source,params)?gapText(language,source):sentenceText(language,source);
 return gap!==undefined?interpolateTranslation(gap,params):result;
}

export const LANGUAGE_LOCALES:Record<Language,string>={
 en:'en-GB',de:'de-DE',es:'es-ES',nl:'nl-NL',it:'it-IT',fr:'fr-FR',ru:'ru-RU',tr:'tr-TR',id:'id-ID',pt:'pt-BR',zh:'zh-CN',
};

export function formatLocalizedNumber(language:Language,value:number,options?:Intl.NumberFormatOptions):string{
 return new Intl.NumberFormat(LANGUAGE_LOCALES[language],options).format(value);
}

export function formatLocalizedDate(language:Language,value:number|Date,options?:Intl.DateTimeFormatOptions):string{
 return new Intl.DateTimeFormat(LANGUAGE_LOCALES[language],options).format(value);
}
