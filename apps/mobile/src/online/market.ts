import {supabase} from './supabase';
import type {ItemRarity} from '../core/item-rarity';
import type {WeaponBonusStat} from '../core/weapon-bonus-rolls';
import type {MarketBookOffer,MarketBookOrder} from '../core/market-book';

/**
 * Player Market transport.
 *
 * Every call goes to a V18 `public.market_*` wrapper, which binds the acting
 * account from auth.uid(), resolves snapshot revisions itself and calls the
 * private routines the client has no grant for. The client therefore never
 * sends an account id, a state revision or a request hash, and cannot reach a
 * private routine even if this module is tampered with.
 *
 * The server owns whether the Market is open, and for whom. Nothing here runs
 * before the game load has shown this account the Market entry (core/live-modes).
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
 /** What this account still has inside: it can cancel and claim it even after the Market closed for it. */
 openListings?:number;
 pendingDeliveries?:number;
 openOrders?:number;
 /** Buy orders can be placed. Absent on a server older than V26. */
 ordersEnabled?:boolean;
 tradeTaxVersion?:number;buyerFeeBasisPoints?:number;sellerFeeBasisPoints?:number;
 maxOpenOrders?:number;
 /** The emergency stop is on: nothing moves and nothing is lost. */
 paused?:boolean;
 /** A test with refunds: everything traded now is undone afterwards. */
 test?:boolean;
 /** Set by the client when the server did not answer. */
 unreachable?:boolean;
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
 taxVersion?:number;buyerFeeBasisPoints?:number;sellerFeeBasisPoints?:number;
}
export interface MarketDepthRow{
 itemId:string;
 /** Every eligible unit of this material on sale, across all listings. */
 units:number;
 listings:number;
 /** The lowest and the highest price somebody asks for it now. */
 bestUnitGold:number|null;
 highUnitGold:number|null;
 mineUnits:number;
 mineListings:number;
 /** What buy orders ask for, and the best price among them. */
 wantedUnits?:number;
 wantedUnitGold?:number|null;
}
export interface MarketDepthPage{
 entries:MarketDepthRow[];
 total:number;
 offset:number;
 limit:number;
 hasMore:boolean;
}
export interface MarketMaterial extends MarketPriceGuide{
 units?:number;
 listings?:number;
 bestUnitGold?:number|null;
 highUnitGold?:number|null;
 /** What one unit cost on average in the last 30 days; null when none was sold. */
 averageUnitGold?:number|null;
 mineUnits?:number;
 mineListings?:number;
 /** The 30 cheapest listings of others and all of one's own, cheapest first. */
 offers?:MarketBookOffer[];
 /** The 30 best buy orders this player can sell to, and all of their own, best price first. */
 orders?:MarketBookOrder[];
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
export interface MarketBuyOrder{
 id:string;itemId:string;unitGold:number;quantity:number;remaining:number;
 status:'open'|'filled'|'expired';createdAt:string;expiresAt:string;
}
export interface MarketSellerOffers{
 /** Own buy orders: the open ones, and what was filled or ran out in the last three days. */
 orders?:MarketBuyOrder[];
 entries:MarketSellerOffer[];
 activeCount:number;
 total:number;
}

export const MARKET_CLOSED_STATUS:MarketStatus={enabled:false,scope:'resources_only',
 equipmentEnabled:false,tradableEquipmentIds:[],
 feeBasisPoints:800,maxActiveOffers:20,listingDays:7,activeOffers:0,tradableItemIds:[]};

function client(){
 if(!supabase)throw new Error('auth_required');
 return supabase;
}

async function rpc<T>(name:string,args:Record<string,unknown>):Promise<T>{
 const {data,error}=await client().rpc(name,args);
 if(error)throw Object.assign(new Error(error.message),{code:error.code});
 return data as T;
}

/** The server answered: a refusal, or its own error. Anything else is a lost answer, and the action may have happened. */
const REFUSED=/^(market_(?!fill_in_progress)|invalid_market|auth_required|LIVE_MODE_TEST_|permission denied|use_authoritative)/;
/** False when the answer was lost. The same action must then be sent again unchanged, not with new amounts or prices. */
export const marketRefused=(error:unknown)=>error instanceof Error&&REFUSED.test(error.message);
const unanswered=new Map<string,{key:string;args:Record<string,unknown>;at:number}>();
const REMEMBER_MS=10*60_000;
/** Sends an action with one key for as long as its answer is unknown. The server keeps one receipt per key, so tapping
 * Buy again after a lost connection brings the first answer instead of buying twice. `shown` holds the Gold the player
 * was shown: it can differ after the first try already went through, so it does not make the action another one, and the
 * first try is repeated exactly as it was. */
async function act<T>(prefix:string,name:string,args:Record<string,unknown>,requestKey?:string,shown:Record<string,unknown>={}):Promise<T>{
 const ask=name+JSON.stringify(args),known=unanswered.get(ask);
 const first=known&&!requestKey&&Date.now()-known.at<REMEMBER_MS?known:{key:requestKey??marketRequestKey(prefix),args:{...args,...shown},at:Date.now()};
 unanswered.set(ask,first);
 try{const result=await rpc<T>(name,{...first.args,p_request_key:first.key});unanswered.delete(ask);return result;}
 catch(error){if(marketRefused(error))unanswered.delete(ask);throw error;}
}
export function marketRequestKey(prefix:string):string{
 const random=Math.random().toString(36).slice(2,10)+Math.random().toString(36).slice(2,10);
 return (prefix+'-'+Date.now().toString(36)+'-'+random).replace(/[^A-Za-z0-9_-]/g,'').slice(0,110);
}

/** Never throws: a closed or unreachable Market is ordinary state, and the
 * screen should say so rather than show an error to every player. */
export async function loadMarketStatus():Promise<MarketStatus>{
 if(!supabase)return MARKET_CLOSED_STATUS;
 try{
  const status=await rpc<MarketStatus>('market_status_v18',{});
  return status&&typeof status.enabled==='boolean'?status:MARKET_CLOSED_STATUS;
 }catch{return {...MARKET_CLOSED_STATUS,unreachable:true};}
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
 return act('list','market_list_resource_v18',{
  p_location:input.location,
  p_holder:input.location==='bank'?null:input.characterId,
  p_index:input.stackIndex,
  p_item_id:input.itemId,
  p_quantity:input.quantity,
  p_unit_price:input.unitGold,
 },input.requestKey);
}

/** Sell to waiting buy orders at unitGold or more, best first, and list the rest at unitGold. nowGold is what the orders pay
 * together as the player was shown; when they pay less by now, the server does nothing. */
export async function sellMarketResource(input:{location:'inventory'|'bank';characterId:string|null;stackIndex:number;itemId:string;
 quantity:number;unitGold:number;nowGold:number}):Promise<{sold:number;goldReceived:number;listed:number;/** Neither sold nor listed: more than ten orders were waiting. */kept?:number}>{
 return act('sell','market_sell_v26',{p_location:input.location,p_holder:input.location==='bank'?null:input.characterId,p_index:input.stackIndex,
  p_item_id:input.itemId,p_quantity:input.quantity,p_unit_price:input.unitGold},undefined,{p_now_gold:input.nowGold});
}
/** Buy what is on sale at unitGold or less, and order the rest: that Gold is set aside until somebody sells. totalGold is what
 * the player was shown for both together; when it would be more by now, the server does nothing. */
export async function placeMarketOrder(input:{itemId:string;units:number;unitGold:number;totalGold:number}):Promise<{bought:number;goldSpent:number;ordered:number;goldReserved:number}>{
 return act('order','market_order_v26',{p_item_id:input.itemId,p_quantity:input.units,p_unit_price:input.unitGold},undefined,{p_total_gold:input.totalGold});
}
export async function cancelMarketOrder(orderId:string):Promise<{goldReturned:number}>{
 // The list with the order was on screen: whatever got no answer before is known by now.
 for(const ask of unanswered.keys())if(ask.startsWith('market_order_v26'))unanswered.delete(ask);
 return act('cancel','market_cancel_order_v26',{p_order_id:orderId});
}

/** One cancel for materials and gear: the server knows what the listing holds. */
export async function cancelMarketOffer(offerId:string,requestKey?:string):Promise<unknown>{
 return act('cancel','market_cancel_offer_v18',{p_offer_id:offerId},requestKey);
}

/** The Buy list: one row per material rather than one per listing. */
/** The whole board in one request (60 materials a page; more pages only once there are more materials). The server only
 * knows item ids, so the screen searches in it by the name the player reads. */
export async function loadMarketDepth():Promise<MarketDepthPage>{
 let page=await rpc<MarketDepthPage>('market_depth_v19',{p_search:null,p_limit:60,p_offset:0});
 const entries=[...page.entries];
 while(page.hasMore&&page.entries.length&&entries.length<1000){
  page=await rpc<MarketDepthPage>('market_depth_v19',{p_search:null,p_limit:60,p_offset:entries.length});
  entries.push(...page.entries);
 }
 return {...page,entries,offset:0,hasMore:false};
}

/** Everything about one material in one request: allowed prices, lot, average and listings. The popup asks nothing more
 * until the player buys. */
export async function loadMarketMaterial(itemId:string):Promise<MarketMaterial>{
 return rpc<MarketMaterial>('market_material_v19',{p_item_id:itemId});
}

/** Buy an amount, cheapest listings first and none above maxUnitGold. The total the player was shown is sent back:
 * a plan that now costs more is refused rather than charged. */
export async function buyMarketUnits(input:{itemId:string;units:number;totalGold:number;maxUnitGold?:number;
 requestKey?:string}):Promise<MarketFillResult>{
 return act<MarketFillResult>('fill','market_buy_units_v21',{
  p_item_id:input.itemId,p_quantity:input.units,p_total_gold:input.totalGold,p_max_unit_price:input.maxUnitGold||null},input.requestKey);
}


/** One gear listing, told as a COPY.
 *
 * The corridor behind it bounds the price by item, rarity, Forge quality and
 * enhancement rank. It does not price the stat roll, the weapon bonus rolls
 * or the socketed gems -- nothing does. Those three are carried here because
 * the buyer is what judges them, so the screen must show them. */
export interface MarketTradeQuote{
 taxVersion:27;quoteHash:string;grossGold:number;buyerFeeGold:number;sellerFeeGold:number;buyerTotalGold:number;sellerNetGold:number;
 units?:number;requested?:number;short?:boolean;capped?:boolean;quantity?:number;unitGold?:number;offerId?:string;itemId?:string;
}
function validMarketTradeQuote(value:unknown):value is MarketTradeQuote{
 if(!value||typeof value!=='object')return false;
 const q=value as MarketTradeQuote;
 return q.taxVersion===27&&typeof q.quoteHash==='string'&&/^[a-f0-9]{64}$/.test(q.quoteHash)&&[q.grossGold,q.buyerFeeGold,q.sellerFeeGold,q.buyerTotalGold,q.sellerNetGold].every(x=>Number.isSafeInteger(x)&&x>=0)&&q.grossGold>0&&q.buyerTotalGold===q.grossGold+q.buyerFeeGold&&q.sellerNetGold===q.grossGold-q.sellerFeeGold;
}
export async function quoteMarketUnitsV27(input:{itemId:string;units:number;maxUnitGold?:number}):Promise<MarketTradeQuote>{
 const q=await rpc<unknown>('market_quote_units_v27',{p_item_id:input.itemId,p_quantity:input.units,p_max_unit_price:input.maxUnitGold||null});
 if(!validMarketTradeQuote(q)||q.units!==input.units||q.requested!==input.units||q.short!==false)throw new Error('market_fill_price_changed');
 return q;
}
export async function buyMarketUnitsV27(input:{itemId:string;units:number;maxUnitGold?:number;quote:MarketTradeQuote}):Promise<MarketFillResult>{
 if(!validMarketTradeQuote(input.quote)||input.quote.units!==input.units||input.quote.requested!==input.units||input.quote.short!==false)throw new Error('market_fill_price_changed');
 return act<MarketFillResult>('taxfill','market_buy_units_v27',{p_item_id:input.itemId,p_quantity:input.units,p_max_unit_price:input.maxUnitGold||null,p_quote_hash:input.quote.quoteHash});
}
export async function quoteMarketGearV27(offerId:string):Promise<MarketTradeQuote>{
 const q=await rpc<unknown>('market_quote_equipment_v27',{p_offer_id:offerId});
 if(!validMarketTradeQuote(q)||q.offerId!==offerId||q.quantity!==1)throw new Error('market_fill_price_changed');return q;
}
export async function buyMarketGearV27(offerId:string,quote:MarketTradeQuote):Promise<{deliveryId?:string;goldSpent:number}>{
 if(!validMarketTradeQuote(quote)||quote.offerId!==offerId||quote.quantity!==1)throw new Error('market_fill_price_changed');
 return act('taxgearbuy','market_buy_equipment_v27',{p_offer_id:offerId,p_quote_hash:quote.quoteHash});
}

export interface MarketGearListing{
 offerId:string;
 unitGold:number;
 listedAt:string;
 expiresAt:string;
 itemId:string;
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
export type MarketGearSort='price_asc'|'price_desc'|'rarity_desc'|'newest'|'oldest';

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
 if(input.itemIds!==undefined&&input.itemIds!==null&&!input.itemIds.length)return {entries:[],total:0,limit:input.limit??30,offset:input.offset??0};
 if(input.itemIds&&input.itemIds.length>800)throw new Error('invalid_market_request');
 const args={p_item_ids:input.itemIds?[...input.itemIds]:null,
  p_sort:input.sort??'price_asc',p_limit:input.limit??30,p_offset:input.offset??0};
 try{return await rpc<MarketGearPage>('market_equipment_browse_v28',args);}
 catch(error){
  // A pre-V28 backend can serve only its original three sorts. Never
  // substitute another sort or broaden an item restriction, and never retry
  // a gate/access refusal through a different RPC.
  if((error as {code?:string})?.code==='PGRST202'&&['price_asc','price_desc','newest'].includes(args.p_sort))
   return rpc<MarketGearPage>('market_equipment_browse_v23',args);
  throw error;
 }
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
 return act('gearlist','market_list_equipment_v23',{
  p_location:input.location,
  p_holder:input.location==='bank'?null:input.characterId,
  p_index:input.stackIndex,
  p_item_id:input.itemId,
  p_instance_id:input.instanceId,
  p_unit_price:input.unitGold},input.requestKey);
}

/** Buy one copy. The price the player was shown goes back with the request,
 * so a listing that changed underneath them is refused, not charged. */
export async function buyMarketGear(input:{offerId:string;unitGold:number;
 requestKey?:string}):Promise<{deliveryId?:string;goldSpent:number}>{
 return act('gearbuy','market_buy_equipment_v23',{
  p_offer_id:input.offerId,
  p_expected_unit_gold:input.unitGold},input.requestKey);
}

/** Take one delivery out of the Market. The server knows what it is and picks the character for a returned copy; a claim
 * is safe to repeat. characterId only matters for a bought copy. */
export async function claimMarketDelivery(deliveryId:string,destination:'inventory'|'bank'|'equipment_pouch',characterId:string|null=null):Promise<{claimed:boolean;replayed?:boolean}>{
 return rpc('market_claim_v24',{p_delivery_id:deliveryId,p_destination:destination,p_character_id:characterId});
}

/** Server error codes are stable identifiers, not copy. Anything unmapped
 * becomes one honest sentence rather than a raw SQL string on screen. */
export function marketErrorKey(error:unknown):string{
 const raw=error instanceof Error?error.message:String(error??'');
 const match=raw.match(/\b(auth_required|market_[a-z_]+|invalid_market_[a-z_]+)\b/);
 return match?match[1]:raw.startsWith('LIVE_MODE_TEST_')?'market_test_ended':'market_unavailable';
}

export const MARKET_ERROR_COPY:Readonly<Record<string,string>>={
 market_tax_upgrade_required:'Update the app to trade with the current Market fees.',
 auth_required:'Sign in to use the Market.',
 market_disabled:'The Market is closed right now. Your items and Gold are safe.',
 market_unavailable:'The Market did not answer. Check your connection and try again.',
 market_refused:'The Market could not do that. Nothing was changed. Reopen it and try again.',
 market_test_ended:'This test has ended or was reset. What you had in the Market comes back with the refund.',
 market_busy:'Someone else is trading this right now. Try again.',
 market_fill_in_progress:'Someone else is trading this right now. Try again.',
 market_hold_not_available:'That listing is gone.',
 market_hold_expired:'That listing is gone.',
 market_delivery_not_owned:'That delivery is no longer here.',
 market_purchase_delivery_not_owned:'That delivery is no longer here.',
 market_equipment_destination_full:'Make room in that storage first.',
 market_equipment_receipt_unverified:'This copy could not be verified. It cannot be listed.',
 market_equipment_source_unverified:'This copy moved or is in use. Reopen the Market and try again.',
 market_equipment_offer_unavailable:'That listing is gone.',
 market_item_not_verified:'This item cannot be traded.',
 market_item_not_tradable:'This item cannot be traded.',
 market_item_protected:'Unlock this item, or remove it from Favourites, before listing it.',
 market_material_reserved_for_progression:'Your goals reserve this material. Clear the goal first.',
 market_price_out_of_range:'That price is outside the allowed range for this item.',
 market_listing_quantity_not_approved:'That is less than the smallest amount allowed.',
 market_seller_listing_cap:'You already have 20 listings. Cancel one first.',
 market_orders_disabled:'Buy orders are not open right now.',
 market_order_cap:'You already have 20 buy orders. Cancel one first.',
 market_order_filled:'Someone already sold to this order. Look in Deliveries.',
 market_order_not_found:'That order is gone.',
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
 market_equipment_original_owner_missing:'This copy could not be verified. It cannot be listed.',
 market_equipment_identity_ambiguous:'Unequip this copy before listing it.',
 market_equipment_protected:'Unlock this copy before listing it.',
 market_equipment_reserved:'This copy is already reserved.',
};

export function marketErrorMessage(error:unknown):string{
 const key=marketErrorKey(error);
 // The server answered, with a reason that means nothing to a player: not a connection problem.
 return MARKET_ERROR_COPY[key]??MARKET_ERROR_COPY.market_refused;
}
