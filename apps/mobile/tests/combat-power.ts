import {createCharacter,newGame,effectiveStats} from '../src/core/game';
import {combatPowerRating,MAX_COMPANION_COMBAT_POWER_SHARE,redistributeCompanionCombatPower} from '../src/core/combat-power';
import {unlockCombatCompanion,equipCombatCompanion} from '../src/core/combat-companions';
import {equal,ok} from './account-test-helpers';
import {confirmedTreeDisplayEffectsV2} from '../src/core/stat-tree-stat-projection-v2';
import {equipmentScreenModel} from '../src/core/equipment-screen';

const oldSplit=redistributeCompanionCombatPower(7500,2500);
equal(oldSplit.total,10000,'reweighting must never change total Combat Power');
equal(oldSplit.player,8200,'a 25% companion share redistributes 7% to personal power');
equal(oldSplit.companion,1800,'a 25% companion share becomes 18%');
equal(oldSplit.reallocated,700,'the full reduction is allocated back to personal power');
equal(redistributeCompanionCombatPower(8500,1500).reallocated,0,'lower companion shares must stay untouched');

let state=createCharacter(newGame(0),'IRONWARDEN','Power Test');
const bare=combatPowerRating(state);
ok(bare.total>0,'a character must have a positive Combat Power score');
equal(bare.companion,0,'an unequipped companion must not add Combat Power');
state=equipCombatCompanion(unlockCombatCompanion(state,'UNIT_001',0),'UNIT_001');
const withCompanion=combatPowerRating(state);
ok(withCompanion.companion>0,'an equipped companion must contribute to Combat Power');
ok(withCompanion.total>bare.total,'Combat Power must increase with a combat companion');
equal(withCompanion.rows.map(row=>row.id).join(','),withCompanion.rows.some(row=>row.id==='allocation')?'base,build,passives,allocation,companion':'base,build,passives,companion','the rating must expose its full breakdown');
ok(withCompanion.companion<=Math.floor(withCompanion.total*MAX_COMPANION_COMBAT_POWER_SHARE),'equipped companion share must not exceed 18%');
equal(withCompanion.player+withCompanion.companion,withCompanion.total,'personal and companion shares must reconcile');
equal(withCompanion.rows.reduce((total,row)=>total+row.value,0),withCompanion.total,
 'Combat Power source rows must reconcile without estimating passive percentages');
const boosted={...state,account:{...state.account,combatCompanionProgress:{...state.account.combatCompanionProgress,UNIT_001:{...state.account.combatCompanionProgress!['UNIT_001'],level:70,ascensionTier:3 as const,bondLevel:10}}}};
const boostedPower=combatPowerRating(boosted);
ok(boostedPower.rows.some(row=>row.id==='allocation'),'high-level companions should reallocate excess rating to personal power');
equal(boostedPower.companion,Math.floor(boostedPower.total*MAX_COMPANION_COMBAT_POWER_SHARE),'high-level companions must use the exact cap');
equal(boostedPower.rows.reduce((sum,row)=>sum+row.value,0),boostedPower.total,'redistributed source rows must reconcile');
const noGear={...state,character:{...state.character!,equipment:{}}};
const noGearPower=combatPowerRating(noGear);
ok(withCompanion.player>=noGearPower.player,'Equipped gear must not reduce the personal Combat Power rating');
equal(noGearPower.rows.find(row=>row.id==='build')?.value,0,
 'No equipment means no gear/set/gem build contribution');

console.log('PASS: Combat Power rating reweights companion to at most 18%, preserves total, and reconciles breakdown');

const original=JSON.stringify(state);
const baselineStats=effectiveStats(state);
equal(JSON.stringify(effectiveStats(state,{})),JSON.stringify(baselineStats),'empty tree must preserve all existing stats');
equal(JSON.stringify(effectiveStats(state,{attackFlat:0})),JSON.stringify(baselineStats),'zero allocation must preserve all existing stats');
equal(JSON.stringify(combatPowerRating(state,{})),JSON.stringify(withCompanion),'empty tree must preserve CP and breakdown');
const effects={attackFlat:10,maxHpFlat:20,defenseFlat:5};
const projected=effectiveStats(state,effects);
equal(projected.attack,baselineStats.attack+10,'confirmed tree adds attack exactly once');
equal(projected.hp,Math.ceil(baselineStats.hp+20),'confirmed tree adds HP exactly once');
equal(projected.defense,baselineStats.defense+5,'confirmed tree adds defense exactly once');
const treeRating=combatPowerRating(state,effects);
ok(treeRating.total>withCompanion.total,'positive primary stats increase CP');
ok((treeRating.rows.find(row=>row.id==='stat_tree')?.value??0)>0,'tree gains attributed separately');
equal(treeRating.rows.reduce((sum,row)=>sum+row.value,0),treeRating.total,'tree and companion rows reconcile');
equal(JSON.stringify(state),original,'confirmed stats are a pure projection, not a save mutation');
let rejected=false;try{effectiveStats(state,{unknownStat:1});}catch{rejected=true;}
ok(rejected,'unknown server effect key is rejected');
console.log('PASS: confirmed tree stat and CP projection, zero allocation parity and save immutability');

const displayScope={accountId:'owner',characterId:state.character!.id,gameRevision:7};
const display={...displayScope,buildRevision:3,effects};
const readback=confirmedTreeDisplayEffectsV2(display,displayScope);
ok(readback,'same revision authenticated projection accepted');
equal(equipmentScreenModel(state,readback).stats.attack,projected.attack,'character screen adds the same confirmed attack');
equal(equipmentScreenModel(state,readback).stats.maxHp,projected.hp,'character screen uses the projected max HP');
equal(equipmentScreenModel(state,readback).stats.defense,projected.defense,'character screen uses projected defense');
equal(combatPowerRating(state,readback).total,treeRating.total,'character screen CP uses the same effects');
for(const mismatch of [{...displayScope,accountId:'other'},{...displayScope,characterId:'other'},{...displayScope,gameRevision:8}]){
 equal(confirmedTreeDisplayEffectsV2(display,mismatch),undefined,'reject foreign or stale projection');
}
equal(confirmedTreeDisplayEffectsV2({...display,effects:{unknownStat:1}},displayScope),undefined,'reject malformed effects');
equal(confirmedTreeDisplayEffectsV2(null,displayScope),undefined,'empty server build has no tree effects');
equal(JSON.stringify(state),original,'display path does not alter saved base stats');
console.log('PASS revision-scoped character stat and CP readback');
