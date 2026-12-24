import type {ClassId,GearSlot} from '../core/types';
import type {EquipmentV2Profile} from '../core/equipment-crafting-v2-foundation';
import {EQUIPMENT_V2_CLASS_WEAPONS} from './equipment-v2-catalog';

/** Party Event gear: the authored source for its Equipment 2.0 catalogue rows.
 *
 * Earned only from Party Event tier chests, never crafted. Each tier holds
 * either weapons, armour or both, as listed below; a tier that is not listed
 * has no Party Event gear. Armour comes as four story families, each with a
 * three-piece set (boots, gloves, cape) and a two-piece set (ring, amulet)
 * that any class can wear, so a character can run both next to three pieces
 * of a class set. Weapons are one per class and belong to no set.
 *
 * Pure data. Imported by the base-stat projection, so it must not import
 * items, the Workshop or anything that reads the item registry.
 */
export type PartyEventFamilyId='broken_caravan'|'nightfall_hunt'|'broken_wards'|'lost_reliquary';
export type PartyEventGearTier=2|3|4|5;
/** Tier 6 weapons and armour join these lists when Tier 6 gear exists. */
export const PARTY_EVENT_WEAPON_TIERS:readonly PartyEventGearTier[]=[2,3,5];
export const PARTY_EVENT_ARMOUR_TIERS:readonly PartyEventGearTier[]=[3,4];
export const PARTY_EVENT_GEAR_TIERS:readonly PartyEventGearTier[]=[2,3,4,5];
/** Same wear levels as crafted gear of the tier. */
export const PARTY_EVENT_TIER_WEAR_LEVEL:Readonly<Record<PartyEventGearTier,number>>={2:12,3:26,4:40,5:56};

/** Base stats relative to an ordinary piece of the same tier and slot. Above
 * dungeon drops (1.22): the event runs one week in three and its chests are
 * bought with a currency that only the event pays. */
export const EQ2_PARTY_EVENT_STAT_MULTIPLIER=1.28;
/** Set-bonus magnitude relative to an ordinary set of the same tier. */
export const EQ2_PARTY_EVENT_SET_BONUS_MULTIPLIER=1.5;

export type PartyEventSetStat='Max HP'|'Armor'|'Ward'|'Speed'|'Ability Power'|'Accuracy'|'Penetration'|'Crit Rate'|'Crit Damage';
export interface PartyEventSetDef{
 /** Stable key; catalogue set ids are `eq2_party_t<tier>_<key>`. */
 key:string;name:string;family:PartyEventFamilyId;
 pieces:readonly {slot:GearSlot;profile:EquipmentV2Profile;name:string}[];
 /** One flat stat per threshold, in threshold order (2, then 3 for a three-piece set). */
 bonusStats:readonly PartyEventSetStat[];
}
const three=(prefix:string,profiles:readonly [EquipmentV2Profile,EquipmentV2Profile,EquipmentV2Profile],capeName='Cloak')=>[
 {slot:'boots' as const,profile:profiles[0],name:prefix+' Boots'},
 {slot:'gloves' as const,profile:profiles[1],name:prefix+' Gloves'},
 {slot:'cape' as const,profile:profiles[2],name:prefix+' '+capeName},
];
const two=(prefix:string,profiles:readonly [EquipmentV2Profile,EquipmentV2Profile])=>[
 {slot:'ring' as const,profile:profiles[0],name:prefix+' Ring'},
 {slot:'amulet' as const,profile:profiles[1],name:prefix+' Amulet'},
];
/** The proc effects in the original design are flat stats of the same theme here,
 * like every live 2.0 set: momentum -> Ability Power, execute -> Crit Rate,
 * low-health barrier -> Ward, cooldown refund -> Speed. */
