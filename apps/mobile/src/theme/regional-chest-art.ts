import type {ImageSourcePropType} from 'react-native';
import type {ChestRegion} from '../core/regional-chest-types';

const DUNGEON_CHEST_ART: Readonly<Record<string, ImageSourcePropType | undefined>> = {
  DUNGEON_ASTERFALL_CHEST: undefined,
  DUNGEON_SUNSCAR_CHEST: undefined,
  DUNGEON_FROSTMARCH_CHEST: undefined,
};

const PARTY_CACHE_ART: Readonly<Record<string, ImageSourcePropType | undefined>> = {
  PARTY_CACHE_WARRIOR: undefined,
  PARTY_CACHE_ARTISAN: undefined,
  PARTY_CACHE_COMPANION: undefined,
};

const WORLD_BOSS_CACHE_ART: Readonly<Record<string, ImageSourcePropType | undefined>> = {
  WORLD_BOSS_CACHE_ROOTBOUND: undefined,
  WORLD_BOSS_CACHE_SUNFORGED: undefined,
  WORLD_BOSS_CACHE_RIMEBOUND: undefined,
};

try {
  (DUNGEON_CHEST_ART as Record<string, ImageSourcePropType>).DUNGEON_ASTERFALL_CHEST = require('../../assets/reward-chests/DUNGEON_CHEST_ASTERFALL.webp');
  (DUNGEON_CHEST_ART as Record<string, ImageSourcePropType>).DUNGEON_SUNSCAR_CHEST = require('../../assets/reward-chests/DUNGEON_CHEST_SUNSCAR.webp');
  (DUNGEON_CHEST_ART as Record<string, ImageSourcePropType>).DUNGEON_FROSTMARCH_CHEST = require('../../assets/reward-chests/DUNGEON_CHEST_FROSTMARCH.webp');
  (PARTY_CACHE_ART as Record<string, ImageSourcePropType>).PARTY_CACHE_WARRIOR = require('../../assets/reward-chests/PARTY_CACHE_WARRIOR.webp');
  (PARTY_CACHE_ART as Record<string, ImageSourcePropType>).PARTY_CACHE_ARTISAN = require('../../assets/reward-chests/PARTY_CACHE_ARTISAN.webp');
  (PARTY_CACHE_ART as Record<string, ImageSourcePropType>).PARTY_CACHE_COMPANION = require('../../assets/reward-chests/PARTY_CACHE_COMPANION.webp');
  (WORLD_BOSS_CACHE_ART as Record<string, ImageSourcePropType>).WORLD_BOSS_CACHE_ROOTBOUND = require('../../assets/reward-chests/WORLD_BOSS_CACHE_ROOTBOUND.webp');
  (WORLD_BOSS_CACHE_ART as Record<string, ImageSourcePropType>).WORLD_BOSS_CACHE_SUNFORGED = require('../../assets/reward-chests/WORLD_BOSS_CACHE_SUNFORGED.webp');
  (WORLD_BOSS_CACHE_ART as Record<string, ImageSourcePropType>).WORLD_BOSS_CACHE_RIMEBOUND = require('../../assets/reward-chests/WORLD_BOSS_CACHE_RIMEBOUND.webp');
} catch {
  // Assets not yet present — UI falls back to generic chest icon
}

const REGION_TO_CHEST_ID: Record<ChestRegion, string> = {
  Asterfall: 'DUNGEON_ASTERFALL_CHEST',
  Sunscar: 'DUNGEON_SUNSCAR_CHEST',
  Frostmarch: 'DUNGEON_FROSTMARCH_CHEST',
};

export function regionalChestArt(region: ChestRegion): ImageSourcePropType | undefined {
  return DUNGEON_CHEST_ART[REGION_TO_CHEST_ID[region]];
}

export function partyCacheArt(cacheId: string): ImageSourcePropType | undefined {
  return PARTY_CACHE_ART[cacheId];
}

export function worldBossCacheArt(cacheId: string): ImageSourcePropType | undefined {
  return WORLD_BOSS_CACHE_ART[cacheId];
}
