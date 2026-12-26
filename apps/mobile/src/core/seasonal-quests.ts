import {enchantingLevel as accountEnchantingLevel} from './account-enchanting-progress';
import type {GameState} from './types';
import {hash32} from './rng';
import {RECIPES} from '../content/skills';
import {SUNSCAR_CHAPTER_IDS,FROSTMARCH_CHAPTER_IDS} from '../content/world-chapters';
import {normalizeSeasonalProgress,SEASONAL_ACTIVITY_TAGS,SEASONAL_QUEST_COUNTS,ensurePersonalSeasonalState,updatePersonalSeasonalState} from './personal-seasonal-state';
export {normalizeSeasonalProgress,SEASONAL_ACTIVITY_TAGS} from './personal-seasonal-state';

export type SeasonalPeriod='daily'|'weekly'|'monthly';
export type ContractTag='combat'|'gathering'|'crafting'|'exploration'|'faith'|'equipment'|'boss'|'cooking'|'alchemy'|'smithing'|'tailoring'|'enchanting'|'event';
export type SeasonalActivity=Exclude<ContractTag,'equipment'>;
export type SeasonalProgress=Partial<Record<SeasonalPeriod,{key:string;counts:Partial<Record<SeasonalActivity,number>>;tags?:SeasonalActivity[]}>>;
const periods:SeasonalPeriod[]=['daily','weekly','monthly'];
const activityTags=SEASONAL_ACTIVITY_TAGS;

/** Credit completed actions on settlement, matching the game's reward-claim timing. */
export function recordSeasonalActivity(state:GameState,tag:SeasonalActivity,units:number,nowMs:number):GameState{
 if(!state.character||!Number.isFinite(units)||units<1)return state;
 const ready=ensurePersonalSeasonalState(state);
 const progress=normalizeSeasonalProgress(ready.character?.personalSeasonal?.progress),date=new Date(nowMs);
 for(const period of periods){
  const key=periodKey(period,date),old=progress[period],counts=old?.key===key?{...old.counts}:{};
  // Freeze unlock-aware selections at the first credited action in a period.
  // Further character level-ups must not replace a quest someone was progressing.
  const existingTags=old?.key===key&&old.tags?.every(tag=>activityTags.includes(tag))?old.tags:undefined;
  const tags=existingTags?.length===SEASONAL_QUEST_COUNTS[period]?existingTags:selectSeasonalTags(ready,period,key,nowMs,existingTags);
  counts[tag]=Math.min(Number.MAX_SAFE_INTEGER,(counts[tag]??0)+Math.floor(units));
  progress[period]={key,counts,tags};
 }
 return updatePersonalSeasonalState(ready,{progress});
}
export type QuestRarity='common'|'uncommon'|'rare'|'epic'|'legendary';
export const QUEST_RARITIES:Record<QuestRarity,{label:string;color:string;multiplier:number;cache:string}>={
  common:{label:'Common',color:'#93a4ba',multiplier:1,cache:'Field cache'},uncommon:{label:'Uncommon',color:'#7fc59b',multiplier:1.3,cache:'Explorer cache'},rare:{label:'Rare',color:'#7bb7df',multiplier:1.7,cache:'Aster cache'},epic:{label:'Epic',color:'#c79cff',multiplier:2.25,cache:'Oathbound cache'},legendary:{label:'Legendary',color:'#f0a24b',multiplier:3,cache:'Crown cache'},
};
export interface SeasonalQuestReward {id:string;rewardItemId?:string;rewardItemQty?:number;rewardCompanionEssence?:number;rewardBondstones?:number;rewardGoldBonus?:number;}
export interface SeasonalQuest{ id:string;period:SeasonalPeriod;name:string;description:string;required:number;progress:number;rewardGold:number;rewardXp:number;rewardItemId?:string;rewardItemQty?:number;rewardCompanionEssence?:number;rewardOptions:SeasonalQuestReward[];className:string;tag:ContractTag;rarity:QuestRarity;}
/** Only actions with authoritative settlement hooks can appear in rotating objectives. */
type Template={name:string;tag:SeasonalActivity;daily:number;weekly:number;monthly:number};
const TEMPLATES:readonly Template[]=[
 {name:'Field Patrol',tag:'combat',daily:30,weekly:150,monthly:450},
 {name:'Gathering Run',tag:'gathering',daily:30,weekly:150,monthly:450},
 {name:'Crafting Orders',tag:'crafting',daily:8,weekly:35,monthly:100},
 {name:'Trail Survey',tag:'exploration',daily:1,weekly:5,monthly:20},
 {name:'Faith Practice',tag:'faith',daily:3,weekly:15,monthly:40},
 {name:'Kitchen Duties',tag:'cooking',daily:5,weekly:24,monthly:70},
 {name:'Alchemist Orders',tag:'alchemy',daily:5,weekly:20,monthly:60},
 {name:'Forge Work',tag:'smithing',daily:5,weekly:20,monthly:60},
 {name:'Tailoring Commission',tag:'tailoring',daily:5,weekly:20,monthly:60},
 {name:'Enchanter Practice',tag:'enchanting',daily:4,weekly:15,monthly:40},
 {name:'Boss Hunt',tag:'boss',daily:0,weekly:1,monthly:3},
 {name:'Festival Service',tag:'event',daily:0,weekly:0,monthly:1},
];
const QUEST_DESCRIPTIONS:Record<SeasonalActivity,string>={
 combat:'Defeat {n} monsters this period.',
 gathering:'Complete {n} gathering actions this period.',
 crafting:'Complete {n} crafts this period.',
 exploration:'Complete and claim {n} exploration missions this period.',
 faith:'Complete {n} Faith practices this period.',
 cooking:'Complete {n} Cooking recipes this period.',
 alchemy:'Complete {n} Alchemy recipes this period.',
 smithing:'Complete {n} Smithing recipes this period.',
 tailoring:'Complete {n} Tailoring recipes this period.',
 enchanting:'Complete {n} Enchanting recipes this period.',
 boss:'Defeat {n} bosses this period.',
 event:'Claim {n} completed event objective this period.',
};
const EXPLORATION_MISSION_SINGULAR='Complete and claim {n} exploration mission this period.';
const BASE_REWARD_ACTIONS=30;

