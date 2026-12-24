import {itemDef} from '../content/items';
import {GEM_ROLL_MIN_PERCENT_V1,GEM_ROLL_MAX_PERCENT_V1,mobileGemFamilyV1,parseMobileRawGemItemIdV1} from '../content/gems-v1';
import {legacyGemBonusValue} from './equipment-enhancement';
import {canonicalGemMetaV1,formatGemRollRangeV1,gemProgressionMeta,rawGemProgressionMeta} from './gem-progression-v1';
import {gemFamilyV2,nativeGemStatDisplayV2} from '../content/gems-v2';
import {GEM_TRANSITION_ENABLED_V2} from '../content/gem-transition-v2';

export interface ResonanceTierInfo{rank:2|3;label:string;description:string}
export function effectGemResonanceTiers(familyId:string):ResonanceTierInfo[]{
  const v2=gemFamilyV2(familyId),v1=mobileGemFamilyV1(familyId);
  const family=v2??v1;
  if(!family||family.kind!=='effect')return [];
  const tiers:ResonanceTierInfo[]=[];
  if(family.resonance2)tiers.push({rank:2,label:'Resonance II (2 gems)',description:family.resonance2});
  if(family.resonance3)tiers.push({rank:3,label:'Resonance III (3 gems)',description:family.resonance3});
  return tiers;
}

/** Player-facing socket effects. Never present an unrefined gem as an active buff. */
export function gemPouchBonusDisplayV1(itemId:string):{bonus:string;detail?:string;active:boolean;resonanceTiers?:ResonanceTierInfo[]}{
  const item=itemDef(itemId);
  const native=gemProgressionMeta(itemId)??rawGemProgressionMeta(itemId);
  const familyV2=native?gemFamilyV2(native.familyId):undefined;
  if(familyV2&&native){
    const fmt=(n:number)=>String(Number((n*100).toFixed(3)));
    const statPreview=nativeGemStatDisplayV2(native.familyId,native.grade).map(row=>'+'+fmt(row.value*.8)+'–'+fmt(row.value*1.2)+(row.unit==='percentage_point'?' pp ':'% ')+row.label).join(' · ');
    const raw=!!rawGemProgressionMeta(itemId);
    const effectPreview=familyV2.kind==='effect'?familyV2.description+' Possible socket strength: '+fmt(familyV2.values[native.grade]*.8)+'–'+fmt(familyV2.values[native.grade]*1.2)+'%.':'';
    const detail=statPreview||effectPreview||familyV2.description;
    const resonanceTiers=familyV2.kind==='effect'?effectGemResonanceTiers(native.familyId):undefined;
    if(!GEM_TRANSITION_ENABLED_V2)return {bonus:'No active socket bonus yet',detail:detail+'. Socketing is unavailable until combat integration is enabled.',active:false,resonanceTiers};
    return {bonus:raw?'No active bonus until refined':statPreview?statPreview+' when socketed':familyV2.description,
     detail:raw?'After refining: '+detail:statPreview?familyV2.description:effectPreview,active:!raw,resonanceTiers};
  }
  const raw=parseMobileRawGemItemIdV1(itemId);
  if(raw){
    const family=mobileGemFamilyV1(raw.familyId)!;
    const range=formatGemRollRangeV1(raw.familyId,raw.grade);
    return {
      bonus:'No active bonus until refined',
      detail:family.kind==='stat'
        ?'After refining: '+range+' when socketed.'
        :'After refining: '+family.description+' Possible socket strength: '+range+'.',
      active:false,
    };
  }

  const meta=canonicalGemMetaV1(itemId);
  if(meta){
    const family=mobileGemFamilyV1(meta.familyId)!;
    const range=formatGemRollRangeV1(meta.familyId,meta.grade);
    const resonanceTiers=family.kind==='effect'?effectGemResonanceTiers(meta.familyId):undefined;
    return family.kind==='stat'
      ?{bonus:range+' when socketed',detail:family.description,active:true}
      :{bonus:family.description,detail:'Possible socket strength: '+range+'.',active:true,resonanceTiers};
  }

  if(item.type==='gem'&&(item.gemStat||item.gemEffect)){
    const format=(value:number)=>String(Number((value*100).toFixed(3)));
    const range=(itemId:string)=>format(legacyGemBonusValue(itemId,GEM_ROLL_MIN_PERCENT_V1))+'–'+format(legacyGemBonusValue(itemId,GEM_ROLL_MAX_PERCENT_V1))+'%';
    if(item.gemStat){
      const statName={attack:'Attack',defense:'Defense',hp:'Max HP'}[item.gemStat];
      return {bonus:'+'+range(itemId)+' '+statName+' when socketed',detail:'One of nine equally likely rolls, from 80% to 120% of the base bonus.',active:true};
    }
    const effectLabel={combat_speed:'combat speed',boss_power:'combat power against bosses',damage_reduction:'incoming combat damage'}[item.gemEffect!];
    return {
      bonus:item.gemEffect==='damage_reduction'?range(itemId)+' less '+effectLabel:'+'+range(itemId)+' '+effectLabel,
      detail:'One of nine equally likely rolls. Actual bonus is determined when socketed.',
      active:true,
    };
  }
  return {bonus:item.passive??'No socket bonus available.',active:false};
}
