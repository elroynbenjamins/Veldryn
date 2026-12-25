import type {Language} from './languages';

/** English words whose second meaning needs another word in Chinese. The common meaning stands in the pack. */
const SECOND_MEANING={
 zh:{
  'moveDown':'下移',
  'bossCleared':'通关',
  'damageDealt':'伤害',
  'gatherable':'可采集',
  'inOtherRegions':'需前往',
  'salvageCaravan':'抢修',
  'rawGem':'原石',
  'running':'进行中',
  'guildActivity':'公会活跃度',
  'damageRole':'输出',
  'actionsDone':'行动',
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
/** A number with the word behind it: "5 remaining" and "3/10 equipped", in Chinese "剩余5" and "已装备3/10".
 * Only for words that say what the number is about. Measure words ("3 kills") stay behind the number in Chinese too. */
export function countText(language:Language,count:string|number,label:string):string{
 return language==='zh'?label+count:count+' '+label;
}
const ORDINALS={act:'幕',chapter:'章',day:'天',phase:'阶段',page:'页',tier:'阶'} as const;
const ROMAN=['I','II','III','IV','V','VI','VII','VIII','IX','X'];
/** "Chapter IV" and "Day 2", in Chinese "第4章" and "第2天". `label` is the word in front of the number. */
export function ordinalText(language:Language,kind:keyof typeof ORDINALS,label:string,number:string|number):string{
 if(language!=='zh')return label+' '+number;
 return (label.startsWith('·')?'· ':'')+(kind==='tier'?'':'第')+(ROMAN.indexOf(String(number))+1||number)+ORDINALS[kind];
}
/** "Resets 2026-12-28 UTC": Chinese puts the time in front, "2026-12-28 UTC重置". */
export function timedText(language:Language,label:string,time:string):string{
 return language==='zh'?time+label:label+' '+time;
}
/** The caravan stage "Salvage" means repairing the wagon; the same word on equipment means taking it apart. */
export function caravanStageText(language:Language,name:string,otherwise:string):string{
 return name==='Salvage'?contextText(language,'salvageCaravan',otherwise):otherwise;
}
/** The role "damage" in a group; the same word is also the damage dealt. */
export function roleText(language:Language,role:string,otherwise:string):string{
 return role==='damage'?contextText(language,'damageRole',otherwise):otherwise;
}
