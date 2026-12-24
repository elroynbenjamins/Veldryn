import type {Language} from '../i18n/languages';

/**
 * 2.0 labels are sentence case. Use this only for a catalog label that is a single word
 * (a tag, period, rarity or state): for one word, "first letter upper, rest lower" is correct
 * in every supported language, including German nouns. German hyphenated compounds
 * (Live-Verbindung, Dungeon-Heilung) keep a capital after each hyphen.
 * Multi-word copy needs its own catalog key.
 */
export function labelCaseV2(text:string,language:Language):string{
 // Chinese has no letter case; what is left in Latin letters (XP, HP, VIP) keeps its capitals.
 if(language==='zh')return text;
 const lower=text.toLocaleLowerCase(language);
 const sentence=lower.charAt(0).toLocaleUpperCase(language)+lower.slice(1);
 return language==='de'?sentence.replace(/-(\p{L})/gu,(_,letter:string)=>'-'+letter.toLocaleUpperCase('de')):sentence;
}
