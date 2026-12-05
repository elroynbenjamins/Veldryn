/** Unified T1-T5 information-architecture review.
 * T1-T4 rows come from the hidden craft-preview catalogue. T5 rows come from
 * source-pinned review data and remain non-authorizing. No result from this
 * module may be used to mint, craft, drop, equip, trade or gate progression.
 */
import type {ClassId,GearSlot} from './types';
import {CLASSES} from '../content/classes';
import {EQUIPMENT_V2_SETS} from '../content/equipment-v2-catalog';
import {EQUIPMENT_V2_ALL_CRAFTABLE_PIECES} from '../content/equipment-v2-recipes';
import {EQUIPMENT_V2_T5_REVIEW_ITEMS,type EquipmentT5ReviewRole} from '../content/equipment-v2-t5-review';

export type EquipmentCatalogueRoleV2='tank'|'damage'|'support'|'all';
export type EquipmentCatalogueSourceV2='t1_t4_craft_preview'|'t5_craft_candidate'|'t5_rare_blueprint_candidate'|'t5_dungeon_drop_candidate';
export type EquipmentCatalogueRowV2={
 id:string;name:string;tier:number;slot:GearSlot;role:EquipmentCatalogueRoleV2;
 classRestriction:ClassId|null;setId:string|null;setName:string|null;
 source:EquipmentCatalogueSourceV2;sourceStatus:string;profession:'smithing'|'tailoring'|null;
 wearLevelCandidate:number|null;craftLevelCandidate:number|null;
 mayCraft:false;mayDrop:false;mayEquip:false;mayTrade:false;releaseApproved:false;
};
export type EquipmentCatalogueFiltersV2={
 tier:number|'all';classScope:ClassId|'all';slot:GearSlot|'all';role:EquipmentCatalogueRoleV2;
 membership:'all'|'set'|'standalone';source:'all'|'craft'|'drop';search:string;
};
export const defaultEquipmentCatalogueFiltersV2:EquipmentCatalogueFiltersV2={
 tier:'all',classScope:'all',slot:'all',role:'all',membership:'all',source:'all',search:'',
};
const classRole=new Map(CLASSES.map(c=>[c.id,c.role.toLowerCase() as Exclude<EquipmentCatalogueRoleV2,'all'>]));
const setName=new Map(EQUIPMENT_V2_SETS.map(set=>[set.id,set.name] as const));
const lowerRole=(v:unknown):EquipmentCatalogueRoleV2=>v==='tank'||v==='damage'||v==='support'?v:'all';
const t1t4:EquipmentCatalogueRowV2[]=EQUIPMENT_V2_ALL_CRAFTABLE_PIECES.map(piece=>({
 id:piece.id,name:piece.name,tier:Number(piece.tier),slot:piece.slot,role:lowerRole(piece.role),
 classRestriction:'classRestriction' in piece?piece.classRestriction:null,
 setId:piece.setId??null,setName:piece.setId?setName.get(piece.setId)??null:null,
 source:'t1_t4_craft_preview',sourceStatus:'HIDDEN_CRAFT_PREVIEW_ONLY',
 profession:null,wearLevelCandidate:null,craftLevelCandidate:null,
 mayCraft:false,mayDrop:false,mayEquip:false,mayTrade:false,releaseApproved:false,
}));
const t5:EquipmentCatalogueRowV2[]=EQUIPMENT_V2_T5_REVIEW_ITEMS.map(piece=>({
 id:piece.id,name:piece.name,tier:5,slot:piece.slot,role:piece.role as EquipmentT5ReviewRole,
 classRestriction:piece.classRestriction,setId:piece.setId,setName:piece.setName,
 source:piece.acquisition==='dungeon_drop_candidate'?'t5_dungeon_drop_candidate':piece.acquisition==='rare_blueprint_craft_candidate'?'t5_rare_blueprint_candidate':'t5_craft_candidate',
 sourceStatus:piece.sourceStatus,profession:piece.profession,wearLevelCandidate:piece.wearLevelCandidate,craftLevelCandidate:piece.craftLevelCandidate,
 mayCraft:false,mayDrop:false,mayEquip:false,mayTrade:false,releaseApproved:false,
}));
export const EQUIPMENT_V2_CATALOGUE_REVIEW_ROWS:readonly EquipmentCatalogueRowV2[]=[...t1t4,...t5];

function classCompatible(row:EquipmentCatalogueRowV2,classId:ClassId){
 if(row.classRestriction)return row.classRestriction===classId;
 const role=classRole.get(classId);
 return row.role==='all'||row.role===role;
}
export function equipmentCatalogueItemsV2(filters:EquipmentCatalogueFiltersV2){
 const q=filters.search.trim().toLocaleLowerCase();
 return EQUIPMENT_V2_CATALOGUE_REVIEW_ROWS.filter(row=>{
  if(filters.tier!=='all'&&row.tier!==filters.tier)return false;
  if(filters.classScope!=='all'&&!classCompatible(row,filters.classScope))return false;
  if(filters.slot!=='all'&&row.slot!==filters.slot)return false;
  if(filters.role!=='all'&&row.role!=='all'&&row.role!==filters.role)return false;
  if(filters.membership==='set'&&!row.setId||filters.membership==='standalone'&&row.setId)return false;
  if(filters.source==='craft'&&row.source==='t5_dungeon_drop_candidate')return false;
  if(filters.source==='drop'&&row.source!=='t5_dungeon_drop_candidate')return false;
  if(!q)return true;
  return [row.id,row.name,row.setName??'',row.slot,row.role,row.classRestriction??'',row.source].join(' ').toLocaleLowerCase().includes(q);
 }).sort((a,b)=>a.tier-b.tier||a.role.localeCompare(b.role)||a.slot.localeCompare(b.slot)||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}
export function equipmentCatalogueTiersV2(){return [...new Set(EQUIPMENT_V2_CATALOGUE_REVIEW_ROWS.map(row=>row.tier))].sort((a,b)=>a-b);}
export function equipmentCatalogueSummaryV2(rows:readonly EquipmentCatalogueRowV2[]=EQUIPMENT_V2_CATALOGUE_REVIEW_ROWS){
 return {
  total:rows.length,
  byTier:Object.fromEntries(equipmentCatalogueTiersV2().map(tier=>[tier,rows.filter(row=>row.tier===tier).length])),
  sets:new Set(rows.flatMap(row=>row.setId?[row.setId]:[])).size,
  classRestricted:rows.filter(row=>row.classRestriction).length,
  t5Review:rows.filter(row=>row.tier===5).length,
  releaseApproved:rows.some(row=>row.releaseApproved),
 };
}
