import {PLAYER_MARKET_RELEASED,MARKET_AUTHENTICATED_SERVICE_READY} from '../core/release-flags';
import {supabase} from './supabase';
import type {ItemRarity} from '../core/item-rarity';
import type {WeaponBonusStat} from '../core/weapon-bonus-rolls';

/**
 * Player Market transport.
 *
 * Every call goes to a V18 `public.market_*` wrapper, which binds the acting
 * account from auth.uid(), resolves snapshot revisions itself and calls the
 * private routines the client has no grant for. The client therefore never
 * sends an account id, a state revision or a request hash, and cannot reach a
 * private routine even if this module is tampered with.
 *
 * The server owns whether the Market is open: `loadMarketStatus` is the only
 * thing that decides whether the screen appears, so the Market can be closed
 * in one SQL statement without shipping a build.
 */
export interface MarketStatus{
 enabled:boolean;
 scope:string;
 feeBasisPoints:number;
 maxActiveOffers:number;
 listingDays:number;
 activeOffers:number;
 /** True only once gear trading is open; until then every gear wrapper
  *  answers market_equipment_disabled. */
 equipmentEnabled?:boolean;
 /** Resource ids the server currently allows to be listed. */
 tradableItemIds:string[];
 /** Gear ids the server will accept, so the Equipment screen's slot and class
  *  filters resolve against the server's policy rather than a copy of it in
  *  the bundle. Absent on a server older than V23. */
 tradableEquipmentIds?:readonly string[];
}
export interface MarketPriceGuide{
 itemId:string;
 approved:boolean;
 minUnitPrice?:number;
 maxUnitPrice?:number;
 tick?:number;
 minimumLot?:number;
 feeBasisPoints?:number;
}
export interface MarketDepthRow{
 itemId:string;
 /** Every eligible unit of this material on sale, across all listings. */
 units:number;
 listings:number;
 bestUnitGold:number|null;
 mineUnits:number;
 mineListings:number;
}
export interface MarketDepthPage{
 entries:MarketDepthRow[];
 total:number;
 offset:number;
 limit:number;
 hasMore:boolean;
}
/** One rung of the amount ladder: the k cheapest listings taken together.
 * A purchase is whole-offer, so these are the only amounts that can be
 * bought, and the screen offers no others. */
export interface MarketFillRung{
 units:number;
 listings:number;
 totalGold:number;
 unitGoldHigh:number;
}
export interface MarketMaterial extends MarketPriceGuide{
 units?:number;
 listings?:number;
 bestUnitGold?:number|null;
 mineUnits?:number;
 mineListings?:number;
 ladder?:MarketFillRung[];
}
export interface MarketFillResult{
 itemId:string;
 units:number;
 listings:number;
 goldSpent:number;
 deliveries:Array<{deliveryId:string;quantity:number;unitGold:number}>;
}
export interface MarketSellerOffer{
 id:string;
 status:'active'|'sold'|'cancelled';
 displayStatus:'active'|'sold'|'cancelled'|'expired';
 itemId:string;
 assetKind:'resource'|'equipment';
 quantity:number;
 unitPrice:number;
 createdAt:string;
 soldAt:string|null;
 expiresAt:string;
}
export interface MarketSellerOffers{
 entries:MarketSellerOffer[];
 activeCount:number;
 total:number;
}

export const MARKET_CLOSED_STATUS:MarketStatus={enabled:false,scope:'resources_only',
 equipmentEnabled:false,tradableEquipmentIds:[],
 feeBasisPoints:500,maxActiveOffers:20,listingDays:7,activeOffers:0,tradableItemIds:[]};

function client(){
 if(!PLAYER_MARKET_RELEASED||!MARKET_AUTHENTICATED_SERVICE_READY)
  throw new Error('market_disabled');
 if(!supabase)throw new Error('auth_required');
 return supabase;
}

async function rpc<T>(name:string,args:Record<string,unknown>):Promise<T>{
 const {data,error}=await client().rpc(name,args);
 if(error)throw new Error(error.message);
 return data as T;
}

