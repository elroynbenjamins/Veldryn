/**
 * Hidden World Sigil shop V108 (design v2 section 9).
 *
 * One account-wide, untradeable World Sigil wallet shared by every boss. The
 * shop has a PERMANENT utility shelf with per-event purchase limits and a
 * FEATURED collection of four Epic collectibles themed on the current boss
 * (icon 120, border 180, background 240, pet 360 — identical prices for every
 * boss). Collectibles are bought once per account and are kept forever; a past
 * theme is preview-only until that boss returns.
 *
 * Pure rules: wallet debits, ownership, limits, the active window and
 * replay-safe receipts. No Node dependency, nothing live, no real grant.
 */
import {WORLD_BOSS_ROTATION_V108,type WorldBossIdV108} from './world-boss-season-v108';

export const WORLD_SIGIL_SHOP_V108_LIVE=false as const;
export const WORLD_SIGIL_SHOP_CATALOG_VERSION_V108='wb_shop_v108' as const;
export type WorldSigilCollectibleSlotV108='icon'|'border'|'background'|'pet';
export interface WorldSigilGrantV108{readonly kind:'item'|'companion_essence'|'bondstones'|'equipment_chest';readonly itemId?:string;readonly name:string;readonly quantity:number;}
export interface WorldSigilUtilityItemV108{
 readonly itemId:string;readonly shelf:'utility';readonly name:string;readonly description:string;
 readonly price:number;readonly perEventLimit:number;
 /** The buyer picks exactly one option. */
 readonly options:readonly (WorldSigilGrantV108&{readonly optionId:string})[];
}
export interface WorldSigilCollectibleItemV108{
 readonly itemId:string;readonly shelf:'featured';readonly bossId:WorldBossIdV108;readonly slot:WorldSigilCollectibleSlotV108;
 readonly name:string;readonly description:string;readonly rarity:'epic';readonly price:number;
 /** Ordinary Veldryn collectible formula; icons are cosmetic only. Display copy, not applied by this module. */
 readonly activeBonus:string|null;readonly ownedBonus:string|null;
}
export type WorldSigilShopItemV108=WorldSigilUtilityItemV108|WorldSigilCollectibleItemV108;

export const WORLD_SIGIL_COLLECTIBLE_PRICES_V108:Readonly<Record<WorldSigilCollectibleSlotV108,number>>={icon:120,border:180,background:240,pet:360};
const material=(optionId:string,itemId:string,name:string,quantity:number)=>({optionId,kind:'item' as const,itemId,name,quantity});
/** Candidate quantities: modest bundles of existing main crafting materials; no exclusive item and no Market bypass. */
export const WORLD_SIGIL_UTILITY_SHELF_V108:readonly WorldSigilUtilityItemV108[]=[
 {itemId:'WBS_BASIC_SUPPLY_CRATE',shelf:'utility',name:'Basic Supply Crate',
  description:'A crate of common crafting materials. Choose one bundle.',price:15,perEventLimit:2,
  options:[material('moss_fiber','MOSS_FIBER','Moss Fiber',40),material('greenwood_log','GREENWOOD_LOG','Greenwood Log',40),
   material('wolf_pelt','WOLF_PELT','Wolf Pelt',20),material('ironwood_log','IRONWOOD_LOG','Ironwood Log',20)]},
 {itemId:'WBS_ADVANCED_RESOURCE_CRATE',shelf:'utility',name:'Advanced Resource Crate',
  description:'A crate of higher-tier crafting materials. Choose one bundle.',price:35,perEventLimit:1,
  options:[material('wolf_pelt','WOLF_PELT','Wolf Pelt',50),material('ironwood_log','IRONWOOD_LOG','Ironwood Log',50),
   material('dunewood','DUNEWOOD','Dunewood',25),material('sunscale','SUNSCALE','Sunscale',25)]},
 {itemId:'WBS_COMPANION_ESSENCE_CACHE',shelf:'utility',name:'Companion Essence Cache',
  description:'A small cache of Companion Essence.',price:50,perEventLimit:1,
  options:[{optionId:'companion_essence',kind:'companion_essence',name:'Companion Essence',quantity:100}]},
 {itemId:'WBS_BONDSTONE',shelf:'utility',name:'Bondstone',
  description:'A single Bondstone for companion ascension.',price:60,perEventLimit:1,
  options:[{optionId:'bondstone',kind:'bondstones',name:'Bondstone',quantity:1}]},
];
/** V150 point-mode only: one guaranteed random piece of the featured set.
 * Separate from the normal earned chest's 10% roll and cosmetic currency. */
