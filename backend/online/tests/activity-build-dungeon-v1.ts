/**
 * The build a player assigned to Dungeons is the build the dungeon server compiles, at every entry point that
 * goes through `deriveOnlineCoopSavedLoadout` (queue, ready check, rematch, group finder, echo, quick mode).
 */
import assert from 'node:assert/strict';
import {saveCharacterLoadoutFull,setActivityLoadoutAutoSwitch,setActivityLoadoutBinding} from '../../../apps/mobile/src/core/character-loadouts';
import type {ActivityLoadoutCategory,GameState} from '../../../apps/mobile/src/core/types';
import {activityBuildStateV1} from '../activity-build-v1';
import {deriveOnlineCoopLoadout,deriveOnlineCoopSavedLoadout,onlineCoopLoadoutHash} from '../coop-loadout';
import {wbAccountState} from './world-boss-fixtures-v112';

const ACCOUNT='00000000-0000-4000-8000-00000000aaaa';
const services={rpc:async()=>{throw Error('no_rpc_expected');}} as never;
const derive=(state:GameState,activity?:ActivityLoadoutCategory|null)=>deriveOnlineCoopSavedLoadout(services,ACCOUNT,state,7,1,activity);
/** Saves what is worn as build 1 for the activity, then moves every piece to the bank. */
function assignAndStrip(state:GameState,activity:ActivityLoadoutCategory,autoSwitch=true):GameState{
 let next=saveCharacterLoadoutFull(state,0,'Delve kit',1);
 next=setActivityLoadoutBinding(next,activity,0);
 next=setActivityLoadoutAutoSwitch(next,autoSwitch);
 const stacks=next.bank.stacks.map(stack=>({...stack}));
 for(const itemId of Object.values(next.character!.equipment).filter((id):id is string=>!!id)){
  const held=stacks.find(stack=>stack.itemId===itemId&&stack.instanceId===undefined);
  if(held)held.quantity+=1;else stacks.push({itemId,quantity:1});
 }
 return {...next,character:{...next.character!,equipment:{}},bank:{...next.bank,stacks}};
}
(async()=>{
 const base=wbAccountState('hollowroot',[{classId:'IRONWARDEN'}]);
 const dressed=await derive(structuredClone(base));
 const bare=deriveOnlineCoopLoadout(ACCOUNT,{...base,character:{...base.character!,equipment:{}}},7);
 assert.ok((dressed.combatPower??0)>(bare.combatPower??0));

 // 1. Wearing nothing, with the Dungeon build in the bank: the dungeon gets the build.
 const state=assignAndStrip(structuredClone(base),'dungeon');
 const before=JSON.stringify(state);
 const record=await derive(state);
 assert.deepEqual(record.stats,dressed.stats,'the assigned build is compiled');
 assert.equal(record.revision,7);assert.equal(record.characterId,base.character!.id);
 assert.equal(JSON.stringify(state),before,'the save is not changed');
 assert.equal(activityBuildStateV1(state,'dungeon').name,'Delve kit');
 // 2. Queue, ready check and rematch each derive it again: the published hash must be the same every time.
 assert.equal(onlineCoopLoadoutHash(await derive(state)),onlineCoopLoadoutHash(record));
 // 3. A caller that is not a dungeon gets the character as it stands.
 assert.deepEqual((await derive(state,null)).stats,bare.stats);
 // 4. A build assigned to something else does not leak into dungeons, and switching off leaves what is worn.
 assert.deepEqual((await derive(assignAndStrip(structuredClone(base),'guild_boss'))).stats,bare.stats);
 assert.deepEqual((await derive(assignAndStrip(structuredClone(base),'dungeon',false))).stats,bare.stats);
 // 5. Nothing assigned: exactly what was compiled before this rule existed.
 assert.equal(onlineCoopLoadoutHash(dressed),onlineCoopLoadoutHash(deriveOnlineCoopLoadout(ACCOUNT,structuredClone(base),7)));
 // 6. A character that is busy is still dressed for the dungeon and its activity is untouched.
 const busy={...state,activity:{kind:'combat',targetId:'WOLF',startedAtMs:1} as unknown as GameState['activity']};
 assert.deepEqual((await derive(busy)).stats,dressed.stats);
 console.log('activity-build-dungeon-v1: ok');
})().catch(error=>{console.error(error);process.exit(1);});
