import type {ImageSourcePropType} from 'react-native';

/**
 * The atlas is authored as six 209px cells. Keeping this tied to the source
 * dimensions lets the cropper show every icon's transparent safe area.
 */
export const GEM_SPRITE_V1_SIZE=1254;
export const GEM_SPRITE_V1_COLUMNS=6;
export const GEM_SPRITE_V1_ROWS=6;
export const GEM_SPRITE_V1_CELL=209;

/**
 * Hand-painted atlas for canonical Stat/Effect Gems and gem progression
 * materials. The padded source tiles keep the item silhouettes intact when
 * rendered at small inventory sizes.
 */
export const gemSpriteSourceV1=require('../../assets/gem-sprite-v2.png') as ImageSourcePropType;
export const rawGemSpriteSourceV1=require('../../assets/unrefined-gem.png') as ImageSourcePropType;

export function hasRawGemArtworkV1(itemId:string){return itemId.startsWith('raw_gem:');}

export interface GemArtworkCellV1{column:number;row:number;}
export const GEM_ARTWORK_CELL_BY_KEY_V1:Readonly<Record<string,GemArtworkCellV1>>={
  stat_might:{column:0,row:0},
  stat_vitality:{column:1,row:0},
  stat_iron:{column:2,row:0},
  stat_ward:{column:3,row:0},
  stat_precision:{column:4,row:0},
  stat_keen:{column:5,row:0},

  stat_savage:{column:0,row:1},
  stat_piercing:{column:1,row:1},
  stat_swift:{column:2,row:1},
  stat_potent:{column:3,row:1},
  stat_elusive:{column:4,row:1},
  stat_resolute:{column:5,row:1},

  effect_momentum:{column:0,row:2},
  effect_execution:{column:1,row:2},
  effect_opening_strike:{column:2,row:2},
  effect_predator:{column:3,row:2},
  effect_critical_surge:{column:4,row:2},
  effect_ruin:{column:5,row:2},

  effect_bulwark:{column:0,row:3},
  effect_aegis:{column:1,row:3},
  effect_last_stand:{column:2,row:3},
  effect_retaliation:{column:3,row:3},
  effect_unyielding:{column:4,row:3},
  effect_mercy:{column:5,row:3},

  effect_benediction:{column:0,row:4},
  effect_guardians_gift:{column:1,row:4},
  effect_renewal:{column:2,row:4},
  effect_shared_resolve:{column:3,row:4},
  effect_sustenance:{column:4,row:4},
  effect_battle_rhythm:{column:5,row:4},

  effect_flow:{column:0,row:5},
  effect_opportunist:{column:1,row:5},
  GEM_DUST:{column:2,row:5},
  REGIONAL_CATALYST:{column:3,row:5},
  RADIANT_CATALYST:{column:4,row:5},
};

const LEGACY_GEM_ARTWORK_KEY_V1:Readonly<Record<string,string>>={
  EMBER_SHARD:'stat_might',
  EMBERHEART_GEM:'stat_might',
  WARD_SHARD:'stat_iron',
  WARDHEART_GEM:'stat_iron',
  VITALITY_SHARD:'stat_vitality',
  VITALITY_HEART_GEM:'stat_vitality',
  SWIFT_SIGIL:'effect_flow',
  BOSSBANE_SIGIL:'effect_predator',
  BULWARK_SIGIL:'effect_bulwark',
  RENEWAL_SIGIL:'effect_renewal',
};

// Native families reuse the corresponding painted artwork from the original atlas.
const NATIVE_GEM_ARTWORK_KEY:Readonly<Record<string,string>>={
 stat2_might:'stat_might',stat2_vitality:'stat_vitality',stat2_fortitude:'stat_iron',
 stat2_ferocity:'stat_keen',stat2_sharpness:'stat_precision',stat2_swift:'stat_swift',stat2_potent:'stat_potent',
 effect2_momentum:'effect_momentum',effect2_execution:'effect_execution',effect2_predator:'effect_predator',
 effect2_ruin:'effect_ruin',effect2_bulwark:'effect_bulwark',effect2_aegis:'effect_aegis',
 effect2_last_stand:'effect_last_stand',effect2_retaliation:'effect_retaliation',
 effect2_mercy:'effect_mercy',effect2_benediction:'effect_benediction',
 effect2_guardians_gift:'effect_guardians_gift',effect2_sustenance:'effect_sustenance',
 effect2_cadence:'effect_battle_rhythm',effect2_opportunist:'effect_opportunist',
};

/** A gem tile is identified by family artwork, grade and unrefined status.
 * This is visual metadata only: neither raw grades nor item IDs are changed. */
export function gemVisualIdentityV1(itemId:string){
  const match=/^(raw_gem|gem):((?:stat2?|effect2?)_[a-z_]+):g([1-5])$/.exec(itemId);
  const key=match&&(NATIVE_GEM_ARTWORK_KEY[match[2]]??match[2]);
  if(!match||!key||!GEM_ARTWORK_CELL_BY_KEY_V1[key])return undefined;
  return {raw:match[1]==='raw_gem',grade:Number(match[3]) as 1|2|3|4|5,
    familyId:match[2],artworkId:`gem:${match[2]}:g${match[3]}`};
}

export function gemArtworkKeyV1(itemId:string){
  if(itemId==='GEM_DUST'||itemId==='REGIONAL_CATALYST'||itemId==='RADIANT_CATALYST')return itemId;
  if(LEGACY_GEM_ARTWORK_KEY_V1[itemId])return LEGACY_GEM_ARTWORK_KEY_V1[itemId];
  const match=/^gem:((?:stat2?|effect2?)_[a-z_]+):g[1-5]$/.exec(itemId);
  return match?(NATIVE_GEM_ARTWORK_KEY[match[1]]??match[1]):undefined;
}
export function gemArtworkCellV1(itemId:string){
  const key=gemArtworkKeyV1(itemId);
  return key?GEM_ARTWORK_CELL_BY_KEY_V1[key]:undefined;
}
export function hasGemArtworkV1(itemId:string){return !!gemArtworkCellV1(itemId);}
