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
import {EQ2_GEAR_ITEMS,EQ2_GEAR_RECIPES} from '../src/content/equipment-v2-items';
import {EQ2_PROCESSING_RECIPES,EQ2_ALCHEMY_RECIPES} from '../src/content/equipment-v2-materials';
const eq2Recipe=EQ2_GEAR_RECIPES.find(row=>row.output.itemId==='EQ2_LAUNCH_T1_CITADEL_CHEST')!;
assert.ok(eq2Recipe,'the T1 Citadel chest has a Workshop recipe');
assert.deepEqual(equipmentSalvageReward(eq2Recipe.output.itemId),{itemId:'TEMPERING_DUST',quantity:1},'T1 Equipment 2.0 gear salvages into one Tempering Dust');
const eq2Rewards=equipmentSalvageRewards(eq2Recipe.output.itemId,{...common,itemId:eq2Recipe.output.itemId});
assert.ok(eq2Rewards.length>1,'crafted Equipment 2.0 gear also recovers ordinary materials');
for(const returned of eq2Rewards.slice(1))assert.ok(returned.quantity<=Math.floor(eq2Recipe.inputs.find(input=>input.itemId===returned.itemId)!.quantity*.3),'recovery never exceeds 30% of an input');
console.log('PASS: Equipment 2.0 salvage');

// All runtime catalogues (including alternate weapons, blueprint sets and shared
// offhands), not merely the authored design preview. Keep the existing rarity
// rule unchanged outside the eight verified standard T5 processing outputs.
const ordinaryT5=new Set(['EQ2_FROSTFLAX_WEAVE','EQ2_FROSTIRON_FASTENING','EQ2_INSULATED_LINING',
 'EQ2_RIMEWOLF_LEATHER','EQ2_SALT_TEMPERED_PLATE','EQ2_WHITEPINE_PLANK','EQ2_WINTER_OIL','FROSTIRON_INGOT']);
const specialT5=new Set(['EQ2_HORN_INLAY','EQ2_INSIGNIA_SETTING','EQ2_RIMEFANG_CLASP','EQ2_RIMECAP_FOCUS',
 'EQ2_FROSTSALT','EQ2_NEEDLEFANG_PELT']); // Wintermint is already Uncommon, not newly whitelisted.
const processOutputs=new Set([...EQ2_PROCESSING_RECIPES,...EQ2_ALCHEMY_RECIPES].map(r=>r.output.itemId));
for(const id of ordinaryT5){assert.equal(itemRarity(itemDef(id)),'rare',id+' stays Rare in inventory');assert.ok(id==='FROSTIRON_INGOT'||processOutputs.has(id),id+' must be a real ordinary processing output');}
const tiers=new Map(EQ2_GEAR_ITEMS.map(item=>[item.id,item]));
const tier5Weapons=EQ2_GEAR_RECIPES.filter(r=>tiers.get(r.output.itemId)?.equipmentTier===5&&tiers.get(r.output.itemId)?.slot==='weapon');
assert.equal(tier5Weapons.length,18,'all nine primary and nine alternate T5 weapons');
const samples=[{rarity:'common',quality:50,bps:2000},{rarity:'rare',quality:50,bps:2250},{rarity:'common',quality:70,bps:2250},
 {rarity:'rare',quality:70,bps:2500},{rarity:'epic',quality:90,bps:3000},{rarity:'mythic',quality:100,bps:3000}] as const;
let weaponCount=0,armorCount=0,jewelryCount=0,offhandCount=0,blueprintCount=0,ordinaryDustOnly=0,droppedCount=0;
for(const recipe of EQ2_GEAR_RECIPES){
 const id=recipe.output.itemId,item=tiers.get(id)!;const t5=item.equipmentTier===5;
 if(t5){if(item.slot==='weapon')weaponCount++;else if(item.slot==='offhand')offhandCount++;
 else if(recipe.requiredKnowledgeId)blueprintCount++;else if(item.slot==='ring'||item.slot==='amulet')jewelryCount++;else armorCount++;}
 const guaranteed={itemId:'TEMPERING_DUST',quantity:Math.ceil(item.equipmentTier/2)};
 for(const sample of samples){
  const expected=[guaranteed,...recipe.inputs.filter(input=>!infusionIds.has(input.itemId)&&itemDef(input.itemId).type==='material'&&
    (['common','uncommon'].includes(itemRarity(itemDef(input.itemId)))||(t5&&ordinaryT5.has(input.itemId))))
    .map(input=>({itemId:input.itemId,quantity:Math.floor(input.quantity*sample.bps/10000)})).filter(row=>row.quantity>0)];
  const copy={...common,itemId:id,rarity:sample.rarity,quality:sample.quality};
  const returned=equipmentSalvageRewards(id,copy);
  assert.deepEqual(returned,expected,id+' exact catalogue quantities at '+sample.bps+' bps');
  assert.equal(new Set(returned.map(row=>row.itemId)).size,returned.length,id+' cannot duplicate material credit');
  assert.ok(!t5||!returned.some(row=>specialT5.has(row.itemId)),id+' never returns special or raw Rare input');
  assert.deepEqual(equipmentSalvageRewards(id),[guaranteed],id+' untracked/dropped copy never receives recipe materials');
  assert.deepEqual(equipmentSalvageRewards(id,{...copy,acquireSource:'world_boss_chest'}),[guaranteed]);
  if(t5&&item.slot==='weapon')assert.ok(returned.length>1,id+' recovers ordinary components even at minimum rate');
  if(t5&&sample.bps===2000&&!recipe.requiredKnowledgeId&&returned.length===1){
   assert.ok(item.slot==='ring'||item.slot==='amulet',id+' only small jewelry quantities may round down to dust alone');ordinaryDustOnly++;
  }
  if(t5&&(item.slot==='ring'||item.slot==='amulet')&&sample.bps===3000)assert.ok(returned.length>1,id+' quality/rarity bonuses recover normal jewelry ingredients');
 }
}
const recipeIds=new Set(EQ2_GEAR_RECIPES.map(r=>r.output.itemId));
for(const item of EQ2_GEAR_ITEMS.filter(x=>x.equipmentTier===5&&!recipeIds.has(x.id))){
 assert.deepEqual(equipmentSalvageRewards(item.id,{...common,itemId:item.id,rarity:'mythic',quality:100}),[{itemId:'TEMPERING_DUST',quantity:3}],item.id+' drop-only gear has no recipe refund');droppedCount++;
}
assert.ok(armorCount>0&&jewelryCount>0&&offhandCount>0&&blueprintCount>0&&ordinaryDustOnly>0&&droppedCount>0);
assert.deepEqual(equipmentSalvageRewards('EQ2_WEAPON_T5_IRONWARDEN',{...common,itemId:'EQ2_WEAPON_T5_IRONWARDEN'}),[
 {itemId:'TEMPERING_DUST',quantity:3},{itemId:'EQ2_FROSTIRON_FASTENING',quantity:2},{itemId:'EQ2_RIMEWOLF_LEATHER',quantity:1},
 {itemId:'EQ2_SALT_TEMPERED_PLATE',quantity:3},{itemId:'EQ2_WHITEPINE_PLANK',quantity:2}], 'independent minimum Oathblade refund');
