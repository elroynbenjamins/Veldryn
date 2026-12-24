import type {Language} from './languages';
import {DE_GAP_ROWS} from './gap-rows/de';
import {ES_GAP_ROWS} from './gap-rows/es';
import {NL_GAP_ROWS} from './gap-rows/nl';
import {IT_GAP_ROWS} from './gap-rows/it';
import {FR_GAP_ROWS} from './gap-rows/fr';
import {RU_GAP_ROWS} from './gap-rows/ru';
import {TR_GAP_ROWS} from './gap-rows/tr';
import {ID_GAP_ROWS} from './gap-rows/id';
import {PT_GAP_ROWS} from './gap-rows/pt';
import {DE_GAP_ROWS_2} from './gap-rows/de-2';
import {ES_GAP_ROWS_2} from './gap-rows/es-2';
import {NL_GAP_ROWS_2} from './gap-rows/nl-2';
import {IT_GAP_ROWS_2} from './gap-rows/it-2';
import {FR_GAP_ROWS_2} from './gap-rows/fr-2';
import {RU_GAP_ROWS_2} from './gap-rows/ru-2';
import {TR_GAP_ROWS_2} from './gap-rows/tr-2';
import {ID_GAP_ROWS_2} from './gap-rows/id-2';
import {PT_GAP_ROWS_2} from './gap-rows/pt-2';
import {applyTemplate,SENTENCE_TEMPLATES,WHOLE_SENTENCES} from './content-templates';
import {localizedNumeral,patternText,signedPercent} from './gap-patterns';

const ROWS:Readonly<Partial<Record<Language,Readonly<Record<string,string>>>>>={
 de:{...DE_GAP_ROWS,...DE_GAP_ROWS_2},
 es:{...ES_GAP_ROWS,...ES_GAP_ROWS_2},
 nl:{...NL_GAP_ROWS,...NL_GAP_ROWS_2},
 it:{...IT_GAP_ROWS,...IT_GAP_ROWS_2},
 fr:{...FR_GAP_ROWS,...FR_GAP_ROWS_2},
 ru:{...RU_GAP_ROWS,...RU_GAP_ROWS_2},
 tr:{...TR_GAP_ROWS,...TR_GAP_ROWS_2},
 id:{...ID_GAP_ROWS,...ID_GAP_ROWS_2},
 pt:{...PT_GAP_ROWS,...PT_GAP_ROWS_2},
};

const reader=(language:Language)=>{const rows=ROWS[language]??{};return (key:string)=>Object.prototype.hasOwnProperty.call(rows,key)?rows[key]:undefined;};
/** The shared row of exactly this English text, without composing anything. */
export function gapRow(language:Language,english:string):string|undefined{return language==='en'?undefined:reader(language)(english);}

/** Remembers answers, because a miss runs every pattern and screens ask on every render. */
const answers:Map<string,string|undefined>[]=[];
function remembered(ask:(language:Language,english:string)=>string|undefined):typeof ask{
 const known=new Map<string,string|undefined>();answers.push(known);
 return (language,english)=>{
  if(language==='en')return undefined;
  const key=language+'\0'+english;
  if(known.has(key))return known.get(key);
  if(known.size>4000)known.clear();
  known.set(key,undefined);// a name that leads back to itself stays English
  const text=ask(language,english);known.set(key,text);
  return text;
 };
}
/** Asks every catalog. content-text registers it, because those catalogs import this module. */
let everyCatalog:((language:Language,english:string)=>string|undefined)|undefined;
export function registerCatalogs(lookup:NonNullable<typeof everyCatalog>):(language:Language,english:string)=>string|undefined{
 answers.forEach(known=>known.clear());
 return everyCatalog=remembered(lookup);
}
const wholeText=(language:Language,english:string)=>gapRow(language,english)??(everyCatalog??composedText)(language,english);
/** "+2.5% Armor" with the sign, decimals and spacing of the language, asked before a catalog's generic "+{percent}% {boost}". */
export function measuredText(language:Language,english:string):string|undefined{return language!=='en'&&/^[+-]?\d/.test(english)?patternText(language,english,reader(language)):undefined;}
/** Names inside composed texts. Skill ids arrive in lower case: "Requires mining level 5". */
const nameText=(language:Language)=>(name:string):string=>wholeText(language,name)??(/^[a-z]/.test(name)?wholeText(language,name.charAt(0).toUpperCase()+name.slice(1)):undefined)??name;
/** "Travel to {region} first.": a sentence with its own row, asked before a catalog's word patterns. */
export const sentenceText=remembered((language,english)=>applyTemplate(language,WHOLE_SENTENCES,english,reader(language),nameText(language)));
/** "Defeat {name} in the story first.", "+0.4–0.5% Attack", "Bondstone · Lv 8": sentences around names and numbers. */
export const composedText=remembered((language,english)=>{
 const row=reader(language);
 return patternText(language,english,row)??applyTemplate(language,SENTENCE_TEMPLATES,english,row,nameText(language))??joinedText(language,english);
});
const VALUE=/^([+-]?)(\d[\d,]*(?:\.\d+)?(?:–\d[\d,]*(?:\.\d+)?)?)(%| pp|×)? (\D.*)$/,BATCH=/^(\D.*) ×(\d[\d,]*)$/;
/** "Bondstone · Lv 8", "+0.4–0.5% Attack", "3× Iron Bar", "Iron Bar ×3": the parts that have a translation of their own. */
export function joinedParts(english:string):readonly string[]|undefined{
 if(english.includes(' · '))return english.split(' · ');
 const value=VALUE.exec(english),label=value?.[4]??BATCH.exec(english)?.[1];
 // "+3% normal material yield from this enemy family." is a sentence: its own row can move the number.
 return label===undefined||value&&value[3]!=='×'&&label.split(' ').length>3?undefined:[label];
}
/** The number keeps its place; every part that has a translation gets it. */
function joinedText(language:Language,english:string):string|undefined{
 const parts=joinedParts(english),translated=parts?.map(nameText(language));
 if(!parts||!translated||translated.every((part,index)=>part===parts[index]))return undefined;
 if(parts.length>1)return translated.join(' · ');
 const batch=BATCH.exec(english);
 if(batch)return translated[0]+' ×'+localizedNumeral(language,batch[2]);
 const [,sign,number,unit='']=VALUE.exec(english)!,numeral=number.split('–').map(part=>localizedNumeral(language,part)).join('–');
 return (unit==='%'?signedPercent(language,numeral,sign):sign+numeral+unit)+' '+translated[0];
}

/** Last lookup before a text is shown in English: the row of exactly this English text, a composed text by its pattern,
 * or the wording of another catalog. Translators ask only after their own catalog has no translation, so a screen's own wording always wins. */
export function gapText(language:Language,english:string):string|undefined{return language==='en'?undefined:wholeText(language,english);}
/** One sentence template with the caller's own way to translate the captured names. */
export function templateText(language:Language,templates:readonly string[],english:string,translateName:(name:string)=>string):string|undefined{
 return applyTemplate(language,templates,english,reader(language),translateName);
}
