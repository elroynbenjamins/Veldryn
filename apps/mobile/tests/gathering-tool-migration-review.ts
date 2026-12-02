import assert from 'node:assert/strict';
import {reviewLegacyToolMigration} from '../src/core/gathering-tool-migration-review';
import type {CraftedGatheringTool} from '../src/core/gathering-tool-rolls';
const roll:CraftedGatheringTool={id:'gtool:c2:receipt',itemId:'REEDLINE_ROD',ownerCharacterId:'c2',sourceReceiptKey:'receipt',createdAtMs:1000,rarity:'rare',quality:67,bonus:{stat:'xp',basisPoints:400}};
const box=(stacks:unknown[]=[])=>({stacks,capacity:40});
function fixture(version:6|11):any{return {version,createdAtMs:42,account:{craftedGatheringToolInstances:[structuredClone(roll)],premiumCurrencyBalance:123},character:{id:'c1',level:10,xp:135,equippedToolIds:{mining:'ASTER_IRON_PICKAXE',woodcutting:'GREENWOOD_HATCHET'},savedLoadouts:[{name:'Mining'}]},inventory:box([{itemId:'COPPER_PICKAXE',quantity:2},{itemId:'COPPER_ORE',quantity:57}]),overflow:box(),bank:box([{itemId:'OATHSTONE_HATCHET',quantity:1}]),activity:null,skills:[{skillId:'mining',xp:500,level:10}],otherCharacters:[{character:{id:'c2',equippedToolIds:{fishing:roll.itemId,woodcutting:'OATHSTONE_HATCHET'},equippedToolIdsByTier:{fishing:{1:roll.itemId}},equippedToolInstanceIdsByTier:{fishing:{1:roll.id}},savedToolIdsByTier:{fishing:{1:roll.itemId}}},inventory:box(),overflow:box(),activity:null}]};}
const owned=['c1','c2'];
const inspect=(x:unknown)=>reviewLegacyToolMigration(x,owned,true);
for(const version of [6,11] as const){
 const s=fixture(version),before=structuredClone(s),result=inspect(s),candidate=result.candidate as any;
 assert.deepEqual(s,before);
 assert.equal(result.changes.length,3);assert.equal(result.exactCopyCount,1);assert.equal(result.legacyCopyQuantity,7);assert.equal(result.physicalQuantity,8);
 assert.deepEqual(candidate.character.equippedToolIdsByTier,{mining:{2:'ASTER_IRON_PICKAXE'},woodcutting:{1:'GREENWOOD_HATCHET'}});
 assert.deepEqual(candidate.otherCharacters[0].character.equippedToolIdsByTier,{fishing:{1:'REEDLINE_ROD'},woodcutting:{3:'OATHSTONE_HATCHET'}});
 assert.deepEqual(candidate.character.equippedToolIds,s.character.equippedToolIds);
 assert.deepEqual(candidate.otherCharacters[0].character.equippedToolInstanceIdsByTier,s.otherCharacters[0].character.equippedToolInstanceIdsByTier);
 assert.equal(candidate.character.equippedToolInstanceIdsByTier,undefined);
 assert.deepEqual(candidate.account,s.account);assert.deepEqual(candidate.inventory,s.inventory);
 assert.deepEqual(candidate.skills,s.skills);assert.equal(candidate.version,version);
 assert.equal(result.canCommit,false);assert.equal(result.rewardGranted,false);
 const again=inspect(candidate);assert.equal(again.changes.length,0);assert.deepEqual(again.candidate,candidate);
 candidate.account.craftedGatheringToolInstances[0].quality=0;assert.deepEqual(s,before);
}
const empty=fixture(11);empty.character.equippedToolIds={};delete empty.otherCharacters[0].character.equippedToolIds.woodcutting;
assert.deepEqual(inspect(empty).candidate,empty);
let rejected=0;
function deny(change:(x:any)=>void,reason:RegExp){const s=fixture(11);change(s);const before=structuredClone(s);assert.throws(()=>inspect(s),reason);assert.deepEqual(s,before);rejected++;}
deny(s=>s.activity={kind:'gathering'},/requires_idle_roster/);
deny(s=>s.otherCharacters[0].activity={kind:'combat'},/requires_idle_roster/);
deny(s=>s.character.activityQueue=[{kind:'gathering'}],/requires_idle_roster/);
deny(s=>s.character.classTraining={id:'qa'},/requires_idle_roster/);
deny(s=>s.character.equippedToolIds.mining='REEDLINE_ROD',/wrong_tool_slot/);
deny(s=>s.character.equippedToolIdsByTier={mining:{1:'COPPER_PICKAXE'}},/legacy_pointer_conflict/);
deny(s=>s.character.equippedToolInstanceIdsByTier={mining:{2:'gtool:c1:missing'}},/orphan_slot_id/);
deny(s=>s.inventory.stacks.push({itemId:roll.itemId,instanceId:roll.id,quantity:1}),/duplicate_copy/);
deny(s=>s.otherCharacters=[],/roster_mismatch/);
assert.throws(()=>reviewLegacyToolMigration(fixture(11),owned),/disabled/);
console.log('PASS: v6/v11 legacy tool migration, exact physical custody, idempotency, unrelated state preservation and '+rejected+' rejection cases');
