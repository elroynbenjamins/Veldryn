import type {GemRewardVersion} from './gem-transition-v2';
import {gemFamilyV2,gemItemIdV2,rawGemItemIdV2,V1_TO_V2_GEM_CONVERSION,type GemGradeV2} from './gems-v2';

/** NEW reward rows only. Never run on existing inventory, equipped sockets,
 * stored entitlement payloads or previously issued combat receipts.
 * Legacy shard/heart drops become raw grade I/III gems respectively.
 * Each old independent roll remains independent, even when two rows merge.
 */
const oldDrops:Readonly<Record<string,{familyId:string;grade:GemGradeV2}>>={
 EMBER_SHARD:{familyId:'stat2_might',grade:1},
 WARD_SHARD:{familyId:'stat2_fortitude',grade:1},
 VITALITY_SHARD:{familyId:'stat2_vitality',grade:1},
 EMBERHEART_GEM:{familyId:'stat2_might',grade:3},
 WARDHEART_GEM:{familyId:'stat2_fortitude',grade:3},
 VITALITY_HEART_GEM:{familyId:'stat2_vitality',grade:3},
 // Preserve historical effect-family lineage and Grade I; no owned items rewritten.
 SWIFT_SIGIL:{familyId:'effect2_cadence',grade:1},
 BOSSBANE_SIGIL:{familyId:'effect2_predator',grade:1},
 BULWARK_SIGIL:{familyId:'effect2_bulwark',grade:1},
 RENEWAL_SIGIL:{familyId:'effect2_mercy',grade:1},
};
/** Every historical gem/shard/sigil item id that Gems 2.0 replaces. Owned copies
 * still resolve through itemDef; these ids are simply no longer advertised. */
export const LEGACY_GEM_ITEM_IDS:ReadonlySet<string>=new Set(Object.keys(oldDrops));
export function nativeGemRewardItemIdV2(itemId:string):string{
 const old=Object.prototype.hasOwnProperty.call(oldDrops,itemId)?oldDrops[itemId]:undefined;if(old)return rawGemItemIdV2(old.familyId,old.grade);
 const m=/^(raw_gem|gem):((?:stat|effect)_[a-z_]+):g([1-5])$/.exec(itemId);
 if(!m)return itemId;
 const familyId=V1_TO_V2_GEM_CONVERSION[m[2]];
 if(!familyId||!gemFamilyV2(familyId))throw Error('unmapped_legacy_reward_gem:'+m[2]);
 const grade=Number(m[3]) as GemGradeV2;
 return m[1]==='raw_gem'?rawGemItemIdV2(familyId,grade):gemItemIdV2(familyId,grade);
}
export function projectNewGemRewardRowsV2<T extends {itemId:string}>(rows:readonly T[]):T[]{
 return rows.map(row=>({...row,itemId:nativeGemRewardItemIdV2(row.itemId)}));
}

/** Map after all legacy tickets have been rolled, so merging families never
 * merges RNG streams or changes mastery/material bonus calculations.
 * Undefined is the legacy version: preserve outstanding hunts and receipts. */
export function settleHuntGemRewardRowsV2<T extends {itemId:string}>(rows:readonly T[],version:GemRewardVersion|undefined):T[]{
 if(version!==undefined&&version!==1&&version!==2)throw Error('invalid_gem_reward_version');
 return version===2?projectNewGemRewardRowsV2(rows):rows.map(row=>({...row}));
}

export type GemDropPreviewRowV2={itemId:string;chance:number;min:number;max:number};
/** Presentation ONLY. When separate old tickets merge into one native ID,
 * show the probability of at least one success, not the sum of chances.
 * Quantity bounds are conditional on success. Never use these merged rows
 * for settlement or RNG: preserve the independent original tickets. */
export function nativeGemDropDisplayRowsV2(rows:readonly GemDropPreviewRowV2[]):GemDropPreviewRowV2[]{
 const projected=projectNewGemRewardRowsV2(rows),byId=new Map<string,GemDropPreviewRowV2[]>();
 for(const row of projected){if(!/^(?:raw_gem|gem):(?:stat2|effect2)_[a-z_]+:g[1-5]$/.test(row.itemId))continue;const prior=byId.get(row.itemId);if(prior)prior.push(row);else byId.set(row.itemId,[row]);}
 const seen=new Set<string>();return projected.flatMap(row=>{
  const tickets=byId.get(row.itemId);if(!tickets||tickets.length===1)return [row];
  if(seen.has(row.itemId))return [];seen.add(row.itemId);
  const possible=tickets.filter(t=>t.chance>0);if(!possible.length)return [{...row,chance:0}];
  const guaranteed=possible.filter(t=>t.chance>=1),min=guaranteed.length?guaranteed.reduce((n,t)=>n+t.min,0):Math.min(...possible.map(t=>t.min));
  const chance=guaranteed.length?1:-Math.expm1(possible.reduce((n,t)=>n+Math.log1p(-t.chance),0));
  return [{itemId:row.itemId,chance,min,max:possible.reduce((n,t)=>n+t.max,0)}];
 });
}
