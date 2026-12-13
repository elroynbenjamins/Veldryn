import type {ClassId} from '../core/types';
import {EQUIPMENT_V2_T1_SLOT_BUDGET,EQUIPMENT_V2_TIER_BUDGET_FACTOR,EQUIPMENT_V2_HP_PER_BUDGET_POINT,equipmentV2QualityMultiplier,type EquipmentV2BaseStats,type EquipmentV2Profile} from '../core/equipment-crafting-v2-foundation';

/** Shared-offhand cutover contract registered on the draft integration branch.
 * Production approval requires matching recipe, equip, saved-instance, combat and generated edge changes.
 * The preferred stat consumes an existing bonus-roll slot; it is not an extra free modifier.
 */
export const EQ2_SHARED_OFFHAND_TIERS=[1,2,3,4,5] as const;
export type SharedOffhandTier=typeof EQ2_SHARED_OFFHAND_TIERS[number];
const classes:readonly ClassId[]=['IRONWARDEN','BASTION','DREADGUARD','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER','DAWNKEEPER','STONECALLER'];
type Archetype={key:string;name:string;classes:readonly ClassId[];profile:EquipmentV2Profile;profession:'smithing'|'tailoring';preferredStat:'haste'|'ward'|'penetration'|'accuracy'|'critRate'|'abilityDamage'};
export const EQ2_SHARED_OFFHAND_ARCHETYPES=[
 {key:'WAR_CHARM',name:'War Charm',classes,profile:'attack_health',profession:'tailoring',preferredStat:'haste'},
 {key:'SMALL_SHIELD',name:'Small Shield',classes:['IRONWARDEN','BASTION'],profile:'defense_health',profession:'smithing',preferredStat:'ward'},
 {key:'SMALL_DAGGER',name:'Small Dagger',classes:['DREADGUARD','RAVAGER'],profile:'attack_defense',profession:'smithing',preferredStat:'penetration'},
 {key:'QUIVER',name:'Quiver',classes:['WAYFINDER'],profile:'attack',profession:'tailoring',preferredStat:'accuracy'},
 {key:'THROWING_KNIVES',name:'Throwing Knives',classes:['KNIFE_DANCER'],profile:'attack',profession:'smithing',preferredStat:'critRate'},
 {key:'ARCANE_FOCUS',name:'Arcane Focus',classes:['HEXWEAVER','STONECALLER'],profile:'attack',profession:'tailoring',preferredStat:'abilityDamage'},
 {key:'SACRED_RELIC',name:'Sacred Relic',classes:['DAWNKEEPER'],profile:'defense_health',profession:'tailoring',preferredStat:'abilityDamage'},
 // 2.0.2 defensive alternatives: separate IDs keep existing crafted copies
 // and preferred-roll receipts valid. Art is a release gate for the new items.
 {key:'BLOOD_TALISMAN',name:'Blood Talisman',classes:['DREADGUARD'],profile:'defense_health',profession:'tailoring',preferredStat:'ward'},
 {key:'REINFORCED_QUIVER',name:'Reinforced Quiver',classes:['WAYFINDER'],profile:'attack_defense',profession:'tailoring',preferredStat:'haste'},
 {key:'WARD_FOCUS',name:'Ward Focus',classes:['HEXWEAVER'],profile:'defense_health',profession:'tailoring',preferredStat:'ward'},
 {key:'SMOKE_BOMB',name:'Smoke Bomb',classes:['KNIFE_DANCER'],profile:'defense_health',profession:'tailoring',preferredStat:'haste'},
 {key:'EARTH_TOTEM',name:'Earth Totem',classes:['STONECALLER'],profile:'defense_health',profession:'tailoring',preferredStat:'abilityDamage'},
] as const satisfies readonly Archetype[];
const regions=['Fieldborn','Ironwood','Sunscar','Glassbound','Frostmarch'] as const;
export const EQ2_SHARED_OFFHAND_CANDIDATES=EQ2_SHARED_OFFHAND_TIERS.flatMap(tier=>EQ2_SHARED_OFFHAND_ARCHETYPES.map(a=>({
 ...a,tier,id:'EQ2_OFFHAND_T'+tier+'_'+a.key,name:regions[tier-1]+' '+a.name,slot:'offhand' as const,
 artwork:'EQ2_OFFHAND_T'+tier+'_'+a.key+'.webp',handsRequired:0 as const,setId:null,releaseApproved:false as const,
})));
export function sharedOffhandsForClass(tier:SharedOffhandTier,classId:ClassId){
 return EQ2_SHARED_OFFHAND_CANDIDATES.filter(p=>p.tier===tier&&(p.classes as readonly ClassId[]).includes(classId));
}
export function sharedOffhandBudget(tier:SharedOffhandTier){
 return EQUIPMENT_V2_T1_SLOT_BUDGET.offhand*tier*EQUIPMENT_V2_TIER_BUDGET_FACTOR;
}
export function sharedOffhandBaseStats(tier:SharedOffhandTier,profile:EquipmentV2Profile,quality=50,rarityMultiplier=1):EquipmentV2BaseStats{
 if(!EQ2_SHARED_OFFHAND_TIERS.includes(tier)||!Number.isFinite(rarityMultiplier)||rarityMultiplier<1||rarityMultiplier>3)throw new Error('invalid_offhand_stat_parameters');
 const budget=sharedOffhandBudget(tier)*equipmentV2QualityMultiplier(quality)*rarityMultiplier;
 const [attack,defense,health]=profile==='attack'?[1,0,0]:profile==='attack_defense'?[.6,.4,0]:profile==='attack_health'?[.6,0,.4]:profile==='defense_health'?[0,2/3,1/3]:profile==='health'?[0,0,1]:[0,1,0];
 return {attack:budget*attack,defense:budget*defense,hp:budget*health*EQUIPMENT_V2_HP_PER_BUDGET_POINT};
}
/** A pair (including a stowed accessory and a two/dual-handed weapon) must share the old combined base budget.
 * This is a cutover target, not a live multiplier. Existing owned item receipts must remain valid.
 */
