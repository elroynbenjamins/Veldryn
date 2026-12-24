import {V33_EQUIPMENT_RECIPES} from '../src/content/equipment-recipes-v33';
import {CLASSES} from '../src/content/classes';
import {itemDef} from '../src/content/items';
import {createCharacter,newGame} from '../src/core/game';
import {activeEquipmentBuildStats,equippedWeaponBonusStats} from '../src/core/equipment-set-runtime';
import {draftCraftedGearInstance,normalizeCraftedGearInstances,TARGET_CRAFTED_GEAR_COPIES_PER_ITEM} from '../src/core/crafted-gear-instances';
import {planCraftedGearRetention} from '../src/core/crafted-gear-retention';
import {moveCraftedGearInstance,equipCraftedGearInstance,unequipCraftedGearInstance,disposeCraftedGearInstance} from '../src/core/crafted-gear-ownership';
import {previewEquipment} from '../src/core/equipment-preview';
import {normalizeWeaponBonuses,rollWeaponBonuses,weaponBonusConfig,weaponBonusLine,weaponBonusRange,WEAPON_BONUS_BPS_BY_BAND,WEAPON_BONUS_ROLL_VERSION,WEAPON_BONUS_CURRENT_POOL,WEAPON_BONUS_V9_POOL,WEAPON_BONUS_V10_POOL,WEAPON_BONUS_LABELS,LAUNCH_SAFE_BONUS_STATS,weaponBonusCompactLine,weaponBonusRollGrade} from '../src/core/weapon-bonus-rolls';
import type {ItemRarity} from '../src/core/item-rarity';
import {BONUS_ROLL_RARITY_MULTIPLIER} from '../src/core/bonus-roll-rarity';
import type {CraftedGearInstance,GameState} from '../src/core/types';

function ok(value:unknown,message:string){if(!value)throw new Error(message);}
function close(a:number,b:number,label:string){ok(Math.abs(a-b)<1e-8,`${label}: expected ${b}, got ${a}`);}
function weapon(tier:string,classId:'WAYFINDER'|'DREADGUARD'|'DAWNKEEPER'){
  const recipe=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier===tier
    &&row.classId===classId&&itemDef(row.output.itemId).slot==='weapon');
  if(!recipe)throw new Error(`Missing ${tier} weapon for ${classId}`);
  return recipe.output.itemId;
}

// Every class and every eligible tier must have a valid roll pool and two-roll rule.
for(const tier of ['T1','T2','T3','T4','T5','T6','T7','T8','T9'] as const){
  for(const cls of CLASSES){
    const recipe=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier===tier
      &&row.classId===cls.id&&itemDef(row.output.itemId).slot==='weapon');
    ok(recipe,`Missing ${tier} ${cls.name} weapon recipe`);
    for(const rarity of ['common','epic'] as const){
      const itemId=recipe!.output.itemId,cfg=weaponBonusConfig(itemId,rarity)!;
      const rolls=rollWeaponBonuses(itemId,rarity,`all-classes-${tier}-${cls.id}-${rarity}`,.54321)!;
      const expectedCount=tier>='T5'||rarity==='epic'?2:1;
      ok(rolls.length===expectedCount,`${cls.name} ${tier} ${rarity}: expected ${expectedCount} rolls`);
      ok(rolls.every(row=>cfg.pool.includes(row.stat)),`${cls.name} ${tier} must use the shared class-neutral pool`);
      ok(JSON.stringify(normalizeWeaponBonuses(itemId,rarity,rolls))===JSON.stringify(rolls),
        `${cls.name} ${tier} ${rarity} rolls must survive normalization`);
    }
  }
}

const t1=weapon('T1','WAYFINDER'),t2=weapon('T2','WAYFINDER');
const t3=weapon('T3','WAYFINDER'),t4=weapon('T4','WAYFINDER'),t5=weapon('T5','WAYFINDER'),t9=weapon('T9','WAYFINDER');
ok(rollWeaponBonuses(t1,'mythic','t1-roll',.25)?.length===2,'T1 Mythic receives two smaller rarity-scaled bonuses');
ok(!weaponBonusConfig(t1,'uncommon',5),'Historical v5 must not invent a roll on T1');
ok(weaponBonusRange(1,'critRate')![1]<weaponBonusRange(2,'critRate')![1],'T1 Crit Rate cap remains below T2');
ok(rollWeaponBonuses(t2,'epic','t2-epic',.25)?.length===2,'T2 Epic earns two distinct low-power rolls');
ok(weaponBonusConfig(t2,'mythic')?.count===2,'T2 Mythic earns two distinct stat rolls');
ok(weaponBonusConfig(t3,'common')?.count===1,'T3 Common gets one stat');
ok(weaponBonusConfig(t3,'epic')?.count===2,'T3 Epic gets two stats');
ok(weaponBonusConfig(t4,'legendary')?.count===2,'T4 Legendary gets two stats');
ok(weaponBonusConfig(t5,'common')?.count===2,'T5 Common gets two stats');
ok(weaponBonusConfig(t9,'common')?.count===2,'T9 Common gets two stats');

