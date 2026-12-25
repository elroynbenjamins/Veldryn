import type {Language} from './languages';

/** Short labels that stand next to a number, so every screen abbreviates them the same way. */
const UNITS={
 XP:{en:'XP',de:'EP',es:'EXP',nl:'XP',it:'EXP',fr:'EXP',ru:'опыта',tr:'XP',id:'XP',pt:'XP',zh:'XP'},
 HP:{en:'HP',de:'LP',es:'PV',nl:'HP',it:'PS',fr:'PV',ru:'ЗД',tr:'Can',id:'HP',pt:'HP',zh:'HP'},
 ATK:{en:'ATK',de:'ANG',es:'ATQ',nl:'AAN',it:'ATT',fr:'ATQ',ru:'АТК',tr:'SAL',id:'ATK',pt:'ATQ',zh:'攻击'},
 DEF:{en:'DEF',de:'VER',es:'DEF',nl:'VER',it:'DIF',fr:'DÉF',ru:'ЗАЩ',tr:'SAV',id:'DEF',pt:'DEF',zh:'防御'},
 perHour:{en:'/hr',de:'/Std.',es:'/h',nl:'/u',it:'/h',fr:'/h',ru:'/ч',tr:'/sa',id:'/jam',pt:'/h',zh:'/小时'},
 xpPerHour:{en:'XP/h',de:'EP/h',es:'EXP/h',nl:'XP/u',it:'EXP/h',fr:'EXP/h',ru:'оп./ч',tr:'XP/sa',id:'XP/jam',pt:'XP/h',zh:'XP/小时'},
 hours:{en:'h',de:' Std.',es:' h',nl:' u',it:' h',fr:' h',ru:' ч',tr:' sa',id:' jam',pt:' h',zh:'小时'},
 level:{en:'Lv',de:'St.',es:'Nv.',nl:'Niv.',it:'Liv.',fr:'Niv.',ru:'Ур.',tr:'Sv.',id:'Lv.',pt:'Nv.',zh:'Lv.'},
} satisfies Record<string,Record<Language,string>>;

export const unitLabel=(language:Language,unit:keyof typeof UNITS):string=>UNITS[unit][language];
export const levelLabel=(language:Language,level:number|string|undefined):string=>unitLabel(language,'level')+(language==='zh'?'':' ')+(level??'');
/** The level mark in capitals, for badges that are written in capitals. */
export const levelBadge=(language:Language,level:number|string|undefined):string=>language==='en'?'LV '+(level??''):language==='zh'?levelLabel(language,level):levelLabel(language,level).toLocaleUpperCase(language);
/** "ATK 130" on the enemy cards. Chinese uses the one-character form without a space, and a word joiner keeps the number on the same line. */
export function statPair(language:Language,unit:'ATK'|'DEF',value:string|number):string{
 return language==='zh'?(unit==='ATK'?'攻':'防')+'\u2060'+value:unitLabel(language,unit)+' '+value;
}
