import {EQUIPMENT_SETS} from '../src/content/equipment-sets';
import {itemDef} from '../src/content/items';
import {draftCraftedGearInstance} from '../src/core/crafted-gear-instances';
import {createCharacter,effectiveStats,newGame} from '../src/core/game';
import {activeEquipmentBuildStats,activeEquipmentSetRuntime,equipmentSetBonusCoverage,isLiveSixPieceBonus,equipmentSetCombatModifiers,equipmentSetStaticStatsForCount,parseEquipmentSetStaticBonus} from '../src/core/equipment-set-runtime';
import {itemInspectModel} from '../src/core/item-inspect';
import {equipmentBonusConfig,equipmentBonusRange,type EquipmentBonusRollVersion} from '../src/core/equipment-bonus-rolls';
import {weaponBonusConfig,weaponBonusRange,type WeaponBonusRollVersion} from '../src/core/weapon-bonus-rolls';
import {EQ2_SHARED_OFFHAND_CANDIDATES} from '../src/content/equipment-v2-shared-offhand-contract';
import type {CraftedGearInstance,GameState} from '../src/core/types';

function ok(value:unknown,message:string){if(!value)throw new Error(message)}
function close(actual:number,expected:number,message:string){if(Math.abs(actual-expected)>0.000001)throw new Error(message+' · expected '+expected+', got '+actual)}
function withSetPieces(state:GameState,setId:string,count:number){
  const set=EQUIPMENT_SETS.find(row=>row.id===setId);if(!set||!state.character)throw new Error('Missing test set');
  const equipment={...state.character.equipment};
  for(const id of set.itemIds.slice(0,count)){const item=itemDef(id);if(!item.slot)throw new Error('Set piece without slot');equipment[item.slot]=id;}
  return {...state,character:{...state.character,equipment}};
}

const coverage=equipmentSetBonusCoverage();
ok(coverage.setCount===162,'Expected all 162 shipped V33 sets in runtime coverage');
ok(coverage.unsupportedStatic.length===0,'Every early 2/4/6/8/10 and later 2/4/8/10 bonus must parse: '+coverage.unsupportedStatic.slice(0,3).join(' | '));

ok(EQUIPMENT_SETS.filter(row=>/^T[1-4]$/.test(row.tier)&&isLiveSixPieceBonus(row)).length===72,'All 72 T1–T4 six-piece bonuses must be always-on');
ok(EQUIPMENT_SETS.filter(row=>/^T[5-9]$/.test(row.tier)&&isLiveSixPieceBonus(row)).length===0,'T5+ conditional hooks must not be treated as static');
const oathbound=EQUIPMENT_SETS.find(row=>row.id==='T1_001');if(!oathbound)throw new Error('Missing Oathbound Rampart');
const parsed=parseEquipmentSetStaticBonus('Full Set Mastery: +3% Armor and +2% Tenacity.');
close(parsed.armor??0,.03,'Parser must read the first stat in a multi-stat bonus');
close(parsed.tenacity??0,.02,'Parser must read the second stat in a multi-stat bonus');

const at2=equipmentSetStaticStatsForCount(oathbound,2);
close(at2.maxHp,.03,'Oathbound 2pc must grant +3% Max HP');
close(at2.armor,0,'Oathbound 4pc must remain locked at 2 pieces');

const at4=equipmentSetStaticStatsForCount(oathbound,4);
close(at4.maxHp,.03,'Oathbound 2pc persists at 4 pieces');
close(at4.armor,.04,'Oathbound 4pc must grant +4% Armor');

const at6=equipmentSetStaticStatsForCount(oathbound,6);
close(at6.maxHp,.03,'6pc preserves the earlier Max HP bonus');
close(at6.armor,.04,'6pc preserves the earlier Armor bonus');
close(at6.ward,.02,'6pc adds its live Ward bonus in all combat');

const at8=equipmentSetStaticStatsForCount(oathbound,8);
close(at8.maxHp,.06,'Oathbound 8pc must stack another +3% Max HP');