for(const [id,rarity,count] of [
  [t1,'common',1],[t1,'mythic',2],[t2,'common',1],[t2,'epic',2],[t3,'common',1],[t3,'epic',2],
  [t4,'mythic',2],[t5,'common',2],[t9,'rare',2],
] as const){
  const first=rollWeaponBonuses(id,rarity,'stable-receipt',.4);
  const again=rollWeaponBonuses(id,rarity,'stable-receipt',.4);
  ok(first?.length===count,'Wrong weapon roll count');
  ok(JSON.stringify(first)===JSON.stringify(again),'The same receipt must never reroll');
  ok(new Set(first!.map(row=>row.stat)).size===count,'Weapon stats must be distinct');
  const tier=weaponBonusConfig(id,rarity)!.tier;
  ok(first!.every(row=>{
    const range=weaponBonusRange(tier,row.stat,WEAPON_BONUS_ROLL_VERSION,rarity);
    return !!range&&row.basisPoints>=range[0]&&row.basisPoints<=range[1]&&(row.basisPoints-range[0])%10===0;
  }), 'Each rolled stat must use its own tier range in 0.1% steps');
  ok(first!.every(row=>weaponBonusLine(id,rarity,row).includes('/100 roll')),'Tooltip should show the range and roll strength');
  ok(JSON.stringify(normalizeWeaponBonuses(id,rarity,first))===JSON.stringify(first),'Valid rolls must survive normalization');
}

// Player-approved rarity scaling applies to BOTH boundaries, not to existing minted copies.
ok(JSON.stringify(BONUS_ROLL_RARITY_MULTIPLIER)===JSON.stringify({
  common:.85,uncommon:1,rare:1.2,epic:1.35,legendary:1.45,mythic:1.5,
}),'Rarity multipliers must match the approved 85–150% schedule');
ok(weaponBonusRange(5,'critRate',3,'common')?.join(',')==='70,170',
  'Common T5 Crit Rate must use 15% weaker bounds in 0.1% steps');
ok(weaponBonusRange(5,'critRate',3,'rare')?.join(',')==='100,240',
  'Rare T5 Crit Rate is +20% over baseline');
ok(weaponBonusRange(5,'critRate',3,'epic')?.join(',')==='110,270',
  'Epic T5 Crit Rate is +35% over baseline');
ok(weaponBonusRange(5,'critRate',3,'mythic')?.join(',')==='120,300',
  'Mythic T5 Crit Rate caps at 3.0%');
ok(weaponBonusRange(5,'critDamage',3,'uncommon')?.join(',')==='300,700',
  'T5 Crit Damage baseline is 3–7%');
ok(weaponBonusRange(5,'abilityDamage',3,'uncommon')?.join(',')==='200,500',
  'T5 Ability Damage baseline is 2–5%');
ok(weaponBonusRange(5,'healingPower',3,'uncommon')?.join(',')==='200,500',
  'T5 Healing Power baseline is 2–5%');
ok(weaponBonusRange(5,'critRate',2,'mythic')?.join(',')==='80,200',
  'Old v2 weapon values must not gain a retroactive Mythic multiplier');
const fullPool=new Set(CLASSES.flatMap(cls=>{
 const itemId=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier==='T5'&&row.classId===cls.id&&itemDef(row.output.itemId).slot==='weapon')!.output.itemId;
 return [...weaponBonusConfig(itemId,'common')!.pool];
}));
for(const name of LAUNCH_SAFE_BONUS_STATS)
  // Evasion is the one early stat v10 stops minting: it and Haste are both Speed now,
  // and Haste is the key the merge keeps. Old Evasion receipts still read and display.
  ok(name==='evasion'||fullPool.has(name),'Early equipment stat pool is missing '+name);
ok(!fullPool.has('evasion'),'v10 must not mint Evasion from any class weapon pool');
for(const excluded of ['potency','tenacity'] as const)
  ok(!fullPool.has(excluded),'New launch versions must defer mode-dependent stat '+excluded);
ok(!fullPool.has('power' as any),'Generic Power cannot roll before the Weapon Power / Skill Power 2.0 split');
ok(fullPool.has('abilityDamage')&&!fullPool.has('healingPower'),'v11 mints Ability Power only; Healing Power is retired from the pool');
ok(!fullPool.has('tenacity' as any),'Tenacity cannot mint without an authored status-resistance mechanic');
ok(fullPool.size===9,'v11 catalogue: v10 less the retired healingPower key');
ok(weaponBonusConfig(t5,'uncommon',3)?.pool.includes('abilityDamage'),
  'Previously minted weapon v3 rolls remain valid and inspectable');
ok(!weaponBonusRange(5,'abilityDamage',5,'uncommon'),
  'New weapon v5 must reject Ability Damage');
ok(!weaponBonusRange(5,'tenacity',5,'uncommon'),
  'New weapon v5 must reject Tenacity');
ok(weaponBonusRange(5,'tenacity',4,'uncommon')?.length===2,
  'Previously minted weapon v4 Tenacity must retain its original range');
