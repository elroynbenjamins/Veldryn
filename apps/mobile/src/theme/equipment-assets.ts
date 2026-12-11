import type {ImageSourcePropType} from 'react-native';
import catalog from '../content/equipment_catalog_t1_t9_v33.json';
export const equipmentSheetBySet:Record<string,ImageSourcePropType>={
  T1_001:require('../../assets/equipment/t1/T1_001-oathbound-rampart-icon-sheet-legfix.webp'),
  T1_022:require('../../assets/equipment/t1/T1_022-morning-grace-icon-sheet.webp'),
  T1_004:require('../../assets/equipment/t1/T1_004-first-citadel-icon-sheet-legfix.webp'),
  T1_007:require('../../assets/equipment/t1/T1_007-blood-iron-pact-icon-sheet-legfix.webp'),
  T1_009:require('../../assets/equipment/t1/T1_009-doom-bastion-icon-sheet-legfix.webp'),
  T2_007:require('../../assets/equipment/t2/T2_007-blackroot-covenant-icon-sheet-legfix.webp'),
  T2_009:require('../../assets/equipment/t2/T2_009-hollowthorn-bastion-icon-sheet-legfix.webp'),
  T2_010:require('../../assets/equipment/t2/T2_010-ironfeather-pursuit-icon-sheet.webp'),
  T2_012:require('../../assets/equipment/t2/T2_012-startracker-icon-sheet.webp'),
  T2_015:require('../../assets/equipment/t2/T2_015-sundering-colossus-icon-sheet.webp'),
  T2_022:require('../../assets/equipment/t2/T2_022-morning-grace-icon-sheet.webp'),
  T2_025:require('../../assets/equipment/t2/T2_025-earthsong-regalia-icon-sheet.webp'),
  T1_010:require('../../assets/equipment/t1/T1_010-falcon-mark-icon-sheet.webp'),
  T1_013:require('../../assets/equipment/t1/T1_013-goremaw-assault-icon-sheet.webp'),
  T1_015:require('../../assets/equipment/t1/T1_015-sundering-colossus-icon-sheet.webp'),
  T1_016:require('../../assets/equipment/t1/T1_016-briarhex-vestments-icon-sheet.webp'),
  T1_018:require('../../assets/equipment/t1/T1_018-hollowveil-weaver-icon-sheet.webp'),
  T1_019:require('../../assets/equipment/t1/T1_019-briarstep-waltz-icon-sheet.webp'),
  T1_021:require('../../assets/equipment/t1/T1_021-coil-fang-icon-sheet.webp'),
  T1_025:require('../../assets/equipment/t1/T1_025-earthsong-regalia-icon-sheet.webp'),
  T1_027:require('../../assets/equipment/t1/T1_027-runeshaper-chorus-icon-sheet.webp'),
  T2_019:require('../../assets/equipment/t2/T2_019-thornstep-waltz-icon-sheet.webp'),
  T2_004:require('../../assets/equipment/t2/T2_004-ironwood-citadel-icon-sheet-legfix.webp'),
  T2_006:require('../../assets/equipment/t2/T2_006-briargate-sentinel-icon-sheet-legfix.webp'),
  T3_007:require('../../assets/equipment/t3/T3_007-crimson-oath-covenant-icon-sheet-legfix.webp'),
  T3_022:require('../../assets/equipment/t3/T3_022-morning-grace-icon-sheet.webp'),
  T2_016:require('../../assets/equipment/t2/T2_016-briarhex-vestments-icon-sheet.webp'),
  T2_018:require('../../assets/equipment/t2/T2_018-hollowveil-weaver-icon-sheet.webp'),
  T3_019:require('../../assets/equipment/t3/T3_019-oathstep-waltz-icon-sheet.webp'),
  T4_009:require('../../assets/equipment/t4/T4_009-revenant-bastion-icon-sheet.webp'),
};

/** Optional presentation overrides used by isolated artwork-review fixtures. */
export const equipmentArtworkScaleBySet:Partial<Record<string,number>>={};
const pieceIdsBySet=(catalog.pieces as Array<Record<string,string|number>>).reduce<Record<string,string[]>>((bySet,piece)=>{
  const setId=String(piece['Set ID']);
  (bySet[setId]??=[]).push(String(piece['Piece ID']));
  return bySet;
},{});

/** Resolves the live catalogue item IDs to the static Metro asset for their set. */
export const equipmentArtworkSetByItemId:Partial<Record<string,string>>=Object.fromEntries(
  Object.entries(pieceIdsBySet)
    .filter(([setId])=>Boolean(equipmentSheetBySet[setId]))
    .flatMap(([setId,ids])=>ids.map(id=>[id,setId])),
);

export function equipmentArtworkCoverage(){
  const catalogSetIds=new Set((catalog.sets as Array<Record<string,string|number>>).map(set=>String(set['Set ID'])));
  const mappedSetIds=Object.keys(equipmentSheetBySet);
  const missingCatalogSets=mappedSetIds.filter(setId=>!catalogSetIds.has(setId));
  const incompleteMappedSets=mappedSetIds.filter(setId=>(pieceIdsBySet[setId]?.length??0)!==10);
  const missingMappedPieces=mappedSetIds.flatMap(setId=>(pieceIdsBySet[setId]??[]).filter(itemId=>equipmentArtworkSetByItemId[itemId]!==setId));
  return {mappedSetCount:mappedSetIds.length,missingCatalogSets,incompleteMappedSets,missingMappedPieces};
}
