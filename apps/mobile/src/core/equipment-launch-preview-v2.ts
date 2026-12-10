import {isRetiredStandardOffhandId} from '../content/equipment-v2-shared-offhand-contract';
import {equipmentClassCompatible} from './equipment-class-compatibility';
import type {ClassId,GearSlot} from './types';
import {LAUNCH_MATERIALS_V2} from '../content/equipment-v2-launch-preview.generated';
import {LAUNCH_CATALOGUE_PIECES_V2} from '../content/equipment-v2-launch-catalogue';
import type {LaunchPieceTupleV2,LaunchProfessionV2,LaunchRecipeTupleV2,LaunchMaterialTupleV2} from '../content/equipment-v2-launch-preview-types';
/** Private static design reference; no balances, entitlements, commands, network or live registry. */
export type LaunchPreviewRecipeV2={id:string;profession:LaunchProfessionV2;professionLevel:number;gold:number;xp:number;seconds:number;blueprintId:string|null;inputs:readonly {itemId:string;quantity:number}[]};
export type LaunchPreviewPieceV2={id:string;name:string;tier:LaunchPieceTupleV2[2];slot:GearSlot;role:LaunchPieceTupleV2[4];classRestriction:ClassId|null;classRestrictions?:readonly ClassId[];setId:string|null;setName:string|null;acquisition:LaunchPieceTupleV2[8];wearLevel:number|null;recipe:LaunchPreviewRecipeV2|null};
export type LaunchPreviewFiltersV2={tier:number|'all';classScope:ClassId|'compatible'|'all';slot:GearSlot|'all';membership:'all'|'set'|'standalone';search:string;profession:LaunchProfessionV2|'all';acquisition:'craft'|'dungeon'};
export const defaultLaunchPreviewFiltersV2:LaunchPreviewFiltersV2={tier:'all',classScope:'compatible',slot:'all',membership:'all',search:'',profession:'all',acquisition:'craft'};
type SetGroup={id:string;name:string;tier:number;pieces:readonly LaunchPreviewPieceV2[]};
type Index={rows:readonly {piece:LaunchPreviewPieceV2;search:string}[];byId:ReadonlyMap<string,LaunchPreviewPieceV2>;sets:ReadonlyMap<string,SetGroup>;materials:ReadonlyMap<string,LaunchMaterialTupleV2>};
let index:Index|undefined;
const recipeOf=(r:LaunchRecipeTupleV2|null):LaunchPreviewRecipeV2|null=>r?{id:r[0],profession:r[1],professionLevel:r[2],gold:r[3],xp:r[4],seconds:r[5],blueprintId:r[6],inputs:r[7].map(([itemId,quantity])=>({itemId,quantity}))}:null;
function indexed():Index{
 if(index)return index;
 const rows=LAUNCH_CATALOGUE_PIECES_V2.map(([id,name,tier,slot,role,classRestriction,setId,setName,acquisition,wearLevel,r,classRestrictions])=>{
  const piece:LaunchPreviewPieceV2={id,name,tier,slot,role,classRestriction,classRestrictions,setId,setName,acquisition,wearLevel,recipe:recipeOf(r)};
  return {piece,search:[id,name,slot,role,classRestriction??'',setName??'',setId??''].join(' ').toLocaleLowerCase()};
 }).sort((a,b)=>a.piece.tier-b.piece.tier||a.piece.name.localeCompare(b.piece.name)||a.piece.id.localeCompare(b.piece.id));
 const byId=new Map(rows.map(r=>[r.piece.id,r.piece] as const)),sets=new Map<string,SetGroup>();
 for(const {piece:p} of rows){
  if(!p.setId)continue;
  const old=sets.get(p.setId);
  if(old){if(old.tier!==p.tier||old.name!==p.setName)throw Error('launch_set_metadata_mismatch');sets.set(p.setId,{...old,pieces:[...old.pieces,p]});}
  else sets.set(p.setId,{id:p.setId,name:p.setName??p.setId,tier:p.tier,pieces:[p]});
 }
 index={rows,byId,sets,materials:new Map(LAUNCH_MATERIALS_V2.map(m=>[m[0],m] as const))};
 return index;
}
export function launchPreviewItemsV2(f:LaunchPreviewFiltersV2,activeClass:ClassId|undefined){
 const search=f.search.trim().toLocaleLowerCase(),cls=f.classScope==='compatible'?activeClass:f.classScope;
 return indexed().rows.filter(({piece:p,search:s})=>{
  if(f.acquisition==='dungeon'){if(p.recipe||p.acquisition!=='dungeon_drop_candidate'||f.profession!=='all')return false;}
  else if(!p.recipe||isRetiredStandardOffhandId(p.id)||f.profession!=='all'&&p.recipe.profession!==f.profession)return false;
  return (f.classScope==='all'||equipmentClassCompatible(p,cls))&&(f.tier==='all'||p.tier===f.tier)&&(f.slot==='all'||p.slot===f.slot)&&(f.membership==='all'||(f.membership==='set'?!!p.setId:!p.setId))&&(!search||s.includes(search));
 }).map(x=>x.piece);
}
export function launchPreviewRecipesV2(id:string,profession:LaunchPreviewFiltersV2['profession']='all'){
 const p=indexed().byId.get(id),r=p?.recipe;
 return r&&(profession==='all'||r.profession===profession)?[r]:[];
}
export function launchPreviewSetsV2(matches:readonly LaunchPreviewPieceV2[]){
 const ids=new Set(matches.map(p=>p.id));
 return [...indexed().sets.values()].filter(s=>s.pieces.some(p=>ids.has(p.id))).map(set=>({set,matchingIds:set.pieces.filter(p=>ids.has(p.id)).map(p=>p.id),members:set.pieces.map(piece=>({piece,entry:piece}))}));
}
export const launchPreviewTiersV2=()=>[1,2,3,4,5];
export const launchPreviewClassV2=(p:LaunchPreviewPieceV2)=>p.classRestriction??undefined;
export const launchPreviewSelectedV2=(matches:readonly LaunchPreviewPieceV2[],id:string|undefined)=>matches.find(p=>p.id===id)??matches[0];
export const launchMaterialV2=(id:string)=>indexed().materials.get(id);