export const WORLD_SIGIL_EQUIPMENT_CHEST_V150:WorldSigilUtilityItemV108={
 itemId:'WBS_GATHERING_EQUIPMENT_CHEST',shelf:'utility',name:'Gathering Equipment Chest',
 description:'Guaranteed random gathering equipment from the current World Boss set. Missing slots first; normal rarity and quality rolls. Opens on purchase.',
 price:80,perEventLimit:1,options:[{optionId:'random_equipment',kind:'equipment_chest',name:'Random gathering equipment',quantity:1}]
};
export const WORLD_SIGIL_POINT_UTILITY_SHELF_V150:readonly WorldSigilUtilityItemV108[]=[WORLD_SIGIL_EQUIPMENT_CHEST_V150,...WORLD_SIGIL_UTILITY_SHELF_V108];
const THEMES:Readonly<Record<WorldBossIdV108,Readonly<Record<WorldSigilCollectibleSlotV108,{name:string;description:string;active:string|null}>>>>={
 hollowroot:{
  icon:{name:'Amber Heartwood Icon',description:'A glowing amber heartwood core.',active:null},
  border:{name:'Living Roots Border',description:'Living roots and drifting amber sparks.',active:'+2% Herbalism Speed'},
  background:{name:'Heartwood Sanctuary',description:'An ancient, overgrown grove lit in amber.',active:'+2% Gathering Yield'},
  pet:{name:'Heartwood Sprout',description:'A miniature forest guardian.',active:'+3% Healing Effectiveness'},
 },
 sunscar:{
  icon:{name:'Desert Wyrm Icon',description:'An ember-eyed desert wyrm sigil.',active:null},
  border:{name:'Bronze and Ember Border',description:'Bronze plates and sunfire embers.',active:'+2% Crafting Speed'},
  background:{name:'Scorched Dominion',description:'Sunscar dunes beneath a blazing sky.',active:'+2% combat Gold'},
  pet:{name:'Sunscale Hatchling',description:'A small armoured desert wyrmling.',active:'+3% Attack'},
 },
 frostmarch:{
  icon:{name:'Frost Rune Icon',description:'A frost-blue rune and sentinel eye.',active:null},
  border:{name:'Ice Rune Border',description:'Glacial runes and drifting frost.',active:'+2% Fishing Speed'},
  background:{name:'Frozen Citadel',description:'A silent, snow-covered glacial stronghold.',active:'+2% Action Speed'},
  pet:{name:'Rimebound Wisp',description:'A floating ice sentinel.',active:'+3% Defense'},
 },
};
const SLOTS:readonly WorldSigilCollectibleSlotV108[]=['icon','border','background','pet'];
export const WORLD_SIGIL_COLLECTIBLES_V108:readonly WorldSigilCollectibleItemV108[]=WORLD_BOSS_ROTATION_V108.flatMap(bossId=>SLOTS.map(slot=>{
 const t=THEMES[bossId][slot];
 return {itemId:'WBS_'+bossId.toUpperCase()+'_'+slot.toUpperCase(),shelf:'featured' as const,bossId,slot,name:t.name,description:t.description,
  rarity:'epic' as const,price:WORLD_SIGIL_COLLECTIBLE_PRICES_V108[slot],activeBonus:t.active,
  ownedBonus:t.active?'+0.50% of the same bonus while owned':null};
}));
const BY_ID=new Map<string,WorldSigilShopItemV108>([...WORLD_SIGIL_POINT_UTILITY_SHELF_V150,...WORLD_SIGIL_COLLECTIBLES_V108].map(i=>[i.itemId,i]));
export const worldSigilShopItemV108=(itemId:string):WorldSigilShopItemV108|null=>BY_ID.get(itemId)??null;

