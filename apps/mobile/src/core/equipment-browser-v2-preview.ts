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
for(const recipe of EQUIPMENT_V2_RECIPES){
 const rows=recipesByOutput.get(recipe.outputId)??[];
 rows.push(recipe);recipesByOutput.set(recipe.outputId,rows);
}
export function equipmentBrowserRecipesV2(id:string,profession:EquipmentBrowserFiltersV2['profession']='all'){
 return (recipesByOutput.get(id)??[]).filter(r=>profession==='all'||r.profession===profession);
}
export function equipmentBrowserClassV2(piece:EquipmentV2CraftablePiece):ClassId|undefined{
 return 'classRestriction' in piece?piece.classRestriction:undefined;
}
export function equipmentBrowserTiersV2(){
 return [...new Set(EQUIPMENT_V2_ALL_CRAFTABLE_PIECES.filter(p=>p.tier<=5&&equipmentBrowserRecipesV2(p.id).length>0).map(p=>Number(p.tier)))].sort((a,b)=>a-b);
}
export function equipmentBrowserItemsV2(filters:EquipmentBrowserFiltersV2,activeClass:ClassId|undefined){
 const search=filters.search.trim().toLocaleLowerCase();
 const requested=filters.classScope==='compatible'?activeClass:filters.classScope;
 return EQUIPMENT_V2_ALL_CRAFTABLE_PIECES.filter(piece=>{
  if(piece.tier>5||!equipmentBrowserRecipesV2(piece.id,filters.profession).length)return false;
  const restriction=equipmentBrowserClassV2(piece);
  if(filters.classScope!=='all'&&restriction&&restriction!==requested)return false;
  if(filters.tier!=='all'&&piece.tier!==filters.tier)return false;
  if(filters.slot!=='all'&&piece.slot!==filters.slot)return false;
  if(filters.membership==='set'&&!piece.setId||filters.membership==='standalone'&&piece.setId)return false;
  const set=piece.setId?setsById.get(piece.setId):undefined;
  return !search||[piece.name,piece.id,piece.slot,piece.role,restriction??'',set?.name??''].join(' ').toLocaleLowerCase().includes(search);
 }).sort((a,b)=>a.tier-b.tier||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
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
