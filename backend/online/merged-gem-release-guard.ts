import type {GameState} from '../../apps/mobile/src/core/types';
import {equippedGemSocketsForCutoverV2} from '../../apps/mobile/src/core/gem-progression-v1';
import {isMergedGemItemId} from '../../apps/mobile/src/content/items';

/** A mixed save must not silently publish an incomplete combat snapshot.
 * Legacy-only publication remains byte-for-byte unchanged. */
export function assertNoUnreleasedEquippedGems(state:GameState){
 if(equippedGemSocketsForCutoverV2(state).some(row=>[row.statGemId,row.effectGemId].some(id=>id!==undefined&&isMergedGemItemId(id))))
  throw Error('merged_gem_combat_not_released');
}
