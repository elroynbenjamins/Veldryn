import type {GameState,GearSlot} from '../../apps/mobile/src/core/types';
import {auditCraftedGearOwnership} from '../../apps/mobile/src/core/crafted-gear-ownership';
import {GameplayError} from './gameplay';

/** Original crafter is immutable provenance, not current custody.
 * Verify only server-owned state. An exact equipped marker may move through
 * shared Bank; it must not simultaneously occur in another physical location.
 * Unmarked legacy gear retains its existing treatment. */
export function assertEquippedCopyCustody(state:GameState):void{
 const character=state.character;
 if(!character)return;
 const markers=Object.entries(character.equipmentInstanceIds??{});
 if(markers.length===0)return;
 const audit=auditCraftedGearOwnership(state);
 // Reuse the same account-wide audit as canonical choice inventory; a
 // conflicting receipt cannot be silently assigned to either character.
 if(audit.problems.length)throw new GameplayError('equipped_copy_custody_conflict');
 for(const [slot,instanceId] of markers){
  const itemId=character.equipment[slot as GearSlot];
  const matches=audit.linked.filter(row=>row.instanceId===instanceId);
  if(matches.length!==1||matches[0].place!=='equipped'||matches[0].holderCharacterId!==character.id||matches[0].slot!==slot||matches[0].itemId!==itemId)
   throw new GameplayError('equipped_copy_custody_conflict');
 }
}
