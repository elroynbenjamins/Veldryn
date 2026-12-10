import {soloHuntEffectiveStats,previewActivityReward,settleOutOfCombatRecovery} from './game';
import {advanceAutoEatFoodSelection} from './food-queue';
import type {GameState,RewardBundle} from './types';

/** Read-only health/food view; commands still settle the authoritative state. */
export function liveHealthState(state:GameState,nowMs:number,reward?:RewardBundle):GameState{
 if(!state.character)return state;
 if(state.activity?.kind!=='combat')return settleOutOfCombatRecovery(state,nowMs);
 const preview=reward??previewActivityReward(state,nowMs),foodId=state.character.equippedFoodId;
 // Modern combat previews report each consumed food separately. Only legacy
 // aggregate-only rewards may attribute all consumption to the primary food.
 const spent=new Map<string,number>();
 const rows=preview.foodConsumedById??(foodId?[{itemId:foodId,quantity:preview.foodConsumed??0}]:[]);
 for(const row of rows)spent.set(row.itemId,(spent.get(row.itemId)??0)+row.quantity);
 const stacks=state.inventory.stacks.map(stack=>{
  const remaining=spent.get(stack.itemId)??0;
  if(remaining<=0)return stack;
  const quantity=Math.min(stack.quantity,remaining);
  spent.set(stack.itemId,remaining-quantity);
  return {...stack,quantity:stack.quantity-quantity};
 });
 const nextFood=advanceAutoEatFoodSelection(state.character,stacks);
 return {...state,character:{...state.character,...nextFood,currentHp:Math.max(1,Math.min(soloHuntEffectiveStats(state).hp,preview.endHp??state.character.currentHp))},inventory:{...state.inventory,stacks}};
}