const at10=equipmentSetStaticStatsForCount(oathbound,10);
close(at10.armor,.07,'Oathbound 10pc must stack +3% Armor on the 4pc bonus');
close(at10.tenacity,.02,'Oathbound 10pc must grant +2% Tenacity');

let state=createCharacter(newGame(0),'IRONWARDEN','Set Runtime','male');
const base=effectiveStats(state);
state=withSetPieces(state,'T1_001',2);
const runtime2=activeEquipmentSetRuntime(state),stats2=effectiveStats(state);
ok(runtime2.activeSets[0]?.activeThresholds.join(',')==='2','Exactly the 2pc threshold should be active at two pieces');
close(runtime2.stats.maxHp,.03,'Live runtime must expose Oathbound 2pc Max HP');
ok(stats2.hp>base.hp,'Live effective stats must include set Max HP');

state=withSetPieces(state,'T1_001',6);
const runtime6=activeEquipmentSetRuntime(state);
ok(runtime6.activeSets[0]?.activeThresholds.join(',')==='2,4,6','6pc threshold should appear in active threshold state');
ok(runtime6.activeSets[0]?.sixPieceStatus==='active','Early 6pc must be active in the character runtime');
close(runtime6.stats.ward,.02,'Early 6pc bonus must contribute to equipped combat stats');
ok(runtime6.activeSets[0]?.sixPieceText===oathbound.sixPiece,'6pc hook must preserve the exact authored catalog text');

state=withSetPieces(state,'T1_001',10);
const runtime10=activeEquipmentSetRuntime(state),stats10=effectiveStats(state);
ok(runtime10.activeSets[0]?.activeThresholds.join(',')==='2,4,6,8,10','Full V33 threshold chain must activate at ten pieces');
close(runtime10.stats.maxHp,.06,'Full Oathbound runtime must include both Max HP thresholds');
close(runtime10.stats.armor,.07,'Full Oathbound runtime must include both Armor thresholds');
close(runtime10.stats.tenacity,.02,'Full Oathbound runtime must include Tenacity mastery');
close(stats10.armor??0,.07,'Effective stats must surface live Armor');
close(stats10.tenacity??0,.02,'Effective stats must surface live Tenacity');
// Internal native preview must preserve all existing set thresholds, and
// apply the additional native multiplier once, not replace the set bonus.
const setBaseline=effectiveStats(state,undefined,undefined,{});
const withNative=effectiveStats(state,undefined,undefined,{max_hp_pct:.05,defense_pct:.03,ward_pp:.02});
ok(setBaseline.hp===stats10.hp&&setBaseline.defense===stats10.defense,'Empty native preview preserves set HP and Defense exactly');
ok(withNative.hp>setBaseline.hp&&Math.abs(withNative.hp-Math.ceil(setBaseline.hp*1.05))<=2,'Native HP stacks once with live set HP, allowing existing ceiling stages');
close(withNative.defense,setBaseline.defense*1.03,'Native Defense multiplies existing set Defense once');
close(withNative.armor,(1+.07)*1.03-1,'Armor display includes both set and native bonuses');
close(withNative.ward,Math.min(1,setBaseline.ward+.02),'Ward retains live set and mastery contributions');
close(withNative.tenacity,setBaseline.tenacity,'Native Defense does not replace unrelated set Tenacity');

