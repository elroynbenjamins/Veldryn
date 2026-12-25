import {JOURNAL_ACHIEVEMENTS_V42,type JournalAchievementTier} from './adventurers-journal-v42';
export interface ClaimedProfileAchievementEntry{id:string;name:string;category:string;points:number}
export interface ProfileAchievementOption{id:string;label:string;category?:string;tier?:JournalAchievementTier;points?:number}
export function normalizeClaimedProfileAchievements(input:unknown):ClaimedProfileAchievementEntry[]{
 if(!Array.isArray(input))return [];
 const entries=new Map<string,ClaimedProfileAchievementEntry>();
 for(const row of input){if(!row||typeof row.id!=='string'||!row.id||typeof row.name!=='string'||!row.name||typeof row.category!=='string'||!Number.isSafeInteger(row.points)||row.points<0)continue;entries.set(row.id,{id:row.id,name:row.name,category:row.category,points:row.points})}
 return [...entries.values()];
}
export function profileAchievementOptions(journal:Record<string,number>|undefined,claimedEntries:unknown):ProfileAchievementOption[]{
 const options=new Map<string,ProfileAchievementOption>();
 for(const id of Object.keys(journal??{})){const def=JOURNAL_ACHIEVEMENTS_V42.find(row=>row.id===id);options.set(id,{id,label:def?.title??id.replace(/_/g,' '),category:def?.category,tier:def?.tier})}
 for(const row of normalizeClaimedProfileAchievements(claimedEntries)){if(!options.has(row.id))options.set(row.id,{id:row.id,label:row.name,category:row.category,points:row.points})}
 return [...options.values()];
}
