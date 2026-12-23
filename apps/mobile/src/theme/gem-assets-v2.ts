import type {ImageSourcePropType} from 'react-native';
import {V1_TO_V2_GEM_CONVERSION} from '../content/gems-v2';
import {gemVisualIdentityV1} from './gem-assets';

/**
 * V2 merged-gem atlas: 6 columns × 4 rows, 209 px cells, 1254×836 px.
 * 21 gem families + 3 empty material slots (reuse v1 materials).
 */
export const GEM_SPRITE_V2_WIDTH=1254;
export const GEM_SPRITE_V2_HEIGHT=836;
export const GEM_SPRITE_V2_COLUMNS=6;
export const GEM_SPRITE_V2_ROWS=4;
export const GEM_SPRITE_V2_CELL=209;

export const gemSpriteSourceV2=require('../../assets/gem-sprite-v2-merged.webp') as ImageSourcePropType;
export const rawGemSpriteSourceV2=require('../../assets/gem-sprite-v2-unrefined.webp') as ImageSourcePropType;

export interface GemArtworkCellV2{column:number;row:number;}

export const GEM_ARTWORK_CELL_BY_KEY_V2:Readonly<Record<string,GemArtworkCellV2>>={
  stat2_might:{column:0,row:0},
  stat2_vitality:{column:1,row:0},
  stat2_fortitude:{column:2,row:0},
  stat2_ferocity:{column:3,row:0},
  stat2_sharpness:{column:4,row:0},
  stat2_swift:{column:5,row:0},

  stat2_potent:{column:0,row:1},
  effect2_momentum:{column:1,row:1},
  effect2_execution:{column:2,row:1},
  effect2_predator:{column:3,row:1},
  effect2_ruin:{column:4,row:1},
  effect2_bulwark:{column:5,row:1},

  effect2_aegis:{column:0,row:2},
  effect2_last_stand:{column:1,row:2},
  effect2_retaliation:{column:2,row:2},
  effect2_mercy:{column:3,row:2},
  effect2_benediction:{column:4,row:2},
  effect2_guardians_gift:{column:5,row:2},

  effect2_sustenance:{column:0,row:3},
  effect2_cadence:{column:1,row:3},
  effect2_opportunist:{column:2,row:3},
};

export function gemVisualIdentityV2(itemId:string){
  const match=/^(raw_gem|gem):(stat2_[a-z_]+|effect2_[a-z_]+):g([1-5])$/.exec(itemId);
  if(!match||!GEM_ARTWORK_CELL_BY_KEY_V2[match[2]])return undefined;
  return {raw:match[1]==='raw_gem',grade:Number(match[3]) as 1|2|3|4|5,
    familyId:match[2],artworkId:`gem:${match[2]}:g${match[3]}`};
}

export function gemArtworkKeyV2(itemId:string){
  const match=/^(?:raw_)?gem:(stat2_[a-z_]+|effect2_[a-z_]+):g[1-5]$/.exec(itemId);
  return match?.[1];
}

export function gemArtworkCellV2(itemId:string){
  const key=gemArtworkKeyV2(itemId);
  return key?GEM_ARTWORK_CELL_BY_KEY_V2[key]:undefined;
}

export function hasGemArtworkV2(itemId:string){return !!gemArtworkCellV2(itemId);}

export function isRawGemV2(itemId:string){return /^raw_gem:(stat2_|effect2_)/.test(itemId);}

/** Presentation only: preserve the original item identity, grade and raw state.
 * Do not use this alias for recipes, sockets, inventory or reward settlement. */
export function gemDisplayIdentityV2(itemId:string){
  const native=gemVisualIdentityV2(itemId);
  if(native)return {...native,legacy:false};
  const legacy=gemVisualIdentityV1(itemId);
  if(!legacy)return undefined;
  const familyId=V1_TO_V2_GEM_CONVERSION[legacy.familyId];
  if(!familyId||!GEM_ARTWORK_CELL_BY_KEY_V2[familyId])return undefined;
  return {raw:legacy.raw,grade:legacy.grade,familyId,artworkId:`gem:${familyId}:g${legacy.grade}`,legacy:true};
}
