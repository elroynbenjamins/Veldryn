import {readForgeSystemAnnouncement,type ForgeSystemAnnouncement} from './forge-system-announcements';

const ROLL_LABELS={maxHp:'Max HP',armor:'Defense',ward:'Ward',tenacity:'Tenacity',critRate:'Crit Rate',haste:'Speed',penetration:'Penetration',accuracy:'Accuracy',potency:'Potency',evasion:'Evasion',critDamage:'Crit Damage',abilityDamage:'Ability Power',healingPower:'Healing Power'} as const;
export type ForgeInspectSnapshot={statMultiplier:number;rolls:readonly {stat:keyof typeof ROLL_LABELS;basisPoints:number}[]};
export function readForgeInspectSnapshot(raw:unknown):ForgeInspectSnapshot|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const value=raw as Record<string,unknown>,multiplier=value.statMultiplier;
 if(typeof multiplier!=='number'||!Number.isFinite(multiplier)||multiplier<=0||multiplier>10||!Array.isArray(value.rolls)||value.rolls.length>12)return null;
 const rolls:ForgeInspectSnapshot['rolls'][number][]=[];
 for(const rawRoll of value.rolls){
  if(!rawRoll||typeof rawRoll!=='object')return null;
  const {stat,basisPoints}=rawRoll as Record<string,unknown>;
  if(typeof stat!=='string'||!Object.prototype.hasOwnProperty.call(ROLL_LABELS,stat)||typeof basisPoints!=='number'||!Number.isSafeInteger(basisPoints)||basisPoints<0||basisPoints>10000)return null;
  rolls.push({stat:stat as keyof typeof ROLL_LABELS,basisPoints});
 }
 return {statMultiplier:multiplier,rolls};
}
export function forgeInspectLines(snapshot:ForgeInspectSnapshot):string[]{
 return ['Base stat multiplier: '+Math.round(snapshot.statMultiplier*1000)/1000+'×',...snapshot.rolls.map(roll=>ROLL_LABELS[roll.stat]+': +'+(roll.basisPoints/100).toFixed(2).replace(/0+$/,'').replace(/\.$/,'')+'%')];
}
export interface LiveForgeChatRow{
 id:string;account_id:string;sender_name:string;body:string;created_at:string;
 forge:ForgeSystemAnnouncement;count:number;inspection:ForgeInspectSnapshot|null;
}
export function liveForgeChatRow(raw:Record<string,unknown>):LiveForgeChatRow|null{
 const {feed_id,account_id,kind,display_name,subject_name,detail,occurred_at}=raw;
 if(typeof feed_id!=='string'||!feed_id.startsWith('forge:')||typeof account_id!=='string'||!account_id||
 typeof kind!=='string'||typeof display_name!=='string'||typeof subject_name!=='string'||typeof detail!=='string'||
 typeof occurred_at!=='string'||!Number.isFinite(Date.parse(occurred_at)))return null;
 const forge=readForgeSystemAnnouncement({kind,display_name,subject_name,detail});
 if(!forge)return null;
 return {id:'live:'+feed_id,account_id,sender_name:'System',body:forge.characterName+' crafted '+forge.equipmentName+' ('+forge.rarity+', Q'+forge.quality+'/100)',created_at:occurred_at,forge,count:1,inspection:readForgeInspectSnapshot(raw.forge_inspection)};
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
