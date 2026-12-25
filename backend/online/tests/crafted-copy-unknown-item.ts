/** Regional chest records carry no rarity, and an older function may read a save
 * with an item it does not know. Neither may lock the whole account, and neither
 * may hide a duplicated copy. */
import assert from 'node:assert/strict';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {ITEMS} from '../../../apps/mobile/src/content/items';
import {itemRarity} from '../../../apps/mobile/src/core/item-rarity';
import {isReleasedEquipmentItemId} from '../../../apps/mobile/src/content/equipment-release';
import {auditCraftedGearOwnership,setCraftedGearInstanceLock} from '../../../apps/mobile/src/core/crafted-gear-ownership';
import {createCraftedGearInstance} from '../../../apps/mobile/src/core/crafted-gear-instances';
import {normalizeSave} from '../../../apps/mobile/src/core/save-normalization';
import type {CraftedGearInstance,GameState,ItemStack} from '../../../apps/mobile/src/core/types';
import {projectCanonicalChoiceInventoryV2} from '../../review/choice-loadout-canonical-context';
import {assertEquippedCopyCustody} from '../equipped-copy-custody';

const account='11111111-1111-4111-8111-111111111111',hero='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
const gear=ITEMS.find(i=>i.type==='gear'&&i.slot==='helmet'&&!i.classRestriction&&isReleasedEquipmentItemId(i.id))!;
const FUTURE='DW_ITEM_FROM_A_LATER_RELEASE';
/** Exactly what the regional chest function writes: no rarity. */
const chest=(id:string,itemId:string)=>({id,itemId,ownerCharacterId:hero,quality:50,locked:false,acquireSource:'craft',sourceReceiptKey:'chest:'+id,createdAtMs:1,enhancement:{rank:0,failures:0,gemIds:[]}}) as unknown as CraftedGearInstance;
const copy=(id:string,itemId:string):ItemStack=>({itemId,quantity:1,instanceId:id});
function save(records:CraftedGearInstance[],bank:ItemStack[],inventory:ItemStack[]=[]):GameState{
 const s=createCharacter(newGame(0),'IRONWARDEN','Copy Tester');
 return {...s,character:{...s.character!,id:hero},account:{...s.account,craftedGearInstances:records},bank:{...s.bank,stacks:bank},inventory:{...s.inventory,stacks:inventory}};
}
const project=(state:GameState)=>projectCanonicalChoiceInventoryV2({state,revision:'1',character_id:hero} as never,{accountId:account,characterId:hero,classId:'IRONWARDEN',level:state.character!.level} as never);
const conflict=(state:GameState,label:string)=>assert.throws(()=>project(state),/choice_canonical_inventory_conflict/,label);

// A chest copy resolves with the rarity of its item.
{
 const view=project(save([chest('gear:a:chest:1',gear.id)],[copy('gear:a:chest:1',gear.id)]));
 assert.deepEqual(view.unresolved,[]);
 assert.equal(view.gearDisplayById['gear:a:chest:1'].rarity,itemRarity(gear));
}
// One unknown item blocks itself only.
const mixed=save([chest('gear:a:chest:1',gear.id),chest('gear:a:chest:2',FUTURE)],[copy('gear:a:chest:1',gear.id),copy('gear:a:chest:2',FUTURE)]);
{
 const view=project(mixed);
 assert.deepEqual(view.exactCopies.map(row=>row.instanceId),['gear:a:chest:1']);
 assert.deepEqual(view.unresolved,['gear:a:chest:2']);
 const audit=auditCraftedGearOwnership(mixed);
 assert.deepEqual(audit.problems,[]);
 assert.equal(audit.consistent,false,'sales and migrations still treat the account as unverified');
}
// Every kind of duplicate is still a conflict, for unknown items too.
for(const itemId of [gear.id,FUTURE]){
 const one=chest('gear:a:chest:9',itemId),mark=copy('gear:a:chest:9',itemId);
 conflict(save([one,one],[mark]),'two records with one id');
 conflict(save([one],[mark,mark]),'two physical copies in the bank');
 conflict(save([one],[mark],[mark]),'one copy in the bank and one in the inventory');
 conflict(save([one],[copy('gear:a:chest:9',itemId===FUTURE?gear.id:FUTURE)]),'the marker names another item');
 conflict(save([],[mark]),'a marker without any record');
 const parked=createCharacter(newGame(0),'WAYFINDER','Second'),state=save([one],[mark]);
 state.otherCharacters=[{character:{...parked.character!,id:other},inventory:{...parked.inventory,stacks:[mark]},overflow:parked.overflow,activity:null,skills:parked.skills,quests:parked.quests,currentRegionId:parked.currentRegionId}];
 conflict(state,'a second copy on another character');
}
conflict(save([chest('gear:a:chest:9',gear.id),chest('gear:a:chest:9',FUTURE)],[copy('gear:a:chest:9',gear.id)]),'a known and an unknown record sharing one id');
// Wearing the unknown copy stops only modes that need its stats.
{
 const worn=structuredClone(mixed);worn.bank.stacks=[copy('gear:a:chest:1',gear.id)];
 worn.character!.equipment={...worn.character!.equipment,helmet:FUTURE};worn.character!.equipmentInstanceIds={helmet:'gear:a:chest:2'};
 assert.throws(()=>assertEquippedCopyCustody(worn),/equipped_copy_custody_conflict/);
 assert.deepEqual(auditCraftedGearOwnership(worn).problems,[]);
 const wearsKnown=structuredClone(mixed);wearsKnown.bank.stacks=[copy('gear:a:chest:2',FUTURE)];
 wearsKnown.character!.equipment={...wearsKnown.character!.equipment,helmet:gear.id};wearsKnown.character!.equipmentInstanceIds={helmet:'gear:a:chest:1'};
 assert.doesNotThrow(()=>assertEquippedCopyCustody(wearsKnown));
}
// Now that such an account can act again, no writer may drop the record.
{
 const holds=(state:GameState)=>state.account.craftedGearInstances!.filter(row=>row.id==='gear:a:chest:2').length;
 assert.equal(holds(setCraftedGearInstanceLock(mixed,'gear:a:chest:1',true)),1);
 const args={itemId:gear.id,ownerCharacterId:hero,createdAtMs:2,roll:.5};
 assert.equal(holds(createCraftedGearInstance(mixed,{...args,jobId:'job-1'}).state),1);
 assert.throws(()=>createCraftedGearInstance(mixed,{...args,jobId:'chest:gear:a:chest:2'}),/already been claimed/);
 assert.equal(holds(normalizeSave(structuredClone(mixed))),1);
}
// Gathering tools follow the same rule.
{
 const tool=(id:string)=>({id,itemId:'TOOL_FROM_A_LATER_RELEASE',ownerCharacterId:hero,rarity:'rare',quality:50,sourceReceiptKey:id,createdAtMs:1,bonus:{stat:'speed',basisPoints:100}}) as never;
 const mark=copy('gtool:a:1','TOOL_FROM_A_LATER_RELEASE');
 const one=save([],[mark]);one.account.craftedGatheringToolInstances=[tool('gtool:a:1')];
 assert.deepEqual(auditCraftedGearOwnership(one).problems,[]);
 const twice=save([],[mark,mark]);twice.account.craftedGatheringToolInstances=[tool('gtool:a:1')];
 assert.equal(auditCraftedGearOwnership(twice).problems.length,1);
}
console.log('PASS chest rarity, unknown items and duplicate detection');