assert.deepEqual(equipmentSalvageRewards('EQ2_LAUNCH_T5_OATHPLATE_CHEST',{...common,itemId:'EQ2_LAUNCH_T5_OATHPLATE_CHEST'}),[
 {itemId:'TEMPERING_DUST',quantity:3},{itemId:'EQ2_INSULATED_LINING',quantity:2},{itemId:'EQ2_SALT_TEMPERED_PLATE',quantity:2},
 {itemId:'EQ2_WHITEPINE_PLANK',quantity:1},{itemId:'FROSTIRON_INGOT',quantity:2}], 'independent minimum Oathplate refund');
console.log(`PASS T5 salvage: ${weaponCount} weapons, ${armorCount} ordinary armour, ${jewelryCount} ordinary jewellery, ${offhandCount} offhands, ${blueprintCount} blueprint pieces, ${ordinaryDustOnly} legitimate base-rate dust-only small jewellery, ${droppedCount} drop-only pieces; six rate/quality samples for all EQ2 recipes`);

// T5 refunds create more stacks than the former dust-only path; verify the
// expanded payout is still atomic under real custody and capacity rules.
const t5WeaponId='EQ2_WEAPON_T5_IRONWARDEN';
const t5Copy={...draftCraftedGearInstance({itemId:t5WeaponId,ownerCharacterId:character.character!.id,jobId:'t5-capacity',createdAtMs:100,roll:.5}),rarity:'common' as const,quality:50};
const t5Owned:GameState={...character,character:{...character.character!,equipmentPouch:{capacity:30,stacks:[{itemId:t5WeaponId,instanceId:t5Copy.id,quantity:1}]}},
 account:{...character.account,craftedGearInstances:[t5Copy]},inventory:{...character.inventory,capacity:4,stacks:[]}};
const t5Candidate=equipmentPouchSalvageCandidates(t5Owned)[0];
assert.equal(t5Candidate.eligible,false,'five distinct T5 reward stacks need five slots');
assert.throws(()=>salvageEquipmentPouchSelected(t5Owned,[t5Candidate.id]),/full/i);
assert.equal(t5Owned.inventory.stacks.length,0);assert.equal(t5Owned.character!.equipmentPouch!.stacks.length,1);assert.equal(t5Owned.account.craftedGearInstances!.length,1);
const t5Space={...t5Owned,inventory:{...t5Owned.inventory,capacity:5,stacks:[{itemId:'EQ2_WHITEPINE_PLANK',quantity:11}]}};
const t5Ready=equipmentPouchSalvageCandidates(t5Space)[0];assert.equal(t5Ready.eligible,true);
assert.deepEqual(t5Ready.rewards,equipmentSalvageRewards(t5WeaponId,t5Copy),'eligible preview discloses all five authoritative rewards');
const t5After=salvageEquipmentPouchSelected(t5Space,[t5Ready.id]);
assert.equal(t5After.inventory.stacks.length,5);assert.equal(t5After.inventory.stacks.find(row=>row.itemId==='EQ2_WHITEPINE_PLANK')!.quantity,13);
const t5Favorite={...t5Space,settings:{...t5Space.settings,favoriteItemIds:[t5WeaponId]}};
assert.throws(()=>disposeCraftedGearInstance(t5Favorite,t5Copy.id,'salvage'),/favorite/i);
const t5Locked={...t5Space,account:{...t5Space.account,craftedGearInstances:[{...t5Copy,locked:true}]}};
assert.throws(()=>disposeCraftedGearInstance(t5Locked,t5Copy.id,'salvage'),/locked/i);
const t5Equipped:GameState={...t5Space,character:{...t5Space.character!,equipment:{...t5Space.character!.equipment,weapon:t5WeaponId},equipmentInstanceIds:{weapon:t5Copy.id},equipmentPouch:{capacity:30,stacks:[]}}};
assert.throws(()=>disposeCraftedGearInstance(t5Equipped,t5Copy.id,'salvage'),/unequip/i);
console.log('PASS T5 expanded material refund preserves capacity, existing stacks, favorite/lock/equipped custody and atomic failure');
