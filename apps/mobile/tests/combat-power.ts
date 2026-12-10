import {createCharacter,newGame} from '../src/core/game';
import {earlyLevelBaseStatScale} from '../src/core/early-level-scaling';
import {classScaledPower,classScaledRating} from '../src/core/class-stat-identity';
import {characterTotalXpAtLevel,legacyCharacterLevelFromXp} from '../src/core/progression';
import {combatPowerRating,MAX_COMPANION_COMBAT_POWER_SHARE,redistributeCompanionCombatPower} from '../src/core/combat-power';
import {unlockCombatCompanion,equipCombatCompanion} from '../src/core/combat-companions';
import {equal,ok} from './account-test-helpers';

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

// The class-base breakdown uses the same primary-stat and derived Power rules
// as combat, while the independent rebased Combat Power level weight remains 17.
for(const level of [1,6,25,60]){
 const character={...state.character!,level,xp:characterTotalXpAtLevel(level),equipment:{},equipmentInstanceIds:{}};
 const fixture={...state,character};
 const scale=earlyLevelBaseStatScale(level),hp=Math.ceil(character.hp*scale),attack=character.attack*scale,defense=character.defense*scale;
 const power=Math.round(classScaledPower(character.classId,attack,defense,hp)+legacyCharacterLevelFromXp(character.xp)*2.5);
 const expected=Math.round(1.04*(classScaledRating(character.classId,attack,defense,hp)+power*4+level*17+.05*220+1.5*18+.84*45+.04*50+.05*150));
 const rating=combatPowerRating(fixture);
 equal(rating.rows.find(row=>row.id==='base')?.value,expected,'Class base rating matches combat Power at level '+level);
 equal(rating.rows.reduce((sum,row)=>sum+row.value,0),rating.total,'Corrected attribution preserves total at level '+level);
}

console.log('PASS: Combat Power rating reweights companion to at most 18%, preserves total, and reconciles breakdown');
