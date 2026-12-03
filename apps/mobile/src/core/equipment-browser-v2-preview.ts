import type {ClassId,GearSlot} from './types';
import {EQUIPMENT_V2_SETS} from '../content/equipment-v2-catalog';
import {EQUIPMENT_V2_ALL_CRAFTABLE_PIECES,EQUIPMENT_V2_RECIPES,type EquipmentV2CraftablePiece,type EquipmentV2Profession} from '../content/equipment-v2-recipes';

/** Detached read-only QA model. Catalog presence is not release eligibility or crafting authority. */
export type EquipmentBrowserFiltersV2={
 tier:number|'all';classScope:ClassId|'compatible'|'all';slot:GearSlot|'all';
 membership:'all'|'set'|'standalone';search:string;
 profession:EquipmentV2Profession|'all';
};
export const defaultEquipmentBrowserFiltersV2:EquipmentBrowserFiltersV2={
 tier:'all',classScope:'compatible',slot:'all',membership:'all',search:'',profession:'all',
};
const piecesById=new Map(EQUIPMENT_V2_ALL_CRAFTABLE_PIECES.map(piece=>[piece.id,piece] as const));
const setsById=new Map(EQUIPMENT_V2_SETS.map(set=>[set.id,set] as const));
const recipesByOutput=new Map<string,(typeof EQUIPMENT_V2_RECIPES)[number][]>();
// Keep historical recipe definitions available for compatibility checks, but
// never expose alternate routes in the launch browser.
for(const recipe of EQUIPMENT_V2_RECIPES){
 if(recipe.route!=='foundation')continue;
 if(recipesByOutput.has(recipe.outputId))throw Error('duplicate_eq2_launch_recipe:'+recipe.outputId);
 const rows=recipesByOutput.get(recipe.outputId)??[];
 rows.push(recipe);recipesByOutput.set(recipe.outputId,rows);
}
export function equipmentBrowserRecipesV2(id:string,profession:EquipmentBrowserFiltersV2['profession']='all'){
 return (recipesByOutput.get(id)??[]).filter(r=>profession==='all'||r.profession===profession);
}
export function equipmentBrowserClassV2(piece:EquipmentV2CraftablePiece):ClassId|undefined{
 return 'classRestriction' in piece?piece.classRestriction:undefined;
}
// Build the search index only when the detached browser is first used.
type BrowserRow={piece:EquipmentV2CraftablePiece;restriction:ClassId|undefined;search:string;professions:ReadonlySet<EquipmentV2Profession>};
let browserRows:readonly BrowserRow[]|undefined;
function indexedRows():readonly BrowserRow[]{
 if(browserRows)return browserRows;
 browserRows=EQUIPMENT_V2_ALL_CRAFTABLE_PIECES.filter(piece=>piece.tier<=5&&(recipesByOutput.get(piece.id)?.length??0)>0)
  .sort((a,b)=>a.tier-b.tier||a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
  .map(piece=>{
   const restriction=equipmentBrowserClassV2(piece),set=piece.setId?setsById.get(piece.setId):undefined;
   return {piece,restriction,search:[piece.name,piece.id,piece.slot,piece.role,restriction??'',set?.name??''].join(' ').toLocaleLowerCase(),
    professions:new Set((recipesByOutput.get(piece.id)??[]).map(r=>r.profession))};
  });
 return browserRows;
}
export function equipmentBrowserTiersV2(){
 return [...new Set(indexedRows().map(r=>Number(r.piece.tier)))].sort((a,b)=>a-b);
}
export function equipmentBrowserItemsV2(filters:EquipmentBrowserFiltersV2,activeClass:ClassId|undefined){
 const search=filters.search.trim().toLocaleLowerCase();
 const requested=filters.classScope==='compatible'?activeClass:filters.classScope;
 return indexedRows().filter(({piece,restriction,search:searchText,professions})=>{
  if(filters.profession!=='all'&&!professions.has(filters.profession))return false;
  if(filters.classScope!=='all'&&restriction&&restriction!==requested)return false;
  if(filters.tier!=='all'&&piece.tier!==filters.tier)return false;
  if(filters.slot!=='all'&&piece.slot!==filters.slot)return false;
  if(filters.membership==='set'&&!piece.setId||filters.membership==='standalone'&&piece.setId)return false;
  return !search||searchText.includes(search);
 }).map(r=>r.piece);
}
export function equipmentBrowserSetsV2(matches:readonly EquipmentV2CraftablePiece[]){
 const matched=new Set(matches.map(p=>p.id));
 return EQUIPMENT_V2_SETS.filter(set=>set.tier<=5&&set.pieces.some(p=>matched.has(p.id))).map(set=>({
  set,matchingIds:set.pieces.filter(p=>matched.has(p.id)).map(p=>p.id),
  members:set.pieces.map(p=>({piece:p,entry:piecesById.get(p.id)})),
 }));
}
export function equipmentBrowserSelectedV2(matches:readonly EquipmentV2CraftablePiece[],selectedId:string|undefined){
 return matches.find(p=>p.id===selectedId)??matches[0];
}
