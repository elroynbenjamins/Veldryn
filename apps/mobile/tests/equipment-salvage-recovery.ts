const assert=require('node:assert/strict') as {ok:(value:unknown,message?:string)=>void;equal:(actual:unknown,expected:unknown,message?:string)=>void;deepEqual:(actual:unknown,expected:unknown,message?:string)=>void;throws:(operation:()=>unknown,expected?:RegExp|string,message?:string)=>void};
import {V33_EQUIPMENT_RECIPES} from '../src/content/equipment-recipes-v33';
import {itemDef} from '../src/content/items';
import {createCharacter,newGame} from '../src/core/game';
import {draftCraftedGearInstance} from '../src/core/crafted-gear-instances';
import {auditCraftedGearOwnership,disposeCraftedGearInstance} from '../src/core/crafted-gear-ownership';
import {equipmentSalvageReward,equipmentSalvageRewards} from '../src/core/equipment-salvage';
import {equipmentPouchSalvageCandidates,salvageEquipmentPouchSelected} from '../src/core/equipment-pouch-selling';
import {bulkSalvageSelected} from '../src/core/inventory-bulk';
import {itemRarity} from '../src/core/item-rarity';
import type {CraftedGearInstance,GameState,ItemStack} from '../src/core/types';

const recipe=V33_EQUIPMENT_RECIPES.find(row=>row.output.itemId==='T1P_001')!;
assert.ok(recipe,'T1 salvage fixture must have an authored Forge recipe');
const itemId=recipe.output.itemId;
const character=createCharacter(newGame(0),recipe.classId,'Salvage Test');
function receipt(name:string,rarity:CraftedGearInstance['rarity'],quality?:number):CraftedGearInstance{
 return {...draftCraftedGearInstance({itemId,ownerCharacterId:character.character!.id,jobId:name,createdAtMs:100,roll:.5}),rarity,quality};
}
const common=receipt('salvage-common','common',50),superior=receipt('salvage-superior','mythic',100);
const dust=equipmentSalvageReward(itemId)!;
assert.equal(dust.itemId,'TEMPERING_DUST','salvage keeps guaranteed Tempering Dust');
const ordinary=equipmentSalvageRewards(itemId,common),best=equipmentSalvageRewards(itemId,superior);
assert.deepEqual(equipmentSalvageRewards(itemId),[dust],'legacy/untracked items do not invent a Forge ingredient receipt');
assert.deepEqual(equipmentSalvageRewards(itemId,{...common,itemId:'NON_MATCHING'}),[dust],'mismatched recipe receipt cannot grant recovery');
assert.deepEqual(equipmentSalvageRewards('NOT_EQUIPMENT',common),[],'only authored equipment is salvageable');
assert.ok(ordinary.length>1,'crafted T1 gear recovers ordinary material as well as Dust');
assert.ok(ordinary.every(row=>best.find(max=>max.itemId===row.itemId)!.quantity>=row.quantity),'higher quality/rarity never lowers recovery');
assert.ok(best.some(row=>row.itemId!==dust.itemId&&row.quantity>ordinary.find(min=>min.itemId===row.itemId)!.quantity),'mythic Q100 can recover more ordinary resources');
const infusionIds=new Set(['VERDANT_BINDING_RESIN','IRONWOOD_BINDING_RESIN','SUNSCAR_DUNE_BINDER','GLASSBOUND_BINDER','SUNFUSED_FIXATIVE','RIMEWARD_DISTILLATE','CINDERHEART_ELIXIR']);
for(const recipe of V33_EQUIPMENT_RECIPES){
 const base={...common,itemId:recipe.output.itemId,rarity:'common' as const,quality:50};
 const baseRewards=equipmentSalvageRewards(recipe.output.itemId,base);
 const forged={...common,itemId:recipe.output.itemId,rarity:'mythic' as const,quality:100};
 const rewards=equipmentSalvageRewards(recipe.output.itemId,forged);
 assert.equal(rewards[0].itemId,'TEMPERING_DUST',recipe.id+' keeps guaranteed Dust');
 for(const returned of baseRewards.slice(1)){
  const input=recipe.inputs.find(input=>input.itemId===returned.itemId)!;
  assert.equal(returned.quantity,Math.floor(input.quantity*.20),recipe.id+' base ordinary material return is 20%, rounded down');
 }
 for(const returned of rewards.slice(1)){
  const input=recipe.inputs.find(input=>input.itemId===returned.itemId);
  assert.ok(input,recipe.id+' only recovers an authored ingredient');
  assert.ok(!infusionIds.has(returned.itemId),recipe.id+' cannot salvage an Alchemy catalyst');
  assert.ok(['common','uncommon'].includes(itemRarity(itemDef(returned.itemId))),recipe.id+' cannot recover a rare input');
  assert.equal(returned.quantity,Math.floor(input!.quantity*.30),recipe.id+' maximum is exactly 30% per ordinary material, rounded down');
  assert.ok(returned.quantity<input!.quantity,recipe.id+' recovery cannot pay for another complete craft');
 }
 assert.ok(new Set(rewards.map(row=>row.itemId)).size===rewards.length,recipe.id+' contains no duplicate reward type');
}
function pouchState(copy:CraftedGearInstance):GameState{
 return {...character,character:{...character.character!,equipmentPouch:{capacity:30,stacks:[{itemId,instanceId:copy.id,quantity:1}]}},
 account:{...character.account,craftedGearInstances:[copy]}};
}
const owned=pouchState(common);
assert.ok(auditCraftedGearOwnership(owned).consistent,'test uses an authoritative exact-copy Forge receipt');
const candidate=equipmentPouchSalvageCandidates(owned)[0];
assert.equal(candidate.eligible,true,'crafted pouch copy is salvageable');
assert.deepEqual(candidate.rewards,ordinary,'pouch preview must display exact server-derived outputs');
const salvaged=salvageEquipmentPouchSelected(owned,[candidate.id]);
assert.deepEqual(salvaged.inventory.stacks.filter(row=>ordinary.some(r=>r.itemId===row.itemId))
 .map(row=>({itemId:row.itemId,quantity:row.quantity})).sort((a,b)=>a.itemId.localeCompare(b.itemId)),
 ordinary.slice().sort((a,b)=>a.itemId.localeCompare(b.itemId)),'salvage credits every expected material exactly once');
