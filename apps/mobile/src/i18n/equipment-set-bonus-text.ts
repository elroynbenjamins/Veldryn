import type {Language} from './languages';

// Display-only translation. The original catalog strings remain the inputs
// to the combat parser. Unknown or conditional prose is not reinterpreted.
const labels:Readonly<Record<string,string>>={
 'max hp':'Max. LP',armor:'Rüstung',ward:'Schutz',tenacity:'Zähigkeit',
 haste:'Tempo',power:'Kraft',attack:'Angriff',accuracy:'Trefferchance',
 penetration:'Durchdringung',potency:'Wirksamkeit','crit rate':'Krit.-Chance',
 'crit damage':'Krit. Schaden',evasion:'Ausweichen','ability damage':'Fähigkeitsschaden',
 'healing power':'Heilkraft','ability power':'Fähigkeitsstärke',speed:'Geschwindigkeit','dodge chance':'Ausweichchance',
};
const term=String.raw`\+\d+(?:\.\d+)?%\s+(?:Max HP|Armor|Ward|Tenacity|Haste|Speed|Ability Power|Power|Attack|Accuracy|Penetration|Potency|Crit Rate|Crit Damage|Evasion|Ability Damage|Healing Power|Dodge chance)`;
const allTerms=new RegExp('^'+term+'(?:(?:\\s*(?:,|;|·|/|\\band\\b)\\s*|\\s+)'+term+')*$','i');
const termPattern=/\+(\d+(?:\.\d+)?)%\s+(Max HP|Armor|Ward|Tenacity|Haste|Speed|Ability Power|Power|Attack|Accuracy|Penetration|Potency|Crit Rate|Crit Damage|Evasion|Ability Damage|Healing Power|Dodge chance)/gi;
export function equipmentSetBonusText(language:Language,source:string,fallback:(value:string)=>string):string{
 if(language!=='de')return fallback(source);
 if(!allTerms.test(source))return fallback(source);
 return [...source.matchAll(termPattern)].map(match=>'+'+match[1].replace('.',',')+' % '+labels[match[2].toLowerCase()]).join(' · ');
}
