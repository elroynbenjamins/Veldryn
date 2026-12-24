/** What one Scouting claim paid out, read from the server's claim response.
 * Presentation only: rewards are already committed, and anything missing or
 * malformed is left out rather than guessed. */
export interface ScoutingLootItem{itemId:string;quantity:number}
export interface ScoutingClaimLoot{
  assignmentId:string;
  grade?:string;
  rare?:ScoutingLootItem;
  items:ScoutingLootItem[];
  gold:number;
  essence:number;
  bondstones:number;
  explorationXp:number;
  masteryXp:number;
  companions:{companionId:string;companionXp:number;bondXp:number}[];
  discoveredRouteId?:string;
  landmarkMissionId?:string;
  eliteId?:string;
}

const record=(value:unknown):Record<string,unknown>|undefined=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:undefined;
const amount=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>0?value:0;
const name=(value:unknown)=>typeof value==='string'&&value?value:undefined;
const item=(value:unknown):ScoutingLootItem|undefined=>{
  const row=record(value),itemId=name(row?.itemId),quantity=amount(row?.quantity);
  return itemId&&quantity?{itemId,quantity}:undefined;
};

export function scoutingClaimLoot(claim:{assignmentId:string;explorationXpAwarded:number;reward:Record<string,unknown>|null},companionIds:readonly string[]=[]):ScoutingClaimLoot|null{
  const reward=record(claim.reward),camp=record(reward?.companionReward);
  const rare=item(reward?.rareDiscovery);
  // Camp reports send an id→quantity map; landmark expeditions send a list.
  const totals=new Map<string,number>();
  const add=(row:ScoutingLootItem|undefined)=>{if(row)totals.set(row.itemId,(totals.get(row.itemId)??0)+row.quantity);};
  if(Array.isArray(reward?.materials))for(const row of reward.materials)add(item(row));
  for(const [itemId,quantity] of Object.entries(record(camp?.materials)??{}))add(item({itemId,quantity}));
  // The rare find is already counted inside the camp materials; show it once.
  if(rare&&totals.has(rare.itemId)){
    const rest=totals.get(rare.itemId)!-rare.quantity;
    if(rest>0)totals.set(rare.itemId,rest);else totals.delete(rare.itemId);
  }
  const companionXpById=record(camp?.companionXpById),bondXpById=record(camp?.bondXpById);
  const companions=camp?companionIds.map(companionId=>({companionId,
    companionXp:amount(companionXpById?companionXpById[companionId]:camp.companionXp),
    bondXp:amount(bondXpById?bondXpById[companionId]:camp.bondXp),
  })).filter(row=>row.companionXp||row.bondXp):[];
  const landmark=record(reward?.landmark),elite=record(reward?.eliteDiscovery);
  const loot:ScoutingClaimLoot={
    assignmentId:claim.assignmentId,
    grade:name(reward?.grade),
    rare,
    items:[...totals].map(([itemId,quantity])=>({itemId,quantity})),
    gold:amount(camp?.gold),
    essence:amount(camp?.companionEssence),
    bondstones:amount(camp?.bondstones),
    explorationXp:amount(claim.explorationXpAwarded),
    masteryXp:amount(reward?.companionMasteryXpAwarded),
    companions,
    discoveredRouteId:name(reward?.discoveryId),
    landmarkMissionId:landmark?.discovered===true?name(landmark.missionId):undefined,
    eliteId:elite?.discovered===true?name(elite.eliteId):undefined,
  };
  const empty=!loot.rare&&!loot.items.length&&!loot.gold&&!loot.essence&&!loot.bondstones&&!loot.explorationXp&&!loot.masteryXp&&!loot.companions.length&&!loot.discoveredRouteId&&!loot.landmarkMissionId&&!loot.eliteId;
  return empty?null:loot;
}