function periodKey(period:SeasonalPeriod,date=new Date()){
 const utc=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()));
 if(period==='daily')return utc.toISOString().slice(0,10);
 if(period==='weekly'){const day=utc.getUTCDay()||7;utc.setUTCDate(utc.getUTCDate()-day+1);const yearStart=Date.UTC(utc.getUTCFullYear(),0,1);return `${utc.getUTCFullYear()}-W${Math.ceil(((utc.getTime()-yearStart)/86400000+1)/7)}`;}
 return `${utc.getUTCFullYear()}-${utc.getUTCMonth()+1}`;
}
function availableTemplate(state:GameState,tag:SeasonalActivity,atMs:number):boolean{
 const level=state.character?.level??1;
 if(['cooking','alchemy','smithing','tailoring','enchanting'].includes(tag)){
  const skill=state.skills.find(row=>row.skillId===tag)?.level??0;
  return RECIPES.some(recipe=>recipe.skillId===tag&&recipe.level<=skill&&(recipe.characterLevel??1)<=level&&(!recipe.classId||recipe.classId===state.character?.classId)&&(!recipe.requiresCraftedItemId||state.character?.craftedNoviceItemIds?.includes(recipe.requiresCraftedItemId))&&(!recipe.requiredKnowledgeId||state.account.unlockedKnowledgeIds?.includes(recipe.requiredKnowledgeId)||!!recipe.knowledgeItemId));
 }
 if(tag==='boss')return state.defeatedBossIds.includes('FALLEN_KNIGHT');
 if(tag==='event'){const event=state.account.liveEvent;return !!event?.enabled&&atMs>=event.startsAtMs&&atMs<event.endsAtMs&&event.endsAtMs-atMs>=86400_000;}
 return true;
}
function selectSeasonalTags(state:GameState,period:SeasonalPeriod,key:string,atMs:number,existing:readonly SeasonalActivity[]=[]):SeasonalActivity[]{
 const count=SEASONAL_QUEST_COUNTS[period];
 const available=TEMPLATES.filter(row=>row[period]>0&&availableTemplate(state,row.tag,atMs));
 // Preserve existing quest slots when upgrading a board from 2/3/4 to 3/4/5.
 // This keeps claim IDs, rewards and current progress stable mid-period.
 const selected:SeasonalActivity[]=[...existing];
 const pool=available.filter(row=>!selected.includes(row.tag));
 // The previous five accessible types always remain as fallbacks. Use a stable
 // period rotation; account progression never affects rarity or cache quality.
 for(let index=selected.length;index<count&&pool.length;index++){
  const pick=hash32(`${period}:${key}:quest:${index}`)%pool.length;
  selected.push(pool.splice(pick,1)[0].tag);
 }
 return selected;
}
export function recordSeasonalCraftProfession(state:GameState,recipeId:string,units:number,nowMs:number,skillHint?:string):GameState{
 const skill=skillHint??RECIPES.find(row=>row.id===recipeId)?.skillId;
 const specialized=(['cooking','alchemy','smithing','tailoring','enchanting'] as const).find(tag=>tag===skill);
 return specialized?recordSeasonalActivity(state,specialized,units,nowMs):state;
}
function rarityFor(period:SeasonalPeriod,key:string,index:number):QuestRarity{
 const roll=hash32(`${period}:${key}:${index}:rarity`)%100;
 if(period==='daily')return roll<55?'common':roll<90?'uncommon':'rare';
 if(period==='weekly')return roll<45?'uncommon':roll<87?'rare':'epic';
 return roll<48?'rare':roll<88?'epic':'legendary';
}
/** Contract rewards are useful progression currency or targeted upgrade materials.
 * Rarity is selected before this table; claims use the same deterministic projection.
 * Reward amounts are deliberately modest because there are 3 daily, 4 weekly and 5 monthly challenges.
 */
