import {itemDef} from '../content/items';
import {gemRolledValueV1} from '../content/gems-v1';
import {GEM_ROLL_MAX_PERCENT_V2,GEM_ROLL_MIN_PERCENT_V2,gemFamilyV2,gemRolledValueV2,nativeGemStatDisplayV2,normalizeGemRollPercentV2} from '../content/gems-v2';
import {gemEffectDescription,legacyGemBonusValue} from './equipment-enhancement';
import {gemProgressionFamily,gemProgressionMeta} from './gem-progression-v1';
import {type ResonanceTierInfo,effectGemResonanceTiers} from './gem-pouch-bonus-display';

export interface SocketedGemBonus{value:string;label:string}
export interface SocketedGemSummary{
 /** Name without the grade adjective, e.g. "Might Gem". */
 name:string;
 /** Older shards and sigils have no grade. */
 grade?:number;
 bonuses:SocketedGemBonus[];
 /** Already-formatted bonus of an older ungraded effect gem. */
 detail?:string;
 resonanceTiers?:ResonanceTierInfo[];
}

const STAT_LABELS_V1:Readonly<Record<string,string>>={
 stat_might:'Attack',stat_vitality:'Max HP',stat_iron:'Armor',stat_ward:'Ward',stat_precision:'Accuracy',
 stat_keen:'Crit Rate',stat_savage:'Crit damage',stat_piercing:'Penetration',stat_swift:'Speed',
 stat_potent:'Recovery',stat_elusive:'Dodge chance',stat_resolute:'Damage reduction',
};
const SHORT_LABELS:Readonly<Record<string,string>>={'Critical Chance':'Crit Rate','Critical Damage':'Crit damage'};
const LEGACY_STAT_LABELS={attack:'Attack',defense:'Defense',hp:'Max HP'} as const;
const percent=(value:number)=>String(Number((value*100).toFixed(3)))+'%';

/** Compact text for a filled socket: what the gem is and what it actually rolled. */
export function socketedGemSummary(gemId:string,rollPercent?:number):SocketedGemSummary{
 const meta=gemProgressionMeta(gemId);
 if(!meta){
  const gem=itemDef(gemId);
  return gem.gemStat
   ?{name:gem.name,bonuses:[{value:'+'+percent(legacyGemBonusValue(gemId,rollPercent)),label:LEGACY_STAT_LABELS[gem.gemStat]}]}
   :{name:gem.name,bonuses:[],detail:gemEffectDescription(gemId,rollPercent)};
 }
 const {familyId,grade,kind}=meta,native=!!gemFamilyV2(familyId);
 const name=(gemProgressionFamily(familyId)?.name??familyId)+' Gem';
 const rolled=native?gemRolledValueV2(familyId,grade,rollPercent):gemRolledValueV1(familyId,grade,rollPercent);
 if(kind==='effect')return {name,grade,bonuses:[{value:percent(rolled),label:'Effect strength'}],resonanceTiers:effectGemResonanceTiers(familyId)};
 if(!native)return {name,grade,bonuses:[{value:'+'+percent(rolled),label:STAT_LABELS_V1[familyId]}]};
 const roll=(normalizeGemRollPercentV2(rollPercent)??100)/100;
 return {name,grade,bonuses:nativeGemStatDisplayV2(familyId,grade).map(row=>({value:'+'+percent(row.value*roll),label:SHORT_LABELS[row.label]??row.label}))};
}

/** Lowest to highest possible roll for a gem that is not socketed yet. */
export function socketedGemRange(gemId:string):SocketedGemSummary{
 const min=socketedGemSummary(gemId,GEM_ROLL_MIN_PERCENT_V2),max=socketedGemSummary(gemId,GEM_ROLL_MAX_PERCENT_V2);
 return {...socketedGemSummary(gemId),bonuses:min.bonuses.map((row,index)=>({...row,value:row.value.replace('%','')+'–'+max.bonuses[index].value.replace('+','')}))};
}