const t5Set=EQUIPMENT_SETS.find(row=>row.id==='T5_001');if(!t5Set)throw new Error('Missing T5_001 set');
let t5State=createCharacter(newGame(0),'IRONWARDEN','No Fixed Affixes','male');
t5State=withSetPieces(t5State,'T5_001',10);
const t5Runtime=activeEquipmentSetRuntime(t5State);
const t5Build=activeEquipmentBuildStats(t5State);
ok(t5Runtime.activeSets[0]?.sixPieceStatus==='trigger-hook-pending','T5 conditional 6pc remains pending');
close(t5Build.haste,t5Runtime.stats.haste,'T5 Gloves must not add fixed Haste beyond set bonuses');
close(t5Build.critRate,t5Runtime.stats.critRate,'T5 Amulet must not add fixed Crit Rate beyond set bonuses');
close(t5Build.evasion,t5Runtime.stats.evasion,'T5 Boots must not add fixed Evasion beyond set bonuses');
const t5Combat=equipmentSetCombatModifiers(t5State);
close(t5Combat.speedMultiplier,1+t5Runtime.stats.haste,'T5 combat speed must derive only from legitimate build bonuses');
close(t5Combat.incomingDamageMultiplier,Math.max(.5,(1-t5Runtime.stats.ward)*(1-t5Runtime.stats.evasion)),'T5 mitigation must not include a fixed Boots bonus');
for(const slot of ['gloves','amulet','boots'] as const){
  const itemId=t5Set.itemIds.find(id=>itemDef(id).slot===slot);
  if(!itemId)throw new Error('Missing T5 '+slot);
  ok(!itemInspectModel(t5State,itemId).effectLines.some(line=>line.includes('T5 forged affix')),
    'T5 '+slot+' inspection must not advertise a retired fixed bonus');
}

const glovesId=t5Set.itemIds.find(itemId=>itemDef(itemId).slot==='gloves');
ok(glovesId,'Missing T5 gloves');
const copy=draftCraftedGearInstance({itemId:glovesId!,ownerCharacterId:t5State.character!.id,jobId:'t5-set-random-gloves',createdAtMs:1,roll:.45});
ok(copy.equipmentBonuses?.length===2,'T5 gloves now get two role-based rolls, not fixed Haste');
const rolledState:GameState={...t5State,account:{...t5State.account,craftedGearInstances:[copy]},
  character:{...t5State.character!,equipmentInstanceIds:{gloves:copy.id}}};
const rolledStats=activeEquipmentBuildStats(rolledState);
for(const bonus of copy.equipmentBonuses!)
  close(rolledStats[bonus.stat]-t5Build[bonus.stat],bonus.basisPoints/10_000,
    'Equipped exact T5 receipt must contribute only its genuine randomized stats');
const rolledCombat=equipmentSetCombatModifiers(rolledState);
close(rolledCombat.speedMultiplier,1+rolledStats.haste,'Random Haste must reach combat speed when rolled');
close(rolledCombat.stats.critRate,rolledStats.critRate,'Random Crit Rate must reach combat crit when rolled');
close(rolledCombat.stats.evasion,rolledStats.evasion,'Random Evasion must reach combat dodge when rolled');



{
 const base=createCharacter(newGame(0),'BASTION','Retired Item');
 const retired:GameState={...base,character:{...base.character!,equipment:{...base.character!.equipment,ring:'RETIRED_RING_ID'}}};
 ok(Array.isArray(activeEquipmentSetRuntime(retired).activeSets),'Unknown equipped item ids must not break set runtime');
}