// Stat-specific balancing: high-value Crit Rate and Ward cap below broad HP / Tenacity.
ok(weaponBonusRange(2,'critRate')?.join(',')==='30,80','T2 Crit Rate must have an especially low roll cap');
ok(weaponBonusRange(3,'critRate')?.join(',')==='50,150','T3 Crit Rate is 0.5–1.5%, not the old global range');
ok(weaponBonusRange(3,'maxHp')?.join(',')==='200,400','T3 Max HP is 2.0–4.0%');
ok(weaponBonusRange(5,'haste')?.join(',')==='120,250','T5 Haste is 1.2–2.5%');
ok(weaponBonusRange(7,'potency',5)?.join(',')==='300,550','Historical v5 T7 Potency range remains 3.0–5.5%');
ok(weaponBonusRange(9,'critRate')?.join(',')==='150,300','T9 Crit Rate is capped at 3.0%');
ok(weaponBonusRange(9,'maxHp')?.join(',')==='500,800','T9 Max HP reaches 8.0%');
ok(weaponBonusLine(t3,'uncommon',{stat:'critRate',basisPoints:100}).includes('Range 0.5–1.5%'),
  'Tooltip displays the Crit Rate-specific tier range');
ok(weaponBonusLine(t5,'uncommon',{stat:'haste',basisPoints:200}).includes('Range 1.2–2.5%'),
  'Tooltip displays the Haste-specific tier range');
ok(weaponBonusLine(t3,'common',{stat:'critRate',basisPoints:100}).includes('Range 0.4–1.3%'),
  'Common T3 tooltip must show the actual 15% weaker Crit Rate range');
ok(weaponBonusLine(t5,'common',{stat:'haste',basisPoints:200}).includes('Range 1.0–2.1%'),
  'Common T5 tooltip must show the actual weaker Haste range');
ok(!normalizeWeaponBonuses(t3,'common',[{stat:'critRate',basisPoints:200}]),
  'The former T3 2.0% Crit Rate value must be rejected under the new cap');
ok(!!normalizeWeaponBonuses(t3,'uncommon',[{stat:'haste',basisPoints:200}]),
  'T3 Uncommon Haste can reach its baseline 2.0% cap');
for(const band of [3,5,7,9] as const){
  for(const [stat,range] of Object.entries(WEAPON_BONUS_BPS_BY_BAND[band])){
    ok(range.length===2&&range[0]<range[1]&&range.every(value=>Number.isInteger(value)&&value%10===0),
      `The ${stat} tier ${band} range must contain valid tenth-percent endpoints`);
    if(band>3){
      const previous=WEAPON_BONUS_BPS_BY_BAND[band===5?3:band===7?5:7][stat as keyof typeof WEAPON_BONUS_BPS_BY_BAND[3]];
      ok(range[0]>=previous[0]&&range[1]>=previous[1],
        `The ${stat} tier ${band} range must not decrease from the previous tier`);
    }
  }
}

for(const classId of ['WAYFINDER','DREADGUARD','DAWNKEEPER'] as const){
  const id=weapon('T5',classId),cfg=weaponBonusConfig(id,'common')!;
  const bonuses=rollWeaponBonuses(id,'common','class-pool',.5)!;
  ok(bonuses.every(row=>cfg.pool.includes(row.stat)),'Bonus must be valid for every class');
}
ok(WEAPON_BONUS_ROLL_VERSION===11,'Class-neutral T1–T9 weapons mint v11; v1–v10 stay readable');
// v10: the Combat 2.0 Haste + Evasion -> Speed merge reaches bonus rolls. One key stays
// mintable and the other stays readable, so no minted receipt is reinterpreted.
ok(!WEAPON_BONUS_CURRENT_POOL.includes('evasion'),'v11 must not mint Evasion: it is Speed, and Haste already mints it');
ok(WEAPON_BONUS_CURRENT_POOL.includes('haste'),'Speed still mints, under the canonical haste key');
ok(WEAPON_BONUS_V9_POOL.includes('evasion'),'v9 receipts holding Evasion must stay readable');
ok(WEAPON_BONUS_LABELS.haste==='Speed'&&WEAPON_BONUS_LABELS.evasion==='Speed',
  'Both merged keys must read as Speed, as equipment-v2-sets and the stat tree already do');
// v11: Healing Power merged into Ability Power. healingPower leaves the mint pool.
ok(!WEAPON_BONUS_CURRENT_POOL.includes('healingPower'),'v11 must not mint Healing Power: Ability Power carries it');
ok(WEAPON_BONUS_CURRENT_POOL.includes('abilityDamage'),'Ability Power still mints under abilityDamage key');
ok(WEAPON_BONUS_V10_POOL.includes('healingPower'),'v10 receipts holding Healing Power must stay readable');
ok(WEAPON_BONUS_LABELS.abilityDamage==='Ability Power','abilityDamage label must be Ability Power');
ok(new Set(WEAPON_BONUS_CURRENT_POOL).size===WEAPON_BONUS_CURRENT_POOL.length,'The mint pool must not repeat a stat');
{ // No two mintable stats may share a display label, or one item could roll it twice.
  const labels=WEAPON_BONUS_CURRENT_POOL.map(stat=>WEAPON_BONUS_LABELS[stat]);
  ok(new Set(labels).size===labels.length,'Two mintable stats share a label: '+labels.join(','));
}
for(const tier of [2,3,5,7,9])for(const stat of WEAPON_BONUS_V9_POOL)
  ok(JSON.stringify(weaponBonusRange(tier,stat,10,'uncommon'))===JSON.stringify(weaponBonusRange(tier,stat,9,'uncommon')),
    'v10 moves no range: '+stat+' at T'+tier);