export interface WorldSigilReceiptV108{
 readonly requestId:string;readonly itemId:string;readonly optionId:string|null;readonly price:number;
 readonly catalogVersion:typeof WORLD_SIGIL_SHOP_CATALOG_VERSION_V108;
 readonly eventId:string;readonly atMs:number;readonly balanceAfter:number;
 readonly grant:WorldSigilGrantV108|{readonly kind:'collectible';readonly itemId:string;readonly name:string;readonly quantity:1};
}
/** Account-wide wallet. Persists across events; never traded, sold or converted. */
export interface WorldSigilWalletV108{
 readonly accountId:string;readonly balance:number;readonly lifetimeEarned:number;
 readonly creditedKeys:readonly string[];
 readonly ownedCollectibles:readonly string[];
 readonly receipts:readonly WorldSigilReceiptV108[];
}
/** What the shop needs to know about "now": the open (or most recent) event and its featured boss. */
export interface WorldSigilShopWindowV108{
 readonly eventId:string;readonly featuredBossId:WorldBossIdV108;
 /** Featured items can be bought from the event start until the next boss awakens. */
 readonly opensAtMs:number;readonly closesAtMs:number;
 /** Point-mode cosmetic collections move to the separate premium shop. */
 readonly premiumCosmetics?:boolean;
}
const ID=/^[A-Za-z0-9][A-Za-z0-9:._-]{0,159}$/;
const whole=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=1e15;
const fail=(code:string):never=>{throw Error('world_sigil_shop_v108_'+code);};
const checkWallet=(w:WorldSigilWalletV108)=>{
 if(!w||!ID.test(w.accountId)||!whole(w.balance)||!whole(w.lifetimeEarned)||!Array.isArray(w.creditedKeys)||
  !Array.isArray(w.ownedCollectibles)||!Array.isArray(w.receipts))fail('invalid_wallet');
};
export const newWorldSigilWalletV108=(accountId:string):WorldSigilWalletV108=>{
 if(!ID.test(accountId))fail('invalid_wallet');
 return {accountId,balance:0,lifetimeEarned:0,creditedKeys:[],ownedCollectibles:[],receipts:[]};
};
/**
 * Credit Sigils earned in an event. `key` identifies the ledger entry
 * (event + source), so crediting the same entry twice changes nothing.
 */
export function creditWorldSigilsV108(wallet:WorldSigilWalletV108,key:string,sigils:number):WorldSigilWalletV108{
 checkWallet(wallet);
 if(!ID.test(key)||!whole(sigils)||sigils<1||sigils>100)fail('invalid_credit');
 if(wallet.creditedKeys.includes(key))return wallet;
 return {...wallet,balance:wallet.balance+sigils,lifetimeEarned:wallet.lifetimeEarned+sigils,creditedKeys:[...wallet.creditedKeys,key]};
}
export const worldSigilUtilityBoughtV108=(wallet:WorldSigilWalletV108,eventId:string,itemId:string)=>
 wallet.receipts.filter(r=>r.eventId===eventId&&r.itemId===itemId).length;

export type WorldSigilOfferStateV108='available'|'owned'|'sold_out'|'insufficient_sigils'|'preview_only'|'closed';
export interface WorldSigilOfferV108{readonly item:WorldSigilShopItemV108;readonly state:WorldSigilOfferStateV108;
 readonly bought:number;readonly limit:number;readonly missingSigils:number;}
