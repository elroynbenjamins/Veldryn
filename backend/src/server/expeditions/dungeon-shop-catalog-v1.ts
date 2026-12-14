/**
 * Dungeon Marks Shop catalogue. Server validates IDs, while PostgreSQL owns
 * live prices, weekly caps, entitlements and the global release switch.
 * The database gates each SKU. Reviewed crafting bundles are delivered directly
 * to the shared Bank; legacy bound-material offers remain preview-only.
 */
export const DUNGEON_SHOP_LIVE_V1 = true as const;
export const DUNGEON_SHOP_CATALOG_VERSION = 'dungeon-marks-shop-v4-2026-12-14' as const;

export type DungeonShopRegion = 'Asterfall' | 'Sunscar' | 'Frostmarch';
export type DungeonShopCategory = 'supply' | 'material' | 'companion' | 'icon' | 'border' | 'background' | 'pet' | 'chest' | 'candy';
export type DungeonShopBonusTarget =
  | 'craftingSpeed' | 'skillXp' | 'dropChance' | 'gatheringYield' | 'hp' | 'healingEffectiveness'
  | 'fishingSpeed' | 'defense' | 'actionSpeed';
export type DungeonShopGrant =
  | {kind:'material'; itemId:'TEMPERING_DUST'|'GEM_DUST'|'TEMPERING_CORE'; quantity:number; accountBound:true}
  | {kind:'crafting_bundle'; itemId:'MOSS_FIBER'|'GREENWOOD_LOG'|'WOLF_PELT'|'IRONWOOD_LOG'|'DUNEWOOD'|'SUNSCALE'|'SUNSTONE_INGOT'; quantity:100; tier:1|2|3|4}
  | {kind:'account_resource'; field:'companionEssence'|'bondstones'; quantity:number}
  | {kind:'profile_collectible'; accountField:'unlockedProfileIconIds'|'unlockedProfileBorderIds'|'unlockedProfileBackgroundIds'|'unlockedCosmeticPetIds'; rewardId:string; rarity:'Rare'|'Epic'; bonus?:{target:DungeonShopBonusTarget; ownedBps:50; activeBps:200|300}}
  | {kind:'regional_chest'; chestRegion:'Asterfall'|'Sunscar'|'Frostmarch'}
  | {kind:'equipment_chest'; dungeonId:'COP_008'; tier:5}
  | {kind:'timed_consumable'; buffTarget:'combat_xp'|'skill_xp'|'gathering_speed'; percent:number; durationSeconds:number};

export interface DungeonShopOfferV1 {
  readonly id:string;
  readonly name:string;
  readonly category:DungeonShopCategory;
  readonly marks:number;
  readonly grant:DungeonShopGrant;
  /** A full authenticated account clear from this region; no client-side flag. */
  readonly firstClearRegion?:DungeonShopRegion;
  /** Real UTC calendar-week purchases; permanent cosmetics omit this. */
  readonly perUtcWeek?:number;
  readonly permanent?:true;
}

/** Utility SKUs are intentionally capped and lower than real dungeon drops.
 * No high-grade gems, boss-unique materials or Gold.
 *
 * Finished equipment is permitted in exactly one shape, added 2026-12-14: an
 * `equipment_chest` is bad-luck protection for a dungeon that already drops the
 * same pieces, never a first or faster route to them. It must stay slower than
 * running that dungeon. Shiverlake Descent settles ~2.5 pieces in a capped week
 * (see equipment/dungeon-equipment-drops-v1.ts) while the chest is one a week at
 * 2,500 marks, which is ~1.5 capped weeks of marks for a single piece. Any new
 * equipment SKU needs the same argument made with real numbers, or it does not
 * belong here. */
