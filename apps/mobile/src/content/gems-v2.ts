import type {ClassId} from '../core/types';
import type {ItemRarity} from '../core/item-rarity';

export type GemGradeV2=1|2|3|4|5;
export type GemKindV2='stat'|'effect';
export const GEM_GRADE_LABEL_V2:Readonly<Record<GemGradeV2,string>>={1:'Cut',2:'Polished',3:'Refined',4:'Flawless',5:'Radiant'};
export const GEM_GRADE_RARITY_V2:Readonly<Record<GemGradeV2,ItemRarity>>={1:'common',2:'uncommon',3:'rare',4:'epic',5:'mythic'};

export interface GemFamilyV2{
 familyId:string;name:string;kind:GemKindV2;category:'stat'|'damage'|'defense'|'support'|'hybrid';
 values:Readonly<Record<GemGradeV2,number>>;
 unit:'percent'|'percentage_point'|'effect';
 description:string;
 secondaryDescription?:string;
 resonance2?:string;resonance3?:string;
 recommendedClasses?:readonly ClassId[];
 mergedFrom?:readonly string[];
 sources:readonly string[];
}
const vals=(a:number,b:number,c:number,d:number,e:number):Readonly<Record<GemGradeV2,number>>=>({1:a,2:b,3:c,4:d,5:e});

