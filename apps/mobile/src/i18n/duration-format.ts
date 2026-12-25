import type {Language} from './languages';

const COMPACT=/^[~<]?\d+(?:\.\d+)?[dhms](?: ?\d+[dhms])*$/;
const CHINESE_UNIT={d:'天',h:'小时',m:'分',s:'秒'} as const;
/** "5h 3m" -> "5小时3分"; anything that is not a compact duration stays as it is. */
export function chineseDuration(formatted:string):string{
 return COMPACT.test(formatted)?formatted.replace(/ ?(\d+(?:\.\d+)?)([dhms])/g,(_match,value:string,unit:keyof typeof CHINESE_UNIT)=>value+CHINESE_UNIT[unit]):formatted;
}
/** Chinese has its own time units; every other language reads the compact h/m/s label. */
export function timeUnits(language:Language,formatted:string):string{
 return language==='zh'?chineseDuration(formatted):formatted;
}
// Only format already-computed compact duration labels. Preserve precision,
// omitted units and rounding decisions from each activity presentation.
export function localizedCompactDuration(language:Language,formatted:string):string{
 if(language==='zh')return chineseDuration(formatted);
 if(language!=='de'||!/^\d+[hms](?: \d+[hms])*$/.test(formatted))return formatted;
 return formatted.replace(/(\d+)([hms])/g,(_match,value:string,unit:string)=>value+' '+(unit==='m'?'Min.':unit));
}
export function localizedXpUnit(language:Language):string{
 return language==='de'?'EP':'XP';
}
