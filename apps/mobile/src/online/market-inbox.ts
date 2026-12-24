import {supabase} from './supabase';
import type {ItemRarity} from '../core/item-rarity';

/** Market deliveries are completely separate from guild and event rewards. Claiming is claimMarketDelivery in ./market. */
export type MarketInboxKind='purchased'|'sold'|'returned';
export type MarketInboxStatus='ready'|'claimed'|'credited';
export type MarketInboxDestination='inventory'|'bank'|'equipment_pouch';
export interface MarketInboxEntry{
  id:string;
  kind:MarketInboxKind;
  deliveryId:string|null;
  itemId:string;
  assetKind:'resource'|'gem'|'equipment';
  /** Rolled rarity of a gear copy; it decides the level a buyer needs. */
  rarity?:ItemRarity|null;
  /** The character a returned copy goes back to. */
  characterId?:string|null;
  quantity:number;
  goldChange:number;
  status:MarketInboxStatus;
  createdAt:string;
  claimedAt:string|null;
}
export interface MarketInboxSnapshot{
  entries:MarketInboxEntry[];
  pendingCount:number;
  total:number;
}

/** Newest first, 40 at a time. Only reached from a screen the server opened for this account. */
export async function loadMarketInbox(history=false,offset=0):Promise<MarketInboxSnapshot>{
  if(!supabase)throw new Error('auth_required');
  const {data,error}=await supabase.rpc('market_inbox_state_v4',{p_history:history,p_offset:offset});
  if(error)throw new Error(error.message);
  return data as MarketInboxSnapshot;
}