export const GEM_FAMILIES_V2:readonly GemFamilyV2[]=[
 // ── Stat gems (7) ────────────────────────────────────────────────
 {familyId:'stat2_might',name:'Might',kind:'stat',category:'stat',
  values:vals(.01,.015,.02,.0275,.035),unit:'percent',
  description:'Increases Attack.',
  sources:['Saffron Gate','Crafting']},

 {familyId:'stat2_vitality',name:'Vitality',kind:'stat',category:'stat',
  values:vals(.015,.02,.0275,.0375,.05),unit:'percent',
  description:'Increases Max HP.',
  sources:['Saffron Gate','Shiverlake Descent','Crafting']},

 {familyId:'stat2_fortitude',name:'Fortitude',kind:'stat',category:'stat',
  values:vals(.007,.011,.014,.019,.025),unit:'percent',
  description:'Increases Defense and Ward.',
  secondaryDescription:'Also increases Ward.',
  mergedFrom:['stat_iron','stat_ward'],
  sources:['Scorchwind Flats','Caravan of Glass','Buried Observatory','Crafting']},

 {familyId:'stat2_ferocity',name:'Ferocity',kind:'stat',category:'stat',
  values:vals(.0018,.0025,.0032,.0042,.0056),unit:'percentage_point',
  description:'Increases Critical Chance and Critical Damage.',
  secondaryDescription:'Also increases Critical Damage.',
  mergedFrom:['stat_keen','stat_savage'],
  sources:['Whitepine Hunt','Choir Caverns','Crafting']},

 {familyId:'stat2_sharpness',name:'Sharpness',kind:'stat',category:'stat',
  values:vals(.003,.004,.005,.0063,.008),unit:'percentage_point',
  description:'Increases Accuracy and Penetration.',
  secondaryDescription:'Also increases Penetration.',
  mergedFrom:['stat_precision','stat_piercing'],
  sources:['Mirage Basin','Mirage Well','Scorchwind Flats','Crafting']},

 {familyId:'stat2_swift',name:'Swift',kind:'stat',category:'stat',
  values:vals(.005,.007,.009,.012,.015),unit:'percentage_point',
  description:'Increases Speed.',
  sources:['Buried Observatory','Crafting']},

 {familyId:'stat2_potent',name:'Potent',kind:'stat',category:'stat',
  values:vals(.005,.007,.009,.012,.014),unit:'percent',
  description:'Increases Ability Power (class ability damage, healing and shielding).',
  mergedFrom:['stat_potent','stat_resolute'],
  sources:['Mirage Basin','Mirage Well','Shiverlake Descent','Crafting']},

 // ── Effect gems: Damage (4) ──────────────────────────────────────
 {familyId:'effect2_momentum',name:'Momentum',kind:'effect',category:'damage',
  values:vals(.0015,.0019,.0023,.0028,.0033),unit:'effect',
  description:'Direct attacks build stacking damage for 4s. Critical hits also grant temporary Speed stacks.',
  resonance2:'Maximum damage stacks becomes 6; maximum temporary Speed stacks becomes 4.',
  resonance3:'Both stack types decay one at a time after expiry.',
  recommendedClasses:['KNIFE_DANCER','WAYFINDER','HEXWEAVER','RAVAGER'],
  mergedFrom:['effect_momentum','effect_critical_surge'],
  sources:['Whitepine Hunt','Buried Observatory','Party Contracts','Dungeon Marks Shop (Grade I)']},

 {familyId:'effect2_execution',name:'Execution',kind:'effect',category:'damage',
  values:vals(.008,.01,.012,.015,.018),unit:'effect',
  description:'Deal more damage to enemies below 30% HP.',
  resonance2:'Activation threshold becomes 35% HP.',
  resonance3:'Execution is 25% stronger below 15% HP.',
  recommendedClasses:['RAVAGER','KNIFE_DANCER','DREADGUARD'],
  sources:["Tyrant's Crown",'Choir Caverns','Party Contracts','Dungeon Marks Shop (Grade I)']},

 {familyId:'effect2_predator',name:'Predator',kind:'effect',category:'damage',
  values:vals(.006,.0075,.009,.011,.013),unit:'effect',
  description:'Deal more damage to Elite and Boss enemies. For the first 8s, also increases all damage.',
  resonance2:'Opening window becomes 10s. Also affects minibosses and Champions.',
  resonance3:'Refreshes opening burst once on boss phase. First hit grants +20% Predator effectiveness.',
  recommendedClasses:['WAYFINDER','RAVAGER'],
  mergedFrom:['effect_predator','effect_opening_strike'],
  sources:['Caravan of Glass','Whitepine Hunt','Saffron Gate','Resonance Cache','Dungeon Marks Shop (Grade I)']},

 {familyId:'effect2_ruin',name:'Ruin',kind:'effect',category:'damage',
  values:vals(.0025,.003,.0035,.004,.005),unit:'effect',
  description:'Deal more damage per different negative effect on the target.',
  resonance2:'Counts up to 3 negative effects.',
  resonance3:'A fresh player Mark counts as two effects briefly.',
  recommendedClasses:['HEXWEAVER','WAYFINDER'],
  sources:['Mirage Well','Mirage Basin','Dungeon Marks Shop (Grade I)']},

 // ── Effect gems: Defense (4) ─────────────────────────────────────
 {familyId:'effect2_bulwark',name:'Bulwark',kind:'effect',category:'defense',
  values:vals(.005,.006,.0075,.009,.011),unit:'effect',
  description:'Blocking or defensive abilities grant damage reduction. Taking hits builds stacking Armor and Ward.',
  resonance2:'DR lasts longer. Maximum defensive stacks becomes 5.',
  resonance3:'Blocks refresh DR duration. Stacks last 7s.',
  recommendedClasses:['IRONWARDEN','BASTION','DREADGUARD'],
  mergedFrom:['effect_bulwark','effect_unyielding'],
  sources:['Caravan of Glass',"Tyrant's Crown",'Shiverlake Descent','Party Contracts','Dungeon Marks Shop (Grade I)']},

 {familyId:'effect2_aegis',name:'Aegis',kind:'effect',category:'defense',
  values:vals(.01,.0125,.015,.0175,.02),unit:'effect',
  description:'Increase barriers generated by the player.',
  resonance2:'Expired barriers return a small amount as healing.',
  resonance3:'Maximum barrier cap increases by 5%.',
  recommendedClasses:['BASTION','STONECALLER'],
  sources:['Buried Observatory','Shiverlake Descent','Dungeon Marks Shop (Grade I)']},

 {familyId:'effect2_last_stand',name:'Last Stand',kind:'effect',category:'defense',
  values:vals(.015,.019,.023,.027,.032),unit:'effect',
  description:'Once per combat, low HP triggers strong mitigation.',
  resonance2:'Activation threshold becomes 35% HP.',
  resonance3:'Last Stand lasts 8s.',
  recommendedClasses:['IRONWARDEN','DREADGUARD'],
  sources:["Tyrant's Crown",'Dungeon Marks Shop (Grade I)']},

 {familyId:'effect2_retaliation',name:'Retaliation',kind:'effect',category:'defense',
  values:vals(.015,.019,.023,.027,.032),unit:'effect',
  description:'Taking a heavy hit empowers your next damaging ability.',
  resonance2:'Heavy-hit threshold becomes easier to trigger.',
  resonance3:'Consuming Retaliation restores a small amount of HP.',
  recommendedClasses:['DREADGUARD','IRONWARDEN'],
  sources:['Scorchwind Flats','Caravan of Glass','Dungeon Marks Shop (Grade I)']},

 // ── Effect gems: Support (3) ─────────────────────────────────────
 {familyId:'effect2_mercy',name:'Mercy',kind:'effect',category:'support',
  values:vals(.035,.045,.055,.065,.075),unit:'effect',
  description:'Overhealing becomes a barrier. Direct heals also leave a heal-over-time.',
  resonance2:'Barrier cap increases. HoT lasts longer and heals more.',
  resonance3:'Barrier duration extended. Two HoTs may coexist on a target.',
  recommendedClasses:['DAWNKEEPER'],
  mergedFrom:['effect_mercy','effect_renewal'],
  sources:['Mirage Basin','Mirage Well','Choir Caverns','Party Contracts','Dungeon Marks Shop (Grade I)']},

 {familyId:'effect2_benediction',name:'Benediction',kind:'effect',category:'support',
  values:vals(.006,.008,.01,.012,.014),unit:'effect',
  description:'Support abilities empower the next heal or barrier. Buffing allies also improves healing and shielding.',
  resonance2:'May hold two charges. The healing and shielding bonus lasts longer.',
  resonance3:'Consuming a charge grants temporary Speed. The healing and shielding bonus can stack up to 3 times.',
  recommendedClasses:['DAWNKEEPER','STONECALLER'],
  mergedFrom:['effect_benediction','effect_shared_resolve'],
  sources:['Buried Observatory','Choir Caverns','Dungeon Marks Shop (Grade I)']},

 {familyId:'effect2_guardians_gift',name:"Guardian's Gift",kind:'effect',category:'support',
  values:vals(.0025,.0035,.0045,.0055,.0065),unit:'effect',
  description:'Barriers placed on allies also grant temporary damage reduction.',
  resonance2:'The damage reduction lasts longer.',
  resonance3:'The caster receives half of the mitigation.',
  recommendedClasses:['STONECALLER','BASTION'],
  sources:['Shiverlake Descent','Dungeon Marks Shop (Grade I)']},

 // ── Effect gems: Hybrid (3) ──────────────────────────────────────
 {familyId:'effect2_sustenance',name:'Sustenance',kind:'effect',category:'hybrid',
  values:vals(.0015,.002,.0025,.003,.0035),unit:'effect',
  description:'Defeating enemies restores a small amount of Max HP.',
  resonance2:'Elite and Champion kills restore triple.',
  resonance3:'Excess healing becomes a small barrier.',
  recommendedClasses:['DREADGUARD'],
  sources:['Saffron Gate','Whitepine Hunt','Dungeon Marks Shop (Grade I)']},

 {familyId:'effect2_cadence',name:'Cadence',kind:'effect',category:'hybrid',
  values:vals(.004,.005,.006,.0075,.009),unit:'effect',
  description:'Using different abilities in a row builds temporary Speed stacks. Alternating between offense and defense/support empowers your next opposite ability.',
  resonance2:'Maximum Speed stacks becomes 4. Alternation window is longer.',
  resonance3:'Speed stacks fade one at a time instead of all at once. Successful alternation grants a burst of bonus Speed.',
  recommendedClasses:['IRONWARDEN','DAWNKEEPER','HEXWEAVER','KNIFE_DANCER'],
  mergedFrom:['effect_battle_rhythm','effect_flow'],
  sources:['Choir Caverns','Buried Observatory','Party Contracts','Dungeon Marks Shop (Grade I)']},

 {familyId:'effect2_opportunist',name:'Opportunist',kind:'effect',category:'hybrid',
  values:vals(.007,.009,.011,.013,.015),unit:'effect',
  description:'Applying a new debuff empowers the next direct hit.',
  resonance2:'Per-target cooldown becomes shorter.',
  resonance3:'A critical empowered hit extends the triggering effect once.',
  recommendedClasses:['HEXWEAVER','WAYFINDER'],
  sources:['Mirage Basin','Mirage Well','Party Contracts','Dungeon Marks Shop (Grade I)']},
] as const;

