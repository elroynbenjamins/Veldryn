import type {ImageSourcePropType} from 'react-native';
import {worldBossItemArtId} from '../core/world-boss-item-art';
import {equipmentV2RuntimeArtworkSource} from './equipment-v2-runtime-art.generated';
import {worldBossCacheArt} from './regional-chest-art';

/** Art for a WB64_* gathering piece or chest, through its registered id. Undefined for every other item. */
export function worldBossItemArtworkSource(itemId:string):ImageSourcePropType|undefined{
 const artId=worldBossItemArtId(itemId);
 return artId?equipmentV2RuntimeArtworkSource(artId)??worldBossCacheArt(artId):undefined;
}
