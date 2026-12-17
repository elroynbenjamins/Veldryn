import {ITEMS,itemDef} from '../content/items';

export const COMPANION_STAMINA_HP_PER_POINT=10;
export const COMPANION_EXPEDITION_STAMINA=100;

export function companionFoodHealingHp(itemId:string){
 const item=itemDef(itemId);
 return item.type==='food'&&item.heal?item.heal:0;
}
export function companionFoodStamina(itemId:string){
 return companionFoodHealingHp(itemId)/COMPANION_STAMINA_HP_PER_POINT;
}
export function companionFoodNeededForStamina(itemId:string,stamina=COMPANION_EXPEDITION_STAMINA){
 const per=companionFoodStamina(itemId);return per>0?Math.ceil(stamina/per):Infinity;
}
export function companionExpeditionStaminaCost(durationHours:number){
 const hours=Math.max(1,Math.min(24,Math.ceil(durationHours)));
 // 100 stamina is the normal expedition baseline; long expeditions scale but remain bounded.
 return Math.min(300,Math.max(50,Math.ceil(hours/8)*50));
}
/** Short rotating expeditions use proportional food; legacy cost stays unchanged. */
export function rotatingExpeditionStaminaCost(hours:number){return hours<2?Math.ceil(50*hours/2):companionExpeditionStaminaCost(hours);}
export function companionExpeditionProvisionPolicy(durationHours:number){
 const stamina=companionExpeditionStaminaCost(durationHours);
 return {stamina,healingHpEquivalent:stamina*COMPANION_STAMINA_HP_PER_POINT,bondXpBonusPercent:5,rewardBonusPercent:3};
}

/** Shared food selection validation, independent of wallet or dispatch state. */
export function scoutingFoodTerms(food:readonly {itemId:string;quantity:number}[]){
 const fail=()=>{throw Error('invalid_food');};
 if(!Array.isArray(food)||food.length>ITEMS.length)return fail();
 const quantities:Record<string,number>={};let hp=0;
 for(const row of food){
  if(!row||typeof row.itemId!=='string')return fail();
  const item=ITEMS.find(i=>i.id===row.itemId);
  if(!item||item.type!=='food'||!item.heal||Object.prototype.hasOwnProperty.call(quantities,row.itemId)||!Number.isSafeInteger(row.quantity)||row.quantity<1)return fail();
  quantities[row.itemId]=row.quantity;hp+=item.heal*row.quantity;
  if(!Number.isSafeInteger(hp))return fail();
 }
 return {quantities,healingHp:hp};
}

/** Expedition food is deliberately consumed, just like combat food.
 * Item/stack protections remain enforced for all non-food costs and outside
 * this expedition-specific policy. Never consume a unique item instance. */
const isScoutingProvisionFood=(id:string)=>ITEMS.some(i=>i.id===id&&i.type==='food'&&!!i.heal);
type ScoutingProvisionSettings={lockedItemIds?:readonly string[];favoriteItemIds?:readonly string[]};
type ScoutingProvisionStack={itemId:string;instanceId?:string;locked?:boolean};
export function scoutingProvisionStackSpendable(row:ScoutingProvisionStack,settings:ScoutingProvisionSettings){
 return row.instanceId===undefined&&(isScoutingProvisionFood(row.itemId)||(!row.locked&&!settings.lockedItemIds?.includes(row.itemId)&&!settings.favoriteItemIds?.includes(row.itemId)));
}
export function scoutingSpendableProvisionCounts(
 stacks:readonly (ScoutingProvisionStack&{quantity:number})[],
 settings:ScoutingProvisionSettings,
 companionMaterials:Readonly<Record<string,number>>={}
):Record<string,number>{
 const protectedIds=new Set([...(settings.lockedItemIds??[]),...(settings.favoriteItemIds??[])]);
 const foodIds=new Set(ITEMS.filter(i=>i.type==='food').map(i=>i.id));
 const counts:Record<string,number>={};
 for(const [id,n] of Object.entries(companionMaterials))if(!foodIds.has(id)&&!protectedIds.has(id))counts[id]=n;
 for(const row of stacks)if(scoutingProvisionStackSpendable(row,settings))counts[row.itemId]=(counts[row.itemId]??0)+row.quantity;
 return counts;
}