export const DUNGEON_SHOP_CATALOG_V1:readonly DungeonShopOfferV1[] = Object.freeze([
  {id:'dshop_asterfall_chest',name:'Asterfall Chest',category:'chest',marks:300,perUtcWeek:3,firstClearRegion:'Asterfall',grant:{kind:'regional_chest',chestRegion:'Asterfall'}},
  {id:'dshop_sunscar_chest',name:'Sunscar Chest',category:'chest',marks:600,perUtcWeek:3,firstClearRegion:'Sunscar',grant:{kind:'regional_chest',chestRegion:'Sunscar'}},
  {id:'dshop_frostmarch_chest',name:'Frostmarch Chest',category:'chest',marks:900,perUtcWeek:3,firstClearRegion:'Frostmarch',grant:{kind:'regional_chest',chestRegion:'Frostmarch'}},

  {id:'dshop_asterfall_icon',name:"Warden's Lantern",category:'icon',marks:500,firstClearRegion:'Asterfall',permanent:true,grant:{kind:'profile_collectible',accountField:'unlockedProfileIconIds',rewardId:'dungeon:asterfall:wardens-lantern',rarity:'Rare'}},
  {id:'dshop_asterfall_border',name:'Briarbound Frame',category:'border',marks:950,firstClearRegion:'Asterfall',permanent:true,grant:{kind:'profile_collectible',accountField:'unlockedProfileBorderIds',rewardId:'dungeon:asterfall:briarbound-frame',rarity:'Epic',bonus:{target:'gatheringYield',ownedBps:50,activeBps:200}}},
  {id:'dshop_asterfall_background',name:'Rootbound Sanctuary',category:'background',marks:1500,firstClearRegion:'Asterfall',permanent:true,grant:{kind:'profile_collectible',accountField:'unlockedProfileBackgroundIds',rewardId:'dungeon:asterfall:rootbound-sanctuary',rarity:'Epic',bonus:{target:'hp',ownedBps:50,activeBps:200}}},
  {id:'dshop_asterfall_pet',name:'Oathroot Seedling',category:'pet',marks:3000,firstClearRegion:'Asterfall',permanent:true,grant:{kind:'profile_collectible',accountField:'unlockedCosmeticPetIds',rewardId:'DUNGEON_PET_ASTERFALL_001',rarity:'Epic',bonus:{target:'healingEffectiveness',ownedBps:50,activeBps:300}}},

  {id:'dshop_sunscar_icon',name:'Solar Vault Key',category:'icon',marks:500,firstClearRegion:'Sunscar',permanent:true,grant:{kind:'profile_collectible',accountField:'unlockedProfileIconIds',rewardId:'dungeon:sunscar:solar-vault-key',rarity:'Rare'}},
  {id:'dshop_sunscar_border',name:'Amberglass Loop',category:'border',marks:950,firstClearRegion:'Sunscar',permanent:true,grant:{kind:'profile_collectible',accountField:'unlockedProfileBorderIds',rewardId:'dungeon:sunscar:amberglass-loop',rarity:'Epic',bonus:{target:'craftingSpeed',ownedBps:50,activeBps:200}}},
  {id:'dshop_sunscar_background',name:'Buried Observatory',category:'background',marks:1500,firstClearRegion:'Sunscar',permanent:true,grant:{kind:'profile_collectible',accountField:'unlockedProfileBackgroundIds',rewardId:'dungeon:sunscar:buried-observatory',rarity:'Epic',bonus:{target:'skillXp',ownedBps:50,activeBps:200}}},
  {id:'dshop_sunscar_pet',name:'Vaultscarab',category:'pet',marks:3000,firstClearRegion:'Sunscar',permanent:true,grant:{kind:'profile_collectible',accountField:'unlockedCosmeticPetIds',rewardId:'DUNGEON_PET_SUNSCAR_001',rarity:'Epic',bonus:{target:'dropChance',ownedBps:50,activeBps:300}}},

  {id:'dshop_frostmarch_icon',name:'Resonant Bell',category:'icon',marks:500,firstClearRegion:'Frostmarch',permanent:true,grant:{kind:'profile_collectible',accountField:'unlockedProfileIconIds',rewardId:'dungeon:frostmarch:resonant-bell',rarity:'Rare'}},
  {id:'dshop_frostmarch_border',name:'Frostbound Chime',category:'border',marks:950,firstClearRegion:'Frostmarch',permanent:true,grant:{kind:'profile_collectible',accountField:'unlockedProfileBorderIds',rewardId:'dungeon:frostmarch:frostbound-chime',rarity:'Epic',bonus:{target:'fishingSpeed',ownedBps:50,activeBps:200}}},
  {id:'dshop_frostmarch_background',name:'Shiverlake Reflections',category:'background',marks:1500,firstClearRegion:'Frostmarch',permanent:true,grant:{kind:'profile_collectible',accountField:'unlockedProfileBackgroundIds',rewardId:'dungeon:frostmarch:shiverlake-reflections',rarity:'Epic',bonus:{target:'defense',ownedBps:50,activeBps:200}}},
  {id:'dshop_frostmarch_pet',name:'Choirbell Sprite',category:'pet',marks:3000,firstClearRegion:'Frostmarch',permanent:true,grant:{kind:'profile_collectible',accountField:'unlockedCosmeticPetIds',rewardId:'DUNGEON_PET_FROSTMARCH_001',rarity:'Epic',bonus:{target:'actionSpeed',ownedBps:50,activeBps:300}}},

  {id:'dshop_frostmarch_shiverlake_reliquary',name:'Shiverlake Reliquary',category:'chest',marks:2500,perUtcWeek:1,firstClearRegion:'Frostmarch',grant:{kind:'equipment_chest',dungeonId:'COP_008',tier:5}},

  {id:'dshop_candy_combat_xp',name:'Delver Combat Candy',category:'candy',marks:200,perUtcWeek:1,grant:{kind:'timed_consumable',buffTarget:'combat_xp',percent:10,durationSeconds:5*3600}},
  {id:'dshop_candy_skill_xp',name:'Delver Skill Candy',category:'candy',marks:200,perUtcWeek:1,grant:{kind:'timed_consumable',buffTarget:'skill_xp',percent:10,durationSeconds:5*3600}},
  {id:'dshop_candy_gathering_speed',name:'Delver Gathering Candy',category:'candy',marks:200,perUtcWeek:1,grant:{kind:'timed_consumable',buffTarget:'gathering_speed',percent:10,durationSeconds:5*3600}},
] satisfies DungeonShopOfferV1[]);

