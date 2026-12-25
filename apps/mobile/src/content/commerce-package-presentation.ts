import {COMPARISON_PRODUCTS,commerceComparisonRows,commerceComparisonComplete} from './commerce-comparison';
import {COMMERCE_PRODUCT_BONUSES,type CommerceProductId} from './commerce-products';

// Derived only from the authored membership catalog, not save/player entitlements.
const labelOrder=['Active Forge slot','Waiting queue slot','Inventory slots','Bank slots','Gathering speed','Combat XP','Crafting speed','Drop chance','Offline reserve','Dungeon Combat Replay Speed'];
export function commercePackagePresentation(id:CommerceProductId){
 const authored=COMMERCE_PRODUCT_BONUSES[id].items,index=COMPARISON_PRODUCTS.indexOf(id);
 const galleryBenefit=id==='vip_plus'?'Custom solid RGB / HEX name colors':id==='supporter_monthly'?'Gradient and animated name styles':undefined;
 const gallery=galleryBenefit&&authored.includes(galleryBenefit)?galleryBenefit:undefined;
 const tiles=commerceComparisonComplete()?commerceComparisonRows().flatMap(row=>{
  const cell=row.cells[index];
  return cell&&cell[1]!=='✓'?[{label:row.label,benefit:cell[0],value:cell[1]}]:[];
 }).sort((a,b)=>labelOrder.indexOf(a.label)-labelOrder.indexOf(b.label)):[];
 const represented=new Set([...tiles.map(tile=>tile.benefit),...(gallery?[gallery]:[])]);
 const remaining=authored.filter(item=>!represented.has(item));
 return {gallery,tiles,remaining};
}
