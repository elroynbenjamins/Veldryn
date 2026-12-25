import {contentText} from './content-text';
import type {Language} from './languages';

/** What a search box compares with: the names as the player reads them, and still the English ones. */
export function searchableNames(language:Language,names:string|readonly (string|undefined)[]):string{
 const all=(typeof names==='string'?[names]:names).filter((name):name is string=>!!name);
 return [...new Set([...all.map(name=>contentText(language,name)),...all])].join('\n').toLocaleLowerCase(language);
}
export function matchesName(language:Language,names:string|readonly (string|undefined)[],query:string):boolean{
 const needle=query.trim();
 if(!needle)return true;
 // Turkish lower-cases I differently, so an English name is also compared by the English rules.
 return searchableNames(language,names).includes(needle.toLocaleLowerCase(language))||searchableNames(language,names).includes(needle.toLowerCase());
}