// Ability Power is one stat on both axes. v11 retired healingPower from the mint pool,
// so an Ability Power roll that only raised damage would heal for nothing; and a v10
// Healing Power receipt now reads "Ability Power", so it must raise damage too. Both
// directions, every receipt version, weapons included, exactly as Haste/Evasion -> Speed.
{
 const AP=['abilityDamage','healingPower','potency'] as const;
 /** A receipt that really normalizes: cfg.count rolls, each at the low end of its own range. */
 const equip=(itemId:string,version:EquipmentBonusRollVersion,target:'abilityDamage'|'healingPower')=>{
  const item=itemDef(itemId),slot=item.slot!;
  const weapon=slot==='weapon';
  const cfg=weapon?weaponBonusConfig(itemId,'common',version as WeaponBonusRollVersion):equipmentBonusConfig(itemId,'common',version);
  if(!cfg)throw new Error('No v'+version+' bonus config for '+itemId);
  const range=(stat:typeof cfg.pool[number])=>weapon
   ?weaponBonusRange(cfg.tier,stat,version as WeaponBonusRollVersion,'common')
   :equipmentBonusRange(cfg.tier,stat,slot,'common',version);
  // The target leads, which is also what a v8 shared-offhand receipt requires of its preferred stat.
  const stats=[target,...cfg.pool.filter(stat=>stat!==target&&!AP.includes(stat as typeof AP[number]))].slice(0,cfg.count);
  if(stats.length!==cfg.count)throw new Error('Cannot fill '+cfg.count+' rolls for '+itemId);
  const rolls=stats.map(stat=>{const r=range(stat);if(!r)throw new Error('No range for '+stat);return {stat,basisPoints:r[0]}});
  const value=rolls[0].basisPoints/10_000;
  const base=createCharacter(newGame(0),'DAWNKEEPER','Ability Power');
  const character={...base.character!,equipment:{...base.character!.equipment,[slot]:itemId}};
  const receipt:CraftedGearInstance={id:'ap-receipt',itemId,ownerCharacterId:character.id,rarity:'common',createdAtMs:1,locked:false,
   acquireSource:'craft',sourceReceiptKey:'ap-receipt',enhancement:{rank:0,failures:0,gemIds:[]},
   ...(weapon?{weaponBonuses:rolls,weaponBonusRollVersion:version as WeaponBonusRollVersion}:{equipmentBonuses:rolls,equipmentBonusRollVersion:version})};
  const without:GameState={...base,character};
  const with_:GameState={...base,character:{...character,equipmentInstanceIds:{[slot]:receipt.id}},
   account:{...base.account,craftedGearInstances:[receipt]}};
  return {value,without,with_};
 };
 const grantsBoth=(itemId:string,version:EquipmentBonusRollVersion,target:'abilityDamage'|'healingPower',label:string)=>{
  const {value,without,with_}=equip(itemId,version,target);
  const before=activeEquipmentBuildStats(without),after=activeEquipmentBuildStats(with_);
  close(after.abilityDamage-before.abilityDamage,value,label+' must grant Ability Power to skill damage');
  close(after.healingPower-before.healingPower,value,label+' must grant Ability Power to healing and shielding');
  const combat=equipmentSetCombatModifiers(with_);
  close(combat.abilityDamageMultiplier,1+after.abilityDamage,label+' must reach the combat damage multiplier');
  close(combat.healingPowerMultiplier,1+after.healingPower,label+' must reach the combat healing multiplier');
 };

 // Equipment: the live v11 mint, and a v10 receipt whose Healing Power roll now reads Ability Power.
 const apChest=EQUIPMENT_SETS.flatMap(set=>set.itemIds).find(id=>{
  const item=itemDef(id);
  return item.type==='gear'&&item.slot==='chest'&&!!equipmentBonusConfig(id,'common',11);
 });
 ok(apChest,'Expected a chest piece that mints v11 bonus rolls');
 grantsBoth(apChest!,11,'abilityDamage','A v11 equipment Ability Power roll');
 grantsBoth(apChest!,10,'healingPower','A v10 equipment Healing Power roll');

 // Weapons had no Ability Power healing at all before the merge was moved into addRolledBonus.
 const apWeapon=EQUIPMENT_SETS.flatMap(set=>set.itemIds).find(id=>{
  const item=itemDef(id);
  return item.type==='gear'&&item.slot==='weapon'&&!!weaponBonusConfig(id,'common',11);
 });
 ok(apWeapon,'Expected a weapon that mints v11 bonus rolls');
 grantsBoth(apWeapon!,11,'abilityDamage','A v11 weapon Ability Power roll');

 // The v8 shared offhand used to take its healing from a special case at the call site.
 // Unified in addRolledBonus, the healer's relic must be granted it once, not twice.
 const relic=EQ2_SHARED_OFFHAND_CANDIDATES.find(piece=>piece.preferredStat==='abilityDamage');
 ok(relic,'Expected a shared offhand whose preferred stat is Ability Power');
 grantsBoth(relic!.id,8,'abilityDamage','A v8 shared-offhand Ability Power roll');
}

console.log('PASS: set bonuses reach combat, T5 fixed slot affixes are absent, and T5+ 6pc stays pending');
