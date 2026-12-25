import {COMMERCE_PRODUCT_BONUSES,type CommerceProductId} from './commerce-products';

export const COMPARISON_PRODUCTS=['vip','vip_plus','supporter_monthly'] as const;
type Cell=readonly [benefit:string,value:string];
type Row={label:string;cells:readonly [Cell|null,Cell|null,Cell|null]};
// Presentation matches exact authored perk strings; there is no new entitlement or purchase calculation.
const rows:readonly Row[]=[
 {label:'Offline reserve',cells:[['+2 hours offline reserve','+2h'],['+2 hours offline reserve','+2h'],['+2 hours offline reserve','+2h']]},
 {label:'Inventory slots',cells:[['+10 inventory slots','+10'],['+10 inventory slots','+10'],null]},
 {label:'Bank slots',cells:[['+20 bank slots','+20'],['+30 bank slots','+30'],null]},
 {label:'Gathering speed',cells:[['+5% Gathering speed','+5%'],null,null]},
 {label:'Combat XP',cells:[['+5% Combat XP','+5%'],null,null]},
 {label:'Crafting speed',cells:[null,['+10% Crafting speed','+10%'],null]},
 {label:'Drop chance',cells:[null,['+5% drop chance','+5%'],null]},
 {label:'Waiting queue slot',cells:[null,['+1 waiting activity slot (3 total)','+1'],null]},
 {label:'Active Forge slot',cells:[null,['+1 active Forge slot','+1'],['+1 active Forge slot','+1']]},
 {label:'Solid name colors',cells:[null,['Custom solid RGB / HEX name colors','✓'],['Custom solid name colors','✓']]},
 {label:'Gradient and animated name styles',cells:[null,null,['Gradient and animated name styles','✓']]},
 {label:'Dungeon Combat Replay Speed',cells:[null,['2× Dungeon Combat Replay Speed','2×'],null]},
 {label:'Optional Supporter badge',cells:[null,null,['Optional Supporter badge','✓']]},
];
export function commerceComparisonRows(){
 return rows.map(row=>({...row,cells:row.cells.map((cell,index)=>cell&&COMMERCE_PRODUCT_BONUSES[COMPARISON_PRODUCTS[index]].items.includes(cell[0])?cell:null)}));
}
export function commerceComparisonComplete(){
 return COMPARISON_PRODUCTS.every((id:CommerceProductId,index)=>{
  const items=COMMERCE_PRODUCT_BONUSES[id].items,mapped=rows.flatMap(row=>row.cells[index]?[row.cells[index]![0]]:[]);
  return items.length===mapped.length&&new Set(mapped).size===mapped.length&&items.every(item=>mapped.includes(item));
 });
}