export function dungeonShopOfferV1(itemId:string):DungeonShopOfferV1|undefined {
  return DUNGEON_SHOP_CATALOG_V1.find(offer=>offer.id===itemId);
}

/** ISO date of UTC Monday for a clock instant, independent of client timezone. */
export function dungeonShopUtcWeekKey(nowMs:number):string {
  if(!Number.isSafeInteger(nowMs)||nowMs<0)throw new Error('invalid_dungeon_shop_clock');
  const date=new Date(nowMs);
  date.setUTCHours(0,0,0,0);
  const day=date.getUTCDay();
  date.setUTCDate(date.getUTCDate()-(day===0?6:day-1));
  return date.toISOString().slice(0,10);
}

export interface DungeonShopAccountViewV1 {
  marks:number;
  clearedRegions:readonly DungeonShopRegion[];
  ownedRewardIds:readonly string[];
  unlockedCraftingTiers:readonly number[];
  /** Server-counted purchases of this offer within current UTC week, not client-supplied. */
  purchasesThisUtcWeek:Readonly<Record<string,number>>;
}
export type DungeonShopQuoteStatus='eligible'|'unknown_offer'|'region_locked'|'crafting_tier_locked'|'already_owned'|'weekly_limit'|'insufficient_marks';
export function dungeonShopQuoteV1(itemId:string,account:DungeonShopAccountViewV1,serverPrice?:number):{
  status:DungeonShopQuoteStatus; marks:number; price:number; remaining:number|null;
} {
  const offer=dungeonShopOfferV1(itemId);
  if(!offer)return {status:'unknown_offer',marks:account.marks,price:0,remaining:null};
  const price=serverPrice??offer.marks;
  if(!Number.isSafeInteger(price)||price<1||price>=1000000)throw new Error('invalid_server_shop_price');
  const purchased=account.purchasesThisUtcWeek[itemId]??0;
  const remaining=offer.perUtcWeek===undefined?null:Math.max(0,offer.perUtcWeek-purchased);
  const ownedId=offer.grant.kind==='profile_collectible'?offer.grant.rewardId:null;
  const status:DungeonShopQuoteStatus =
    offer.firstClearRegion&&!account.clearedRegions.includes(offer.firstClearRegion)?'region_locked':
    offer.grant.kind==='crafting_bundle'&&!account.unlockedCraftingTiers.includes(offer.grant.tier)?'crafting_tier_locked':
    ownedId&&account.ownedRewardIds.includes(ownedId)?'already_owned':
    remaining!==null&&remaining===0?'weekly_limit':
    account.marks<price?'insufficient_marks':'eligible';
  return {status,marks:account.marks,price,remaining};
}

