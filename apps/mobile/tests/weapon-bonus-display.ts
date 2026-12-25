import {weaponBonusComparisonRows,weaponBonusDisplayPercent,weaponBonusDisplayDelta} from '../src/core/weapon-bonus-display';
import {equipmentBonusCompactLine} from '../src/core/equipment-bonus-rolls';
import {WEAPON_BONUS_CURRENT_POOL,weaponBonusCompactLine,weaponBonusConfig,weaponBonusRange} from '../src/core/weapon-bonus-rolls';
import {V33_EQUIPMENT_RECIPES} from '../src/content/equipment-recipes-v33';
import {itemDef} from '../src/content/items';
import {SUPPORTED_LANGUAGES} from '../src/i18n/languages';
import {equipmentBonusDisplayText,weaponBonusStatText,weaponBonusUiText} from '../src/i18n/weapon-bonus-ux';

const check=(value:unknown,message:string)=>{if(!value)throw new Error(message)};
const one=weaponBonusComparisonRows([{stat:'haste',basisPoints:120},{stat:'accuracy',basisPoints:80}],
  [{stat:'haste',basisPoints:170},{stat:'accuracy',basisPoints:130}]);
check(one.length===2&&one.some(row=>row.stat==='haste'&&row.deltaBps===50)&&one.some(row=>row.stat==='accuracy'&&row.deltaBps===50),
  'Equal stat pools must compare exact before/after bonus values, not total character power');
check(weaponBonusDisplayPercent(0)==='—'&&weaponBonusDisplayPercent(80)==='+0.8%',
  'Missing and present bonus values need a readable distinction');
check(weaponBonusDisplayDelta(50)==='+0.5%'&&weaponBonusDisplayDelta(-20)==='−0.2%'
  &&weaponBonusDisplayDelta(0)==='—','Bonus deltas show the numeric difference between percent bonuses as % while preserving losses');

const removed=weaponBonusComparisonRows([{stat:'critRate',basisPoints:150}],[]);
check(removed.length===1&&removed[0].deltaBps===-150&&removed[0].afterBps===0,
  'Replacing rolled gear with an unrolled candidate must show stat loss');
const introduced=weaponBonusComparisonRows([],[{stat:'potency',basisPoints:100}]);
check(introduced.length===1&&introduced[0].beforeBps===0&&introduced[0].deltaBps===100,
  'Newly added bonus types must appear');
const legacy=weaponBonusComparisonRows([{stat:'ward',basisPoints:100},{stat:'penetration',basisPoints:150}],
  [{stat:'tenacity',basisPoints:100}]);
check(legacy.length===3&&legacy.some(row=>row.stat==='ward'&&row.deltaBps===-100)
  &&legacy.some(row=>row.stat==='penetration'&&row.deltaBps===-150),
  'Old Ward and Penetration roll values must remain visible in equipment comparisons');
check(introduced[0].stat==='abilityDamage'&&introduced[0].afterStat==='potency',
  'A retired roll reports the stat it merged into but keeps its own key for range grading');
// The same stat minted under two keys is one row, not a loss next to a gain.
const speed=weaponBonusComparisonRows([{stat:'evasion',basisPoints:120}],[{stat:'haste',basisPoints:170}]);
check(speed.length===1&&speed[0].stat==='haste'&&speed[0].deltaBps===50&&speed[0].beforeStat==='evasion',
  'Old Evasion and Haste rolls must compare as one Speed row');
const both=weaponBonusComparisonRows([{stat:'evasion',basisPoints:100},{stat:'haste',basisPoints:150}],[]);
check(both.length===1&&both[0].beforeBps===250&&both[0].beforeStat===undefined,'Two merged rolls add up and have no single range');
for(const language of SUPPORTED_LANGUAGES){
  check(weaponBonusStatText(language,'evasion')===weaponBonusStatText(language,'haste'),language+' evasion must read Speed');
  for(const stat of ['healingPower','potency'] as const)
    check(weaponBonusStatText(language,stat)===weaponBonusStatText(language,'abilityDamage'),language+' '+stat+' must read Ability Power');
}
check(weaponBonusStatText('en','abilityDamage')==='Ability Power','Ability Power name');
check(weaponBonusComparisonRows([],[]).length===0,'Unrolled copies should have no bonus table');
check(new Set(WEAPON_BONUS_CURRENT_POOL).size===9,'Nine class-neutral live roll types expected (v11 also drops healingPower: abilityDamage carries Ability Power)');
const nonWeapon=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier==='T1'&&itemDef(row.output.itemId).slot==='chest');
check(nonWeapon&&!weaponBonusConfig(nonWeapon.output.itemId,'common'),
  'Forge must not promise weapon-specific affixes on armor or other gear slots');

for(const language of SUPPORTED_LANGUAGES){
  for(const key of ['possible','possibleCount','oneOrTwo','twoCount','single','double','shared','claim','current','candidate','points'] as const)
    check(!!weaponBonusUiText(language,key).trim(),language+' missing bonus UX label '+key);
  for(const stat of ['maxHp','armor','tenacity','critRate','haste','accuracy','potency','ward','penetration','evasion','critDamage','abilityDamage','healingPower'] as const)
    check(!!weaponBonusStatText(language,stat).trim(),language+' missing stat name '+stat);
}

// The sheets print rolls through the translated line; in English it still reads as the core's compact line.
for(const stat of ['maxHp','armor','tenacity','critRate','haste','accuracy','potency','ward','penetration','evasion','critDamage','abilityDamage','healingPower'] as const){
  const english=equipmentBonusDisplayText('en',stat,150);
  check(english===weaponBonusCompactLine({stat,basisPoints:150})&&english===equipmentBonusCompactLine({stat,basisPoints:150}),'English bonus line changed for '+stat);
  for(const language of SUPPORTED_LANGUAGES)
    // Chinese puts the stat first: 攻击力+1.5%.
    check(language==='zh'?equipmentBonusDisplayText(language,stat,150)===weaponBonusStatText(language,stat)+'+1.5%':equipmentBonusDisplayText(language,stat,150).endsWith('% '+weaponBonusStatText(language,stat)),language+' bonus line must use the translated '+stat);
}
for(const tier of ['T1','T2','T3','T4','T5','T6','T7','T8','T9']){
  const recipe=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier===tier&&itemDef(row.output.itemId).slot==='weapon');
  check(recipe,`Missing ${tier} forged weapon recipe`);
  const config=weaponBonusConfig(recipe!.output.itemId,'common');
  check(config?.tier===Number(tier.slice(1)),'Forge disclosure must match selected recipe tier');
  check(config?.pool.length===9,'Forge disclosure must include exactly nine live stats');
  check(config?.count===(Number(tier.slice(1))>=5?2:1),'Per-tier bonus count must match Forge eligibility');
  for(const stat of WEAPON_BONUS_CURRENT_POOL){
    const range=weaponBonusRange(config!.tier,stat);
    check(range&&range[0]>0&&range[1]>=range[0],`Missing ${tier} ${stat} range`);
  }
}
console.log('PASS: T1–T9 bonus UX values, legacy changes, losses and all eight locales');
