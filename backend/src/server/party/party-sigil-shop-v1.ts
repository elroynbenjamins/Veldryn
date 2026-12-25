/**
 * Party Sigils: the Party Event currency, and the shop that spends it.
 *
 * Sigils are paid only by a Party Event's Day 8 reward, are bound to the account and
 * cannot be traded. PostgreSQL owns the live prices, the wallet and the release switch
 * (`party_sigil_shop_catalogue_v1`); this module is the reviewed source those rows are
 * seeded from, and what the client renders. A parity test keeps the two in step.
 */
import type {WeeklyPartyDifficulty,WeeklyPartyFamily} from './weekly-party-events-v2';

export const PARTY_SIGIL_SHOP_CATALOG_VERSION='party-sigil-shop-v1-2026-12-21' as const;
export const PARTY_SIGIL_CURRENCY_ID='party_sigils' as const;
export const PARTY_SIGIL_CURRENCY_NAME='Party Sigils' as const;

/** Sigils paid with a Day 8 reward. `band` is the finale reward band (1-6). A member below the
 * full-cache threshold (under 15 personal Event Points) gets the participation amount. */
export const PARTY_SIGIL_REWARD=Object.freeze({
 full:{base:40,perBand:20},
 participation:{base:10,perBand:4},
 difficulty:{standard:1,veteran:1.2,heroic:1.35} as Readonly<Record<WeeklyPartyDifficulty,number>>,
});
export function partySigilsForReward(input:{band:number;difficulty:WeeklyPartyDifficulty;participationOnly:boolean}):number{
 const {band,difficulty,participationOnly}=input,scale=PARTY_SIGIL_REWARD.difficulty[difficulty];
 if(!Number.isInteger(band)||band<1||band>6||scale===undefined)throw new Error('invalid_party_sigil_reward');
 const row=participationOnly?PARTY_SIGIL_REWARD.participation:PARTY_SIGIL_REWARD.full;
 return Math.round((row.base+row.perBand*band)*scale);
}

export type PartySigilGearTier=2|3|4|5;
/** The level a character must be to wear gear of the tier: the same as crafted gear. A chest can be
 * bought only when the account's highest-level character has reached it. */
export const PARTY_SIGIL_CHEST_WEAR_LEVEL:Readonly<Record<PartySigilGearTier,number>>=Object.freeze({2:12,3:26,4:40,5:56});
export type PartySigilCategory='gear_chest'|'border'|'background'|'pet'|'name_color'|'name_gradient'|'companion';
export type PartySigilGrant=
 /** One random Party Event piece of the tier; every piece of the tier is equally likely. */
 |{kind:'gear_chest';tier:PartySigilGearTier}
 |{kind:'profile_collectible';accountField:'unlockedProfileBorderIds'|'unlockedProfileBackgroundIds'|'unlockedCosmeticPetIds';rewardId:string}
 |{kind:'name_style';styleId:string;colors:readonly string[];animation:'none'|'flow'}
 |{kind:'companion';companionId:string};
export interface PartySigilOfferV1{
 readonly id:string;
 readonly name:string;
 readonly category:PartySigilCategory;
 readonly sigils:number;
 readonly grant:PartySigilGrant;
 /** The Party Event story this reward belongs to, when it has one. */
 readonly family?:WeeklyPartyFamily;
 /** Bought once per account; gear chests can be bought again. */
 readonly permanent?:true;
}

const chest=(tier:PartySigilGearTier,name:string,sigils:number):PartySigilOfferV1=>(
 {id:'psigil_gear_chest_t'+tier,name,category:'gear_chest',sigils,grant:{kind:'gear_chest',tier}});
const collectible=(id:string,name:string,category:'border'|'background'|'pet',sigils:number,family:WeeklyPartyFamily,
 accountField:'unlockedProfileBorderIds'|'unlockedProfileBackgroundIds'|'unlockedCosmeticPetIds',rewardId:string):PartySigilOfferV1=>(
 {id,name,category,sigils,family,permanent:true,grant:{kind:'profile_collectible',accountField,rewardId}});
const color=(key:string,name:string,hex:string):PartySigilOfferV1=>(
 {id:'psigil_name_'+key,name,category:'name_color',sigils:1500,permanent:true,
  grant:{kind:'name_style',styleId:'party:name:'+key,colors:[hex],animation:'none'}});

export const PARTY_SIGIL_SHOP_CATALOG_V1:readonly PartySigilOfferV1[]=Object.freeze([
 chest(2,'Roadbreaker Arms Chest',80),
 chest(3,'Nightfall Spoils Chest',110),
 chest(4,'Reliquary Regalia Chest',150),
 chest(5,'Unbound Arms Chest',200),

 collectible('psigil_caravan_border','Caravan Lantern Frame','border',600,'broken_caravan','unlockedProfileBorderIds','party:broken-caravan:lantern-frame'),
 collectible('psigil_caravan_background','Broken Caravan Road','background',900,'broken_caravan','unlockedProfileBackgroundIds','party:broken-caravan:road'),
 collectible('psigil_nightfall_border','Moonfang Frame','border',600,'nightfall_hunt','unlockedProfileBorderIds','party:nightfall-hunt:moonfang-frame'),
 collectible('psigil_nightfall_background','Nightfall Hunting Grounds','background',900,'nightfall_hunt','unlockedProfileBackgroundIds','party:nightfall-hunt:hunting-grounds'),

 collectible('psigil_pet_pack_mule','Lantern Pack Mule','pet',800,'broken_caravan','unlockedCosmeticPetIds','PARTY_PET_CARAVAN_001'),
 collectible('psigil_pet_moon_pup','Moonfang Pup','pet',800,'nightfall_hunt','unlockedCosmeticPetIds','PARTY_PET_NIGHTFALL_001'),

 color('lantern_gold','Lantern Gold','#FFB347'),
 color('moonfang_silver','Moonfang Silver','#B9C7E6'),
 color('ward_teal','Wardlight Teal','#3FD6C4'),
 color('reliquary_violet','Reliquary Violet','#B07CFF'),
 {id:'psigil_name_finale_gradient',name:'Finale Radiance',category:'name_gradient',sigils:4500,permanent:true,
  grant:{kind:'name_style',styleId:'party:name:finale_radiance',colors:['#FFB347','#FF6F91','#B07CFF'],animation:'flow'}},

 {id:'psigil_companion_wardling',name:'Runebound Wardling',category:'companion',sigils:2000,family:'broken_wards',permanent:true,
  grant:{kind:'companion',companionId:'PARTY_COMPANION_WARDLING'}},
] satisfies PartySigilOfferV1[]);

export function partySigilOfferV1(offerId:string):PartySigilOfferV1|undefined{
 return PARTY_SIGIL_SHOP_CATALOG_V1.find(offer=>offer.id===offerId);
}
/** Name styles a Sigil purchase unlocks, by style id. */
export const PARTY_SIGIL_NAME_STYLES=Object.freeze(PARTY_SIGIL_SHOP_CATALOG_V1.flatMap(offer=>
 offer.grant.kind==='name_style'?[{id:offer.grant.styleId,name:offer.name,colors:offer.grant.colors,animation:offer.grant.animation}]:[]));