export const PARTY_EVENT_SETS:readonly PartyEventSetDef[]=[
 {key:'wayfarers_pact',name:"Wayfarer's Pact",family:'broken_caravan',
  pieces:three("Wayfarer's Pact",['attack_health','attack','attack_health']),bonusStats:['Speed','Ability Power']},
 {key:'smugglers_guile',name:"Smuggler's Guile",family:'broken_caravan',
  pieces:two("Smuggler's Guile",['attack','attack_health']),bonusStats:['Penetration']},
 {key:'moonfang_pursuit',name:'Moonfang Pursuit',family:'nightfall_hunt',
  pieces:three('Moonfang Pursuit',['attack','attack','attack_health'],'Pelt'),bonusStats:['Crit Damage','Crit Rate']},
 {key:'predators_mark',name:"Predator's Mark",family:'nightfall_hunt',
  pieces:two("Predator's Mark",['attack','attack']),bonusStats:['Accuracy']},
 {key:'runebound_vigil',name:'Runebound Vigil',family:'broken_wards',
  pieces:three('Runebound Vigil',['defense_health','attack_defense','defense_health'],'Mantle'),bonusStats:['Max HP','Ward']},
 {key:'wardens_seal',name:"Warden's Seal",family:'broken_wards',
  pieces:two("Warden's Seal",['health','health']),bonusStats:['Armor']},
 {key:'echoheart_vestment',name:'Echoheart Vestment',family:'lost_reliquary',
  pieces:three('Echoheart Vestment',['attack_health','attack_defense','health'],'Shroud'),bonusStats:['Ability Power','Speed']},
 {key:'curators_oath',name:"Curator's Oath",family:'lost_reliquary',
  pieces:two("Curator's Oath",['attack_health','attack']),bonusStats:['Crit Rate']},
];

/** Each weapon tier is forged in one family's story, named for its finale boss. */
export const PARTY_EVENT_WEAPON_THEME:Readonly<Record<PartyEventGearTier,{family:PartyEventFamilyId;prefix:string}|undefined>>={
 2:{family:'broken_caravan',prefix:'Roadbreaker'},
 3:{family:'nightfall_hunt',prefix:'Nightfall'},
 4:undefined,
 5:{family:'broken_wards',prefix:'Unbound'},
};

export const isPartyEventGearId=(id:string)=>id.startsWith('EQ2_PARTY_');
export const partyEventSetCatalogueId=(tier:number,key:string)=>'eq2_party_t'+tier+'_'+key;
export const isPartyEventSet=(catalogueSetId:string|null|undefined)=>!!catalogueSetId&&catalogueSetId.startsWith('eq2_party_');
export const partyEventArmourId=(tier:number,key:string,slot:string)=>'EQ2_PARTY_T'+tier+'_'+key.toUpperCase()+'_'+slot.toUpperCase();
export const partyEventWeaponId=(tier:number,classId:ClassId)=>'EQ2_PARTY_WEAPON_T'+tier+'_'+classId;

export interface PartyEventPieceDef{
 id:string;name:string;tier:PartyEventGearTier;slot:GearSlot;profile:EquipmentV2Profile;family:PartyEventFamilyId;
 kind:'weapon'|'armour';classId?:ClassId;hands?:'one'|'two'|'dual';setKey?:string;setName?:string;
}
export const PARTY_EVENT_PIECES:readonly PartyEventPieceDef[]=[
 ...PARTY_EVENT_WEAPON_TIERS.flatMap(tier=>EQUIPMENT_V2_CLASS_WEAPONS.map(weapon=>{
  const theme=PARTY_EVENT_WEAPON_THEME[tier]!;
  return {id:partyEventWeaponId(tier,weapon.classId),name:theme.prefix+' '+weapon.name,tier,slot:'weapon' as const,
   profile:weapon.profile,family:theme.family,kind:'weapon' as const,classId:weapon.classId,hands:weapon.hands};
 })),
 ...PARTY_EVENT_ARMOUR_TIERS.flatMap(tier=>PARTY_EVENT_SETS.flatMap(set=>set.pieces.map(piece=>({
  id:partyEventArmourId(tier,set.key,piece.slot),name:piece.name,tier,slot:piece.slot,profile:piece.profile,
  family:set.family,kind:'armour' as const,setKey:set.key,setName:set.name,
 })))),
];
const byId=new Map(PARTY_EVENT_PIECES.map(piece=>[piece.id,piece] as const));
export const partyEventPieceById=(id:string)=>byId.get(id);
/** What one tier chest can hold; every entry is equally likely. */
export function partyEventPiecesOfTier(tier:number):readonly PartyEventPieceDef[]{
 return PARTY_EVENT_PIECES.filter(piece=>piece.tier===tier);
}