// ── Item generation ────────────────────────────────────────────────

export interface GemItemV2{
 id:string;name:string;type:'gem';gemKind:GemKindV2;gemFamilyId:string;gemGrade:GemGradeV2;gemTier:GemGradeV2;
 value:number;rarity:ItemRarity;passive:string;
}
export interface RawGemItemV2{
 id:string;name:string;type:'material';rawGemFamilyId:string;rawGemGrade:GemGradeV2;
 value:number;rarity:ItemRarity;passive:string;
}
export const RAW_GEM_ITEMS_V2:readonly RawGemItemV2[]=GEM_FAMILIES_V2.flatMap(family=>([1,2,3,4,5] as GemGradeV2[]).map(grade=>({
 id:`raw_gem:${family.familyId}:g${grade}`,name:`Unrefined ${family.name} Gem · G${grade}`,type:'material' as const,
 rawGemFamilyId:family.familyId,rawGemGrade:grade,value:Math.round(60*Math.pow(2.1,grade-1)),
 rarity:GEM_GRADE_RARITY_V2[grade],passive:`Refine with Enchanting to create a ${GEM_GRADE_LABEL_V2[grade]} ${family.name} Gem.`,
})));
export const GEM_ITEMS_V2:readonly GemItemV2[]=GEM_FAMILIES_V2.flatMap(family=>([1,2,3,4,5] as GemGradeV2[]).map(grade=>({
 id:`gem:${family.familyId}:g${grade}`,name:`${GEM_GRADE_LABEL_V2[grade]} ${family.name} Gem`,type:'gem' as const,gemKind:family.kind,gemFamilyId:family.familyId,gemGrade:grade,gemTier:grade,
 value:Math.round(120*Math.pow(2.25,grade-1)),rarity:GEM_GRADE_RARITY_V2[grade],passive:family.description,
})));