function offerState(wallet:WorldSigilWalletV108,window:WorldSigilShopWindowV108,item:WorldSigilShopItemV108,nowMs:number):WorldSigilOfferV108{
 const open=nowMs>=window.opensAtMs&&nowMs<window.closesAtMs;
 const missingSigils=Math.max(0,item.price-wallet.balance);
 if(item.shelf==='featured'){
  const owned=wallet.ownedCollectibles.includes(item.itemId);
  const state:WorldSigilOfferStateV108=owned?'owned':item.bossId!==window.featuredBossId?'preview_only':!open?'closed':missingSigils>0?'insufficient_sigils':'available';
  return {item,state,bought:owned?1:0,limit:1,missingSigils};
 }
 const bought=worldSigilUtilityBoughtV108(wallet,window.eventId,item.itemId);
 const state:WorldSigilOfferStateV108=!open?'closed':bought>=item.perEventLimit?'sold_out':missingSigils>0?'insufficient_sigils':'available';
 return {item,state,bought,limit:item.perEventLimit,missingSigils};
}
/** The whole shop for one account: featured collection, utility shelf and the archive of other themes. */
export function worldSigilShopViewV108(wallet:WorldSigilWalletV108,window:WorldSigilShopWindowV108,nowMs:number){
 checkWallet(wallet);
 if(!window||!ID.test(window.eventId)||!WORLD_BOSS_ROTATION_V108.includes(window.featuredBossId)||!whole(window.opensAtMs)||
  !whole(window.closesAtMs)||window.closesAtMs<=window.opensAtMs||!whole(nowMs))fail('invalid_window');
 const offer=(item:WorldSigilShopItemV108)=>offerState(wallet,window,item,nowMs);
 return {
  balance:wallet.balance,featuredBossId:window.featuredBossId,
  rotatesInMs:Math.max(0,window.closesAtMs-nowMs),
  featured:window.premiumCosmetics?[]:WORLD_SIGIL_COLLECTIBLES_V108.filter(i=>i.bossId===window.featuredBossId).map(offer),
  utility:(window.premiumCosmetics?WORLD_SIGIL_POINT_UTILITY_SHELF_V150:WORLD_SIGIL_UTILITY_SHELF_V108).map(offer),
  archive:window.premiumCosmetics?[]:WORLD_SIGIL_COLLECTIBLES_V108.filter(i=>i.bossId!==window.featuredBossId).map(offer),
 };
}
/**
 * Buy one item. Replaying a request ID returns the original receipt and
 * changes nothing; reusing it for a different purchase is rejected.
 */
export function purchaseWorldSigilItemV108(input:{wallet:WorldSigilWalletV108;window:WorldSigilShopWindowV108;nowMs:number;
 requestId:string;itemId:string;optionId?:string|null}):{wallet:WorldSigilWalletV108;receipt:WorldSigilReceiptV108;replayed:boolean}{
 const {wallet,window,nowMs,requestId,itemId}=input,optionId=input.optionId??null;
 const view=worldSigilShopViewV108(wallet,window,nowMs);
 if(!ID.test(requestId))fail('invalid_request');
 const previous=wallet.receipts.find(r=>r.requestId===requestId);
 if(previous){
  if(previous.eventId!==window.eventId||previous.itemId!==itemId||previous.optionId!==optionId)fail('request_reused');
  return {wallet,receipt:previous,replayed:true};
 }
 const item=worldSigilShopItemV108(itemId);
 if(!item)fail('unknown_item');
 if(itemId===WORLD_SIGIL_EQUIPMENT_CHEST_V150.itemId&&!window.premiumCosmetics)fail('unknown_item');
 if(window.premiumCosmetics&&item!.shelf==='featured')fail('use_premium_cosmetic_shop');
 const offer=[...view.featured,...view.utility,...view.archive].find(o=>o.item.itemId===itemId)!;
 if(offer.state!=='available')fail(offer.state);
 let grant:WorldSigilReceiptV108['grant'];
 if(item!.shelf==='utility'){
  // A single-option item needs no choice; otherwise the buyer must name one.
  const options=(item as WorldSigilUtilityItemV108).options;
  const wanted=optionId??(options.length===1?options[0].optionId:null);
  const option=options.find(o=>o.optionId===wanted);
  if(!option)fail('invalid_option');
  grant={kind:option!.kind,itemId:option!.itemId,name:option!.name,quantity:option!.quantity};
 }else{
  if(optionId!==null)fail('invalid_option');
  grant={kind:'collectible',itemId:item!.itemId,name:item!.name,quantity:1};
 }
 const balanceAfter=wallet.balance-item!.price;
 const receipt:WorldSigilReceiptV108={requestId,itemId,optionId,price:item!.price,catalogVersion:WORLD_SIGIL_SHOP_CATALOG_VERSION_V108,
  eventId:window.eventId,atMs:nowMs,balanceAfter,grant};
 return {replayed:false,receipt,wallet:{...wallet,balance:balanceAfter,
  ownedCollectibles:item!.shelf==='featured'?[...wallet.ownedCollectibles,item!.itemId]:wallet.ownedCollectibles,
  receipts:[...wallet.receipts,receipt]}};
}
