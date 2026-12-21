import {PLAYER_MARKET_RELEASED,MARKET_AUTHENTICATED_SERVICE_READY} from '../core/release-flags';
import {supabase} from './supabase';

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
export type MarketSort='price_asc'|'price_desc'|'newest';

export interface MarketStatus{
 enabled:boolean;
 scope:string;
 feeBasisPoints:number;
 maxActiveOffers:number;
 listingDays:number;
 activeOffers:number;
 /** Resource ids the server currently allows to be listed. */
 tradableItemIds:string[];
}
export interface MarketOffer{
 offerId:string;
 itemId:string;
 assetKind:'resource'|'equipment';
 quantity:number;
 unitGold:number;
 totalGold:number;
 createdAt:string;
 expiresAt:string;
 minimumGold:number;
 maximumGold:number;
 mine:boolean;
}
export interface MarketBrowsePage{
 entries:MarketOffer[];
 total:number;
 offset:number;
 limit:number;
 hasMore:boolean;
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

export async function loadMarketPriceGuide(itemId:string):Promise<MarketPriceGuide>{
 return rpc<MarketPriceGuide>('market_price_guide_v18',{p_item_id:itemId});
}

export async function browseMarket(
 search:string,sort:MarketSort='price_asc',offset=0,limit=25,
):Promise<MarketBrowsePage>{
 const term=search.trim();
 return rpc<MarketBrowsePage>('market_browse_v18',{
  p_search:term.length?term.slice(0,60):null,p_sort:sort,p_limit:limit,p_offset:offset});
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

/** The price and lot the buyer actually saw are sent back, so a listing that
 * changed under them is refused instead of silently costing more. */
export async function buyMarketOffer(offer:{offerId:string;unitGold:number;quantity:number},
 requestKey?:string):Promise<unknown>{
 return rpc('market_buy_v18',{p_offer_id:offer.offerId,p_unit_price:offer.unitGold,
  p_quantity:offer.quantity,p_request_key:requestKey??marketRequestKey('buy')});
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
};

export function marketErrorMessage(error:unknown):string{
 const key=marketErrorKey(error);
 return MARKET_ERROR_COPY[key]??MARKET_ERROR_COPY.market_unavailable;
}
