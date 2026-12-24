import {packText} from './keyed-pack';
import type {Language} from './languages';

/** Short labels that stand next to a number, so every screen abbreviates them the same way. */
const UNITS={
 XP:{en:'XP',de:'EP',es:'EXP',nl:'XP',it:'EXP',fr:'EXP',ru:'опыта',tr:'XP',id:'XP',pt:'XP'},
 HP:{en:'HP',de:'LP',es:'PV',nl:'HP',it:'PS',fr:'PV',ru:'ЗД',tr:'Can',id:'HP',pt:'HP'},
 ATK:{en:'ATK',de:'ANG',es:'ATQ',nl:'AAN',it:'ATT',fr:'ATQ',ru:'АТК',tr:'SAL',id:'ATK',pt:'ATQ'},
 DEF:{en:'DEF',de:'VER',es:'DEF',nl:'VER',it:'DIF',fr:'DÉF',ru:'ЗАЩ',tr:'SAV',id:'DEF',pt:'DEF'},
 perHour:{en:'/hr',de:'/Std.',es:'/h',nl:'/u',it:'/h',fr:'/h',ru:'/ч',tr:'/sa',id:'/jam',pt:'/h'},
 xpPerHour:{en:'XP/h',de:'EP/h',es:'EXP/h',nl:'XP/u',it:'EXP/h',fr:'EXP/h',ru:'оп./ч',tr:'XP/sa',id:'XP/jam',pt:'XP/h'},
 hours:{en:'h',de:' Std.',es:' h',nl:' u',it:' h',fr:' h',ru:' ч',tr:' sa',id:' jam',pt:' h'},
 level:{en:'Lv',de:'St.',es:'Nv.',nl:'Niv.',it:'Liv.',fr:'Niv.',ru:'Ур.',tr:'Sv.',id:'Lv.',pt:'Nv.'},
} satisfies Record<string,Record<Exclude<Language,'zh'>,string>>;

/** Chinese reads its pack; only the "h" behind a number of hours is another word than the "h" of a clock. */
export const unitLabel=(language:Language,unit:keyof typeof UNITS):string=>language==='zh'?unit==='hours'?'小时':packText(language,UNITS[unit].en):UNITS[unit][language];
export const levelLabel=(language:Language,level:number|string|undefined):string=>unitLabel(language,'level')+(language==='zh'?'':' ')+(level??'');
/** The level mark in capitals, for badges that are written in capitals. */
export const levelBadge=(language:Language,level:number|string|undefined):string=>language==='en'?'LV '+(level??''):language==='zh'?levelLabel(language,level):levelLabel(language,level).toLocaleUpperCase(language);
