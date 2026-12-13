import {sharedOffhandCandidateById,sharedOffhandBaseStats} from '../content/equipment-v2-shared-offhand-contract';
import {EQUIPMENT_V2_PIECES,EQUIPMENT_V2_CLASS_WEAPONS,EQUIPMENT_V2_CLASS_ALT_WEAPONS} from '../content/equipment-v2-catalog';
import {EQ2_RARE_SET_STAT_MULTIPLIER} from '../content/equipment-v2-ids';
import {EQUIPMENT_V2_HP_PER_BUDGET_POINT,EQUIPMENT_V2_PROFILES,EQUIPMENT_V2_T1_SLOT_BUDGET,EQUIPMENT_V2_TIER_BUDGET_FACTOR,equipmentV2QualityMultiplier,type EquipmentV2BaseStats,type EquipmentV2Profile} from './equipment-crafting-v2-foundation';
import type {GearSlot} from './types';
import type {LaunchPieceTupleV2} from '../content/equipment-v2-launch-preview-types';
/** Pure catalogue projection. Never import items, Workshop, or receipt roll modules here. */
type ProfilePiece={id:string;slot:GearSlot;role:LaunchPieceTupleV2[4]};
type StatPiece={id:string;tier:number;slot:GearSlot;profile:EquipmentV2Profile;rare?:boolean};
const ROLE_PROFILE_ORDER:Readonly<Record<ProfilePiece['role'],readonly EquipmentV2Profile[]>>={
 tank:['defense_health','defense','health','attack_defense'],
 damage:['attack','attack_health','attack_defense'],
 support:['health','attack_health','defense_health'],
 all:['attack_defense','defense_health','attack_health','attack','defense','health'],
};
// Class weapons are separate from the armour/set catalogue. Register both the primary
// and alternate archetypes explicitly so the Workshop never guesses their profile from role.
const catalogueProfiles=new Map([
 ...EQUIPMENT_V2_PIECES.map(p=>[p.id,p.profile] as const),
 ...EQUIPMENT_V2_CLASS_WEAPONS.flatMap(p=>([1,2,3,4,5] as const).map(tier=>[
  'EQ2_WEAPON_T'+tier+'_'+p.classId,p.profile,
 ] as const)),
 ...EQUIPMENT_V2_CLASS_ALT_WEAPONS.flatMap(p=>([1,2,3,4,5] as const).map(tier=>[
  'EQ2_ALT_WEAPON_T'+tier+'_'+p.classId,p.profile,
 ] as const)),
]);
const catalogueWeaponHands=new Map([
 ...EQUIPMENT_V2_CLASS_WEAPONS.flatMap(p=>([1,2,3,4,5] as const).map(tier=>[
  'EQ2_WEAPON_T'+tier+'_'+p.classId,p.hands,
 ] as const)),
 ...EQUIPMENT_V2_CLASS_ALT_WEAPONS.flatMap(p=>([1,2,3,4,5] as const).map(tier=>[
  'EQ2_ALT_WEAPON_T'+tier+'_'+p.classId,p.hands,
 ] as const)),
]);
/** 2.0.2: explicitly authored defensive paths for existing shared sets.
 * Keep the same slot/quality/rarity budget, IDs and recipe costs. Other sets
 * retain their existing profiles so offensive and HP-focused paths survive.
 */
function survivalSetProfile(piece:ProfilePiece):EquipmentV2Profile|undefined{
 const id=piece.id;
 const protectiveSupport=/^EQ2_LAUNCH_T[1-4]_ROOTSHIELD_/.test(id)||/^EQ2_LAUNCH_T5_WINTERROOT_/.test(id);
 if(piece.role==='support'&&protectiveSupport&&['helmet','chest','legs','boots','cape'].includes(piece.slot))return 'defense_health';
 const mobileDamage=/^EQ2_LAUNCH_T[1-4]_QUICKSTEP_/.test(id)||/^EQ2_LAUNCH_T5_WHITEFANG_/.test(id);
 if(piece.role==='damage'&&mobileDamage){
  if(piece.slot==='gloves')return 'attack_defense';
  if(piece.slot==='boots')return 'defense_health';
 }
 const casterDamage=/^EQ2_LAUNCH_T[1-4]_BLACKSCRIPT_/.test(id)||/^EQ2_LAUNCH_T5_NIGHTGLASS_/.test(id);
 if(piece.role==='damage'&&casterDamage&&piece.slot==='cape')return 'defense_health';
 return undefined;
}

export function workshopProfileV2(piece:ProfilePiece):EquipmentV2Profile{
 const shared=sharedOffhandCandidateById(piece.id);if(shared)return shared.profile;
 const allowed=EQUIPMENT_V2_PROFILES[piece.slot],known=survivalSetProfile(piece)??catalogueProfiles.get(piece.id);
 if(known&&allowed.includes(known))return known;
 return ROLE_PROFILE_ORDER[piece.role].find(p=>allowed.includes(p))??allowed[0];
}

/** Common base roll at the given quality. */
export function workshopStatsV2(piece:StatPiece,quality:number):EquipmentV2BaseStats{
 const shared=sharedOffhandCandidateById(piece.id);if(shared)return sharedOffhandBaseStats(shared.tier,shared.profile,quality);
 const hands=piece.slot==='weapon'?catalogueWeaponHands.get(piece.id):undefined;
 const handBudget=hands&&hands!=='one'
  ?(EQUIPMENT_V2_T1_SLOT_BUDGET.weapon+EQUIPMENT_V2_T1_SLOT_BUDGET.offhand)
   /EQUIPMENT_V2_T1_SLOT_BUDGET.weapon:1;
 const total=EQUIPMENT_V2_T1_SLOT_BUDGET[piece.slot]*piece.tier*EQUIPMENT_V2_TIER_BUDGET_FACTOR
  *equipmentV2QualityMultiplier(quality)*(piece.rare?EQ2_RARE_SET_STAT_MULTIPLIER:1)*handBudget;
 const p=piece.profile,split=p==='attack'?[1,0,0]:p==='defense'?[0,1,0]:p==='health'?[0,0,1]:p==='attack_defense'?[.6,.4,0]:p==='attack_health'?[.6,0,.4]:[0,2/3,1/3];
 return {attack:total*split[0],defense:total*split[1],hp:total*split[2]*EQUIPMENT_V2_HP_PER_BUDGET_POINT};
}
