/** A companion on a scouting trip can be equipped, also by a saved build, and
 * assists right away. Trials, training and Ascension wait for its report. */
import assert from 'node:assert/strict';
import type {CharacterLoadoutPreset,GameState} from '../src/core/types';
import {createCharacter,newGame} from '../src/core/game';
import {companionCombatContribution,equipCombatCompanion,unlockCombatCompanion} from '../src/core/combat-companions';
import {assertCompanionCanAssist,assertCompanionIdle,claimCompanionTraining,companionAvailability,companionCanBeEquipped,recommendedCompanionTrialTeam} from '../src/core/companion-runtime';
import {applyCharacterLoadoutFullWithReport} from '../src/core/character-loadouts';
import {scoutingCompanionAvailability} from '../src/core/scouting-reservations';
import {ITEMS} from '../src/content/items';

const now=Date.UTC(2026,11,24),helmet=ITEMS.find(i=>i.type==='gear'&&i.slot==='helmet'&&i.classRestriction==='IRONWARDEN'&&(i.requiredLevel??1)<=1)!;
let base=createCharacter(newGame(now),'IRONWARDEN','Tester');
for(const id of ['UNIT_001','UNIT_002','UNIT_003'])base=unlockCombatCompanion(base,id,now);
base=equipCombatCompanion(base,'UNIT_001');
const preset=(over:Partial<CharacterLoadoutPreset>)=>({id:'loadout-1',slotIndex:0,name:'Away',classId:'IRONWARDEN',equipment:{helmet:helmet.id},companionId:'UNIT_002',createdAtMs:1,updatedAtMs:1,...over}) as CharacterLoadoutPreset;
base={...base,inventory:{...base.inventory,stacks:[...base.inventory.stacks,{itemId:helmet.id,quantity:1}]},character:{...base.character!,savedLoadouts:[preset({})]}};
const away=(state:GameState,ids:string[]):GameState=>({...state,scoutingCustody:{reservedCompanionIds:ids}});

// Status shown on every companion surface.
assert.deepEqual(companionAvailability(away(base,['UNIT_002']),'UNIT_002'),{status:'scouting',label:'On scouting trip'});
assert.equal(companionAvailability(away(base,['UNIT_002']),'UNIT_003').status,'available');
assert.equal(companionAvailability(base,'UNIT_002').status,'available','an unknown reservation changes nothing');
assert.equal(JSON.stringify(recommendedCompanionTrialTeam(away(base,['UNIT_002']),now)??'').includes('UNIT_002'),false);

// Free to equip while away; everything that needs the companion itself still refuses.
{
 const state=equipCombatCompanion(away(base,['UNIT_002']),'UNIT_002');
 assertCompanionCanAssist(state,'UNIT_002');assert.throws(()=>assertCompanionIdle(state,'UNIT_002'),/Companion is busy/);
 assert.equal(companionCanBeEquipped(state,'UNIT_002'),true);
 assert.ok(companionCombatContribution(state).contributionPct>0,'an equipped scouting companion shows and gives its assist');
 assert.equal(companionAvailability(state,'UNIT_002').status,'scouting','so Trials do not offer it, equipped or not');
 assert.equal(JSON.stringify(recommendedCompanionTrialTeam(state,now)??'').includes('UNIT_002'),false);
 assert.equal(companionCanBeEquipped(state,'UNIT_003'),true);assert.equal(companionCanBeEquipped(state,'UNIT_024'),false);
}
// A build puts the companion on in full and skips nothing.
{
 const report=applyCharacterLoadoutFullWithReport(away(base,['UNIT_002']),'loadout-1');
 assert.equal(report.skippedCompanionId,undefined);
 assert.equal(report.state.character!.equipment.helmet,helmet.id);
 assert.equal(report.state.character!.equippedCombatCompanionId,'UNIT_002');
 assert.equal(report.state.scoutingCustody?.skippedCompanionId,undefined);
}
// Only a companion on an old Sanctuary expedition is left out: the rest of the build applies and it is named.
{
 const state=structuredClone(base);
 state.account.companionAssignments=[{assignmentId:'a',companionIds:['UNIT_002'],status:'active'}] as unknown as GameState['account']['companionAssignments'];
 const report=applyCharacterLoadoutFullWithReport(state,'loadout-1');
 assert.equal(report.skippedCompanionId,'UNIT_002');assert.equal(report.state.character!.equipment.helmet,helmet.id);
 assert.equal(report.state.character!.equippedCombatCompanionId,'UNIT_001');
 assert.equal('scoutingCustody' in report.state,false);
 assert.equal(applyCharacterLoadoutFullWithReport(away(state,[]),'loadout-1').state.scoutingCustody?.skippedCompanionId,'UNIT_002','the server reads it from the transient field');
 assert.equal(companionCanBeEquipped(state,'UNIT_002'),false);
}
// Free companions and builds without one behave as before.
assert.equal(applyCharacterLoadoutFullWithReport(away(base,['UNIT_003']),'loadout-1').state.character!.equippedCombatCompanionId,'UNIT_002');
assert.equal(applyCharacterLoadoutFullWithReport(away({...base,character:{...base.character!,savedLoadouts:[preset({companionId:undefined})]}},['UNIT_002']),'loadout-1').state.character!.equippedCombatCompanionId,undefined);

// The scouting screen offers to take off the equipped companion only when that frees it for a trip.
{
 const home=equipCombatCompanion(base,'UNIT_001'),picker=(state:GameState,ids:string[])=>scoutingCompanionAvailability(state,[{companionIds:ids}]);
 assert.equal(picker(home,['UNIT_002']).releasable,'UNIT_001');
 assert.deepEqual([...picker(home,['UNIT_002']).busy].sort(),['UNIT_001','UNIT_002'],'an equipped companion still cannot be sent');
 const out=equipCombatCompanion(base,'UNIT_002');
 assert.equal(picker(out,['UNIT_002']).releasable,undefined,'taking off a companion that is already on a trip frees nobody');
 assert.equal(picker(out,['UNIT_002']).busy.has('UNIT_001'),false);
}
// Daily Companion XP goes to the companions at home.
{
 const ready=structuredClone(away(base,['UNIT_002']));ready.account.companionSanctuary={...ready.account.companionSanctuary!,trainingGroundLevel:1,lastTrainingClaimAtMs:now-86_400_000};
 const before=ready.account.combatCompanionProgress!,after=claimCompanionTraining(ready,now).account.combatCompanionProgress!;
 assert.notDeepEqual([after.UNIT_001.level,after.UNIT_001.xp],[before.UNIT_001.level,before.UNIT_001.xp]);
 assert.deepEqual([after.UNIT_002.level,after.UNIT_002.xp],[before.UNIT_002.level,before.UNIT_002.xp]);
}
console.log('Reserved scouting companion checks passed');