assert.ok(!salvaged.account.craftedGearInstances?.some(record=>record.id===common.id),'used Forge receipt is consumed');
assert.equal(salvaged.character!.equipmentPouch?.stacks.length,0,'exact physical equipment copy is destroyed');
assert.throws(()=>salvageEquipmentPouchSelected(salvaged,[candidate.id]),'replay of an old receipt cannot pay out twice');
assert.equal(owned.character!.equipmentPouch?.stacks.length,1,'previous state is not mutated');
const legacy:GameState={...character,character:{...character.character!,equipmentPouch:{capacity:30,stacks:[{itemId,quantity:1}]}}};
assert.deepEqual(equipmentPouchSalvageCandidates(legacy)[0].rewards,[dust],'legacy pouch preview promises Dust only');
const legacyDone=salvageEquipmentPouchSelected(legacy,[equipmentPouchSalvageCandidates(legacy)[0].id]);
assert.deepEqual(legacyDone.inventory.stacks.filter(row=>row.itemId==='TEMPERING_DUST'),[dust],'legacy payout remains unchanged');
const locked=pouchState({...common,locked:true});
assert.throws(()=>disposeCraftedGearInstance(locked,common.id,'salvage'),/locked/i,'locked gear remains protected');
const socketedEnhanced=pouchState({...common,enhancement:{...common.enhancement,rank:1,statGemId:'WARD_SHARD',gemIds:['WARD_SHARD']}});
const disposedEnhanced=disposeCraftedGearInstance(socketedEnhanced,common.id,'salvage');
assert.ok(!disposedEnhanced.account.craftedGearInstances?.some(row=>row.id===common.id),'manual salvage destroys the exact enhanced copy');
assert.ok(!disposedEnhanced.inventory.stacks.some(row=>row.itemId==='WARD_SHARD'),'socketed gem must not be refunded by salvage');
assert.ok(!disposedEnhanced.account.gemPouch?.stacks.some(row=>row.itemId==='WARD_SHARD'),'socketed gem must not return to Gem Pouch');
const full={...owned,inventory:{...owned.inventory,capacity:1,stacks:[{itemId:'BOAR_HIDE',quantity:1}]}};
assert.throws(()=>salvageEquipmentPouchSelected(full,[candidate.id]),/full/i,'insufficient Inventory slots reject the whole salvage');
assert.ok(full.account.craftedGearInstances?.some(record=>record.id===common.id)&&full.character!.equipmentPouch?.stacks.length===1,'failed salvage does not destroy equipment');
const inBank:GameState={...owned,character:{...owned.character!,equipmentPouch:{capacity:30,stacks:[]}},bank:{...owned.bank,stacks:[{itemId,quantity:1,instanceId:common.id}]}};
const bankResult=disposeCraftedGearInstance(inBank,common.id,'salvage');
assert.ok(bankResult.bank.stacks.length===0&&bankResult.inventory.stacks.some(row=>row.itemId==='TEMPERING_DUST'),'Bank gear salvages to active Inventory');
const inventoryGear:GameState={...owned,character:{...owned.character!,equipmentPouch:{capacity:30,stacks:[]}},inventory:{...owned.inventory,stacks:[{itemId,quantity:1,instanceId:common.id}]}};
const bulk=bulkSalvageSelected(inventoryGear,['copy:'+common.id]);
assert.ok(bulk.inventory.stacks.some(row=>row.itemId==='TEMPERING_DUST')&&!bulk.account.craftedGearInstances?.length,'bulk Inventory salvage uses the same exact-copy reward pipeline');
console.log('PASS: tiered Dust and 20–30% ordinary Forge-material salvage, per-copy previews, protected gear, full Inventory atomicity, Bank and bulk paths, replay safety');
// Equipment 2.0 gear salvages by its authored tier, with the same ordinary-material recovery.
import {EQ2_GEAR_RECIPES} from '../src/content/equipment-v2-items';
const eq2Recipe=EQ2_GEAR_RECIPES.find(row=>row.output.itemId==='EQ2_LAUNCH_T1_CITADEL_CHEST')!;
assert.ok(eq2Recipe,'the T1 Citadel chest has a Workshop recipe');
assert.deepEqual(equipmentSalvageReward(eq2Recipe.output.itemId),{itemId:'TEMPERING_DUST',quantity:1},'T1 Equipment 2.0 gear salvages into one Tempering Dust');
const eq2Rewards=equipmentSalvageRewards(eq2Recipe.output.itemId,{...common,itemId:eq2Recipe.output.itemId});
assert.ok(eq2Rewards.length>1,'crafted Equipment 2.0 gear also recovers ordinary materials');
for(const returned of eq2Rewards.slice(1))assert.ok(returned.quantity<=Math.floor(eq2Recipe.inputs.find(input=>input.itemId===returned.itemId)!.quantity*.3),'recovery never exceeds 30% of an input');
console.log('PASS: Equipment 2.0 salvage');
