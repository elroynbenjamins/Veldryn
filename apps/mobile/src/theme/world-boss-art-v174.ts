/** Exact World Boss presentation asset lookup. No substitute creature or
 * cosmetic; missing assets deliberately fall back to the caller's glyph.
 * Art presence does not certify native ownership or purchase readiness. */
import type {ImageSourcePropType} from 'react-native';
import {worldBossCacheArt} from './regional-chest-art';
import type {WorldBossGatheringBossV64} from '../content/world-boss-gathering-catalog-review';
const CACHE_IDS={hollowroot:'WORLD_BOSS_CACHE_ROOTBOUND',sunscar:'WORLD_BOSS_CACHE_SUNFORGED',frostmarch:'WORLD_BOSS_CACHE_RIMEBOUND'} as const;
const PORTRAITS:Readonly<Partial<Record<WorldBossGatheringBossV64,ImageSourcePropType>>>={};
const COSMETICS:Readonly<Partial<Record<string,ImageSourcePropType>>>={};
export function worldBossCacheSourceV174(bossId:string):ImageSourcePropType|undefined{
 return Object.prototype.hasOwnProperty.call(CACHE_IDS,bossId)?worldBossCacheArt(CACHE_IDS[bossId as WorldBossGatheringBossV64]):undefined;
}
export function worldBossPortraitSourceV174(bossId:string):ImageSourcePropType|undefined{
 return Object.prototype.hasOwnProperty.call(PORTRAITS,bossId)?PORTRAITS[bossId as WorldBossGatheringBossV64]:undefined;
}
export function worldBossCosmeticSourceV174(itemId:string):ImageSourcePropType|undefined{
 return Object.prototype.hasOwnProperty.call(COSMETICS,itemId)?COSMETICS[itemId]:undefined;
}
