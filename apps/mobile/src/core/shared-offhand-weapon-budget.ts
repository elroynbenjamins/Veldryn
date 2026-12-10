import {equipmentV2StatBudget,type EquipmentV2BaseStats} from './equipment-crafting-v2-foundation';
import {EQUIPMENT_V2_CLASS_WEAPONS,EQUIPMENT_V2_CLASS_ALT_WEAPONS} from '../content/equipment-v2-catalog';
import {sharedOffhandCandidateById,sharedOffhandCutoverWeaponStats,type SharedOffhandTier} from '../content/equipment-v2-shared-offhand-contract';
import {equipmentClassCompatible} from './equipment-class-compatibility';
import type {GameState} from './types';

/** Transitional, non-destructive budget transfer: only the equipped primary/alternate
 * two/dual-handed weapon loses its bundled offhand budget when a compatible new
 * shared offhand is actually equipped. Empty-offhand and old saves keep their
 * previous output. Dungeon weapons already use the normal weapon-only budget.
 * No persisted item/receipt or upgrade is rewritten.
 */
const combinedWeapons=new Map([
 ...EQUIPMENT_V2_CLASS_WEAPONS.filter(w=>w.hands!=='one').flatMap(w=>([1,2,3,4,5] as const).map(t=>['EQ2_WEAPON_T'+t+'_'+w.classId,{tier:t,weapon:w}] as const)),
 ...EQUIPMENT_V2_CLASS_ALT_WEAPONS.filter(w=>w.hands!=='one').flatMap(w=>([1,2,3,4,5] as const).map(t=>['EQ2_ALT_WEAPON_T'+t+'_'+w.classId,{tier:t,weapon:w}] as const)),
]);
export function pairedSharedOffhandWeaponBase(state:Pick<GameState,'character'>,itemId:string){
 const character=state.character;if(!character||character.equipment.weapon!==itemId)return undefined;
 const row=combinedWeapons.get(itemId),offhand=sharedOffhandCandidateById(character.equipment.offhand);
 if(!row||!offhand||row.weapon.classId!==character.classId||!equipmentClassCompatible({classRestrictions:offhand.classes},character.classId))return undefined;
 return sharedOffhandCutoverWeaponStats(row.tier as SharedOffhandTier,row.weapon.profile);
}

/** Transfer only the budget actually supplied by the equipped accessory. For
 * mixed tier/rarity/quality/rank, preserve the unpaired weapon's combined
 * scalar budget until the accessory can replace the full bundled allocation.
 * Higher-investment accessories may exceed that floor normally. Stat mix can
 * still change; this is not a guarantee of equal damage or survivability.
 */
export function transferSharedOffhandBudget(legacy:EquipmentV2BaseStats,normalized:EquipmentV2BaseStats,accessory:EquipmentV2BaseStats):EquipmentV2BaseStats{
 const bundled=equipmentV2StatBudget(legacy)-equipmentV2StatBudget(normalized);
 if(bundled<=0)return legacy;
 const fraction=Math.max(0,Math.min(1,equipmentV2StatBudget(accessory)/bundled));
 return {attack:legacy.attack+(normalized.attack-legacy.attack)*fraction,defense:legacy.defense+(normalized.defense-legacy.defense)*fraction,hp:legacy.hp+(normalized.hp-legacy.hp)*fraction};
}