for(const tier of [2,3,5,7,9])for(const stat of WEAPON_BONUS_V10_POOL)
  ok(JSON.stringify(weaponBonusRange(tier,stat,11,'uncommon'))===JSON.stringify(weaponBonusRange(tier,stat,10,'uncommon')),
    'v11 moves no range: '+stat+' at T'+tier);
// Roll policy: v8 can mint Ability Damage within its budget (3x Haste per band); v7 never could.
for(const tier of [2,3,5,7,9]){
  const ad=weaponBonusRange(tier,'abilityDamage',8,'uncommon')!,haste=weaponBonusRange(tier,'haste',8,'uncommon')!;
  ok(ad&&ad[0]===haste[0]*3&&ad[1]===haste[1]*3,'v8 Ability Damage range is 3x Haste at T'+tier);
  ok(JSON.stringify(weaponBonusRange(tier,'healingPower',8,'uncommon'))===JSON.stringify(ad),'v8 Healing Power shares the Ability Damage budget at T'+tier);
  ok(!weaponBonusRange(tier,'abilityDamage',7,'uncommon'),'v7 receipts still reject Ability Damage at T'+tier);
}
{
  let minted=0;
  for(let i=0;i<200;i++){
    const rolls=rollWeaponBonuses(t5,'common','ad-policy-'+i,(i+.5)/200)!;
    const ad=rolls.find(b=>b.stat==='abilityDamage');
    if(ad){minted++;const range=weaponBonusRange(5,'abilityDamage',8,'common')!;ok(ad.basisPoints>=range[0]&&ad.basisPoints<=range[1],'Minted Ability Damage stays in range');}
    ok(JSON.stringify(normalizeWeaponBonuses(t5,'common',rolls,11))===JSON.stringify(rolls),'v11 rolls normalize exactly');
  }
  ok(minted>20,'Ability Damage must actually mint on new T5 weapons, got '+minted+'/200');
}
ok(weaponBonusRange(3,'critRate',1)?.join(',')==='100,300','Older v1 receipts keep their original T3 1–3% range');
ok(!!normalizeWeaponBonuses(t3,'common',[{stat:'critRate',basisPoints:250}],1),
  'Already minted v1 high Crit Rate rolls must be preserved after rebalance');
ok(!normalizeWeaponBonuses(t3,'common',[{stat:'critRate',basisPoints:250}],2),
  'New version 2 rolls must respect the tightened Crit Rate cap');
ok(weaponBonusLine(t3,'common',{stat:'critRate',basisPoints:250},1).includes('Range 1.0–3.0%'),
  'Old weapon tooltips must retain their original mint-time range');
ok(weaponBonusCompactLine({stat:'critRate',basisPoints:150})==='+1.5% Crit Rate',
  'Compact labels must never confuse the raw bonus with roll strength');
ok(weaponBonusRollGrade(100)==='Perfect'&&weaponBonusRollGrade(95)==='Excellent'
  &&weaponBonusRollGrade(80)==='Strong'&&weaponBonusRollGrade(35)==='Standard',
  'Roll quality labels must use distinct relative grades');
ok(new Set([.1,.2,.3,.4,.5,.6,.7,.8].map(roll=>JSON.stringify(rollWeaponBonuses(t3,'common','stable-receipt',roll)))).size>1,
  'The trusted claim roll must influence weapon attributes');
ok(!normalizeWeaponBonuses(t3,'common',[{stat:'critRate',basisPoints:500}]),'Out of range values must never grant stats');
ok(!normalizeWeaponBonuses(t3,'common',[{stat:'potency',basisPoints:200}]),'Damage weapons cannot roll Support-only stats');
ok(!normalizeWeaponBonuses(t3,'epic',[{stat:'haste',basisPoints:200},{stat:'haste',basisPoints:200}]),'Repeated bonuses are not legal');
ok(!normalizeWeaponBonuses(t5,'common',[{stat:'haste',basisPoints:200}]),'Missing second roll must be rejected');
ok(!normalizeWeaponBonuses(t5,'common',null),'Legacy missing rolls remain missing');

const state=createCharacter(newGame(1),'WAYFINDER','Weapon Bonus Tester','male');
const owner=state.character!.id;
const starterWeapon=draftCraftedGearInstance({itemId:t1,ownerCharacterId:owner,jobId:'t1-weapon-affix',createdAtMs:1,roll:.31});
ok(starterWeapon.weaponBonusRollVersion===11&&starterWeapon.weaponBonuses?.length===1,
  'New T1 weapons need one persistent version-11 bonus');
