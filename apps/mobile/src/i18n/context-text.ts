import type {Language} from './languages';

/** English words whose second meaning needs another word in Chinese. The common meaning stands in the pack. */
const SECOND_MEANING={
 zh:{
  'moveDown':'下移',
  'bossCleared':'通关',
  'damageDealt':'伤害',
 },
} satisfies Partial<Record<Language,Readonly<Record<string,string>>>>;
export type SecondMeaning=keyof typeof SECOND_MEANING.zh;

/** The word for this second meaning, or the translation the screen would use anyway. */
export function contextText(language:Language,meaning:SecondMeaning,otherwise:string):string{
 return language==='zh'?SECOND_MEANING.zh[meaning]:otherwise;
}
/** A place on a ranking: "Rank 3" and "第3名". `label` is the word in front of the number. */
export function placeText(language:Language,label:string,place:number):string{
 return language==='zh'?'第'+place+'名':label+' '+place;
}