/** A fresh key per attempt. The server stores one receipt per key, so a
 * retried tap with the same key replays instead of acting twice. */
export function marketRequestKey(prefix:string):string{
 const random=Math.random().toString(36).slice(2,10)+Math.random().toString(36).slice(2,10);
 return (prefix+'-'+Date.now().toString(36)+'-'+random).replace(/[^A-Za-z0-9_-]/g,'').slice(0,110);
}

/** Never throws: a closed or unreachable Market is ordinary state, and the
 * screen should say so rather than show an error to every player. */
export async function loadMarketStatus():Promise<MarketStatus>{
 if(!PLAYER_MARKET_RELEASED||!MARKET_AUTHENTICATED_SERVICE_READY||!supabase)
  return MARKET_CLOSED_STATUS;
 try{
  const status=await rpc<MarketStatus>('market_status_v18',{});
  return status&&typeof status.enabled==='boolean'?status:MARKET_CLOSED_STATUS;
 }catch{return MARKET_CLOSED_STATUS;}
}

export async function loadMyMarketOffers(history=false,offset=0):Promise<MarketSellerOffers>{
 return rpc<MarketSellerOffers>('market_my_offers_v18',{p_history:history,p_offset:offset});
}

/** Reserve one stack out of storage and publish it as one listing, in one
 * server transaction: there is no state where the materials are held but
 * nothing is for sale. */
export async function listMarketResource(input:{
 location:'inventory'|'bank';
 characterId:string|null;
 stackIndex:number;
 itemId:string;
 quantity:number;
 unitGold:number;
 requestKey?:string;
}):Promise<{offerId:string;quantity:number;unitPrice:number;expiresAt:string}>{
 return rpc('market_list_resource_v18',{
  p_location:input.location,
  p_holder:input.location==='bank'?null:input.characterId,
  p_index:input.stackIndex,
  p_item_id:input.itemId,
  p_quantity:input.quantity,
  p_unit_price:input.unitGold,
  p_request_key:input.requestKey??marketRequestKey('list'),
 });
}

export async function cancelMarketOffer(offerId:string,requestKey?:string):Promise<unknown>{
 return rpc('market_cancel_offer_v18',{p_offer_id:offerId,
  p_request_key:requestKey??marketRequestKey('cancel')});
}

/** The Buy list: one row per material rather than one per listing. */
export async function loadMarketDepth(search:string,offset=0,limit=30):Promise<MarketDepthPage>{
 const term=search.trim();
 return rpc<MarketDepthPage>('market_depth_v19',{
  p_search:term.length?term.slice(0,60):null,p_limit:limit,p_offset:offset});
}

/** Corridor, lot, live depth and the purchasable amounts for one material, in
 * one round trip, so the amount sheet opens with nothing left to load. */
export async function loadMarketMaterial(itemId:string):Promise<MarketMaterial>{
 return rpc<MarketMaterial>('market_material_v19',{p_item_id:itemId});
}

/** Buy an amount from the ladder. The total the player was shown is sent back:
 * a plan that now costs more is refused rather than charged. */
export async function buyMarketUnits(input:{itemId:string;units:number;totalGold:number;
 requestKey?:string}):Promise<MarketFillResult>{
 return rpc<MarketFillResult>('market_buy_units_v19',{
  p_item_id:input.itemId,p_quantity:input.units,p_total_gold:input.totalGold,
  p_request_key:input.requestKey??marketRequestKey('fill')});
}


/** One gear listing, told as a COPY.
 *
 * The corridor behind it bounds the price by item, rarity, Forge quality and
 * enhancement rank. It does not price the stat roll, the weapon bonus rolls
 * or the socketed gems -- nothing does. Those three are carried here because
 * the buyer is what judges them, so the screen must show them. */
