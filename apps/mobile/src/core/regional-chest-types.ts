export type ChestRegion = 'Asterfall' | 'Sunscar' | 'Frostmarch' | 'EffectGem';

export interface RegionalChestReward {
  kind: string;
  id: string;
  min: number;
  max: number;
  weight: number;
}

export interface RegionalChestRegionView {
  region: ChestRegion;
  chestId: string;
  marks: number;
  earnedThisWeek: number;
  purchasedThisWeek: number;
  earnedRemaining: number;
  shopRemaining: number;
  inventory: number;
  rewards: RegionalChestReward[];
}

export interface RegionalChestSnapshot {
  weekKey: string;
  enabled: boolean;
  regions: RegionalChestRegionView[];
}

export interface ChestOpenRoll {
  kind: string;
  id: string;
  quantity: number;
}

export interface ChestOpenResult {
  status: 'opened' | 'already_opened';
  region: ChestRegion;
  rolls: ChestOpenRoll[];
  requestId: string;
}
