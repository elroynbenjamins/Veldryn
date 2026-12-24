import type {EquipmentV2BaseStats} from './equipment-crafting-v2-foundation';
import type {GameState} from './types';

/** No longer needed: all weapons use weapon-only budget and offhands are separate items.
 * Retained as no-op stubs so callers don't need to change.
 */
export function pairedSharedOffhandWeaponBase(_state:Pick<GameState,'character'>,_itemId:string):EquipmentV2BaseStats|undefined{
 return undefined;
}

export function transferSharedOffhandBudget(legacy:EquipmentV2BaseStats,_normalized:EquipmentV2BaseStats,_accessory:EquipmentV2BaseStats):EquipmentV2BaseStats{
 return legacy;
}
