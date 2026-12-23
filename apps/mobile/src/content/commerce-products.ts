export type CommerceProductId='vip'|'vip_plus'|'supporter_monthly';
export type SupporterPlanId='monthly'|'quarterly'|'semi_annual';
export type CosmeticProductId='profile_cosmetic_frostbound_set_v1'|'profile_cosmetic_amberglass_set_v1'|'profile_cosmetic_briarbound_set_v1'|'profile_cosmetic_tideborne_set_v1'|'profile_cosmetic_crimson_oath_set_v1'|'profile_cosmetic_nightreaver_set_v1'|'profile_cosmetic_amethyst_sanctum_set_v1'|'profile_cosmetic_sunforged_crown_set_v1'|'profile_cosmetic_sakura_luxe_set_v1'|'profile_cosmetic_stormforged_luxe_set_v1';
export type PlayBillingProductType='in-app'|'subs';

export interface SupporterPlan{
 id:SupporterPlanId;
 label:string;
 months:number;
 basePlanId:string;
 savingsLabel?:string;
}

export const SUPPORTER_PLANS:readonly SupporterPlan[]=[
 {id:'monthly',label:'1 Month',months:1,basePlanId:'monthly'},
 {id:'quarterly',label:'3 Months',months:3,basePlanId:'quarterly',savingsLabel:'Save ~17%'},
 {id:'semi_annual',label:'6 Months',months:6,basePlanId:'semi-annual',savingsLabel:'Save ~33%'},
] as const;

export interface CommerceProductDefinition{
 id:CommerceProductId;
 name:string;
 billing:'one_time'|'subscription';
 playProductId:CommerceProductId;
 playProductType:PlayBillingProductType;
 preferredBasePlanId?:SupporterPlanId;
 grants:'vip'|'vip_plus'|'supporter';
 description:string;
}

export interface CosmeticProductDefinition{
 id:CosmeticProductId;
 name:string;
 billing:'one_time';
 playProductId:CosmeticProductId;
 playProductType:'in-app';
 description:string;
}

export const PLAY_BILLING_PACKAGE_NAME='com.elroybenjamins.veldryn';

export const COMMERCE_PRODUCTS:readonly CommerceProductDefinition[]=[
 {id:'vip',name:'VIP',billing:'one_time',playProductId:'vip',playProductType:'in-app',grants:'vip',description:'Permanent benefits: +2h AFK, +10 Inventory, +20 Bank, +5% Gathering speed and +5% Combat XP.'},
 {id:'vip_plus',name:'VIP+',billing:'one_time',playProductId:'vip_plus',playProductType:'in-app',grants:'vip_plus',description:'Permanent benefits: +2h AFK, +10 Inventory, +30 Bank, +1 waiting activity slot, +1 active Forge slot, +5% drop chance, +10% Crafting speed and solid RGB name colors, plus 2× Dungeon Combat Replay Speed. Stacks with VIP.'},
 {id:'supporter_monthly',name:'Supporter',billing:'subscription',playProductId:'supporter_monthly',playProductType:'subs',preferredBasePlanId:'monthly',grants:'supporter',description:'Stacks with VIP/VIP+: +2h AFK, +1 active Forge slot and advanced gradient/animated name styles while active.'},
] as const;

