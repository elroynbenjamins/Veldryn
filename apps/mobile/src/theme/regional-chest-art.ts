import type {ImageSourcePropType} from 'react-native';
import type {ChestRegion} from '../core/regional-chest-types';

const DUNGEON_CHEST_ART: Readonly<Record<string, ImageSourcePropType>> = {
  DUNGEON_ASTERFALL_CHEST: require('../../assets/reward-chests/DUNGEON_CHEST_ASTERFALL.webp'),
  DUNGEON_SUNSCAR_CHEST: require('../../assets/reward-chests/DUNGEON_CHEST_SUNSCAR.webp'),
  DUNGEON_FROSTMARCH_CHEST: require('../../assets/reward-chests/DUNGEON_CHEST_FROSTMARCH.webp'),
};

const PARTY_CACHE_ART: Readonly<Record<string, ImageSourcePropType>> = {
  PARTY_CACHE_WARRIOR: require('../../assets/reward-chests/PARTY_CACHE_WARRIOR.webp'),
  PARTY_CACHE_ARTISAN: require('../../assets/reward-chests/PARTY_CACHE_ARTISAN.webp'),
  PARTY_CACHE_COMPANION: require('../../assets/reward-chests/PARTY_CACHE_COMPANION.webp'),
};

const WORLD_BOSS_CACHE_ART: Readonly<Record<string, ImageSourcePropType>> = {
  WORLD_BOSS_CACHE_ROOTBOUND: require('../../assets/reward-chests/WORLD_BOSS_CACHE_ROOTBOUND.webp'),
  WORLD_BOSS_CACHE_SUNFORGED: require('../../assets/reward-chests/WORLD_BOSS_CACHE_SUNFORGED.webp'),
  WORLD_BOSS_CACHE_RIMEBOUND: require('../../assets/reward-chests/WORLD_BOSS_CACHE_RIMEBOUND.webp'),
};

const REGION_TO_CHEST_ID: Record<ChestRegion, string> = {
  Asterfall: 'DUNGEON_ASTERFALL_CHEST',
  Sunscar: 'DUNGEON_SUNSCAR_CHEST',
  Frostmarch: 'DUNGEON_FROSTMARCH_CHEST',
  EffectGem: 'DUNGEON_EFFECT_GEM_CHEST',
};

export function regionalChestArt(region: ChestRegion): ImageSourcePropType | undefined {
  // Reuse existing cache art until a dedicated effect gem chest is authored.
  return region==='EffectGem'?PARTY_CACHE_ART.PARTY_CACHE_WARRIOR:DUNGEON_CHEST_ART[REGION_TO_CHEST_ID[region]];
}

export function partyCacheArt(cacheId: string): ImageSourcePropType | undefined {
  return PARTY_CACHE_ART[cacheId];
}

export function worldBossCacheArt(cacheId: string): ImageSourcePropType | undefined {
  return WORLD_BOSS_CACHE_ART[cacheId];
}