export interface MarketGearListing{
 offerId:string;
 sellerAccountId:string;
 unitGold:number;
 listedAt:string;
 expiresAt:string;
 itemId:string;
 instanceId:string;
 rarity:ItemRarity;
 quality:number;
 enhancementRank:number;
 /** The variance multiplier's roll, 0..1, NOT a stat: it maps to 0.85x-1.15x
  *  on the piece's base stats. Shown as a percentage of standard, never as a
  *  raw roll, because the raw number means nothing to a buyer. */
 statRoll:number|null;
 /** The rolled affixes, which are what actually separates two copies of the
  *  same piece. Weapons roll the first, armour the second; a listing carries
  *  whichever it has. */
 weaponBonuses:readonly MarketGearBonus[];
 equipmentBonuses:readonly MarketGearBonus[];
 /** The mint version each list was rolled under, so a roll is graded against
  *  the range it actually came from. Absent on a copy minted before the
  *  version was recorded: such a roll is left ungraded rather than coloured
  *  against a range that may not be its own. */
 weaponBonusRollVersion:number|null;
 equipmentBonusRollVersion:number|null;
 gems:readonly string[];
 mine:boolean;
}
/** One rolled affix, exactly as core/weapon-bonus-rolls mints it. */
export interface MarketGearBonus{stat:WeaponBonusStat;basisPoints:number}
export interface MarketGearPage{
 entries:readonly MarketGearListing[];
 total:number;
 limit:number;
 offset:number;
}
export type MarketGearSort='price_asc'|'price_desc'|'newest';

/** What is for sale, narrowed server-side.
 *
 * itemIds is how a slot or class filter travels: the client already knows
 * which ids belong to a slot, and sending them means the screen asks for its
 * own corner of the Market instead of pulling everything and sieving. */
export async function loadMarketGear(input:{
 itemIds?:readonly string[]|null;
 sort?:MarketGearSort;
 limit?:number;
 offset?:number;
}={}):Promise<MarketGearPage>{
 return rpc<MarketGearPage>('market_equipment_browse_v23',{
  p_item_ids:input.itemIds?.length?[...input.itemIds].slice(0,800):null,
  p_sort:input.sort??'price_asc',
  p_limit:input.limit??30,
  p_offset:input.offset??0});
}

/** The corridor for ONE copy: the same band the sale will be checked
 * against, already scaled by this copy's rarity, quality and rank. */
export async function loadGearPriceGuide(itemId:string,copy:{
 rarity:ItemRarity;quality:number;enhancementRank:number;
}):Promise<MarketPriceGuide>{
 return rpc<MarketPriceGuide>('market_equipment_price_guide_v23',{
  p_item_id:itemId,
  p_attributes:{exactReceipt:{itemId,rarity:copy.rarity,quality:copy.quality,
   enhancement:{rank:copy.enhancementRank}}}});
}

/** Reserve one copy out of storage and publish it, in one transaction. */
export async function listMarketGear(input:{
 location:'inventory'|'bank'|'equipment_pouch';
 characterId:string|null;
 stackIndex:number;
 itemId:string;
 instanceId:string;
 unitGold:number;
 requestKey?:string;
}):Promise<{offerId:string;unitPrice:number;expiresAt:string}>{
 return rpc('market_list_equipment_v23',{
  p_location:input.location,
  p_holder:input.location==='bank'?null:input.characterId,
  p_index:input.stackIndex,
  p_item_id:input.itemId,
  p_instance_id:input.instanceId,
  p_unit_price:input.unitGold,
  p_request_key:input.requestKey??marketRequestKey('gearlist')});
}

export async function cancelMarketGear(offerId:string,requestKey?:string):Promise<unknown>{
 return rpc('market_cancel_equipment_v23',{p_offer_id:offerId,
  p_request_key:requestKey??marketRequestKey('gearcancel')});
}

/** Buy one copy. The price the player was shown goes back with the request,
 * so a listing that changed underneath them is refused, not charged. */
export async function buyMarketGear(input:{offerId:string;unitGold:number;
 requestKey?:string}):Promise<{deliveryId?:string;goldSpent:number}>{
 return rpc('market_buy_equipment_v23',{
  p_offer_id:input.offerId,
  p_expected_unit_gold:input.unitGold,
  p_request_key:input.requestKey??marketRequestKey('gearbuy')});
}

