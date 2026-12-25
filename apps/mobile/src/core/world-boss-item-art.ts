/**
 * World Boss reward items reuse art that is registered under another id.
 *
 * Gathering equipment is authored as WB64_<SET>_<SLOT> but its 30 icons are
 * registered as EQ2_WORLDBOSS_<SKILL>_<SET>_<SLOT>; a boss's chest is
 * WB64_<PREFIX>_CACHE but its art is WORLD_BOSS_CACHE_<PREFIX>. This is the
 * one place that knows both spellings. Pure: no asset is loaded here.
 */
import {WORLD_BOSS_GATHERING_SETS_V64,gatheringEquipmentDefinitionReview} from '../content/world-boss-gathering-catalog-review';

const ITEM_PREFIX='WB64_';
/** The art registry id for a World Boss gathering piece or chest, or undefined for every other item. */
export function worldBossItemArtId(itemId:string):string|undefined{
 if(typeof itemId!=='string'||!itemId.startsWith(ITEM_PREFIX))return undefined;
 const piece=gatheringEquipmentDefinitionReview(itemId);
 if(piece)return `EQ2_WORLDBOSS_${piece.skill.toUpperCase()}_${piece.setId.slice(ITEM_PREFIX.length)}_${piece.slot.toUpperCase()}`;
 const chest=WORLD_BOSS_GATHERING_SETS_V64.find(set=>set.chestId===itemId);
 return chest?`WORLD_BOSS_CACHE_${chest.prefix.toUpperCase()}`:undefined;
}
