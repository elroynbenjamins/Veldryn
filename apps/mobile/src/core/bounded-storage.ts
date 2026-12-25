import {itemDef} from '../content/items';
import type {ItemStack} from './types';

function itemStackCap(itemId:string){const d=itemDef(itemId);return d.type==='gear'||d.type==='tool'?1:d.type==='material'?99999:9999;}
/** Fill existing plain stacks in stable order before opening slots. Exact
 * copies never merge, and a failed placement remains in the returned overflow. */
export function addBounded(stacks:ItemStack[],capacity:number,incoming:ItemStack[]){
  const next=stacks.map(s=>({...s})),overflow:ItemStack[]=[];
  let used=next.filter(s=>s.quantity>0).length;
  const ids=new Set(next.filter(s=>s.instanceId!==undefined).map(s=>s.instanceId));
  const byItem=new Map<string,ItemStack[]>();
  for(const stack of next)if(stack.instanceId===undefined){const rows=byItem.get(stack.itemId);if(rows)rows.push(stack);else byItem.set(stack.itemId,[stack]);}
  for(const inc of incoming){
    if(inc.instanceId!==undefined){
      if(inc.quantity!==1||!inc.instanceId||ids.has(inc.instanceId))throw new Error('Duplicate or invalid unique equipment copy');
      if(used<capacity){next.push({...inc});ids.add(inc.instanceId);used++;}
      else overflow.push({...inc});
      continue;
    }
    let remaining=inc.quantity;
    const cap=itemStackCap(inc.itemId);
    const existing=byItem.get(inc.itemId)??[];
    for(const stack of existing){
      if(remaining<=0)break;
      if(stack.quantity<=0&&used>=capacity)continue;
      const add=Math.min(Math.max(0,cap-stack.quantity),remaining);
      if(add<=0)continue;
      if(stack.quantity<=0&&stack.quantity+add>0)used++;
      stack.quantity+=add;remaining-=add;
    }
    while(remaining>0&&used<capacity){
      const add=Math.min(cap,remaining),stack={itemId:inc.itemId,quantity:add};
      next.push(stack);existing.push(stack);used++;remaining-=add;
      // Preserve the single newly allocated slot for legacy untagged equipment.
      if(cap===1)break;
    }
    byItem.set(inc.itemId,existing);
    if(remaining>0)overflow.push({itemId:inc.itemId,quantity:remaining});
  }
  return {stacks:next,overflow};
}