export function gemFamilyV2(familyId:string){return GEM_FAMILIES_V2.find(row=>row.familyId===familyId);}
export function gemItemIdV2(familyId:string,grade:GemGradeV2){return `gem:${familyId}:g${grade}`;}
export function rawGemItemIdV2(familyId:string,grade:GemGradeV2){return `raw_gem:${familyId}:g${grade}`;}
export function gemRecipeIdV2(familyId:string){return `recipe_gem_v2_${familyId}`;}

export const GEM_ROLL_MIN_PERCENT_V2=80;
export const GEM_ROLL_MAX_PERCENT_V2=120;
export const GEM_ROLL_STEP_PERCENT_V2=5;
export function normalizeGemRollPercentV2(value:unknown):number|undefined{
 return typeof value==='number'&&Number.isInteger(value)
   &&value>=GEM_ROLL_MIN_PERCENT_V2&&value<=GEM_ROLL_MAX_PERCENT_V2
   &&(value-GEM_ROLL_MIN_PERCENT_V2)%GEM_ROLL_STEP_PERCENT_V2===0?value:undefined;
}
export function gemRollPercentFromUnitV2(randomRoll:number):number{
 if(!Number.isFinite(randomRoll)||randomRoll<0||randomRoll>=1)throw new Error('invalid_gem_roll');
 return GEM_ROLL_MIN_PERCENT_V2+Math.floor(randomRoll*9)*GEM_ROLL_STEP_PERCENT_V2;
}
export function gemRolledValueV2(familyId:string,grade:GemGradeV2,rollPercent=100):number{
 const family=gemFamilyV2(familyId);if(!family)return 0;
 return family.values[grade]*(normalizeGemRollPercentV2(rollPercent)??100)/100;
}
export function gemValueRangeV2(familyId:string,grade:GemGradeV2){
 return {min:gemRolledValueV2(familyId,grade,GEM_ROLL_MIN_PERCENT_V2),max:gemRolledValueV2(familyId,grade,GEM_ROLL_MAX_PERCENT_V2)};
}

