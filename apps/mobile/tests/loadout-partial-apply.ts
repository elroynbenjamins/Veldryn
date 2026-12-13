/**
 * Applying a saved build when a copy is missing. The same item may be named by
 * several builds and a build need not fill every slot, so an unavailable item is
 * reported and skipped: the rest of the build is still applied, the slot keeps
 * what is on it, and no copy is created or destroyed.
 */
import assert from 'node:assert/strict';
import type {GameState,CharacterLoadoutPreset} from '../src/core/types';
import {ITEMS} from '../src/content/items';
import {isReleasedEquipmentItemId} from '../src/content/equipment-release';
import {applyCharacterLoadoutWithReport,saveCharacterLoadout} from '../src/core/character-loadouts';
import {planLoadoutStorage} from '../src/core/loadout-storage';

const gearFor=(slot:string)=>ITEMS.filter(i=>i.type==='gear'&&i.slot===slot
 &&(!i.classRestriction||i.classRestriction==='IRONWARDEN')&&isReleasedEquipmentItemId(i.id));
const weapons=gearFor('weapon'),helmets=gearFor('helmet');
assert.ok(weapons.length>=2&&helmets.length>=1,'fixture needs two weapons and a helmet');
const [weaponA,weaponB]=weapons,[helmet]=helmets;

function build(equipment:Record<string,string>,inventory:{itemId:string;quantity:number}[],presets:CharacterLoadoutPreset[]):GameState{
 return {
  character:{id:'hero-1',classId:'IRONWARDEN',level:20,hp:100,attack:10,defense:10,currentHp:100,
   equipment:{...equipment},equipmentInstanceIds:{},equipmentPouch:{stacks:[]},savedLoadouts:presets},
  account:{entitlements:{}},inventory:{stacks:inventory},bank:{stacks:[]},overflow:{stacks:[]},otherCharacters:[],
  skills:[],
 } as unknown as GameState;
}
const preset=(over:Partial<CharacterLoadoutPreset>={}):CharacterLoadoutPreset=>({
 id:'loadout-1',slotIndex:0,name:'A',classId:'IRONWARDEN',equipment:{},createdAtMs:1,updatedAtMs:1,...over,
} as CharacterLoadoutPreset);

// The planner skips what it cannot supply and keeps the slot as it is ----------
{
 const plan=planLoadoutStorage({
  inventory:[],bank:[],inventoryCapacity:20,bankCapacity:20,
  currentEquipment:{weapon:weaponA.id},desiredEquipment:{weapon:weaponB.id},
 });
 assert.deepEqual(plan.skipped,[weaponB.id],'the unavailable item is reported');
 assert.equal(plan.equipment.weapon,weaponA.id,'the slot keeps what is on it');
 assert.deepEqual(plan.inventory,[],'nothing was taken off');
}

// A copy that is present is still equipped, and the old one comes back ---------
{
 const plan=planLoadoutStorage({
  inventory:[{itemId:weaponB.id,quantity:1}],bank:[],inventoryCapacity:20,bankCapacity:20,
  currentEquipment:{weapon:weaponA.id},desiredEquipment:{weapon:weaponB.id},
 });
 assert.deepEqual(plan.skipped,[]);
 assert.equal(plan.equipment.weapon,weaponB.id);
 assert.deepEqual(plan.inventory,[{itemId:weaponA.id,quantity:1}],'what came off is in Inventory');
}

// One missing item does not stop the rest of the build -------------------------
{
 const plan=planLoadoutStorage({
  inventory:[{itemId:helmet.id,quantity:1}],bank:[],inventoryCapacity:20,bankCapacity:20,
  currentEquipment:{weapon:weaponA.id},desiredEquipment:{weapon:weaponB.id,helmet:helmet.id},
 });
 assert.deepEqual(plan.skipped,[weaponB.id],'only the missing item is skipped');
 assert.equal(plan.equipment.helmet,helmet.id,'the available item is still equipped');
 assert.equal(plan.equipment.weapon,weaponA.id,'the missing slot keeps what is on it');
}

// Applying a build with an item the player no longer owns succeeds --------------
{
 const state=build({weapon:weaponA.id},[],[preset({equipment:{weapon:weaponB.id}})]);
 const report=applyCharacterLoadoutWithReport(state,'loadout-1');
 assert.deepEqual(report.skipped,[weaponB.id],'the missing item is reported, not thrown');
 assert.equal(report.state.character!.equipment.weapon,weaponA.id,'the slot keeps its current weapon');
}

// The same item serves several builds: one naming it while worn, another while
// it sits in Inventory. Neither is refused for the item being spoken for.
{
 const worn=build({weapon:weaponA.id},[],[preset({equipment:{weapon:weaponA.id}})]);
 const fromWorn=applyCharacterLoadoutWithReport(worn,'loadout-1');
 assert.deepEqual(fromWorn.skipped,[],'a build naming the worn copy needs nothing');
 assert.equal(fromWorn.state.character!.equipment.weapon,weaponA.id);

 const stored=build({},[{itemId:weaponA.id,quantity:1}],[preset({equipment:{weapon:weaponA.id}})]);
 const fromStorage=applyCharacterLoadoutWithReport(stored,'loadout-1');
 assert.deepEqual(fromStorage.skipped,[],'a second build may name the same item');
 assert.equal(fromStorage.state.character!.equipment.weapon,weaponA.id,'and it is equipped');
}

// A build that fills no slots at all is still applied ---------------------------
{
 const state=build({weapon:weaponA.id},[],[preset({equipment:{}})]);
 const report=applyCharacterLoadoutWithReport(state,'loadout-1');
 assert.deepEqual(report.skipped,[]);
 assert.equal(report.state.character!.equipment.weapon,undefined,'an empty build takes the weapon off');
 assert.ok(report.state.inventory.stacks.some(s=>s.itemId===weaponA.id),'and it goes to Inventory');
}

// Saving then applying the same build is a no-op --------------------------------
{
 const state=build({weapon:weaponA.id,helmet:helmet.id},[],[]);
 const saved=saveCharacterLoadout(state,0,'Round trip');
 const id=saved.character!.savedLoadouts![0].id;
 const report=applyCharacterLoadoutWithReport(saved,id);
 assert.deepEqual(report.skipped,[],'a build saved from what is worn needs nothing');
 assert.equal(report.state.character!.equipment.weapon,weaponA.id);
 assert.equal(report.state.character!.equipment.helmet,helmet.id);
 assert.deepEqual(report.state.inventory.stacks,[],'and nothing moved through storage');
}

console.log('PASS: a saved build applies as far as its copies allow, sharing items across builds');