export const COSMETIC_PRODUCTS:readonly CosmeticProductDefinition[]=[
 {id:'profile_cosmetic_frostbound_set_v1',name:'Frostbound Chime Set',billing:'one_time',playProductId:'profile_cosmetic_frostbound_set_v1',playProductType:'in-app',description:'Animated frame, background, scene effect, two portrait icons and a name color.'},
 {id:'profile_cosmetic_amberglass_set_v1',name:'Amberglass Loop Set',billing:'one_time',playProductId:'profile_cosmetic_amberglass_set_v1',playProductType:'in-app',description:'Animated frame, background, scene effect, two portrait icons and a name color.'},
 {id:'profile_cosmetic_briarbound_set_v1',name:'Briarbound Set',billing:'one_time',playProductId:'profile_cosmetic_briarbound_set_v1',playProductType:'in-app',description:'Animated frame, background, scene effect, two portrait icons and a name color.'},
 {id:'profile_cosmetic_tideborne_set_v1',name:'Tideborne Set',billing:'one_time',playProductId:'profile_cosmetic_tideborne_set_v1',playProductType:'in-app',description:'Animated frame, background, scene effect, two portrait icons and a name color.'},
 {id:'profile_cosmetic_crimson_oath_set_v1',name:'Crimson Oath Set',billing:'one_time',playProductId:'profile_cosmetic_crimson_oath_set_v1',playProductType:'in-app',description:'Animated frame, background, scene effect, two portrait icons and a name color.'},
 {id:'profile_cosmetic_nightreaver_set_v1',name:'Nightreaver Set',billing:'one_time',playProductId:'profile_cosmetic_nightreaver_set_v1',playProductType:'in-app',description:'Animated frame, background, scene effect, two portrait icons and a name color.'},
 {id:'profile_cosmetic_amethyst_sanctum_set_v1',name:'Amethyst Sanctum Set',billing:'one_time',playProductId:'profile_cosmetic_amethyst_sanctum_set_v1',playProductType:'in-app',description:'Animated frame, background, scene effect, two portrait icons and a name color.'},
 {id:'profile_cosmetic_sunforged_crown_set_v1',name:'Sunforged Crown Set',billing:'one_time',playProductId:'profile_cosmetic_sunforged_crown_set_v1',playProductType:'in-app',description:'Animated frame, background, scene effect, two portrait icons and a name color.'},
 {id:'profile_cosmetic_sakura_luxe_set_v1',name:'Sakura Enchantment Luxe Set',billing:'one_time',playProductId:'profile_cosmetic_sakura_luxe_set_v1',playProductType:'in-app',description:'Animated frame, background, scene effect, two portraits, exclusive title, badge and name style.'},
 {id:'profile_cosmetic_stormforged_luxe_set_v1',name:'Stormforged Sovereign Luxe Set',billing:'one_time',playProductId:'profile_cosmetic_stormforged_luxe_set_v1',playProductType:'in-app',description:'Animated frame, background, scene effect, two portraits, exclusive title, badge and name style.'},
] as const;

export const GOOGLE_PLAY_ONE_TIME_PRODUCT_IDS=COMMERCE_PRODUCTS.filter(row=>row.playProductType==='in-app').map(row=>row.playProductId);
export const GOOGLE_PLAY_SUBSCRIPTION_PRODUCT_IDS=COMMERCE_PRODUCTS.filter(row=>row.playProductType==='subs').map(row=>row.playProductId);
export const GOOGLE_PLAY_COSMETIC_PRODUCT_IDS=COSMETIC_PRODUCTS.map(row=>row.playProductId);

export function commerceProduct(id:string){return COMMERCE_PRODUCTS.find(row=>row.playProductId===id)}
export function cosmeticProduct(id:string){return COSMETIC_PRODUCTS.find(row=>row.playProductId===id)}

export const COMMERCE_PRODUCT_BONUSES:Record<CommerceProductId,{note:string;items:readonly string[]}>= {
 vip:{note:'Permanent bonuses.',items:['+2 hours offline reserve','+10 inventory slots','+20 bank slots','+5% Gathering speed','+5% Combat XP']},
 vip_plus:{note:'Permanent bonuses. Stacks with VIP.',items:['+2 hours offline reserve','+10 inventory slots','+30 bank slots','+1 waiting activity slot (3 total)','+1 active Forge slot','+5% drop chance','+10% Crafting speed','Custom solid RGB / HEX name colors','2× Dungeon Combat Replay Speed']},
 supporter_monthly:{note:'Active while subscribed. Stacks with VIP or VIP+.',items:['+2 hours offline reserve','+1 active Forge slot','Custom solid name colors','Gradient and animated name styles','Optional Supporter badge']},
};

export const COMMERCE_GUARDRAILS={
 ads:false,
 pricesManagedByPlayConsole:true,
 paidPremiumCurrency:false,
 paidPvpPower:false,
 paidPvpStats:false,
 paidRankingStrength:false,
 supporterStacksWithPermanentTiers:true,
} as const;