const loadedStarterWeapon=normalizeCraftedGearInstances([starterWeapon])[0];
ok(JSON.stringify(loadedStarterWeapon.weaponBonuses)===JSON.stringify(starterWeapon.weaponBonuses),
  'T1 forged weapon affix must survive exact-copy save normalization');
const equippedStarter:GameState={...state,
  account:{...state.account,craftedGearInstances:[loadedStarterWeapon]},
  character:{...state.character!,equipment:{...state.character!.equipment,weapon:t1},
    equipmentInstanceIds:{...state.character!.equipmentInstanceIds,weapon:loadedStarterWeapon.id}},
};
for(const roll of loadedStarterWeapon.weaponBonuses!)
  close(equippedWeaponBonusStats(equippedStarter)[roll.stat]??0,roll.basisPoints/10_000,
    'T1 exact-equipped weapon must apply its saved bonus');
const unrolledStarter={...loadedStarterWeapon,weaponBonuses:undefined,weaponBonusRollVersion:undefined};
ok(Object.keys(equippedWeaponBonusStats({...equippedStarter,account:{...equippedStarter.account,
  craftedGearInstances:[unrolledStarter]}})).length===0,
  'Legacy T1 equipment without a mint-time receipt must not inherit new bonuses');
const copy=draftCraftedGearInstance({itemId:t5,ownerCharacterId:owner,jobId:'weapon-affix-test',createdAtMs:1,roll:.5});
ok(copy.weaponBonuses?.length===2,'New T5 forged copy must receive two attributes');
const normalized=normalizeCraftedGearInstances([copy])[0];
ok(JSON.stringify(normalized.weaponBonuses)===JSON.stringify(copy.weaponBonuses),'Saved attributes must survive round-trip');
ok(normalized.weaponBonusRollVersion===11,'New copies use the v11 weapon version');
ok(!copy.weaponBonuses?.some(b=>b.stat==='tenacity'),
  'New weapon rolls must not mint Tenacity');
const priorV3={
  ...copy,id:'v3-ability-development-receipt',weaponBonusRollVersion:3 as const,
  weaponBonuses:[
    {stat:'abilityDamage' as const,basisPoints:weaponBonusRange(5,'abilityDamage',3,copy.rarity)![0]},
    {stat:'critRate' as const,basisPoints:weaponBonusRange(5,'critRate',3,copy.rarity)![0]},
  ],
};
const normalizedV3=normalizeCraftedGearInstances([priorV3])[0];
ok(normalizedV3.weaponBonusRollVersion===3&&normalizedV3.weaponBonuses?.[0]?.stat==='abilityDamage',
  'An older v3 development receipt must remain readable without a reroll');
ok(!normalizeWeaponBonuses(t5,copy.rarity,priorV3.weaponBonuses,5),
  'An old Ability Damage receipt cannot masquerade as a new v5 roll');
const t5Tank=weapon('T5','DREADGUARD');
const oldV5Ward={...copy,id:'weapon-v5-ward-receipt',itemId:t5Tank,weaponBonusRollVersion:5 as const,
  weaponBonuses:[
    {stat:'ward' as const,basisPoints:weaponBonusRange(5,'ward',5,copy.rarity)![0]},
    {stat:'armor' as const,basisPoints:weaponBonusRange(5,'armor',5,copy.rarity)![0]},
  ]};
const preservedV5=normalizeCraftedGearInstances([oldV5Ward])[0];
ok(preservedV5.weaponBonusRollVersion===5&&preservedV5.weaponBonuses?.[0]?.stat==='ward',
  'An existing v5 Ward roll must remain readable after launch-pool reduction');
ok(!normalizeWeaponBonuses(t5Tank,copy.rarity,oldV5Ward.weaponBonuses,6),
  'New v6 weapons cannot mint old Ward values');
const preservedTankV4={
  ...copy,id:'weapon-v4-tenacity-legacy',itemId:t5Tank,
  weaponBonusRollVersion:4 as const,
  weaponBonuses:[
    {stat:'tenacity' as const,basisPoints:weaponBonusRange(5,'tenacity',4,copy.rarity)![0]},
    {stat:'armor' as const,basisPoints:weaponBonusRange(5,'armor',4,copy.rarity)![0]},
  ],
};
const loadedTankV4=normalizeCraftedGearInstances([preservedTankV4])[0];
ok(loadedTankV4.weaponBonusRollVersion===4
   &&loadedTankV4.weaponBonuses?.[0]?.stat==='tenacity',
  'Historical v4 Tenacity must remain readable on exactly the original weapon copy');
ok(!normalizeWeaponBonuses(t5Tank,copy.rarity,preservedTankV4.weaponBonuses,5),
  'A legacy Tenacity receipt cannot be forged as a new weapon v5');