/** Database release settings and per-offer switches still gate all spending. */
export function dungeonShopPurchasesEnabledV1():boolean{return DUNGEON_SHOP_LIVE_V1}

export function validateDungeonShopCatalogV1():void {
  const ids=new Set<string>(),rewardIds=new Set<string>();
  for(const offer of DUNGEON_SHOP_CATALOG_V1){
    if(ids.has(offer.id)||!Number.isSafeInteger(offer.marks)||offer.marks<=0)throw new Error('invalid_dungeon_shop_catalogue');
    ids.add(offer.id);
    if(offer.permanent===true && offer.grant.kind!=='profile_collectible')throw new Error('permanent_offer_without_entitlement');
    if(offer.permanent===true && offer.perUtcWeek!==undefined)throw new Error('permanent_offer_weekly_limit');
    if(offer.perUtcWeek!==undefined&&(!Number.isSafeInteger(offer.perUtcWeek)||offer.perUtcWeek<1))throw new Error('invalid_dungeon_shop_limit');
    if(offer.grant.kind==='crafting_bundle'&&(offer.category!=='material'||offer.grant.quantity!==100||!([1,2,3,4] as number[]).includes(offer.grant.tier)||offer.perUtcWeek!==1||offer.permanent))throw new Error('invalid_crafting_bundle');
    if(offer.grant.kind==='regional_chest'&&(offer.category!=='chest'||!(['Asterfall','Sunscar','Frostmarch'] as string[]).includes(offer.grant.chestRegion)))throw new Error('invalid_regional_chest');
    // An equipment chest stays bad-luck protection: one a week, gated on a real
    // clear of the region whose dungeon drops the same pieces, and never cheaper
    // than that region's own chest.
    if(offer.grant.kind==='equipment_chest'){
      const regionChest=DUNGEON_SHOP_CATALOG_V1.find(row=>row.grant.kind==='regional_chest'&&row.firstClearRegion===offer.firstClearRegion);
      if(offer.category!=='chest'||offer.permanent||offer.perUtcWeek!==1)throw new Error('invalid_equipment_chest');
      if(offer.grant.dungeonId!=='COP_008'||offer.grant.tier!==5)throw new Error('invalid_equipment_chest_source');
      if(offer.firstClearRegion!=='Frostmarch')throw new Error('equipment_chest_without_source_region');
      if(regionChest&&offer.marks<=regionChest.marks)throw new Error('equipment_chest_undercuts_regional_chest');
    }
    if(offer.grant.kind==='timed_consumable'&&(offer.category!=='candy'||offer.permanent||!offer.perUtcWeek||offer.grant.percent<=0||offer.grant.durationSeconds<=0))throw new Error('invalid_timed_consumable');
    if(offer.grant.kind==='profile_collectible'){
      if(!offer.permanent||rewardIds.has(offer.grant.rewardId))throw new Error('duplicate_or_unbounded_dungeon_collectible');
      rewardIds.add(offer.grant.rewardId);
      if(offer.category==='icon'&&offer.grant.bonus)throw new Error('profile_icon_must_be_cosmetic');
      if(offer.grant.bonus?.ownedBps!==undefined&&offer.grant.bonus.ownedBps!==50)throw new Error('invalid_owned_bonus');
    }
  }
}
validateDungeonShopCatalogV1();
