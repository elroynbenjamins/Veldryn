import type {CraftedGearInstance} from './types';
import {equipmentBonusCompactLine,equipmentBonusConfig,equipmentBonusRange} from './equipment-bonus-rolls';
import {weaponBonusCompactLine,weaponBonusConfig,weaponBonusRange} from './weapon-bonus-rolls';
import {bonusRollQualityRarity} from './bonus-roll-quality';

/** One detail projection for an explicitly resolved physical receipt. The calling
 * screen remains responsible for storage/equipped identity and permissions.
 * A missing historical version never falls back to the current mint policy. */
export function exactEquipmentRollDetails(selectedCopy?:CraftedGearInstance){
 const equipmentVersion=selectedCopy?.equipmentBonusRollVersion,weaponVersion=selectedCopy?.weaponBonusRollVersion;
 const armorConfig=selectedCopy&&equipmentVersion!==undefined?equipmentBonusConfig(selectedCopy.itemId,selectedCopy.rarity,equipmentVersion):undefined;
 const weaponConfig=selectedCopy&&weaponVersion!==undefined?weaponBonusConfig(selectedCopy.itemId,selectedCopy.rarity,weaponVersion):undefined;
 const rows=[
  ...(selectedCopy?.equipmentBonuses??[]).map(roll=>({line:equipmentBonusCompactLine(roll),stat:roll.stat,basisPoints:roll.basisPoints,range:armorConfig&&selectedCopy&&equipmentVersion!==undefined?equipmentBonusRange(armorConfig.tier,roll.stat,armorConfig.slot,selectedCopy.rarity,equipmentVersion):undefined})),
  ...(selectedCopy?.weaponBonuses??[]).map(roll=>({line:weaponBonusCompactLine(roll),stat:roll.stat,basisPoints:roll.basisPoints,range:weaponConfig&&selectedCopy&&weaponVersion!==undefined?weaponBonusRange(weaponConfig.tier,roll.stat,weaponVersion,selectedCopy.rarity):undefined})),
 ].map(({line,stat,range,basisPoints},id)=>{
  const match=/^([+-]\d+(?:\.\d+)?%)\s+(.+)$/.exec(line);
  const rollQuality=bonusRollQualityRarity(basisPoints,range);
  return {id,stat,label:match?.[2]??line,value:match?.[1]??'',basisPoints,range:rollQuality?range:undefined,rollQuality,
   rollProgress:range&&rollQuality!==undefined?(range[1]===range[0]?100:Math.max(0,Math.min(100,(basisPoints-range[0])/(range[1]-range[0])*100))):undefined};
 });
 const expectedRollCount=(armorConfig?.count??0)+(weaponConfig?.count??0);
 return {rows,rollCountLabel:expectedRollCount>=rows.length&&expectedRollCount>0?`${rows.length}/${expectedRollCount}`:String(rows.length),hasRollRanges:rows.some(row=>!!row.range)};
}
export type ExactEquipmentRollDetails=ReturnType<typeof exactEquipmentRollDetails>;
