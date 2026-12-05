import type {ClassId, GearSlot} from '../core/types';
import catalog from './equipment_catalog_t1_t9_v33.json';
import {CLASS_ICON_ACCENT} from './class-icon-colors';
import {EQ2_SETS} from './equipment-v2-sets';

export interface EquipmentSetDef {
  id:string;
  name:string;
  classId:ClassId;
  itemIds:string[];
  twoPiece:string;
  fourPiece:string;
  sixPiece:string;
  eightPiece:string;
  tenPiece:string;
  source:string;
  accent:string;
  surface:string;
  tier:string;
  region:string;
  path:string;
  buildFocus:string;
  requiredLevel:number;
  /** Equipment 2.0: explicit static bonus steps (any piece counts). When present, the runtime uses these
   * instead of the fixed 2/4/6/8/10 text fields. */
  bonusTiers?:readonly {pieces:number;text:string}[];
}

const classIdByCatalogName:Record<string,ClassId>={
  Ironwarden:'IRONWARDEN',
  Bastion:'BASTION',
  Dreadguard:'DREADGUARD',
  Dawnkeeper:'DAWNKEEPER',
  Wayfinder:'WAYFINDER',
  Ravager:'RAVAGER',
  Hexweaver:'HEXWEAVER',
  'Knife Dancer':'KNIFE_DANCER',
  Stonecaller:'STONECALLER',
};

const slotByCatalogName:Record<string,GearSlot>={
  Helmet:'helmet',Chest:'chest',Gloves:'gloves',Legs:'legs',Boots:'boots',Weapon:'weapon',
  'Off-hand':'offhand',Cape:'cape',Amulet:'amulet',Ring:'ring',
};

const paletteByTier:Record<string,{accent:string;surface:string}>={
  T1:{accent:'#8fb7d9',surface:'#172331'},T2:{accent:'#9fbd82',surface:'#1b281d'},T3:{accent:'#d1a66b',surface:'#2b2118'},
  T4:{accent:'#d77d62',surface:'#2a1918'},T5:{accent:'#b58be0',surface:'#21182d'},T6:{accent:'#6fd5c5',surface:'#142b2b'},
  T7:{accent:'#7bb8e8',surface:'#17273a'},T8:{accent:'#d9b75f',surface:'#2b2414'},T9:{accent:'#e18b59',surface:'#2c1b16'},
};


const piecesBySet=new Map<string,string[]>();
for(const piece of catalog.pieces as Array<Record<string,string|number>>){
  const setId=String(piece['Set ID']);
  const list=piecesBySet.get(setId)??[];
  list.push(String(piece['Piece ID']));
  piecesBySet.set(setId,list);
}

export const EQUIPMENT_SETS:EquipmentSetDef[]=(catalog.sets as Array<Record<string,string|number>>).map(set=>{
  const palette=paletteByTier[String(set.Tier)]??paletteByTier.T1;
  const classId=classIdByCatalogName[String(set.Class)];
  return {
    id:String(set['Set ID']),name:String(set['Set Name']),classId,
    itemIds:piecesBySet.get(String(set['Set ID']))??[],twoPiece:String(set['2pc Bonus v33']),fourPiece:String(set['4pc Bonus v33']),
    sixPiece:String(set['6pc Bonus v33']),eightPiece:String(set['8pc Bonus v33']),tenPiece:String(set['10pc Bonus v33']),
    source:`${String(set.Region)} · ${String(set['Build Focus'])}`,accent:CLASS_ICON_ACCENT[classId],surface:palette.surface,
    tier:String(set.Tier),region:String(set.Region),path:String(set.Path),requiredLevel:Number(set['Set Unlock Level']),
    buildFocus:String(set['Build Focus']),
  };
});

/** Equipment 2.0 sets: resolved by id for the live set runtime, but kept out of EQUIPMENT_SETS so v33
 * collection, region-completion and Smithing views keep their historical scope. */
export const EQ2_EQUIPMENT_SETS:EquipmentSetDef[]=EQ2_SETS.map(set=>{
  const palette=paletteByTier['T'+set.tier]??paletteByTier.T1,text=(n:number)=>set.bonusTiers.find(b=>b.pieces===n)?.text??'';
  return {
    id:set.id,name:set.name,classId:set.classId as ClassId,itemIds:set.itemIds,
    twoPiece:text(2),fourPiece:text(4),sixPiece:text(6),eightPiece:'',tenPiece:'',
    source:`${set.region} · Equipment 2.0`,accent:set.classId?CLASS_ICON_ACCENT[set.classId]:palette.accent,surface:palette.surface,
    tier:'T'+set.tier,region:set.region,path:set.role,buildFocus:set.role,requiredLevel:1,bonusTiers:set.bonusTiers,
  };
});
const setsById=new Map([...EQUIPMENT_SETS,...EQ2_EQUIPMENT_SETS].map(set=>[set.id,set] as const));
export function equipmentSetDef(id?:string){return id?setsById.get(id):undefined;}

export function equippedSetPieceCount(equipment:Partial<Record<GearSlot,string>>,set:EquipmentSetDef){
  return Object.values(equipment).filter(itemId=>itemId&&set.itemIds.includes(itemId)).length;
}

export function equipmentSetSlotOrder(setId:string):GearSlot[]{
  return (catalog.pieces as Array<Record<string,string|number>>).filter(piece=>piece['Set ID']===setId).map(piece=>slotByCatalogName[String(piece.Slot)]);
}

export function equipmentSetProgressV33(setId:string,craftedPieceIds:readonly string[]){
  const set=equipmentSetDef(setId);if(!set)throw new Error(`Unknown v33 equipment set: ${setId}`);
  const crafted=new Set(craftedPieceIds),pieces=set.itemIds.filter(id=>crafted.has(id));
  const count=pieces.length;
  return {setId,crafted:count,required:10,complete:count===10,thresholds:[2,4,6,8,10].map(piecesRequired=>({pieces:piecesRequired,active:count>=piecesRequired})) as Array<{pieces:number;active:boolean}>};
}