// ── V1 → V2 conversion (re-export from backend catalog for mobile use) ──

export const V1_TO_V2_GEM_CONVERSION:Readonly<Record<string,string>>={
 stat_might:'stat2_might',stat_vitality:'stat2_vitality',
 stat_iron:'stat2_fortitude',stat_ward:'stat2_fortitude',
 stat_precision:'stat2_sharpness',stat_keen:'stat2_ferocity',
 stat_savage:'stat2_ferocity',stat_piercing:'stat2_sharpness',
 stat_swift:'stat2_swift',stat_potent:'stat2_potent',
 stat_elusive:'stat2_swift',stat_resolute:'stat2_potent',
 effect_momentum:'effect2_momentum',effect_critical_surge:'effect2_momentum',
 effect_execution:'effect2_execution',effect_opening_strike:'effect2_predator',
 effect_predator:'effect2_predator',effect_ruin:'effect2_ruin',
 effect_bulwark:'effect2_bulwark',effect_unyielding:'effect2_bulwark',
 effect_aegis:'effect2_aegis',effect_last_stand:'effect2_last_stand',
 effect_retaliation:'effect2_retaliation',
 effect_mercy:'effect2_mercy',effect_renewal:'effect2_mercy',
 effect_benediction:'effect2_benediction',effect_shared_resolve:'effect2_benediction',
 effect_guardians_gift:'effect2_guardians_gift',
 effect_sustenance:'effect2_sustenance',
 effect_battle_rhythm:'effect2_cadence',effect_flow:'effect2_cadence',
 effect_opportunist:'effect2_opportunist',
};

/** Native stat gem display channels follow the simplified combat contract.
 * These are candidate bonus values, never permission to socket an item. */
export function nativeGemStatDisplayV2(familyId:string,grade:GemGradeV2){
 const family=gemFamilyV2(familyId);if(!family||family.kind!=='stat')return [];
 const labels:Readonly<Record<string,string>>={stat2_might:'Attack',stat2_vitality:'Max HP',stat2_fortitude:'Defense',stat2_ferocity:'Critical Chance',stat2_sharpness:'Accuracy',stat2_swift:'Speed',stat2_potent:'Ability Power'};
 const secondary:Readonly<Record<string,{label:string;unit:'percent'|'percentage_point';values:Readonly<Record<GemGradeV2,number>>}>>={
  stat2_fortitude:{label:'Ward',unit:'percentage_point',values:vals(.0035,.005,.007,.009,.011)},
  stat2_ferocity:{label:'Critical Damage',unit:'percent',values:vals(.011,.014,.018,.025,.035)},
  stat2_sharpness:{label:'Penetration',unit:'percentage_point',values:vals(.002,.0032,.0042,.0056,.007)},
 };
 const rows=[{label:labels[familyId],unit:family.unit,value:family.values[grade]}];
 const extra=secondary[familyId];if(extra)rows.push({label:extra.label,unit:extra.unit,value:extra.values[grade]});
 return rows;
}
