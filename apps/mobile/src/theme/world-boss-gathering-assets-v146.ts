/** Exact hidden World Boss gathering item -> existing accepted art identity.
 * No generated manifest edits, no combat item alias or equipment mint.
 * Missing art stays undefined; preview displays an honest placeholder.
 */
import {WORLD_BOSS_GATHERING_PIECES_V64} from '../content/world-boss-gathering-catalog-review';
import {equipmentV2RuntimeArtworkSource} from './equipment-v2-runtime-art.generated';
const ART_PREFIX={woodcutting:'EQ2_WORLDBOSS_WOODCUTTING_ROOTBOUND_HARVESTER',mining:'EQ2_WORLDBOSS_MINING_SUNFORGED_PROSPECTOR',fishing:'EQ2_WORLDBOSS_FISHING_RIMEBOUND_ANGLER'} as const;
const pieces=new Map(WORLD_BOSS_GATHERING_PIECES_V64.map(p=>[p.itemId,p]));
export function worldBossGatheringArtworkSourceV146(itemId:string){
 const p=pieces.get(itemId);
 if(!p)return undefined;
 return equipmentV2RuntimeArtworkSource(ART_PREFIX[p.skill]+'_'+p.slot.toUpperCase());
}
export function worldBossGatheringArtworkInventoryV146(){
 return WORLD_BOSS_GATHERING_PIECES_V64.map(p=>({itemId:p.itemId,skill:p.skill,slot:p.slot,artId:ART_PREFIX[p.skill]+'_'+p.slot.toUpperCase(),registered:worldBossGatheringArtworkSourceV146(p.itemId)!==undefined}));
}
