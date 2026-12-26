import type {Language} from './languages';
import type {GearSlot} from '../core/types';
import type {WeaponBonusStat} from '../core/weapon-bonus-rolls';
import type {ProfileEquippedGear} from '../core/profile-equipped-gear';
import {displaySetBonusText,displayStatPrecise} from '../core/stat-display';
import {itemDetailText} from './item-details';
import {profileT,profileText} from './profile';
import {weaponBonusStatText} from './weapon-bonus-ux';
import {profileEquipmentSetCopy} from './profile-equipment-set-copy';

const SLOT_LABELS:Record<GearSlot,string>={
 helmet:'Helmet',chest:'Chest',gloves:'Gloves',legs:'Legs',boots:'Boots',
 weapon:'Weapon',offhand:'Offhand',cape:'Cape',amulet:'Amulet',ring:'Ring',
};
export function profileGearSlotText(language:Language,slot:GearSlot){
 if(language==='id'&&slot==='offhand')return 'Tangan sekunder';
 if(language==='id'&&slot==='amulet')return 'Jimat';
 return profileText(language,SLOT_LABELS[slot]);
}
export function profileGearBonusStatText(language:Language,stat:WeaponBonusStat){
 if(language==='id'&&(stat==='armor'||stat==='tenacity'))return 'Zirah';
 return weaponBonusStatText(language,stat);
}
export function profileGearSetText(language:Language,raw:string){
 const current=displaySetBonusText(raw);
 return profileEquipmentSetCopy[current]?.[language]??profileText(language,current);
}
/** Keep the exact existing display precision; only format the already-scaled number. */
export function profileGearStatNumber(language:Language,value:number){
 const precise=displayStatPrecise(value),fraction=precise.includes('.')?1:0;
 return Number(precise).toLocaleString(language,{minimumFractionDigits:fraction,maximumFractionDigits:fraction});
}
export function profileGearStatLabel(language:Language,stat:'ATK'|'DEF'|'HP'){
 return stat==='ATK'?itemDetailText(language,'Attack'):stat==='DEF'?itemDetailText(language,'Defense'):language==='en'?'HP':itemDetailText(language,'Hp');
}
export function profileGearPercentText(language:Language,value:number,range=false){
 if(!Number.isFinite(value))return '—';
 // A known positive equipment bonus uses the same explicit + in every locale.
 return (value>=0?'+':'')+(value/100).toLocaleString(language,{style:'percent',minimumFractionDigits:range?1:0,maximumFractionDigits:range?1:2});
}
export function profileGearTileAccessibility(language:Language,slot:GearSlot,description:string,entry?:ProfileEquippedGear){
 const details=[
  ...(entry?.rank?[profileT(language,'Enhancement +{rank}',{rank:entry.rank})]:[]),
  ...(entry?.statGemId?[profileT(language,'Stat gem')]:[]),
  ...(entry?.effectGemId?[profileT(language,'Effect gem')]:[]),
  ...(entry?.gemIds?.some(id=>id!==entry.statGemId&&id!==entry.effectGemId)?[profileT(language,'SOCKETED GEMS')]:[]),
 ];
 return [profileGearSlotText(language,slot)+': '+description,...details].join(' · ');
}
