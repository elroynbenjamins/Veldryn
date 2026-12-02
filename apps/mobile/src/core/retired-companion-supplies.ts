import type {GameState} from './types';

/** Original purchase price was 250 Gold for five supplies. Account-wide
 * compensation goes to the shared bank, not the selected character.
 * Call only on a trusted save within an atomic gameplay commit. Removing
 * the source balance in that same commit makes a repeated migration a no-op.
 */
export const RETIRED_COMPANION_SUPPLY_GOLD=50;
export function migrateRetiredCompanionSupplies(state:GameState):GameState{
 const materials=state.account.companionMaterials;
 if(!materials||!Object.prototype.hasOwnProperty.call(materials,'SUPPLIES'))return state;
 const quantity=materials.SUPPLIES,bankGold=state.bank.gold??0;
 if(!Number.isSafeInteger(quantity)||quantity<0||!Number.isSafeInteger(bankGold)||bankGold<0)throw new Error('invalid_retired_companion_supply_balance');
 const gold=bankGold+quantity*RETIRED_COMPANION_SUPPLY_GOLD;
 if(!Number.isSafeInteger(gold))throw new Error('retired_companion_supply_gold_overflow');
 const remaining={...materials};delete remaining.SUPPLIES;
 return {...state,account:{...state.account,companionMaterials:remaining},bank:{...state.bank,gold}};
}