const preRebalanceCopy={
  ...copy,id:'v1-legacy-draft',weaponBonusRollVersion:1 as const,
  weaponBonuses:[{stat:'critRate' as const,basisPoints:250},{stat:'haste' as const,basisPoints:290}],
};
const keptV1=normalizeCraftedGearInstances([preRebalanceCopy])[0];
ok(keptV1.weaponBonusRollVersion===1&&keptV1.weaponBonuses?.[0].basisPoints===250,
  'Stat-specific retuning must not silently remove earlier minted rolled weapons');
const unversionedV1=normalizeCraftedGearInstances([{...preRebalanceCopy,weaponBonusRollVersion:undefined}])[0];
ok(unversionedV1.weaponBonusRollVersion===1&&unversionedV1.weaponBonuses?.[0].basisPoints===250,
  'Older draft weapon rolls without an explicit version must use the prior table');
const unrolled:CraftedGearInstance={...copy,weaponBonuses:undefined};
ok(!normalizeCraftedGearInstances([unrolled])[0].weaponBonuses,'Old weapon remains unchanged and receives no fabricated attributes');
const withInstance=(record:CraftedGearInstance,selectedId=record.id):GameState=>({
  ...state,account:{...state.account,craftedGearInstances:[record]},
  character:{...state.character!,equipment:{...state.character!.equipment,weapon:t5},
    equipmentInstanceIds:{...state.character!.equipmentInstanceIds,weapon:selectedId}},
});
const without=withInstance(unrolled),withBonus=withInstance(normalized);
const oldStats=activeEquipmentBuildStats(without),newStats=activeEquipmentBuildStats(withBonus);
for(const roll of normalized.weaponBonuses!){
  close(newStats[roll.stat]-oldStats[roll.stat],roll.basisPoints/10000,
    'Only the equipped exact copy contributes its weapon bonus');
}
// A shared-bank transfer changes the holding character, not the original Forge receipt.
const transferred:GameState={
  ...withBonus,
  character:{...withBonus.character!,id:'SECOND_CHARACTER_ON_SAME_ACCOUNT',
    equipment:{...withBonus.character!.equipment,weapon:t5},
    equipmentInstanceIds:{...withBonus.character!.equipmentInstanceIds,weapon:normalized.id}},
};
// Exercise the actual exact-copy bank -> pouch -> equip reducers, not just a
// synthetic equipped marker. The original crafter remains unchanged.
const banking:GameState={
  ...transferred,character:{...transferred.character!,level:999,
    equipment:{...state.character!.equipment},
    equipmentInstanceIds:{}},
  bank:{...transferred.bank,stacks:[{itemId:t5,quantity:1,instanceId:normalized.id}]},
};
const fromBank=moveCraftedGearInstance(banking,normalized.id,'equipment_pouch');
// Compare & Swap must project the same exact receipt successfully for the recipient.
const preview=previewEquipment(fromBank,t5,normalized.id,'equipment_pouch');
ok(preview.character?.equipmentInstanceIds?.weapon===normalized.id,
  'Shared-bank recipient must be able to preview the weapon by exact instance ID');
const afterEquip=equipCraftedGearInstance(fromBank,normalized.id);
ok(JSON.stringify(preview.character?.equipmentInstanceIds)===JSON.stringify(afterEquip.character?.equipmentInstanceIds),
  'Comparison and actual equip must agree on the selected weapon');
const staleStorage:GameState={...fromBank,
  character:{...fromBank.character!,equipmentPouch:{...fromBank.character!.equipmentPouch!,stacks:[]}}};
let rejectedStale=false;
try{previewEquipment(staleStorage,t5,normalized.id,'equipment_pouch');}catch{rejectedStale=true;}
ok(rejectedStale,'The inspector must reject a forged or stale storage marker');
const deposited=afterEquip.account.craftedGearInstances?.find(row=>row.id===normalized.id);
ok(deposited?.ownerCharacterId===owner,
  'Moving and equipping an exact copy must preserve the original creator');
ok(afterEquip.character?.equipmentInstanceIds?.weapon===normalized.id,
  'The banked copy must equip by its original stable receipt');
const inheritedRolls=equippedWeaponBonusStats(afterEquip);
ok(normalized.ownerCharacterId!==transferred.character!.id,
  'Cross-character fixture retains original crafter identity');
for(const bonus of normalized.weaponBonuses!)
  close(inheritedRolls[bonus.stat]??0,bonus.basisPoints/10_000,
    'Shared-bank recipient must benefit from the exact equipped copy');
// Unequipping removes the stat effect, but keeps the exact forged receipt and
// its versioned rolls in equipment storage through an ordinary save round-trip.
const unequipped=unequipCraftedGearInstance(afterEquip,normalized.id);
ok(Object.keys(equippedWeaponBonusStats(unequipped)).length===0,
  'Unequipping a rolled weapon immediately removes its combat modifiers');
const reloaded=JSON.parse(JSON.stringify(unequipped)) as GameState;
const persisted=reloaded.account.craftedGearInstances?.find(row=>row.id===normalized.id);
ok(persisted?.weaponBonusRollVersion===WEAPON_BONUS_ROLL_VERSION
  &&JSON.stringify(persisted?.weaponBonuses)===JSON.stringify(normalized.weaponBonuses),
  'Saved state must preserve the exact weapon roll version and both attributes');
