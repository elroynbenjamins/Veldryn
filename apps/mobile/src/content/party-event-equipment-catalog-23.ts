/** Party Events 2.3. Exact save-reader IDs for T1–T5 event equipment.
 * Kept out of the public ITEMS and Forge/loot lists until release.
 * This module identifies a definition, never proves ownership or grants it.
 * Canonical piece keys and profiles mirror V51/V66; parity checked by the
 * online delivery adapter against the server's frozen roll.
 */
import type {ItemDef} from './items';
import {EQUIPMENT_V2_PROFILES,EQUIPMENT_V2_T1_SLOT_BUDGET,EQUIPMENT_V2_TIER_BUDGET_FACTOR,
 EQUIPMENT_V2_HP_PER_BUDGET_POINT,type EquipmentV2Profile} from '../core/equipment-crafting-v2-foundation';
type Slot='boots'|'gloves'|'cape'|'ring'|'amulet';
const sets=[
 ['PE_WAYFARERS_PACT',"Wayfarer's Pact",[['boots','attack_health'],['gloves','attack'],['cape','defense_health']]],
 ['PE_SMUGGLERS_GUILE',"Smuggler's Guile",[['ring','attack'],['amulet','attack_health']]],
 ['PE_MOONFANG_PURSUIT','Moonfang Pursuit',[['boots','attack_health'],['gloves','attack'],['cape','attack_health']]],
 ['PE_PREDATORS_MARK',"Predator's Mark",[['ring','attack'],['amulet','attack_health']]],
 ['PE_RUNEBOUND_VIGIL','Runebound Vigil',[['boots','defense_health'],['gloves','attack_defense'],['cape','health']]],
 ['PE_WARDENS_SEAL',"Warden's Seal",[['ring','health'],['amulet','health']]],
 ['PE_ECHOHEART_VESTMENT','Echoheart Vestment',[['boots','attack_health'],['gloves','attack'],['cape','attack_health']]],
 ['PE_CURATORS_OATH',"Curator's Oath",[['ring','attack'],['amulet','attack_health']]],
] as const;
const slotName:Record<Slot,string>={boots:'Boots',gloves:'Gloves',cape:'Cape',ring:'Ring',amulet:'Amulet'};
type Tier=1|2|3|4|5;
export interface PartyEquipmentDefinition23{
 readonly itemId:string;readonly pieceId:string;readonly templateKey:string;
 readonly setId:string;readonly setName:string;readonly slot:Slot;
 readonly tier:Tier;readonly profile:EquipmentV2Profile;
 readonly item:ItemDef;
}
const byId=new Map<string,PartyEquipmentDefinition23>();
const byTemplate=new Map<string,PartyEquipmentDefinition23>();
for(const [setId,setName,pieces] of sets){
 for(const [slot,profile] of pieces){
  if(!EQUIPMENT_V2_PROFILES[slot].includes(profile))throw Error('party_event_catalog_invalid_profile');
  const pieceId=setId+'_'+slot.toUpperCase();
  for(const tier of [1,2,3,4,5] as const){
   const itemId='EQ2_PE_T'+tier+'_'+pieceId.slice(3);
   const templateKey=pieceId+':T'+tier;
   const budget=EQUIPMENT_V2_T1_SLOT_BUDGET[slot]*tier*EQUIPMENT_V2_TIER_BUDGET_FACTOR;
   const split=profile==='attack'?[1,0,0]:profile==='health'?[0,0,1]:
    profile==='attack_health'?[.6,0,.4]:profile==='attack_defense'?[.6,.4,0]:[0,2/3,1/3];
   // Keep exact neutral values. Existing quality and EQ2 rarity math
   // multiplies these once; do not round or apply the rolled stats twice.
   const item:ItemDef={id:itemId,name:setName+' '+slotName[slot],type:'gear',slot,
    attack:budget*split[0],defense:budget*split[1],hp:budget*split[2]*EQUIPMENT_V2_HP_PER_BUDGET_POINT,
    rarity:'common',equipmentTier:tier,equipmentSetId:'T'+tier+'_'+setId,
    // Provisional wear floors; earning is still gated by the frozen tier.
    requiredLevel:([1,10,25,35,45] as const)[tier-1],value:0,
    passive:'Party Event equipment · '+setName};
   const row={itemId,pieceId,templateKey,setId,setName,slot,tier,profile,item};
   if(byId.has(itemId)||byTemplate.has(templateKey))throw Error('party_event_catalog_duplicate');
   byId.set(itemId,row);byTemplate.set(templateKey,row);
  }
 }
}
if(byId.size!==100||byTemplate.size!==100)throw Error('party_event_catalog_incomplete');
export function partyEquipmentDefinition23(itemId:string):PartyEquipmentDefinition23|undefined{
 return byId.get(itemId);
}
export function partyEquipmentTemplate23(templateKey:string):PartyEquipmentDefinition23|undefined{
 return byTemplate.get(templateKey);
}
export function partyEquipmentItemDef23(itemId:string):ItemDef|undefined{
 return byId.get(itemId)?.item;
}
