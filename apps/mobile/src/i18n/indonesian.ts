/** Indonesian lookup, keyed by the exact English source text.
 * Unknown text (player, server or not yet translated) falls back to English. */
import {gapText} from './gap-fill';
import {ID_ROWS_1} from './indonesian-rows-1';
import {ID_ROWS_2} from './indonesian-rows-2';
import {ID_ROWS_3} from './indonesian-rows-3';
import {ID_ROWS_4} from './indonesian-rows-4';
import {ID_ROWS_5} from './indonesian-rows-5';
import {ID_ROWS_6} from './indonesian-rows-6';
import {ID_ROWS_7} from './indonesian-rows-7';
import {ID_ROWS_8} from './indonesian-rows-8';
import {ID_ROWS_9} from './indonesian-rows-9';

const ROWS:Readonly<Record<string,string>>={...ID_ROWS_1,...ID_ROWS_2,...ID_ROWS_3,...ID_ROWS_4,...ID_ROWS_5,...ID_ROWS_6,...ID_ROWS_7,...ID_ROWS_8,...ID_ROWS_9};

export function indonesianText(source:string):string|undefined{
  return Object.prototype.hasOwnProperty.call(ROWS,source)?ROWS[source]:undefined;
}

export function idText(source:string):string{return indonesianText(source)??gapText('id',source)??source;}

/** Translate every string inside authored English copy; keys and other values are unchanged. */
export function idCopy<T>(english:T):T{
  if(typeof english==='string')return idText(english) as T;
  if(Array.isArray(english))return english.map(item=>idCopy(item)) as T;
  if(english&&typeof english==='object')return Object.fromEntries(Object.entries(english).map(([key,value])=>[key,idCopy(value)])) as T;
  return english;
}

/** Adds the Indonesian entry to a per-language record that is authored without one. */
export function withIndonesian<T extends {en:unknown}>(record:T):T&{id:T['en']}{
  return {...record,id:idCopy(record.en)};
}
