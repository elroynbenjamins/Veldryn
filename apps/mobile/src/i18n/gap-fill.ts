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
import {ZH_ROWS} from './zh';
import {DE_NAME_ROWS} from './gap-rows/de-names';
import {ES_NAME_ROWS} from './gap-rows/es-names';
import {NL_NAME_ROWS} from './gap-rows/nl-names';
import {IT_NAME_ROWS} from './gap-rows/it-names';
import {FR_NAME_ROWS} from './gap-rows/fr-names';
import {RU_NAME_ROWS} from './gap-rows/ru-names';
import {TR_NAME_ROWS} from './gap-rows/tr-names';
import {ID_NAME_ROWS} from './gap-rows/id-names';
import {PT_NAME_ROWS} from './gap-rows/pt-names';
import {ZH_NAME_ROWS} from './gap-rows/zh-names';
import {expeditionNameRows} from './expedition-names';
import {gearName} from './gear-names';
import {applyTemplate,SENTENCE_TEMPLATES,WHOLE_SENTENCES} from './content-templates';
import {isStatName,localizedNumeral,numeralSentence,patternText,signedPercent} from './gap-patterns';

const ROWS:Readonly<Partial<Record<Language,Readonly<Record<string,string>>>>>={
 de:{...DE_GAP_ROWS,...DE_GAP_ROWS_2,...DE_NAME_ROWS,...expeditionNameRows('de')},
 es:{...ES_GAP_ROWS,...ES_GAP_ROWS_2,...ES_NAME_ROWS,...expeditionNameRows('es')},
 nl:{...NL_GAP_ROWS,...NL_GAP_ROWS_2,...NL_NAME_ROWS,...expeditionNameRows('nl')},
 it:{...IT_GAP_ROWS,...IT_GAP_ROWS_2,...IT_NAME_ROWS,...expeditionNameRows('it')},
 fr:{...FR_GAP_ROWS,...FR_GAP_ROWS_2,...FR_NAME_ROWS,...expeditionNameRows('fr')},
 ru:{...RU_GAP_ROWS,...RU_GAP_ROWS_2,...RU_NAME_ROWS,...expeditionNameRows('ru')},
 tr:{...TR_GAP_ROWS,...TR_GAP_ROWS_2,...TR_NAME_ROWS,...expeditionNameRows('tr')},
 id:{...ID_GAP_ROWS,...ID_GAP_ROWS_2,...ID_NAME_ROWS,...expeditionNameRows('id')},
 pt:{...PT_GAP_ROWS,...PT_GAP_ROWS_2,...PT_NAME_ROWS,...expeditionNameRows('pt')},
 zh:{...ZH_ROWS,...ZH_NAME_ROWS,...expeditionNameRows('zh')},
};

const NAME_ROWS:Readonly<Partial<Record<Language,Readonly<Record<string,string>>>>>={de:DE_NAME_ROWS,es:ES_NAME_ROWS,nl:NL_NAME_ROWS,it:IT_NAME_ROWS,fr:FR_NAME_ROWS,ru:RU_NAME_ROWS,tr:TR_NAME_ROWS,id:ID_NAME_ROWS,pt:PT_NAME_ROWS,zh:ZH_NAME_ROWS};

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
let everyCatalog:((language:Language,english:string)=>string|undefined)|undefined,itemNames:typeof everyCatalog;
export function registerCatalogs(lookup:NonNullable<typeof everyCatalog>,items?:typeof everyCatalog):(language:Language,english:string)=>string|undefined{
 answers.forEach(known=>known.clear());
 itemNames=items;
 return everyCatalog=remembered(lookup);
}
const wholeText=(language:Language,english:string)=>gapRow(language,english)??(everyCatalog??composedText)(language,english);
/** "+2.5% Armor" with the sign, decimals and spacing of the language, asked before a catalog's generic "+{percent}% {boost}". */
export function measuredText(language:Language,english:string):string|undefined{return language!=='en'&&/^[+-]?\d/.test(english)?patternText(language,english,reader(language)):undefined;}
/** "Complete 2,500 profession actions.": a sentence whose row leaves its numbers open, asked before a catalog's word patterns as well. */
export function numberedText(language:Language,english:string):string|undefined{return language!=='en'&&/\d/.test(english)&&/ .* /.test(english)?numeralSentence(language,english,reader(language)):undefined;}
/** Names inside composed texts. Skill ids arrive in lower case: "Requires mining level 5". */
const nameText=(language:Language)=>(name:string):string=>wholeText(language,name)??(/^[a-z]/.test(name)?wholeText(language,name.charAt(0).toUpperCase()+name.slice(1)):undefined)??name;
/** "Travel to {region} first.": a sentence with its own row, asked before a catalog's word patterns. */
export const sentenceText=remembered((language,english)=>applyTemplate(language,WHOLE_SENTENCES,english,reader(language),nameText(language)));
/** "Defeat {name} in the story first.", "+0.4–0.5% Attack", "Bondstone · Lv 8": sentences around names and numbers. */
export const composedText=remembered((language,english)=>{
 const row=reader(language);
 return patternText(language,english,row,nameText(language))??applyTemplate(language,SENTENCE_TEMPLATES,english,row,nameText(language))??joinedText(language,english);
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
 if(batch)return translated[0]+(language==='zh'?'×':' ×')+localizedNumeral(language,batch[2]);
 const [,sign,number,unit='']=VALUE.exec(english)!,numeral=number.split('–').map(part=>localizedNumeral(language,part)).join('–');
 // Chinese writes a bonus behind its name ("攻击力+0.5%") and an amount without spaces ("3×铁锭").
 if(language==='zh'){
  if(unit===' pp'||unit==='%'||isStatName(parts[0]))return translated[0]+sign+numeral+(unit===' pp'?'个百分点':unit);
  return sign+numeral+unit+(/^[A-Za-z]/.test(translated[0])&&unit!=='×'?' ':'')+translated[0];
 }
 return (unit==='%'?signedPercent(language,numeral,sign):sign+numeral+unit)+' '+translated[0];
}

/** Last lookup before a text is shown in English: the row of exactly this English text, a composed text by its pattern,
 * or the wording of another catalog. Translators ask only after their own catalog has no translation, so a screen's own wording always wins. */
export function gapText(language:Language,english:string):string|undefined{return language==='en'?undefined:wholeText(language,english);}
/** A captured word of a sentence that a catalog takes apart itself ("Craft {name}"): translated when it is the name of an item,
 * monster, set or cosmetic. Any other word stays. The caller leaves out the templates whose {name} a player typed. */
export function properName(language:Language,name:string):string{
 if(language==='en')return name;
 const rows=NAME_ROWS[language]??{},own=(Object.prototype.hasOwnProperty.call(rows,name)?rows[name]:undefined)??itemNames?.(language,name)??gearName(language,name);
 // Names from before those tables stand in other catalogs. Two capitalised words or more are a name, one can be any label.
 return own??(/^[A-Z][^ ]* (?:.* )?[A-Z][^ ]*$/.test(name)?gapText(language,name):undefined)??name;
}
/** One sentence template with the caller's own way to translate the captured names. */
export function templateText(language:Language,templates:readonly string[],english:string,translateName:(name:string)=>string):string|undefined{
 return applyTemplate(language,templates,english,reader(language),translateName);
}