export async function claimMarketGear(input:{
 deliveryId:string;
 location:'inventory'|'bank'|'equipment_pouch';
 characterId:string|null;
 requestKey?:string;
}):Promise<unknown>{
 return rpc('market_claim_equipment_v23',{
  p_delivery_id:input.deliveryId,
  p_location:input.location,
  p_holder:input.location==='bank'?null:input.characterId,
  p_request_key:input.requestKey??marketRequestKey('gearclaim')});
}

/** Server error codes are stable identifiers, not copy. Anything unmapped
 * becomes one honest sentence rather than a raw SQL string on screen. */
export function marketErrorKey(error:unknown):string{
 const raw=error instanceof Error?error.message:String(error??'');
 const match=raw.match(/\b(auth_required|market_[a-z_]+|invalid_market_[a-z_]+)\b/);
 return match?match[1]:'market_unavailable';
}

export const MARKET_ERROR_COPY:Readonly<Record<string,string>>={
 auth_required:'Sign in to use the Market.',
 market_disabled:'The Market is closed right now. Your items and Gold are safe.',
 market_unavailable:'The Market did not answer. Nothing was changed.',
 market_item_not_verified:'This item cannot be traded.',
 market_item_not_tradable:'This item cannot be traded.',
 market_item_protected:'Unlock this item, or remove it from Favourites, before listing it.',
 market_material_reserved_for_progression:'Your goals reserve this material. Clear the goal first.',
 market_price_out_of_range:'That price is outside the allowed range for this item.',
 market_listing_quantity_not_approved:'This item sells in fixed lot sizes. Choose an allowed amount.',
 market_seller_listing_cap:'You already have 20 listings. Cancel one first.',
 market_insufficient_quantity:'You no longer have that many.',
 market_insufficient_gold:'You do not have enough Gold.',
 market_self_trade_denied:'This is your own listing.',
 market_offer_not_found:'That listing is gone.',
 market_offer_not_available:'Someone bought that listing first.',
 market_fill_not_available:'That amount is no longer for sale. Pick another.',
 market_fill_price_changed:'The price changed while you were looking. Check the new total.',
 market_offer_changed:'That listing changed. Refresh and try again.',
 market_offer_not_cancelable:'That listing can no longer be cancelled.',
 market_level_required:'Your character is not high enough to receive this yet.',
 market_limit_reached:'You have reached a daily Market limit. Try again later.',
 market_purchase_exceeds_limit:'You have reached a daily Market limit. Try again later.',
 market_stale_state:'Your game was saving. Try again.',
 market_state_missing:'Your character is still loading. Try again.',
 market_character_required:'Choose a character before claiming to Inventory.',
 market_destination_full:'Make room in that storage first.',
 market_destination_quantity_overflow:'That stack would overflow. Claim to another storage.',
 market_delivery_already_claimed:'Already claimed.',
 market_source_identity_changed:'Your storage changed. Reopen the Market and try again.',
 market_source_missing:'That stack has moved. Reopen the Market and try again.',
 market_equipment_disabled:'Gear trading is not open yet.',
 market_equipment_legacy_enhancement:'This piece has older upgrade data. It cannot be listed.',
 market_equipment_socket_unverified:'Remove the gems before listing this piece.',
 market_equipment_enhancement_unverified:'This copy could not be verified. It cannot be listed.',
 market_equipment_saved_loadout:'A saved loadout still uses this piece. Remove it there first.',
 market_equipment_identity_ambiguous:'Unequip this copy before listing it.',
 market_equipment_protected:'Unlock this copy before listing it.',
 market_equipment_reserved:'This copy is already reserved.',
};

export function marketErrorMessage(error:unknown):string{
 const key=marketErrorKey(error);
 return MARKET_ERROR_COPY[key]??MARKET_ERROR_COPY.market_unavailable;
}
