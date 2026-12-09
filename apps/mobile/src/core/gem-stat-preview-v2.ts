import type {GemFamilyV2,GemGradeV2} from '../content/gems-v2';

/** UI-only view of the disabled simplified-stat rehearsal. The older authored
 * merged catalogue remains intact for historical value comparisons. Never
 * use these previews to apply bonuses, grant items or convert owned gems. */
export type MergedStatPreviewKeyV2='attack_pct'|'max_hp_pct'|'defense_pct'|'ward_pp'|'accuracy_pp'|'crit_rate_pp'|'crit_damage_pct'|'penetration_pp'|'speed_pp'|'ability_power_pct';
export type MergedStatPreviewComponentV2={stat:MergedStatPreviewKeyV2;unit:'relative_percent'|'percentage_points';value:number};
export const MERGED_STAT_PREVIEW_LABELS_V2:Readonly<Record<MergedStatPreviewKeyV2,string>>={
 attack_pct:'Attack',max_hp_pct:'Max HP',defense_pct:'Defense',ward_pp:'Ward',
 accuracy_pp:'Accuracy',crit_rate_pp:'Critical Chance',crit_damage_pct:'Critical Damage',
 penetration_pp:'Penetration',speed_pp:'Speed',ability_power_pct:'Ability Power',
};
const primary:Readonly<Record<string,MergedStatPreviewKeyV2>>={
 stat2_might:'attack_pct',stat2_vitality:'max_hp_pct',stat2_fortitude:'defense_pct',
 stat2_ferocity:'crit_rate_pp',stat2_sharpness:'accuracy_pp',stat2_swift:'speed_pp',
 stat2_potent:'ability_power_pct',
};
const secondary:Readonly<Record<string,{stat:MergedStatPreviewKeyV2;values:readonly [number,number,number,number,number]}>>={
 stat2_fortitude:{stat:'ward_pp',values:[.0035,.005,.007,.009,.011]},
 stat2_ferocity:{stat:'crit_damage_pct',values:[.011,.014,.018,.025,.035]},
 stat2_sharpness:{stat:'penetration_pp',values:[.002,.0032,.0042,.0056,.007]},
};
export function mergedStatPreviewComponentsV2(family:GemFamilyV2,grade:GemGradeV2):readonly MergedStatPreviewComponentV2[]{
 if(family.kind!=='stat')return [];
 const stat=primary[family.familyId];
 if(!stat)throw Error('unknown_merged_stat_preview');
 const component=(key:MergedStatPreviewKeyV2,value:number):MergedStatPreviewComponentV2=>({
  stat:key,unit:key.endsWith('_pp')?'percentage_points':'relative_percent',value,
 });
 const extra=secondary[family.familyId];
 // Tenacity is intentionally excluded from the simplified rehearsal.
 return [component(stat,family.values[grade]),...(extra?[component(extra.stat,extra.values[grade-1])]:[])];
}
