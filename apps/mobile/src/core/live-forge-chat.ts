import {readForgeSystemAnnouncement,type ForgeSystemAnnouncement} from './forge-system-announcements';
import {displayStatPrecise} from './stat-display';

const ROLL_LABELS={maxHp:'Max HP',armor:'Defense',ward:'Ward',tenacity:'Defense',critRate:'Crit Rate',haste:'Speed',penetration:'Penetration',accuracy:'Accuracy',potency:'Ability Power',evasion:'Speed',critDamage:'Crit Damage',abilityDamage:'Ability Power',healingPower:'Ability Power'} as const;
/** Every bonus-roll rule version an item may have been minted under. Extend this
 * together with WEAPON_BONUS_ROLL_VERSION / EQUIPMENT_BONUS_ROLL_VERSION, or newly
 * crafted items lose their roll-quality line in Forge chat. */
export const FORGE_ROLL_VERSION_MAX=10;
export type ForgeRollVersion=1|2|3|4|5|6|7|8|9|10;
export type ForgeInspectRoll={stat:keyof typeof ROLL_LABELS;basisPoints:number;source?:'weapon'|'equipment';version?:ForgeRollVersion};
export type ForgeInspectSnapshot={statMultiplier:number;rolls:readonly ForgeInspectRoll[]};
export function readForgeInspectSnapshot(raw:unknown):ForgeInspectSnapshot|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const value=raw as Record<string,unknown>,multiplier=value.statMultiplier;
 if(typeof multiplier!=='number'||!Number.isFinite(multiplier)||multiplier<=0||multiplier>10||!Array.isArray(value.rolls)||value.rolls.length>12)return null;
 const rolls:ForgeInspectSnapshot['rolls'][number][]=[];
 for(const rawRoll of value.rolls){
  if(!rawRoll||typeof rawRoll!=='object')return null;
  const {stat,basisPoints,source,version}=rawRoll as Record<string,unknown>;
  if(typeof stat!=='string'||!Object.prototype.hasOwnProperty.call(ROLL_LABELS,stat)||typeof basisPoints!=='number'||!Number.isSafeInteger(basisPoints)||basisPoints<0||basisPoints>10000)return null;
  const knownSource=source==='weapon'||source==='equipment'?source:undefined;
  const knownVersion=typeof version==='number'&&Number.isInteger(version)&&version>=1&&version<=FORGE_ROLL_VERSION_MAX?version as ForgeRollVersion:undefined;
  rolls.push({stat:stat as keyof typeof ROLL_LABELS,basisPoints,...(knownSource&&knownVersion?{source:knownSource,version:knownVersion}:{})});
 }
 return {statMultiplier:multiplier,rolls};
}
export type ForgeBaseStats={attack:number;defense:number;hp:number};
/** Rank-zero catalogue stats, scaled once using the verified craft-time rarity and quality.
 * Use the same displayed stat scale as the regular equipment inspector. */
export function forgeInspectBaseStats(snapshot:ForgeInspectSnapshot,base?:ForgeBaseStats){
 if(!base||![base.attack,base.defense,base.hp].every(value=>Number.isFinite(value)&&value>=0))return [];
 return ([{kind:'attack',label:'Attack',value:base.attack},{kind:'defense',label:'Defense',value:base.defense},{kind:'health',label:'Health',value:base.hp}] as const)
  .filter(row=>row.value>0).map(row=>({kind:row.kind,label:row.label,value:displayStatPrecise(row.value*snapshot.statMultiplier)}));
}
export function forgeInspectBonusStats(snapshot:ForgeInspectSnapshot){
 return snapshot.rolls.map(roll=>({...roll,label:ROLL_LABELS[roll.stat],value:'+'+Number((roll.basisPoints/100).toFixed(2))+'%'}));
}
export function forgeInspectLines(snapshot:ForgeInspectSnapshot,base?:ForgeBaseStats,translate:(label:string)=>string=label=>label):string[]{
 return [...forgeInspectBaseStats(snapshot,base),...forgeInspectBonusStats(snapshot)].map(row=>translate(row.label)+': '+row.value);
}
export interface LiveForgeChatItem{
 id:string;itemId:string|null;forge:ForgeSystemAnnouncement;inspection:ForgeInspectSnapshot|null;
}
export interface LiveForgeChatRow extends LiveForgeChatItem{
 account_id:string;sender_name:string;body:string;created_at:string;count:number;
 items:readonly LiveForgeChatItem[];
}
export const MAX_FORGE_GROUP_ITEMS=5;
export function liveForgeChatRow(raw:Record<string,unknown>):LiveForgeChatRow|null{
 const {feed_id,account_id,kind,display_name,subject_name,detail,occurred_at}=raw;
 if(typeof feed_id!=='string'||!feed_id.startsWith('forge:')||typeof account_id!=='string'||!account_id||
 typeof kind!=='string'||typeof display_name!=='string'||typeof subject_name!=='string'||typeof detail!=='string'||
 typeof occurred_at!=='string'||!Number.isFinite(Date.parse(occurred_at)))return null;
 const forge=readForgeSystemAnnouncement({kind,display_name,subject_name,detail});
 if(!forge)return null;
 const item:LiveForgeChatItem={id:'live:'+feed_id,itemId:typeof raw.subject_id==='string'&&raw.subject_id.length>0&&raw.subject_id.length<=160?raw.subject_id:null,forge,inspection:readForgeInspectSnapshot(raw.forge_inspection)};
 return {...item,account_id,sender_name:'System',body:forge.characterName+' crafted '+forge.equipmentName+' ('+forge.rarity+', Q'+forge.quality+'/100)',created_at:occurred_at,count:1,items:[item]};
}
export function appendLiveForgeChat(rows:readonly LiveForgeChatRow[],row:LiveForgeChatRow):LiveForgeChatRow[]{
 const previous=rows.slice().reverse().find(item=>item.account_id===row.account_id&&item.forge.characterName===row.forge.characterName);
 const group=previous&&previous.items.length<MAX_FORGE_GROUP_ITEMS&&Math.abs(Date.parse(row.created_at)-Date.parse(previous.created_at))<=15000?previous:undefined;
 const next=group?{...row,count:group.count+1,items:[...group.items,...row.items]}:row;
 return [...rows.filter(item=>item!==group),next].sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)).slice(-20);
}
export function mergeLiveForgeChat<T extends {id:string;created_at:string}>(history:readonly T[],live:readonly LiveForgeChatRow[]):(T|LiveForgeChatRow)[]{
 if(!live.length)return [...history];
 return [...history,...live].sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));
}
