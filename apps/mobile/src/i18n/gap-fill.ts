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

const ROWS:Readonly<Partial<Record<Language,Readonly<Record<string,string>>>>>={
 de:DE_GAP_ROWS,es:ES_GAP_ROWS,nl:NL_GAP_ROWS,it:IT_GAP_ROWS,fr:FR_GAP_ROWS,ru:RU_GAP_ROWS,tr:TR_GAP_ROWS,id:ID_GAP_ROWS,pt:PT_GAP_ROWS,
};

/** Last lookup before a text is shown in English, keyed by exact English source text.
 * Translators ask only after their own catalog has no translation, so a screen's own wording always wins. */
export function gapText(language:Language,english:string):string|undefined{
 const rows=ROWS[language];
 return rows&&Object.prototype.hasOwnProperty.call(rows,english)?rows[english]:undefined;
}
