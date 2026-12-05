import assert from 'node:assert/strict';
import {reviewGatheringToolCustody} from '../src/core/gathering-tool-custody-review';
import type {CraftedGatheringTool} from '../src/core/gathering-tool-rolls';
const roll=(owner:string,key:string,itemId:string):CraftedGatheringTool=>({
 id:'gtool:'+owner+':'+key,itemId,ownerCharacterId:owner,sourceReceiptKey:key,
 createdAtMs:1000,rarity:'uncommon',quality:50,bonus:{stat:'speed',basisPoints:200},
});
const copper=roll('c1','a','COPPER_PICKAXE'),reserve=roll('c1','b','COPPER_PICKAXE'),iron=roll('c2','c','ASTER_IRON_PICKAXE'),rod=roll('c2','d','REEDLINE_ROD');
const stack=(r:CraftedGatheringTool)=>({itemId:r.itemId,instanceId:r.id,quantity:1});
const box=(stacks:unknown[]=[])=>({stacks,capacity:40});
function fixture():any{return {version:11,account:{craftedGearInstances:[],craftedGatheringToolInstances:[copper,reserve,iron,rod].map(r=>structuredClone(r))},
 character:{id:'c1',equippedToolIds:{mining:'COPPER_PICKAXE'},
 equippedToolIdsByTier:{mining:{1:copper.itemId}},equippedToolInstanceIdsByTier:{mining:{1:copper.id}},
 savedToolIdsByTier:{mining:{1:reserve.itemId}},savedToolInstanceIdsByTier:{mining:{1:reserve.id}}},
 inventory:box(),overflow:box(),bank:box([stack(iron)]),
 otherCharacters:[{character:{id:'c2',equippedToolIds:{woodcutting:'GREENWOOD_HATCHET'}},inventory:box([stack(rod)]),overflow:box()}]};}
const owned=['c1','c2'];
const inspect=(s:unknown)=>reviewGatheringToolCustody(s,owned,true);
const s=fixture(),before=JSON.stringify(s),a=inspect(s);
assert.equal(a.exactCopies.length,4);assert.equal(a.legacyCopies.length,1);assert.equal(a.physicalQuantity,5);
assert.equal(a.exactCopies.filter(x=>x.place==='active').length,1);assert.equal(a.exactCopies.filter(x=>x.place==='reserve').length,1);
assert.equal(a.canCommit,false);assert.equal(a.rewardGranted,false);assert.equal(a.releaseReady,false);
assert.equal(JSON.stringify(s),before);
a.exactCopies[0].roll.quality=0;assert.equal(JSON.stringify(s),before);
assert.deepEqual(inspect(s),inspect(structuredClone(s)));
assert.throws(()=>reviewGatheringToolCustody(s,owned),/disabled/);
let checks=0;
function deny(change:(x:any)=>void,reason:RegExp){const x=fixture();change(x);const before=JSON.stringify(x);assert.throws(()=>inspect(x),reason);assert.equal(JSON.stringify(x),before);checks++;}
deny(x=>x.bank.stacks.push(stack(copper)),/duplicate_copy/);
deny(x=>x.character.savedToolInstanceIdsByTier.mining[1]=copper.id,/duplicate_copy/);
deny(x=>x.otherCharacters[0].inventory.stacks.push(stack(copper)),/duplicate_copy/);
deny(x=>x.account.craftedGatheringToolInstances.push(copper),/duplicate_ledger/);
deny(x=>x.account.craftedGearInstances.push({id:copper.id}),/duplicate_ledger/);
deny(x=>x.bank.stacks=[],/unlocated_copy/);
deny(x=>x.bank.stacks[0].quantity=2,/unverified_copy/);
deny(x=>x.bank.stacks[0].itemId='COPPER_PICKAXE',/unverified_copy/);
deny(x=>x.bank.stacks[0].instanceId='gtool:foreign:x',/unverified_copy/);
deny(x=>x.character.equippedToolIds.mining='ASTER_IRON_PICKAXE',/legacy_pointer_conflict/);
deny(x=>x.character.equippedToolIdsByTier.mining[1]='REEDLINE_ROD',/wrong_tool_slot/);
deny(x=>x.character.savedToolIdsByTier.mining[5]='COPPER_PICKAXE',/unknown_tier/);
deny(x=>delete x.character.savedToolIdsByTier.mining[1],/orphan_slot_id/);
deny(x=>x.character.equippedToolIds.herbalism='COPPER_PICKAXE',/unknown_skill/);
deny(x=>x.otherCharacters=[],/roster_mismatch/);
deny(x=>x.character.equipmentPouch=box([stack(copper)]),/invalid_physical_stack/);
deny(x=>x.character.equipmentInstanceIds={weapon:copper.id},/tool_in_gear_slot/);
deny(x=>x.account.craftedGatheringToolInstances[0].bonus.basisPoints=900,/invalid_roll/);
deny(x=>x.account.craftedGatheringToolInstances[0].rarity='constructor',/invalid_roll/);
const transferred=fixture();transferred.bank.stacks=[];transferred.inventory.stacks=[stack(iron)];
assert.equal(inspect(transferred).exactCopies.find(x=>x.instanceId===iron.id)?.characterId,'c1');
console.log('PASS: whole-account active/reserve tool custody; '+checks+' fail-closed cases; legacy pointer conserved, immutable original crafter, detached readback');
