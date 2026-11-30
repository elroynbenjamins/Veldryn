import type {GameState} from './types';
import {WINTER_HEARTH_CHRISTMAS_LIGHTS_ITEM_ID} from './winter-hearth-2026';

export const FROSTFALL_LIGHT_GOLD_START_MS=Date.parse('2026-12-29T00:00:00Z');
export function redeemFrostfallLightGold(state:GameState,characterId:string,quantity:number,nowMs:number):GameState{
 if(!Number.isSafeInteger(nowMs)||nowMs<FROSTFALL_LIGHT_GOLD_START_MS)throw Error('The gold exchange opens after Frostfall claims close.');
 const runtime=state.account.liveEvent;
 if(runtime?.eventId==='EVT_ANNUAL_012_2026'&&nowMs<(runtime.graceEndsAtMs??runtime.endsAtMs+2*86400000))throw Error('The gold exchange opens after Frostfall claims close.');
 if(!state.character||state.character.id!==characterId)throw Error('Your active character changed. Refresh the exchange.');
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>1000)throw Error('Invalid exchange amount.');
 const id=WINTER_HEARTH_CHRISTMAS_LIGHTS_ITEM_ID;
 if(state.settings.lockedItemIds?.includes(id)||state.settings.favoriteItemIds?.includes(id))throw Error('Unlock and unfavorite your lights first.');
 let left=quantity;
 const stacks=state.inventory.stacks.flatMap(row=>{
  if(row.itemId!==id||(row as {locked?:boolean}).locked||left===0)return [row];
  if(!Number.isSafeInteger(row.quantity)||row.quantity<0)throw Error('Invalid inventory quantity.');
  const debit=Math.min(left,row.quantity);left-=debit;
  return row.quantity>debit?[{...row,quantity:row.quantity-debit}]:[];
 });
 if(left!==0)throw Error('Not enough unlocked Christmas Lights.');
 const gold=state.character.gold+quantity;
 if(!Number.isSafeInteger(gold)||gold<0)throw Error('Gold amount exceeds supported limit.');
 return {...state,character:{...state.character,gold},inventory:{...state.inventory,stacks}};
}