/** Level-tiered component: gives a material the player can actually use at their progression stage. */
function tieredComponent(level:number,baseQty:number):Pick<SeasonalQuest,'rewardItemId'|'rewardItemQty'>{
 if(level>=25)return {rewardItemId:'OATHGLASS_FRAGMENT',rewardItemQty:Math.max(1,Math.round(baseQty/4))};
 if(level>=16)return {rewardItemId:'ECHO_QUARTZ',rewardItemQty:Math.max(1,Math.round(baseQty/4))};
 if(level>=10)return {rewardItemId:'GEM_DUST',rewardItemQty:baseQty};
 return {rewardItemId:'WISP_DUST',rewardItemQty:Math.round(baseQty*1.5)};
}
export function seasonalQuestCache(period:SeasonalPeriod,rarity:QuestRarity,level=1):Pick<SeasonalQuest,'rewardItemId'|'rewardItemQty'|'rewardCompanionEssence'>{
 if(period==='daily'){
  if(rarity==='common')return {rewardCompanionEssence:5};
  if(rarity==='uncommon')return {rewardCompanionEssence:8};
  return tieredComponent(level,8);
 }
 if(period==='weekly'){
  if(rarity==='epic'||rarity==='legendary')return tieredComponent(level,12);
  if(rarity==='rare')return {rewardItemId:'TEMPERING_CORE',rewardItemQty:1};
  return {rewardCompanionEssence:15};
 }
 if(rarity==='legendary')return {rewardItemId:'TEMPERING_CORE',rewardItemQty:4};
 if(rarity==='epic')return {rewardItemId:'TEMPERING_CORE',rewardItemQty:2};
 return {rewardCompanionEssence:35};
}
/** Choice IDs and amounts are authored here and recomputed at claim time. The client
 * sends only an ID; it cannot supply arbitrary quantities or bypass unlocks.
 * Daily / weekly / monthly goals, Gold and XP are unaffected by reward selection.
 * Endgame catalysts and regional reagents remain gated; Trial-exclusive rewards stay in Trials.
 */
export function seasonalQuestRewardOptions(state:GameState,period:SeasonalPeriod,rarity:QuestRarity):SeasonalQuestReward[]{
 const base=seasonalQuestCache(period,rarity,state.character?.level??1),options:SeasonalQuestReward[]=[];
 const add=(reward:Omit<SeasonalQuestReward,'id'>)=>{
  const id=reward.rewardItemId?'item:'+reward.rewardItemId:reward.rewardGoldBonus?'gold:'+reward.rewardGoldBonus:reward.rewardBondstones?'bondstones':'essence';
  if(!options.some(option=>option.id===id))options.push({id,...reward});
 };
 const item=(id:string,amount:number)=>add({rewardItemId:id,rewardItemQty:amount});
 const gold=(amount:number)=>add({rewardGoldBonus:amount});
 add(base);
 const level=state.character?.level??1,enchanting=accountEnchantingLevel(state);
 if(period==='daily'){
  if(rarity==='rare'){item('GEM_DUST',5);add({rewardCompanionEssence:5});}
 }else if(period==='weekly'){
  if(rarity==='uncommon'){item('GEM_DUST',6);gold(200);}
  else if(rarity==='rare'){item('GEM_DUST',10);if(level>=16)item('ECHO_QUARTZ',2);else gold(250);}
  else if(rarity==='epic'||rarity==='legendary'){gold(350);if(level>=20)item('TEMPERING_CORE',1);else item('GEM_DUST',15);}
 }else if(period==='monthly'){
  if(rarity==='rare'){if(level>=16)item('ECHO_QUARTZ',3);else gold(300);if(level>=20)item('RUNEBOUND_CORE',3);else item('GEM_DUST',15);}
  else if(rarity==='epic'){
   if(level>=20)item('OATHGLASS_FRAGMENT',3);else item('GEM_DUST',20);
   if(level>=40&&enchanting>=40)item('REGIONAL_CATALYST',1);
   else gold(500);
  }else if(rarity==='legendary'){
   add({rewardBondstones:1});
   const rid=state.currentRegionId;
   const regional=SUNSCAR_CHAPTER_IDS.has(rid)&&level>=45?'ASTRAL_SCRIPT'
     :FROSTMARCH_CHAPTER_IDS.has(rid)&&level>=60?'CHOIR_BLOOM'
     :rid==='ASHLANDS'&&level>=75?'CINDER_HEART':undefined;
   if(regional)item(regional,1);else item('GEM_DUST',15);
  }
 }
 return options;
}
/** Choices that #2739 took off the board while app 2.0.6 still shows (and preselects) them.
 * An installed app cannot follow a server-side reward change, so a claim for one of these
 * must keep paying exactly what that app displayed instead of being refused.
 * Only the claim reads this list; the board never offers it. It can go once no supported
 * app version (app_release_policy) is older than 2.0.7.
 */
