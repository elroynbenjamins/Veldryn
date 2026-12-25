/**
 * World Boss V112 — the build a player assigned to World Bosses is the build that fights.
 *
 * Real saves, the game's own loadout rules, and the production party compiler. Nothing here writes a save.
 */
import assert from 'node:assert/strict';
import {projectCharacter} from '../../../apps/mobile/src/core/account-roster';
import {saveCharacterLoadoutFull,setActivityLoadoutAutoSwitch,setActivityLoadoutBinding} from '../../../apps/mobile/src/core/character-loadouts';
import type {GameState} from '../../../apps/mobile/src/core/types';
import {worldBossBuildStateV112,worldBossCharacterIdsV112,worldBossPartyFromStateV112,worldBossPersonalPartyV113,spendWorldBossPersonalTonicsV113} from '../world-boss-live-v112';
import {fightWorldBossV112,worldBossPartyDigestV112,type WorldBossFrozenPartyV112} from '../../src/server/combat/v2/world-boss-fight-v112';
import type {WorldBossPersonalSetupV113} from '../../src/server/combat/v2/world-boss-service-v109';
import {wbAccountState} from './world-boss-fixtures-v112';

const ACCOUNT='00000000-0000-4000-8000-00000000aaaa';
const party=(state:GameState)=>worldBossPartyFromStateV112(ACCOUNT,state,1,worldBossCharacterIdsV112(state));
const worn=(state:GameState,id:string)=>Object.values(projectCharacter(state,id).character!.equipment).filter(Boolean).length;

/** The active character saves what it wears as build 1 for World Bosses, then takes it all off into the shared bank. */
function assignAndStrip(state:GameState,options:{autoSwitch?:boolean;keepInBank?:boolean}={}):GameState{
 let next=saveCharacterLoadoutFull(state,0,'World Boss',1);
 next=setActivityLoadoutBinding(next,'world_boss',0);
 next=setActivityLoadoutAutoSwitch(next,options.autoSwitch??true);
 const pieces=Object.values(next.character!.equipment).filter((id):id is string=>!!id);
 // One stack per item, as a real bank holds them.
 const stacks=next.bank.stacks.map(stack=>({...stack}));
 for(const itemId of options.keepInBank===false?[]:pieces){
  const held=stacks.find(stack=>stack.itemId===itemId&&stack.instanceId===undefined);
  if(held)held.quantity+=1;else stacks.push({itemId,quantity:1});
 }
 return {...next,character:{...next.character!,equipment:{}},bank:{...next.bank,stacks}};
}

const base=wbAccountState('hollowroot',[{classId:'IRONWARDEN'},{classId:'STONECALLER'}]);
const [tankId,rangerId]=worldBossCharacterIdsV112(base);
const dressed=party(base);

