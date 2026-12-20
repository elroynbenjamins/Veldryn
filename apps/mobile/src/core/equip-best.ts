import {combatPowerRating} from './combat-power';
import {equipmentPouch} from './equipment-pouch';
import {previewEquipment} from './equipment-preview';
import type {GameState} from './types';

export type EquipBestStep={itemId:string;instanceId?:string};

/** Plans "Equip best" for the Equipment Pouch: repeatedly take the single equip or swap with the largest
 * Combat Power gain until nothing in the pouch improves it. Every candidate is projected through the real
 * equip reducer, so class, level and storage rules, set bonuses and paired slots are all respected, and a
 * swap that the reducer would refuse is never planned. Nothing here is persisted. */
export function bestPouchEquipPlan(state:GameState):{steps:EquipBestStep[];gain:number}{
  if(!state.character)return {steps:[],gain:0};
  const before=combatPowerRating(state).total,steps:EquipBestStep[]=[];
  let current=state,currentPower=before;
  // One pass per equipment slot is enough; the guard only stops a pathological loop.
  for(let pass=0;pass<16;pass++){
    const stacks=equipmentPouch(current).stacks,seen=new Set<string>();
    let best:{state:GameState;power:number;step:EquipBestStep}|undefined;
    for(const stack of stacks){
      const key=stack.instanceId??stack.itemId;
      if(seen.has(key))continue;
      seen.add(key);
      try{
        const next=previewEquipment(current,stack.itemId,stack.instanceId,'equipment_pouch'),power=combatPowerRating(next).total;
        if(power>currentPower&&(!best||power>best.power))best={state:next,power,step:{itemId:stack.itemId,...(stack.instanceId?{instanceId:stack.instanceId}:{})}};
      }catch{/* Not equippable by this character right now. */}
    }
    if(!best)break;
    steps.push(best.step);current=best.state;currentPower=best.power;
  }
  return {steps,gain:currentPower-before};
}