export function sharedOffhandWeaponBudget(tier:SharedOffhandTier){
 return EQUIPMENT_V2_T1_SLOT_BUDGET.weapon*tier*EQUIPMENT_V2_TIER_BUDGET_FACTOR;
}

/** Explicit cutover projection, independent of handedness. Never apply this to
 * old saved combat snapshots. Round at the item-definition boundary, before
 * instance quality/rarity and upgrades, matching the existing Forge path.
 */
export function sharedOffhandCutoverWeaponStats(tier:SharedOffhandTier,profile:EquipmentV2Profile,sourcePremium=1):EquipmentV2BaseStats{
 if(!EQ2_SHARED_OFFHAND_TIERS.includes(tier)||!Number.isFinite(sourcePremium)||sourcePremium<1)throw new Error('invalid_weapon_cutover_parameters');
 const budget=sharedOffhandWeaponBudget(tier)*sourcePremium;
 const [attack,defense,health]=profile==='attack'?[1,0,0]:profile==='attack_defense'?[.6,.4,0]:profile==='attack_health'?[.6,0,.4]:profile==='defense_health'?[0,2/3,1/3]:profile==='health'?[0,0,1]:[0,1,0];
 return {attack:Math.round(budget*attack),defense:Math.round(budget*defense),hp:Math.round(budget*health*EQUIPMENT_V2_HP_PER_BUDGET_POINT)};
}

const sharedOffhandById=new Map(EQ2_SHARED_OFFHAND_CANDIDATES.map(p=>[p.id,p] as const));
export function sharedOffhandCandidateById(id:string|undefined){return id?sharedOffhandById.get(id):undefined;}
/** Former class-exclusive ordinary recipes: retained for ownership and reserved
 * Forge settlement; no new ordinary crafts. Future rare acquisition is separate.
 */
export function isRetiredStandardOffhandId(id:string){return /^EQ2_OFFHAND_T[1-5]_(IRONWARDEN|BASTION|HEXWEAVER|DAWNKEEPER)$/.test(id);}
