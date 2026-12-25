import type {Language} from './languages';
import {TYPES as DE_TYPES,THEMES as DE_THEMES,FULL as DE_FULL} from './gear-names/de';
import {TYPES as ES_TYPES,THEMES as ES_THEMES,FULL as ES_FULL} from './gear-names/es';
import {TYPES as NL_TYPES,THEMES as NL_THEMES,FULL as NL_FULL} from './gear-names/nl';
import {TYPES as IT_TYPES,THEMES as IT_THEMES,FULL as IT_FULL} from './gear-names/it';
import {TYPES as FR_TYPES,THEMES as FR_THEMES,FULL as FR_FULL} from './gear-names/fr';
import {TYPES as RU_TYPES,THEMES as RU_THEMES,FULL as RU_FULL} from './gear-names/ru';
import {TYPES as TR_TYPES,THEMES as TR_THEMES,FULL as TR_FULL} from './gear-names/tr';
import {TYPES as ID_TYPES,THEMES as ID_THEMES,FULL as ID_FULL} from './gear-names/id';
import {TYPES as PT_TYPES,THEMES as PT_THEMES,FULL as PT_FULL} from './gear-names/pt';
import {TYPES as ZH_TYPES,THEMES as ZH_THEMES,FULL as ZH_FULL} from './gear-names/zh';

/** Gear names are "<theme> <item type>": "Last Gate Ring", "Fieldborn Tower Shield". Every language has three tables:
 * TYPES, the item type as a name starts with it; THEMES, a phrase around {type} that fits every type without agreement
 * ("{type} des Letzten Tores", "Son Kapı {type}"); and FULL, complete names where the pattern reads badly.
 * This module has no catalog imports: content-text and starter-item-names both ask it. */
export interface GearNameTables{TYPES:Readonly<Record<string,string>>;THEMES:Readonly<Record<string,string>>;FULL:Readonly<Record<string,string>>}
export const GEAR_NAME_TABLES:Readonly<Partial<Record<Language,GearNameTables>>>={
 de:{TYPES:DE_TYPES,THEMES:DE_THEMES,FULL:DE_FULL},
 es:{TYPES:ES_TYPES,THEMES:ES_THEMES,FULL:ES_FULL},
 nl:{TYPES:NL_TYPES,THEMES:NL_THEMES,FULL:NL_FULL},
 it:{TYPES:IT_TYPES,THEMES:IT_THEMES,FULL:IT_FULL},
 fr:{TYPES:FR_TYPES,THEMES:FR_THEMES,FULL:FR_FULL},
 ru:{TYPES:RU_TYPES,THEMES:RU_THEMES,FULL:RU_FULL},
 tr:{TYPES:TR_TYPES,THEMES:TR_THEMES,FULL:TR_FULL},
 id:{TYPES:ID_TYPES,THEMES:ID_THEMES,FULL:ID_FULL},
 pt:{TYPES:PT_TYPES,THEMES:PT_THEMES,FULL:PT_FULL},
 zh:{TYPES:ZH_TYPES,THEMES:ZH_THEMES,FULL:ZH_FULL},
};

/** Every English item type. Describing words that return with many themes belong to the type ("Reinforced Quiver"),
 * so a theme never has to agree with it. The longest type at the end of a name wins. */
export const GEAR_TYPES:readonly string[]=[
 // armour
 'Armor','Boots','Chest','Chestpiece','Circlet','Coat','Cowl','Cuirass','Gauntlets','Gloves','Greathelm','Greaves','Grips','Harness','Headpiece','Helm','Helmet','Hood',
 'Jerkin','Leggings','Legguards','Legs','Legwraps','Mask','Plate','Regalia','Robes','Sabatons','Sandals','Slippers','Vestments','Wraps',
 // capes and jewelry
 'Cape','Cloak','Mantle','Pelt','Shroud','Amulet','Pendant','Ring','Signet Ring',
 // swords, blades and daggers
 'Blade','Blades','Breakerblade','Cleaver','Dread Falchion','Fangs','Greatblade','Greatcleaver','Hunting Knife','Knife Dancer Blades','Knife Dancer Venom Blades','Longblade','Longsword','Main Blade',
 'Oathblade','Oathbound Sword','Oathcleaver','Oathsword','Off-hand Dagger','Paired Blades','Ravager Greatblade','Ravager War Cleaver','Second Blade','Sheath','Small Dagger','Sword',
 'Throwing Knives','Twinblades','Two-Handed Weapon',
 // hammers, maces and chains
 'Chainblade','Chained Scourge','Chained Weapon','Chainmace','Citadel Warmaul','Dawnkeeper Crozier','Dawnkeeper Mace','Crozier','Gatehammer','Hammer','Mace','Maul','Oathbound Greathammer','Scourge','Sunmaul',
 'Warhammer',
 // shields
 'Aegis','Bellshield','Buckler','Bulwark','Citadel Shieldblade','Dawn Aegis','Discordshield','Dreadshield','Finshield','Frostshield','Guardian Shield','Icewall','Mawshield','Mirror-Shield','Oathshield',
 'Shardshield','Shield','Shieldblade','Small Shield','Splintershield','Tower Shield','Towergate','Vaultshield','Wardshield','Windshield','Wolfshield',
 // bows and quivers
 'Bow','Finquiver','Furquiver','Longbow','Quiver','Recurve','Reinforced Quiver','Scalequiver','Shardquiver','Wayfinder Bow','Wayfinder Shortbow',
 // magic
 'Arcane Focus','Earth Totem','Focus','Hex Focus','Hexrod','Hexwand','Hexweaver Staff','Hexweaver Wand','Lens','Relic','Sacred Relic','Staff','Stonecaller Staff','Stonecaller Totem','Totem','Wand','Ward Focus',
 // charms and other off-hands
 'Blood Talisman','Bonecharm','Charm','Guard Bell','Scalecharm','Smoke Bomb','War Charm','Warcharm',
];
let typeOf:Map<string,string>|undefined;
/** The two halves of an English gear name. A theme always remains: "Hex Focus" on its own is "Hex" + "Focus". */
export function splitGearName(english:string):{theme:string;type:string}|undefined{
 typeOf??=new Map(GEAR_TYPES.map(type=>[type.toLowerCase(),type]));
 for(let at=english.indexOf(' ');at>0;at=english.indexOf(' ',at+1)){
  const type=typeOf.get(english.slice(at+1).toLowerCase());
  if(type)return {theme:english.slice(0,at),type};
 }
 return undefined;
}
const own=(table:Readonly<Record<string,string>>,key:string)=>Object.prototype.hasOwnProperty.call(table,key)?table[key]:undefined;
const answers=new Map<string,string|undefined>();
/** The gear name in this language, or undefined for any other text and while a half of it has no row: never half a name. */
export function gearName(language:Language,english:string):string|undefined{
 const tables=GEAR_NAME_TABLES[language];
 if(!tables||!english)return undefined;
 const key=language+'\0'+english;
 if(answers.has(key))return answers.get(key);
 if(answers.size>6000)answers.clear();
 const whole=own(tables.FULL,english),split=whole?undefined:splitGearName(english);
 const theme=split&&own(tables.THEMES,split.theme),type=split&&own(tables.TYPES,split.type);
 const name=whole||(theme&&type?theme.replace('{type}',()=>type):undefined);
 answers.set(key,name);
 return name;
}
