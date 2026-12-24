/** A companion away on a scouting trip cannot be equipped until its report is
 * collected. Saved builds that name it apply without it. */
import assert from 'node:assert/strict';
import type {CharacterLoadoutPreset,GameState} from '../src/core/types';
import {createCharacter,newGame} from '../src/core/game';
import {equipCombatCompanion,unlockCombatCompanion} from '../src/core/combat-companions';
import {claimCompanionTraining,companionAvailability,recommendedCompanionTrialTeam} from '../src/core/companion-runtime';
import {applyCharacterLoadoutFullWithReport,loadoutCompanionCandidates} from '../src/core/character-loadouts';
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

// The rest of the build applies, the current companion stays, the skipped one is named.
{
 const report=applyCharacterLoadoutFullWithReport(away(base,['UNIT_002']),'loadout-1');
 assert.equal(report.skippedCompanionId,'UNIT_002');
 assert.equal(report.state.character!.equipment.helmet,helmet.id);
 assert.equal(report.state.character!.equippedCombatCompanionId,'UNIT_001');
 assert.equal(report.state.scoutingCustody?.skippedCompanionId,'UNIT_002');
}
// The same for a companion on a Sanctuary expedition, which used to fail the whole build.
{
 const state=structuredClone(base);
 state.account.companionAssignments=[{assignmentId:'a',companionIds:['UNIT_002'],status:'active'}] as unknown as GameState['account']['companionAssignments'];
 const report=applyCharacterLoadoutFullWithReport(state,'loadout-1');
 assert.equal(report.skippedCompanionId,'UNIT_002');assert.equal(report.state.character!.equipment.helmet,helmet.id);
 assert.equal('scoutingCustody' in report.state,false);
}
// Free companions and builds without one behave as before.
assert.equal(applyCharacterLoadoutFullWithReport(away(base,['UNIT_003']),'loadout-1').state.character!.equippedCombatCompanionId,'UNIT_002');
assert.equal(applyCharacterLoadoutFullWithReport(away({...base,character:{...base.character!,savedLoadouts:[preset({companionId:undefined})]}},['UNIT_002']),'loadout-1').state.character!.equippedCombatCompanionId,undefined);

// The server asks for reservations only when a command could put a companion on.
assert.deepEqual(loadoutCompanionCandidates(base,{type:'loadout_apply',args:{id:'loadout-1'}}),['UNIT_002']);
assert.deepEqual(loadoutCompanionCandidates(base,{type:'loadout_apply',args:{id:'other'}}),[]);
assert.deepEqual(loadoutCompanionCandidates(base,{type:'start'}),[]);
const bound={...base,character:{...base.character!,activityLoadoutAutoSwitch:true,activityLoadoutBindings:[{category:'combat',presetId:'loadout-1'}]}} as unknown as GameState;
assert.deepEqual(loadoutCompanionCandidates(bound,{type:'start'}),['UNIT_002']);
assert.deepEqual(loadoutCompanionCandidates(bound,{type:'claim'}),[],'nothing queued, nothing to switch to');
assert.deepEqual(loadoutCompanionCandidates({...bound,character:{...bound.character!,equippedCombatCompanionId:'UNIT_002'}},{type:'start'}),[]);

// Daily Companion XP goes to the companions at home.
{
 const ready=structuredClone(away(base,['UNIT_002']));ready.account.companionSanctuary={...ready.account.companionSanctuary!,trainingGroundLevel:1,lastTrainingClaimAtMs:now-86_400_000};
 const before=ready.account.combatCompanionProgress!,after=claimCompanionTraining(ready,now).account.combatCompanionProgress!;
 assert.notDeepEqual([after.UNIT_001.level,after.UNIT_001.xp],[before.UNIT_001.level,before.UNIT_001.xp]);
 assert.deepEqual([after.UNIT_002.level,after.UNIT_002.xp],[before.UNIT_002.level,before.UNIT_002.xp]);
}
console.log('Reserved scouting companion checks passed');
