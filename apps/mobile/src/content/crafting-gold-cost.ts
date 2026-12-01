/** Gold-only economy adjustment for NEW crafts. Recipe inputs, output, XP and
 * timers are unchanged. Keep settled jobs' existing reserved Gold snapshots. */
export const CRAFTING_GOLD_SURCHARGE_PERCENT=20;
export function increasedCraftingGoldCost(baseGold:number):number{
 if(!Number.isSafeInteger(baseGold)||baseGold<0)throw new Error('invalid_crafting_gold');
 return Math.ceil(baseGold*6/5);
}

/** Round the full equipment assembly price to the nearest 100 Gold.
 * Keep a positive craft price at or above 100; free recipes remain free.
 * Apply this to the recipe itself so UI, validation and reservation agree. */
export function roundEquipmentCraftingGoldCost(gold:number):number{
 if(!Number.isSafeInteger(gold)||gold<0)throw new Error('invalid_crafting_gold');
 return gold===0?0:Math.max(100,Math.round(gold/100)*100);
}

/** Reduce the finalized, rounded Gold price by 400 per newly crafted equipment
 * piece. Preserve the existing 100-Gold minimum for paid equipment crafts.
 * Previously queued jobs retain their original reserved Gold snapshots. */
export const EQUIPMENT_CRAFT_GOLD_REDUCTION=400;
export function reducedEquipmentCraftingGoldCost(roundedGold:number):number{
 if(!Number.isSafeInteger(roundedGold)||roundedGold<0)throw new Error('invalid_crafting_gold');
 return roundedGold===0?0:Math.max(100,roundedGold-EQUIPMENT_CRAFT_GOLD_REDUCTION);
}

/** Standard T1–T4 gear only. Novice and later tiers keep their existing discount.
 * Floors apply after discounts; already reserved jobs are not repriced. */
export function balancedEquipmentCraftingGoldCost(roundedGold:number,tier:string,slot:string):number{
 const discounted=reducedEquipmentCraftingGoldCost(roundedGold);
 if(discounted===0)return 0;
 const large=slot==='weapon'||slot==='offhand'||slot==='chest'||slot==='legs';
 switch(tier){
  case 'T1':return Math.max(large?500:300,discounted);
  case 'T2':return Math.max(large?600:400,Math.round(discounted*0.9/100)*100);
  case 'T3':return roundEquipmentCraftingGoldCost(Math.round(discounted*0.75));
  case 'T4':return roundEquipmentCraftingGoldCost(Math.round(discounted*0.65));
  default:return discounted;
 }
}
