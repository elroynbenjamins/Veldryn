import type {ForgeInspectRoll} from './live-forge-chat';
import type {ItemRarity} from './item-rarity';
import {bonusRollQualityRarity} from './bonus-roll-quality';
import {weaponBonusConfig,weaponBonusRange} from './weapon-bonus-rolls';
import {equipmentBonusConfig,equipmentBonusRange} from './equipment-bonus-rolls';

/** The exact mint-time rule version is required. Never grade an older roll against the current range. */
export function forgeChatRollQuality(itemId:string|null,rarity:ItemRarity,roll:ForgeInspectRoll){
 if(!itemId||!roll.source||!roll.version)return undefined;
 try{
  let range:readonly [number,number]|undefined;
  if(roll.source==='weapon'){
   const config=weaponBonusConfig(itemId,rarity,roll.version);
   if(config)range=weaponBonusRange(config.tier,roll.stat,roll.version,rarity);
  }else{
   const config=equipmentBonusConfig(itemId,rarity,roll.version);
   if(config)range=equipmentBonusRange(config.tier,roll.stat,config.slot,rarity,roll.version);
  }
  const quality=bonusRollQualityRarity(roll.basisPoints,range);
  if(!quality||!range)return undefined;
  const [min,max]=range;
  return {quality,range,percent:min===max?100:(roll.basisPoints-min)/(max-min)*100};
 }catch{return undefined;}
}
