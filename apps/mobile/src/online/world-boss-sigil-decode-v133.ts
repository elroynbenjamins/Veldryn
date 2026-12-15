/** Utility offers are decoded against the exact shared catalogue. */
import {WORLD_SIGIL_POINT_UTILITY_SHELF_V150,type WorldSigilUtilityItemV108,type WorldSigilGrantV108} from '../../../../backend/src/server/combat/v2/world-boss-sigil-shop-v108';
import {chest132,obj132,int132,invalid132} from './world-boss-review-decode-v132';
export interface SigilShopV133{eventId:string;balance:number;rotatesInMs:number;utility:readonly {item:WorldSigilUtilityItemV108;state:'available'|'sold_out'|'insufficient_sigils'|'closed';bought:number;limit:number;missingSigils:number}[];}
export interface SigilBuyV133{eventId:string;requestId:string;itemId:string;optionId:string;}
export interface SigilReceiptV133{requestId:string;price:number;balance:number;grant:WorldSigilGrantV108;grantKey:string;equipmentName?:string;equipmentItemId?:string;equipmentRarity?:string;equipmentQuality?:number;}
export interface DeliveryViewV133{eventId:string;grants:readonly {key:string;kind:'shop'|'chest';status:'pending'|'retrying'|'delivered';reason:string|null;retryAtMs:number|null}[];}
export function decodeSigilShopV133(raw:unknown,eventId:string):SigilShopV133{
 if(!obj132(raw)||raw.eventId!==eventId||!int132(raw.balance)||!int132(raw.rotatesInMs)||!Array.isArray(raw.utility)||raw.utility.length!==WORLD_SIGIL_POINT_UTILITY_SHELF_V150.length)return invalid132();
 const balance=raw.balance,utility=raw.utility;
 const offers=WORLD_SIGIL_POINT_UTILITY_SHELF_V150.map(item=>{
  const r=utility.find(x=>obj132(x)&&obj132(x.item)&&x.item.itemId===item.itemId);
  if(!obj132(r)||!obj132(r.item)||r.item.price!==item.price||r.limit!==item.perEventLimit||!int132(r.bought,0,item.perEventLimit)||r.missingSigils!==Math.max(0,item.price-balance)||!['available','sold_out','insufficient_sigils','closed'].includes(String(r.state)))return invalid132();
  const expected=r.bought>=item.perEventLimit?'sold_out':balance<item.price?'insufficient_sigils':'available';
  if(r.state!=='closed'&&r.state!==expected)return invalid132();
  return {item,state:r.state as SigilShopV133['utility'][number]['state'],bought:r.bought,limit:item.perEventLimit,missingSigils:r.missingSigils as number};
 });
 return {eventId,balance,rotatesInMs:raw.rotatesInMs,utility:offers};
}
export function decodeSigilReceiptV133(raw:unknown,cmd:SigilBuyV133,accountId:string):SigilReceiptV133{
 const item=WORLD_SIGIL_POINT_UTILITY_SHELF_V150.find(x=>x.itemId===cmd.itemId),option=item?.options.find(x=>x.optionId===cmd.optionId);
 if(!item||!option||!obj132(raw)||!int132(raw.balance)||!obj132(raw.receipt))return invalid132();
 const r=raw.receipt,g=r.grant;
 if(r.eventId!==cmd.eventId||r.requestId!==cmd.requestId||r.itemId!==cmd.itemId||r.optionId!==cmd.optionId||r.price!==item.price||!obj132(g)||g.kind!==option.kind||g.itemId!==option.itemId||g.quantity!==option.quantity||g.name!==option.name)return invalid132();
 const base={requestId:cmd.requestId,price:item.price,balance:raw.balance,grant:{kind:option.kind,itemId:option.itemId,name:option.name,quantity:option.quantity},grantKey:'shop:'+accountId+':'+cmd.requestId};
 if(option.kind==='equipment_chest'){
  if(!obj132(raw.equipmentChest)||raw.equipmentChest.kind!=='shop_equipment')return invalid132();
  const opened=chest132({receipt:raw.equipmentChest},'wb108:'+cmd.eventId+':'+accountId+':shop_equipment');
  if(!opened.gearName||opened.resources.length!==0)return invalid132();
  const purchase=raw.equipmentChest.purchase;
  if(!obj132(purchase)||purchase.requestId!==r.requestId||purchase.eventId!==r.eventId||purchase.itemId!==r.itemId||purchase.price!==r.price||purchase.atMs!==r.atMs||purchase.balanceAfter!==r.balanceAfter||purchase.optionId!==r.optionId||purchase.catalogVersion!==r.catalogVersion)return invalid132();
  return {...base,equipmentName:opened.gearName,equipmentItemId:opened.gearItemId,equipmentRarity:opened.gearRarity,equipmentQuality:opened.gearQuality};
 }
 if(raw.equipmentChest!==undefined)return invalid132();
 return base;
}
export function decodeDeliveryV133(raw:unknown,eventId:string):DeliveryViewV133{
 if(!obj132(raw)||raw.eventId!==eventId||!Array.isArray(raw.grants)||raw.grants.length>100||raw.grants.some(g=>!obj132(g)||typeof g.key!=='string'||g.key.length>400||!['shop','chest'].includes(String(g.kind))||!['pending','retrying','delivered'].includes(String(g.status))||g.reason!==null&&!['storage_full','account_unavailable','integration_pending','retry_required'].includes(String(g.reason))||g.retryAtMs!==null&&!int132(g.retryAtMs)))return invalid132();
 return raw as unknown as DeliveryViewV133;
}