export function retiredSeasonalQuestRewardOptions(state:GameState,period:SeasonalPeriod,rarity:QuestRarity):SeasonalQuestReward[]{
 const level=state.character?.level??1,item=(rewardItemId:string,rewardItemQty:number):SeasonalQuestReward=>({id:'item:'+rewardItemId,rewardItemId,rewardItemQty});
 if(period==='daily')return rarity==='rare'?[item('TEMPERING_DUST',8)]:[];
 if(period==='weekly'){
  if(rarity==='uncommon')return [item('ASTERFALL_BOTANICAL_ESSENCE',1)];
  if(rarity==='rare')return level<16?[item('ASTERFALL_BOTANICAL_ESSENCE',1)]:[];
  if(rarity==='epic'||rarity==='legendary')return [item('ASTERFALL_MINERAL_ESSENCE',1),item('ASTERFALL_BOTANICAL_ESSENCE',2),...(level>=20?[item('OATHGLASS_FRAGMENT',2)]:[])];
  return [];
 }
 if(rarity==='rare')return level<16?[item('ASTERFALL_BOTANICAL_ESSENCE',2)]:[];
 if(rarity==='epic')return level>=40&&accountEnchantingLevel(state)>=40?[]:[item('ASTERFALL_BOTANICAL_ESSENCE',2)];
 return [];
}
function contractProgress(state:GameState,tag:ContractTag,period:SeasonalPeriod,key:string){
 if(tag==='equipment')return Object.values(state.character!.equipment).filter(Boolean).length;
 const progress=(state.character?.personalSeasonal?.progress??state.account.seasonalContractProgress)?.[period];
 return progress?.key===key?progress.counts[tag]??0:0;
}
export function seasonalQuestBoard(state:GameState,period:SeasonalPeriod,date=new Date()):SeasonalQuest[]{
 if(!state.character)return [];
 const key=periodKey(period,date),frozen=(state.character.personalSeasonal?.progress??state.account.seasonalContractProgress)?.[period];
 const existingTags=frozen?.key===key&&frozen.tags?.every(tag=>activityTags.includes(tag))?frozen.tags:undefined;
 const tags=existingTags?.length===SEASONAL_QUEST_COUNTS[period]?existingTags:selectSeasonalTags(state,period,key,date.getTime(),existingTags);
 const base=BASE_REWARD_ACTIONS;
 return tags.map((tag,index)=>{
  const template=TEMPLATES.find(row=>row.tag===tag)!;
  const required=template[period],rarity=rarityFor(period,key,index),meta=QUEST_RARITIES[rarity];
  const progress=Math.min(required,contractProgress(state,tag,period,key));
  const reward=seasonalQuestCache(period,rarity,state.character?.level??1),rewardOptions=seasonalQuestRewardOptions(state,period,rarity);
  const baseGold=period==='daily'?Math.max(20,base*2):period==='weekly'?base*8:Math.max(300,base*20);
  const baseXp=period==='daily'?Math.max(40,base*4):period==='weekly'?base*15:Math.max(600,base*40);
  return {id:`${period.toUpperCase()}_${key}_${index}`,period,name:template.name,description:(tag==='exploration'&&required===1?EXPLORATION_MISSION_SINGULAR:QUEST_DESCRIPTIONS[tag]).replace('{n}',String(required)),required,progress,rewardGold:Math.round(baseGold*meta.multiplier*1.1),rewardXp:Math.round(baseXp*meta.multiplier*1.1),...reward,rewardOptions,className:'Adventurer',tag,rarity};
 });
}
