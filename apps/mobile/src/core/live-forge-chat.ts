import {readForgeSystemAnnouncement,type ForgeSystemAnnouncement} from './forge-system-announcements';

export interface LiveForgeChatRow{
 id:string;account_id:string;sender_name:string;body:string;created_at:string;
 forge:ForgeSystemAnnouncement;count:number;
}
export function liveForgeChatRow(raw:Record<string,unknown>):LiveForgeChatRow|null{
 const {feed_id,account_id,kind,display_name,subject_name,detail,occurred_at}=raw;
 if(typeof feed_id!=='string'||!feed_id.startsWith('forge:')||typeof account_id!=='string'||!account_id||
 typeof kind!=='string'||typeof display_name!=='string'||typeof subject_name!=='string'||typeof detail!=='string'||
 typeof occurred_at!=='string'||!Number.isFinite(Date.parse(occurred_at)))return null;
 const forge=readForgeSystemAnnouncement({kind,display_name,subject_name,detail});
 if(!forge)return null;
 return {id:'live:'+feed_id,account_id,sender_name:'System',body:forge.characterName+' crafted '+forge.equipmentName+' ('+forge.rarity+', Q'+forge.quality+'/100)',created_at:occurred_at,forge,count:1};
}
export function appendLiveForgeChat(rows:readonly LiveForgeChatRow[],row:LiveForgeChatRow):LiveForgeChatRow[]{
 const previous=rows.find(item=>item.account_id===row.account_id&&item.forge.characterName===row.forge.characterName&&Math.abs(Date.parse(row.created_at)-Date.parse(item.created_at))<=15000);
 const next=previous?{...row,count:previous.count+1}:row;
 return [...rows.filter(item=>item!==previous),next].sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)).slice(-20);
}
export function mergeLiveForgeChat<T extends {id:string;created_at:string}>(history:readonly T[],live:readonly LiveForgeChatRow[]):(T|LiveForgeChatRow)[]{
 if(!live.length)return [...history];
 return [...history,...live].sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));
}