// 1. A character wearing nothing, with its World Boss build in the bank, fights in that build.
{
 const state=assignAndStrip(structuredClone(base));
 assert.equal(worn(state,tankId),0);
 const before=JSON.stringify(state);
 const fighters=party(state);
 assert.equal(fighters[0].combatPower,dressed[0].combatPower,'the assigned build fights, not the bare character');
 assert.deepEqual(fighters[0].actor,dressed[0].actor);
 assert.deepEqual(fighters[1].actor,dressed[1].actor,'a character with nothing assigned fights as it stands');
 assert.equal(JSON.stringify(state),before,'the save is not changed');
 assert.equal(worldBossBuildStateV112(state).presetId!==null,true);
}
// 2. Automatic switching off: what is worn fights.
{
 const state=assignAndStrip(structuredClone(base),{autoSwitch:false});
 const fighters=party(state);
 assert.ok(fighters[0].combatPower<dressed[0].combatPower,'bare when the player switched automatic assignment off');
 assert.equal(worldBossBuildStateV112(state).presetId,null);
}
// 3. The build names pieces the account no longer holds: the character fights with what it has, the attempt is not refused.
{
 const state=assignAndStrip(structuredClone(base),{keepInBank:false});
 const fighters=party(state);
 assert.equal(fighters.length,2);
 assert.ok(fighters[0].combatPower<dressed[0].combatPower);
}
// 4. Every character has its own assignment, including one that is not the active character.
{
 let state=assignAndStrip(structuredClone(base));
 state=assignAndStrip(projectCharacter(state,rangerId));
 state=projectCharacter(state,tankId);
 assert.equal(worn(state,tankId),0);assert.equal(worn(state,rangerId),0);
 const fighters=party(state);
 assert.deepEqual(fighters.map(f=>f.characterId),[tankId,rangerId]);
 assert.equal(fighters[0].combatPower,dressed[0].combatPower);
 assert.equal(fighters[1].combatPower,dressed[1].combatPower);
}
// 5. Two characters of one class whose builds name the same single piece: only one of them gets it.
{
 const twins=wbAccountState('hollowroot',[{classId:'IRONWARDEN'},{classId:'IRONWARDEN'}]);
 const [a,b]=worldBossCharacterIdsV112(twins);
 const full=party(twins);
 let state=assignAndStrip(structuredClone(twins));
 state=assignAndStrip(projectCharacter(state,b),{keepInBank:false});
 state=projectCharacter(state,a);
 const fighters=party(state);
 assert.equal(fighters[0].combatPower,full[0].combatPower,'the first character takes the pieces');
 assert.ok(fighters[1].combatPower<full[1].combatPower,'the same pieces cannot dress a second character');
}
// 6. A character that is out hunting is still dressed for the fight, and its hunt is left alone.
{
 const state=assignAndStrip(structuredClone(base));
 state.activity={kind:'combat',targetId:'WOLF',startedAtMs:1} as unknown as GameState['activity'];
 const built=worldBossBuildStateV112(state);
 assert.notEqual(built.presetId,null);
 assert.deepEqual(built.state.activity,state.activity);
 assert.equal(party(state)[0].combatPower,dressed[0].combatPower);
}
// 7. A real two-character account with its chosen personal saved build, unique expedition companions and independent tonics.
{
 let state=wbAccountState('hollowroot',[{classId:'IRONWARDEN',companionId:'UNIT_001'},{classId:'STONECALLER',companionId:'UNIT_002'}]);
 const beforeActors=party(state),ids=worldBossCharacterIdsV112(state);
 state=assignAndStrip(state);state.activity={kind:'combat',targetId:'MOSS_RAT',startedAtMs:1} as unknown as GameState['activity'];
 state.account.companionAssignments=[{assignmentId:'old',companionIds:['UNIT_001'],status:'active'}] as unknown as GameState['account']['companionAssignments'];
 const setup:WorldBossPersonalSetupV113={schema:'wb_personal_v113',fighters:[
  {characterId:ids[0],companionId:'UNIT_001',loadoutId:state.character!.savedLoadouts![0].id,tonicItemId:'GREATER_WARD_TONIC'},
  {characterId:ids[1],companionId:'UNIT_002',loadoutId:null,tonicItemId:'GREATER_HARMONY_TONIC'}]};
 const before=JSON.stringify(state),fighters=worldBossPersonalPartyV113(ACCOUNT,state,7,setup);
 assert.equal(JSON.stringify(state),before);assert.equal(fighters[0].combatPower,beforeActors[0].combatPower);assert.deepEqual(fighters.map(f=>f.companionId),['UNIT_001','UNIT_002']);
 const legacy:WorldBossFrozenPartyV112={fighters,tonicItemId:null},versioned={...legacy,personalSetup:{...setup,saveRevision:7}};
 assert.notEqual(worldBossPartyDigestV112(ACCOUNT,legacy),worldBossPartyDigestV112(ACCOUNT,versioned));
 const input={bossId:'hollowroot' as const,phase:'exposed' as const,fighters,eventId:'QA_PERSONAL',seed:'qa-personal-tonics',durationMs:12000};
 const actual=fightWorldBossV112({...input,personalSetup:versioned.personalSetup});
 assert.equal(actual.combat.players[0].definition.alchemyModifiers?.incoming,.9);
 assert.equal(actual.combat.players[0].definition.alchemyModifiers?.ability,1);
 assert.equal(actual.combat.players[1].definition.alchemyModifiers?.incoming,1);
 assert.equal(actual.combat.players[1].definition.alchemyModifiers?.ability,1.2);
 const old=fightWorldBossV112({...input,tonicItemId:'GREATER_WARD_TONIC'});
 assert.ok(old.combat.players.every(p=>p.definition.alchemyModifiers?.incoming===.9));
 state.inventory.stacks.push({itemId:'GREATER_WARD_TONIC',quantity:1});state.bank.stacks.push({itemId:'GREATER_HARMONY_TONIC',quantity:1});
 const paid=spendWorldBossPersonalTonicsV113(state,setup);assert.ok(!paid.inventory.stacks.some(x=>x.itemId==='GREATER_WARD_TONIC'));assert.ok(!paid.bank.stacks.some(x=>x.itemId==='GREATER_HARMONY_TONIC'));
}
console.log('world-boss-loadout-v112: ok');