const restored=equipCraftedGearInstance(reloaded,normalized.id);
for(const bonus of normalized.weaponBonuses!)
  close(equippedWeaponBonusStats(restored)[bonus.stat]??0,bonus.basisPoints/10_000,
    'Re-equipping after a save must restore the original weapon bonuses');
ok(Object.keys(equippedWeaponBonusStats(withInstance(normalized,'nonexistent-copy'))).length===0,
  'Wrong or missing equipped receipt must not grant another weapon bonus');
ok(Object.keys(equippedWeaponBonusStats({...withBonus,character:{...withBonus.character!,equipmentInstanceIds:{}}})).length===0,
  'An untagged legacy equipped weapon must not inherit a newer copy roll');
ok(normalizeCraftedGearInstances([{...copy,weaponBonuses:[{stat:'potency',basisPoints:9999}]}])[0].weaponBonuses===undefined,
  'Invalid persisted bonus values fail closed');
const tampered:CraftedGearInstance={...normalized,weaponBonuses:[{stat:'critRate',basisPoints:9999}]};
const noBonus=equippedWeaponBonusStats(withInstance(tampered));
ok(Object.keys(noBonus).length===0,'Invalid persisted values cannot grant a combat bonus');
const manyUnrelated=Array.from({length:350},(_,index)=>({
  ...unrolled,id:`unrelated-${index}`,sourceReceiptKey:`unrelated-receipt-${index}`,
}));
const crowded:GameState={...withBonus,account:{...withBonus.account,craftedGearInstances:[...manyUnrelated,normalized]}};
ok(JSON.stringify(equippedWeaponBonusStats(crowded))===JSON.stringify(equippedWeaponBonusStats(withBonus)),
  'Exact-copy bonus calculation must ignore unrelated crafted equipment');

const atCopyCap=Array.from({length:TARGET_CRAFTED_GEAR_COPIES_PER_ITEM},(_,index)=>({
  instance:{...unrolled,id:`old-copy-${index}`,sourceReceiptKey:`old-receipt-${index}`},
  location:'inventory' as const,holderCharacterId:owner,ownershipVerified:true,protectionsVerified:true,
  locked:false,favorite:false,savedLoadout:false,
}));
const careful=planCraftedGearRetention(atCopyCap,normalized,'keep_best_seven');
ok(careful.action==='manual_review'&&careful.reason==='weapon_bonus_choice',
  'The auto-sell policy must never discard a rolled weapon based on quality alone');

// Integrated post-merge contract: rolled gear transferred through shared Bank is
// still an exact copy, and permanent socketed gems are destroyed on manual salvage.
const socketedRoll:CraftedGearInstance={...normalized,enhancement:{
  ...normalized.enhancement,rank:1,statGemId:'WARD_SHARD',gemIds:['WARD_SHARD'],
}};
const transferredSocketed:GameState={...fromBank,account:{
  ...fromBank.account,craftedGearInstances:[socketedRoll],
}};
const salvagedSocketed=disposeCraftedGearInstance(transferredSocketed,normalized.id,'salvage');
ok(!salvagedSocketed.account.craftedGearInstances?.some(row=>row.id===normalized.id),
  'Salvaging a transferred rolled weapon must consume its exact Forge receipt');
ok(!salvagedSocketed.character?.equipmentPouch?.stacks.some(row=>row.instanceId===normalized.id),
  'Salvaging the transferred weapon must destroy its physical pouch copy');
ok(!salvagedSocketed.inventory.stacks.some(row=>row.itemId==='WARD_SHARD')
  &&!salvagedSocketed.bank.stacks.some(row=>row.itemId==='WARD_SHARD')
  &&!salvagedSocketed.account.gemPouch?.stacks.some(row=>row.itemId==='WARD_SHARD'),
  'Permanent socketed gem must not be refunded by salvage after Bank transfer');
ok(Object.keys(equippedWeaponBonusStats(salvagedSocketed)).length===0,
  'Destroyed rolled weapons must not leave active bonus stats');



ok(normalizeCraftedGearInstances([{id:'gear:x:retired',itemId:'RETIRED_WEAPON_ID',ownerCharacterId:'x',weaponBonuses:[{stat:'armor',basisPoints:200}]}]).length===0,
 'Receipts for retired catalog items must normalize away without throwing');
for(const recipe of V33_EQUIPMENT_RECIPES.slice(0,60)){
 const draft=draftCraftedGearInstance({itemId:recipe.output.itemId,ownerCharacterId:'c',jobId:'version-'+recipe.id,createdAtMs:1,roll:.5});
 ok(Boolean(draft.weaponBonuses?.length)===(draft.weaponBonusRollVersion!==undefined),
  'Roll version must be stamped exactly when bonuses exist: '+recipe.output.itemId);
}

console.log('PASS: T1–T9 seven-stat weapon rolls, legacy receipts, exact-copy transfer and salvage');

