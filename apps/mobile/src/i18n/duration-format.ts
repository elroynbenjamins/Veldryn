import type {Language} from './languages';

// Only format already-computed compact duration labels. Preserve precision,
// omitted units and rounding decisions from each activity presentation.
export function localizedCompactDuration(language:Language,formatted:string):string{
 if(language!=='de'||!/^\d+[hms](?: \d+[hms])*$/.test(formatted))return formatted;
 return formatted.replace(/(\d+)([hms])/g,(_match,value:string,unit:string)=>value+' '+(unit==='m'?'Min.':unit));
}
export function localizedXpUnit(language:Language):string{
 return language==='de'?'EP':'XP';
}
