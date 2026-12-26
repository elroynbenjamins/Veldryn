import {partyEventPieceById} from './party-event-equipment';
import type {ClassId,GearSlot} from '../core/types';
import type {WeaponBonusStat} from '../core/weapon-bonus-rolls';

/** A guaranteed thematic first slot, using the existing v11 affix budget.
 * These are canonical persisted keys, not display aliases or additional procs. */
export const PARTY_EVENT_GEAR_MINT_VERSION='party-event-gear-v1' as const;
const weapons:Readonly<Record<ClassId,Readonly<Record<2|3|5,WeaponBonusStat>>>>={
 IRONWARDEN:{2:'ward',3:'haste',5:'armor'}, BASTION:{2:'armor',3:'maxHp',5:'ward'},
 DREADGUARD:{2:'maxHp',3:'critDamage',5:'penetration'}, WAYFINDER:{2:'accuracy',3:'critRate',5:'penetration'},
 RAVAGER:{2:'penetration',3:'critDamage',5:'maxHp'}, HEXWEAVER:{2:'abilityDamage',3:'critRate',5:'ward'},
 KNIFE_DANCER:{2:'haste',3:'critRate',5:'penetration'}, DAWNKEEPER:{2:'abilityDamage',3:'haste',5:'ward'},
 STONECALLER:{2:'maxHp',3:'haste',5:'abilityDamage'},
};
const sets:Readonly<Record<string,Partial<Record<GearSlot,WeaponBonusStat>>>>={
 wayfarers_pact:{boots:'haste',gloves:'abilityDamage',cape:'maxHp'}, smugglers_guile:{ring:'penetration',amulet:'accuracy'},
 moonfang_pursuit:{boots:'haste',gloves:'critDamage',cape:'critRate'}, predators_mark:{ring:'accuracy',amulet:'penetration'},
 runebound_vigil:{boots:'armor',gloves:'maxHp',cape:'ward'}, wardens_seal:{ring:'armor',amulet:'ward'},
 echoheart_vestment:{boots:'haste',gloves:'abilityDamage',cape:'maxHp'}, curators_oath:{ring:'critRate',amulet:'abilityDamage'},
};
export function partyEventPreferredAffixV1(itemId:string):WeaponBonusStat|undefined{
 const p=partyEventPieceById(itemId);if(!p)return undefined;
 return p.kind==='weapon'&&p.classId&&p.tier!==4?weapons[p.classId][p.tier]:p.setKey?sets[p.setKey]?.[p.slot]:undefined;
}
