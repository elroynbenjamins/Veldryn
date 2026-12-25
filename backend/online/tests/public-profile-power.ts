import assert from 'node:assert/strict';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {ITEMS} from '../../../apps/mobile/src/content/items';
import type {CraftedGearInstance,GameState} from '../../../apps/mobile/src/core/types';
import {publicProfileCombatPower} from '../public-profile-power';

const state=createCharacter(newGame(0),'WAYFINDER','Power Test');
async function main(){
 const result=await publicProfileCombatPower({rpc:async(name,args)=>{
  assert.equal(name,'online_public_profile_state_server_v1');assert.deepEqual(args,{p_viewer_account_id:'viewer',p_target_account_id:'target'});
  return {state,selectedCharacterId:state.character!.id} as any;
 }},'viewer','target');
 assert.ok(result&&result.combatPower>0,'authorized public profile receives a positive derived score');
 const hidden=await publicProfileCombatPower({rpc:async()=>({state:null} as any)},'viewer','hidden');
 assert.equal(hidden,null,'hidden profile must not expose a score');
 // A featured character that is not the active one, wearing a copy with a native gem.
 // It used to be listed twice, so its own ring counted as a duplicated copy.
 const ring=ITEMS.find(i=>i.type==='gear'&&i.slot==='ring'&&!i.classRestriction)!;
 const gem={rank:0,failures:0,statGemId:'gem:stat2_might:g1',statGemRollPercent:80,gemIds:['gem:stat2_might:g1']};
 const made=createCharacter(newGame(0),'DREADGUARD','Featured'),featured:GameState={...made,
  character:{...made.character!,id:'featured',equipment:{...made.character!.equipment,ring:ring.id},equipmentInstanceIds:{ring:'gear:1'}},
  account:{...made.account,craftedGearInstances:[{id:'gear:1',itemId:ring.id,ownerCharacterId:'featured',rarity:'rare',quality:50,locked:false,acquireSource:'craft',sourceReceiptKey:'1',createdAtMs:1,enhancement:gem} as CraftedGearInstance]}};
 const second=createCharacter(newGame(0),'DREADGUARD','Active'),{character,inventory,overflow,activity,skills,quests,currentRegionId}=featured;
 const parked:GameState={...second,character:{...second.character!,id:'active'},account:featured.account,
  otherCharacters:[{character:character!,inventory,overflow,activity,skills,quests,currentRegionId}]};
 const power=(source:GameState)=>publicProfileCombatPower({rpc:async()=>({state:structuredClone(source),selectedCharacterId:'featured'} as any)},'viewer','target');
 assert.deepEqual(await power(parked),await power(featured),'the score does not depend on which character is active');
 // A copy that really is in two places gives no gem bonus: the score is the one of the same ring without its gem.
 const duplicated=structuredClone(parked);duplicated.bank.stacks=[{itemId:ring.id,quantity:1,instanceId:'gear:1'}];
 const plain=structuredClone(parked);plain.account.craftedGearInstances=plain.account.craftedGearInstances!.map(row=>({...row,enhancement:{rank:0,failures:0,gemIds:[]}}));
 assert.deepEqual(await power(duplicated),await power(plain));
 assert.ok((await power(parked))!.combatPower>(await power(plain))!.combatPower,'one real copy keeps its gem');
 console.log('PASS public profile combat power privacy boundary');
}
void main().catch(error=>{console.error(error);process.exit(1);});