// v9 reintroduces the two mitigation stats without changing existing ranges.
for(const tier of [1,2,3,4,5,7,9])for(const rarity of ['common','uncommon','rare','epic','legendary','mythic'] as const){
 for(const stat of ['ward','penetration'] as const){ok(weaponBonusRange(tier,stat,9,rarity),'v9 range '+tier+' '+stat);ok(!weaponBonusRange(tier,stat,8,rarity),'v8 range remains excluded');}
 for(const stat of ['maxHp','armor','critRate','critDamage','accuracy','evasion','haste','abilityDamage','healingPower'] as const)ok(JSON.stringify(weaponBonusRange(tier,stat,8,rarity))===JSON.stringify(weaponBonusRange(tier,stat,9,rarity)),'legacy range parity '+stat);
}

// Speed is one stat in combat too. A roll minted under the Haste key and one minted under
// the retired Evasion key do exactly the same thing: attack speed plus a quarter as much dodge.
{
 const speedStats=(stat:'haste'|'evasion')=>{
  for(const rarity of ['common','uncommon','rare','epic','legendary','mythic'] as const){
   const range=weaponBonusRange(5,stat,9,rarity),filler=weaponBonusRange(5,'critRate',9,rarity);if(!range||!filler)continue;
   // A T5 weapon carries two bonuses; Crit Rate fills the second slot and touches neither Speed value.
   const record=normalizeCraftedGearInstances([{...normalized,weaponBonusRollVersion:9,weaponBonuses:[{stat,basisPoints:range[0]},{stat:'critRate',basisPoints:filler[0]}]} as CraftedGearInstance])[0];
   if(record.weaponBonuses?.length===2)return {value:range[0]/10_000,stats:equippedWeaponBonusStats(withInstance(record)),build:activeEquipmentBuildStats(withInstance(record))};
  }
  throw new Error('no valid v9 '+stat+' receipt for the T5 weapon');
 };
 const base=activeEquipmentBuildStats(without);
 for(const stat of ['haste','evasion'] as const){
  const row=speedStats(stat);
  close(row.stats.haste??0,row.value,'A '+stat+'-keyed Speed roll grants its full value as attack speed');
  close(row.stats.evasion??0,row.value*.25,'A '+stat+'-keyed Speed roll grants a quarter of its value as dodge');
  close(row.build.haste-base.haste,row.value,'The build total receives '+stat+'-keyed Speed as attack speed');
  close(row.build.evasion-base.evasion,row.value*.25,'The build total receives '+stat+'-keyed Speed as dodge');
 }
}
console.log('PASS: Haste- and Evasion-keyed rolls are one Speed stat in combat');

// Ability Power is one stat too: whichever key and version minted it, a roll raises ability
// damage and healing (and with them shields) by its full value.
{
 const base=activeEquipmentBuildStats(without);
 for(const [stat,version] of [['abilityDamage',9],['healingPower',9],['abilityDamage',11]] as const){
  let checked=false;
  for(const rarity of ['common','uncommon','rare','epic','legendary','mythic'] as const){
   const range=weaponBonusRange(5,stat,version,rarity),filler=weaponBonusRange(5,'critRate',version,rarity);if(!range||!filler)continue;
   const record=normalizeCraftedGearInstances([{...normalized,weaponBonusRollVersion:version,weaponBonuses:[{stat,basisPoints:range[0]},{stat:'critRate',basisPoints:filler[0]}]} as CraftedGearInstance])[0];
   if(record.weaponBonuses?.length!==2)continue;
   const build=activeEquipmentBuildStats(withInstance(record)),value=range[0]/10_000;
   close(build.abilityDamage-base.abilityDamage,value,'v'+version+' '+stat+' roll must raise ability damage');
   close(build.healingPower-base.healingPower,value,'v'+version+' '+stat+' roll must raise healing and co-op shields');
   checked=true;break;
  }
  ok(checked,'no valid v'+version+' '+stat+' receipt for the T5 weapon');
 }
}
console.log('PASS: every Ability Power roll boosts damage, healing and shields');

// One curve for all Speed: full value to 20% nominal, half above, capped at 50%, and the
// order in which gear and tree Speed are added cannot change the total.
{
 const {speedFromNominalV2,treeSpeedDeltaV2}=require('../src/core/stat-tree-stat-projection-v2') as typeof import('../src/core/stat-tree-stat-projection-v2');
 close(speedFromNominalV2(.12),.12,'Speed below the knee is worth its full value');
 close(speedFromNominalV2(.20),.20,'The knee sits at 20%');
 close(speedFromNominalV2(.30),.25,'Speed above 20% is worth half');
 close(speedFromNominalV2(2),.50,'Speed never exceeds 50%');
 for(const [gear,tree] of [[.05,.10],[.18,.10],[.26,.08],[.40,.40]] as const)
  close(speedFromNominalV2(gear)+treeSpeedDeltaV2(gear,tree),speedFromNominalV2(gear+tree),'Gear and tree Speed share one curve at '+gear+'+'+tree);
}
console.log('PASS: every Speed source reads through one diminishing curve');
