import {rebasedCombatLevelFromLegacyLevel as rebaseLevel} from '../src/core/progression';
import {createCharacter,newGame,effectiveStats,salvageItem,sellItem,sellBankItem} from '../src/core/game';
import {indexInventoryGearCopies,inventoryInspectedGearLocations} from '../src/core/inventory-gear-lookup';
import type {CraftedGearOwnershipAudit} from '../src/core/crafted-gear-ownership';
import {validateGatheringToolRoll} from '../src/core/gathering-tool-rolls';
import {acknowledgeAllInventoryItems,acknowledgeInventoryItem,foodHealingAmount,inventoryFavoriteIds,inventoryLockedIds,inventoryNewItemIds,shouldAcknowledgeInventoryOnExit,recoveryAmount,storageCapacityStatus,toggleInventoryFavorite,toggleInventoryLock,transferAmount,transferError,visibleStacks} from '../src/core/inventory-view';
import {validateGameCommand,validateGameSettings,settingsForOnlineCommand} from '../src/core/game-commands';
import {bulkSelectionSummary,bulkSellSelected,bulkSalvageSelected,bulkTransferSelected} from '../src/core/inventory-bulk';
import {itemInspectModel} from '../src/core/item-inspect';
import {workingTowardDestinationAvailability} from '../src/core/working-toward';
import {normalizeSave} from '../src/core/save-normalization';
import {displayStat} from '../src/core/stat-display';
import {V33_EQUIPMENT_RECIPES} from '../src/content/equipment-recipes-v33';
import {itemDef} from '../src/content/items';
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
const state=createCharacter(newGame(1000),'IRONWARDEN');
const stacks=[{itemId:'COPPER_ORE',quantity:12},{itemId:'TRAVEL_RATION',quantity:3},{itemId:'EMBER_SHARD',quantity:2},{itemId:'FALLEN_KNIGHT_SIGIL',quantity:1}];
const original=JSON.stringify(stacks);
ok(visibleStacks(stacks,' copper ','all','name').length===1,'Search trims and ignores case');
ok(visibleStacks(stacks,'','food','name')[0].itemId==='TRAVEL_RATION','Food filter');
ok(visibleStacks(stacks,'','gear','name').length===0,'Empty category');
ok(visibleStacks(stacks,'','gem','name')[0].itemId==='EMBER_SHARD','Gem filter');
ok(visibleStacks(stacks,'','quest','name')[0].itemId==='FALLEN_KNIGHT_SIGIL','Quest filter');
ok(visibleStacks(stacks,'','all','quantity')[0].quantity===12,'Descending quantity');
ok(state.settings.seenItemIds?.includes('TRAVEL_RATION')===true,'Starter ration begins acknowledged');
let newItemState={...state,inventory:{...state.inventory,stacks:[...state.inventory.stacks,{itemId:'COPPER_ORE',quantity:2},{itemId:'EMBER_SHARD',quantity:1}]}};
ok(inventoryNewItemIds(newItemState).includes('COPPER_ORE')&&inventoryNewItemIds(newItemState).includes('EMBER_SHARD'),'First-time stored item types are marked new');
ok(!shouldAcknowledgeInventoryOnExit('Home','Inventory',newItemState),'Opening Inventory must leave NEW labels visible');
ok(!shouldAcknowledgeInventoryOnExit('Inventory','Inventory',newItemState),'Remaining in Inventory must leave NEW labels visible');
ok(shouldAcknowledgeInventoryOnExit('Inventory','Home',newItemState),'Leaving Inventory should acknowledge the current NEW items');
ok(shouldAcknowledgeInventoryOnExit('Inventory','World',{...newItemState,inventory:{...newItemState.inventory,stacks:[]},bank:{...newItemState.bank,stacks:[{itemId:'COPPER_ORE',quantity:1}]}}),'Leaving Inventory should also acknowledge new items stored only in Bank');
ok(inventoryNewItemIds(state).includes('COOKED_MEADOW_PERCH'),'New starter backup food remains marked until acknowledged');
ok(shouldAcknowledgeInventoryOnExit('Inventory','Home',state),'Leaving Inventory acknowledges the new starter backup food');
const acknowledgedStarter=acknowledgeAllInventoryItems(state);
ok(!shouldAcknowledgeInventoryOnExit('Inventory','Home',acknowledgedStarter),'Leaving Inventory with no new items should not issue a redundant acknowledgement');
ok(visibleStacks(stacks,'','new','name',[],['EMBER_SHARD'])[0].itemId==='EMBER_SHARD','New item filter');
ok(visibleStacks(stacks,'','all','new',[],['EMBER_SHARD'])[0].itemId==='EMBER_SHARD','New-first sort');
newItemState=acknowledgeInventoryItem(newItemState,'COPPER_ORE');
ok(!inventoryNewItemIds(newItemState).includes('COPPER_ORE')&&inventoryNewItemIds(newItemState).includes('EMBER_SHARD'),'Acknowledging one item clears only that item type');
newItemState=acknowledgeAllInventoryItems(newItemState);
ok(inventoryNewItemIds(newItemState).length===0,'Mark all seen clears current Inventory and Bank new items');
const legacySave:any=JSON.parse(JSON.stringify({...state,inventory:{...state.inventory,stacks:[...state.inventory.stacks,{itemId:'COPPER_ORE',quantity:4}]}}));delete legacySave.settings.seenItemIds;
const normalizedLegacy=normalizeSave(legacySave);
ok(!!normalizedLegacy.settings.seenItemIds?.includes('TRAVEL_RATION')&&!!normalizedLegacy.settings.seenItemIds?.includes('COPPER_ORE'),'Existing old-save storage is migrated as already seen');
const postMigrationDrop={...normalizedLegacy,inventory:{...normalizedLegacy.inventory,stacks:[...normalizedLegacy.inventory.stacks,{itemId:'EMBER_SHARD',quantity:1}]}};
ok(inventoryNewItemIds(postMigrationDrop).length===1&&inventoryNewItemIds(postMigrationDrop)[0]==='EMBER_SHARD','Items obtained after migration still become NEW');
let favoriteState=toggleInventoryFavorite(state,'TRAVEL_RATION');
ok(inventoryFavoriteIds(favoriteState).includes('TRAVEL_RATION'),'Favorite persists in settings');
ok(visibleStacks(stacks,'','favorites','name',inventoryFavoriteIds(favoriteState))[0].itemId==='TRAVEL_RATION','Favorites filter');
ok(visibleStacks(stacks,'','all','favorite',inventoryFavoriteIds(favoriteState))[0].itemId==='TRAVEL_RATION','Favorites-first sort');
favoriteState=toggleInventoryFavorite(favoriteState,'TRAVEL_RATION');
ok(!inventoryFavoriteIds(favoriteState).includes('TRAVEL_RATION'),'Favorite toggles off cleanly');
const validatedSettings=validateGameSettings({...state.settings,favoriteItemIds:['TRAVEL_RATION','TRAVEL_RATION']});
ok(validatedSettings.favoriteItemIds?.length===1&&validatedSettings.favoriteItemIds[0]==='TRAVEL_RATION','Settings validator deduplicates favorites');
const validatedSeen=validateGameSettings({...state.settings,seenItemIds:['COPPER_ORE','COPPER_ORE']});
ok(validatedSeen.seenItemIds?.length===1&&validatedSeen.seenItemIds[0]==='COPPER_ORE','Settings validator deduplicates seen item history');
const nearCapacity=storageCapacityStatus(Array.from({length:9},(_,index)=>({itemId:'STACK_'+index,quantity:1})),10);
ok(nearCapacity.level==='near'&&nearCapacity.free===1&&nearCapacity.percent===90,'Near-full storage status');
const fullCapacity=storageCapacityStatus(Array.from({length:10},(_,index)=>({itemId:'STACK_'+index,quantity:1})),10);
ok(fullCapacity.level==='full'&&fullCapacity.free===0,'Full storage status');
const favoriteProtected={...state,settings:{...state.settings,favoriteItemIds:['basic_sword']},inventory:{...state.inventory,stacks:[{itemId:'basic_sword',quantity:1}]}};
let favoriteSellBlocked=false;try{sellItem(favoriteProtected,'basic_sword')}catch(error){favoriteSellBlocked=error instanceof Error&&error.message.includes('Favorite item is protected')}
ok(favoriteSellBlocked,'Favorite items cannot be sold through core logic');
let favoriteSalvageBlocked=false;try{salvageItem(favoriteProtected,'basic_sword')}catch(error){favoriteSalvageBlocked=error instanceof Error&&error.message.includes('Favorite item is protected')}
ok(favoriteSalvageBlocked,'Favorite items cannot be salvaged through core logic');
let lockedState=toggleInventoryLock(state,'basic_sword');
ok(inventoryLockedIds(lockedState).includes('basic_sword'),'Item can be locked in persistent settings');
ok(normalizeSave(lockedState).settings.lockedItemIds?.includes('basic_sword')===true,'Save normalization preserves locks across restarts');
const legacyLockPreferences={...lockedState.settings,retiredChatSetting:true,unknownFuturePreference:42,chatEmoteTrayIds:['invalid_emote']} as unknown as typeof lockedState.settings;
const safeLockPreferences=settingsForOnlineCommand(legacyLockPreferences);
ok(safeLockPreferences.lockedItemIds?.includes('basic_sword')===true,'Online settings projection retains locked resources from legacy saves');
ok(!('unknownFuturePreference' in safeLockPreferences)&&!('retiredChatSetting' in safeLockPreferences),'Online settings projection removes unknown/retired legacy fields');
ok(validateGameSettings(safeLockPreferences).lockedItemIds?.includes('basic_sword')===true,'Online lock command passes strict settings validation');
ok(!inventoryFavoriteIds(lockedState).includes('basic_sword'),'Lock and favorite are independent');
let lockedSellState={...lockedState,inventory:{...lockedState.inventory,stacks:[{itemId:'basic_sword',quantity:1}]}};
let lockedSellBlocked=false;try{sellItem(lockedSellState,'basic_sword')}catch(error){lockedSellBlocked=error instanceof Error&&error.message.includes('Locked item')}
ok(lockedSellBlocked,'Single sale rejects a locked item');
let lockedSalvageBlocked=false;try{salvageItem(lockedSellState,'basic_sword')}catch(error){lockedSalvageBlocked=error instanceof Error&&error.message.includes('Locked item')}
ok(lockedSalvageBlocked,'Single salvage rejects a locked item');
const lockedBulkSummary=bulkSelectionSummary(lockedSellState,['basic_sword'],'inventory');
ok(lockedBulkSummary.sellableIds.length===0&&lockedBulkSummary.salvageableIds.length===0,'Bulk management excludes locked items');
let lockedBulkSellBlocked=false;try{bulkSellSelected(lockedSellState,['basic_sword'])}catch{lockedBulkSellBlocked=true}
ok(lockedBulkSellBlocked,'Bulk selling a protected-only selection is rejected');
let lockedBulkSalvageBlocked=false;try{bulkSalvageSelected(lockedSellState,['basic_sword'])}catch{lockedBulkSalvageBlocked=true}
ok(lockedBulkSalvageBlocked,'Bulk salvaging a protected-only selection is rejected');
const lockedBankState={...lockedSellState,bank:{...lockedSellState.bank,stacks:[{itemId:'basic_sword',quantity:1}]}};
let bankLockedBlocked=false;try{sellBankItem(lockedBankState,'basic_sword')}catch(error){bankLockedBlocked=error instanceof Error&&error.message.includes('Locked item')}
ok(bankLockedBlocked,'Bank selling rejects locked items');
lockedState=toggleInventoryLock(lockedState,'basic_sword');
ok(!inventoryLockedIds(lockedState).includes('basic_sword'),'Item unlocks without changing favorites');
const validatedLocks=validateGameSettings({...state.settings,lockedItemIds:['basic_sword','basic_sword']});
ok(validatedLocks.lockedItemIds?.length===1,'Settings validator deduplicates locks');
const legacySettings:any={...state.settings};delete legacySettings.lockedItemIds;
ok(validateGameSettings(legacySettings).lockedItemIds?.length===0,'Legacy settings without locks get empty list');
let badLocksRejected=false;try{validateGameSettings({...state.settings,lockedItemIds:['']})}catch{badLocksRejected=true}
ok(badLocksRejected,'Invalid locked item IDs are rejected');

const bulkBase={...state,inventory:{...state.inventory,stacks:[{itemId:'TRAVEL_RATION',quantity:20},{itemId:'COPPER_ORE',quantity:4},{itemId:'basic_sword',quantity:1},{itemId:'HOLY_WATER',quantity:2}]},bank:{stacks:[],capacity:10}};
const bulkIds=['TRAVEL_RATION','COPPER_ORE','basic_sword','HOLY_WATER'];
const emptyBulk=bulkSelectionSummary(bulkBase,[],'inventory');
ok(emptyBulk.selectedStackCount===0&&emptyBulk.transferableIds.length===0&&emptyBulk.sellableIds.length===0&&emptyBulk.sellGold===0,'Empty selection stays inert without recipe-protection processing');
const bulkSummary=bulkSelectionSummary(bulkBase,bulkIds,'inventory');
ok(bulkSummary.selectedStackCount===4&&bulkSummary.transferableStackCount===3&&bulkSummary.transferProtectedCount===1,'Bulk transfer keeps selected auto-eat food safe');
ok(bulkSummary.sellableStackCount===2&&bulkSummary.sellGold===30,'Bulk sell includes only eligible stack value');
const movedBulk=bulkTransferSelected(bulkBase,bulkIds,'inventory');
ok(movedBulk.inventory.stacks.length===1&&movedBulk.inventory.stacks[0].itemId==='TRAVEL_RATION','Bulk deposit leaves protected auto-eat stack carried');
ok(movedBulk.bank.stacks.some(stack=>stack.itemId==='COPPER_ORE')&&movedBulk.bank.stacks.some(stack=>stack.itemId==='basic_sword'),'Bulk deposit moves eligible full stacks');
const tooSmall={...bulkBase,bank:{stacks:[],capacity:1}},tooSmallBefore=JSON.stringify(tooSmall);
let atomicTransferBlocked=false;try{bulkTransferSelected(tooSmall,['COPPER_ORE','basic_sword'],'inventory')}catch(error){atomicTransferBlocked=error instanceof Error&&error.message.includes('Bank is full')}
ok(atomicTransferBlocked&&JSON.stringify(tooSmall)===tooSmallBefore,'Bulk transfer failure is atomic and does not partially mutate state');
const bulkFavorite={...bulkBase,settings:{...bulkBase.settings,favoriteItemIds:['basic_sword']}};
const soldBulk=bulkSellSelected(bulkFavorite,bulkIds);
ok(soldBulk.character!.gold===bulkFavorite.character!.gold+20,'Bulk sell totals only eligible non-protected stacks');
ok(soldBulk.inventory.stacks.some(stack=>stack.itemId==='basic_sword')&&soldBulk.inventory.stacks.some(stack=>stack.itemId==='TRAVEL_RATION'),'Bulk sell keeps favorite gear and auto-eat food');
ok(validateGameCommand({type:'bulk_transfer',args:{location:'inventory',ids:['COPPER_ORE']}}).type==='bulk_transfer','Bulk transfer command validates for online execution');
let invalidBulkCommand=false;try{validateGameCommand({type:'bulk_sell',args:{ids:Array.from({length:101},(_,index)=>'ITEM_'+index)}})}catch{invalidBulkCommand=true}
ok(invalidBulkCommand,'Bulk commands cap selections at 100 stacks');
const copperInspect=itemInspectModel(state,'COPPER_ORE');
ok(copperInspect.usedIn.every(recipe=>!recipe.recipeId.startsWith('CRAFT_V33_')),'Resource inspection must omit retired legacy craft uses');
ok(copperInspect.sources.some(source=>source.title==='Copper Vein'&&source.kind==='gathering'),'Quick Inspect exposes gathering sources');
ok(copperInspect.sources.some(source=>source.kind==='combat'),'Quick Inspect exposes combat drop sources');
ok(copperInspect.usedIn.some(recipe=>recipe.name==='Smelt Copper Ingot'&&recipe.quantity===10),'Quick Inspect exposes crafting uses');
const ingotInspect=itemInspectModel(state,'COPPER_INGOT');
ok(ingotInspect.sources.some(source=>source.kind==='crafting'&&source.title==='Smelt Copper Ingot'),'Quick Inspect exposes crafting acquisition sources');
const gearInspect=itemInspectModel(state,'basic_sword');
ok(gearInspect.upgrade?.rank===0&&gearInspect.upgrade.successChance===.95&&gearInspect.upgrade.nextRank===1,'Quick Inspect exposes the first regional equipment upgrade chance');
ok(gearInspect.stats?.attack===4&&gearInspect.sockets?.capacity===2,'Quick Inspect exposes effective stats and the fixed Stat/Effect socket capacity');
const copperGatherSource=copperInspect.sources.find(source=>source.title==='Copper Vein');
ok(copperGatherSource?.navigation?.kind==='skills'&&copperGatherSource.navigation.actionId==='COPPER_VEIN'&&copperGatherSource.navigation.regionId==='OLD_MINES','Gathering Quick Inspect routes to the exact source and region');
const copperCombatSource=copperInspect.sources.find(source=>source.kind==='combat');
ok(copperCombatSource?.navigation?.kind==='combat'&&!!copperCombatSource.navigation.monsterId&&!!copperCombatSource.navigation.regionId,'Combat Quick Inspect routes to an exact monster and region');
const ingotCraftSource=ingotInspect.sources.find(source=>source.kind==='crafting');
ok(ingotCraftSource?.navigation?.kind==='skills'&&ingotCraftSource.navigation.recipeId==='SMELT_COPPER_INGOT'&&ingotCraftSource.navigation.mode==='crafting','Crafted item source opens the exact recipe');
const copperUse=copperInspect.usedIn.find(recipe=>recipe.name==='Smelt Copper Ingot');
ok(copperUse?.navigation.kind==='skills'&&copperUse.navigation.recipeId==='SMELT_COPPER_INGOT','Crafting-use row opens the recipe that consumes the item');
ok(copperGatherSource?.availability?.status==='locked'&&copperGatherSource.availability.detail.includes(`Level ${rebaseLevel(16)}`),'Quick Inspect shows a locked region requirement before navigation');
const travelReadyState={...state,character:{...state.character!,level:20},skills:state.skills.map(row=>row.skillId==='mining'?{...row,level:20}:row),exploredRouteIds:['SCOUT_IRONWOOD'],currentRegionId:'GREENFIELDS'};
const travelCopper=itemInspectModel(travelReadyState,'COPPER_ORE').sources.find(source=>source.title==='Copper Vein');
ok(travelCopper?.availability?.status==='travel'&&travelCopper.availability.detail.includes('Old Mines'),'Unlocked off-region gathering source is marked TRAVEL');
const localCopper=itemInspectModel({...travelReadyState,currentRegionId:'OLD_MINES'},'COPPER_ORE').sources.find(source=>source.title==='Copper Vein');
ok(localCopper?.availability?.status==='ready'&&localCopper.availability.label==='READY','Unlocked local gathering source is marked READY');
const lowMiningState={...state,character:{...state.character!,level:20},exploredRouteIds:['SCOUT_IRONWOOD'],currentRegionId:'OLD_MINES'};
const oathstoneSource=itemInspectModel(lowMiningState,'OATHSTONE_ORE').sources.find(source=>source.title==='Oathstone Seam');
ok(oathstoneSource?.availability?.status==='locked'&&oathstoneSource.availability.detail.includes('Mining 16'),'Gathering source shows the actual skill-level blocker');
ok(copperUse?.availability.status==='ready'&&copperUse.availability.label==='AVAILABLE','Unlocked crafting use is labeled AVAILABLE');
const gatedRecipe=V33_EQUIPMENT_RECIPES.find(row=>row.classId==='IRONWARDEN'&&row.characterLevel>20)!;
const smithingReadyCharLocked={...state,character:{...state.character!,level:gatedRecipe.characterLevel-1},skills:state.skills.map(row=>row.skillId==='smithing'?{...row,level:100}:row)};
const characterGate=workingTowardDestinationAvailability(smithingReadyCharLocked,{kind:'skills',skillId:'smithing',mode:'crafting',recipeId:gatedRecipe.id,button:'Open recipe',detail:'Open V33 recipe.'});
ok(characterGate.status==='locked'&&characterGate.detail.includes('Level'),'V33 recipe availability reports Level blockers accurately');
const ironwardenWeapon=V33_EQUIPMENT_RECIPES.find(row=>row.classId==='IRONWARDEN'&&row.v33EquipmentTier==='T1'&&itemDef(row.output.itemId).slot==='weapon')!;
const gearReadyState={...state,character:{...state.character!,level:Math.max(state.character!.level,itemDef(ironwardenWeapon.output.itemId).requiredLevel??1)}};
const v33Gear=itemInspectModel(gearReadyState,ironwardenWeapon.output.itemId);
ok(v33Gear.gearDecision?.compatible===true&&v33Gear.gearDecision.replaces?.name==='Basic Sword','Gear Check identifies the currently equipped replacement');
ok((v33Gear.gearDecision?.loadoutDelta.attack??0)>0&&(v33Gear.gearDecision?.loadoutDelta.power??0)>0,'Gear Check exposes positive whole-loadout deltas');
ok((v33Gear.gearDecision?.maxLoadoutGain.attack??0)>0&&v33Gear.gearDecision?.maxRank===4,'Gear Check exposes remaining +4 loadout potential');
const setPreviewLevel=Math.max(itemDef('T1P_002').requiredLevel??1,itemDef('T1P_003').requiredLevel??1);
const setState={...state,character:{...state.character!,level:setPreviewLevel,equipment:{...state.character!.equipment,gloves:'T1P_003'}}};
const oathboundInspect=itemInspectModel(setState,'T1P_002');
ok(oathboundInspect.gearDecision?.set?.currentPieces===1&&oathboundInspect.gearDecision.set.previewPieces===2,'Gear Check previews authoritative v33 set-piece progress after equip');
ok(oathboundInspect.gearDecision?.set?.reached?.pieces===2&&oathboundInspect.gearDecision.set.next?.pieces===4,'Gear Check exposes reached and next v33 set milestones');
const socketState={...gearReadyState,character:{...gearReadyState.character!,gearEnhancements:{[ironwardenWeapon.output.itemId]:{rank:2,failures:0,gemIds:['WARD_SHARD']}}}};
const socketInspect=itemInspectModel(socketState,ironwardenWeapon.output.itemId);
ok(socketInspect.gearDecision?.gems[0]?.name==='Ward Shard'&&socketInspect.gearDecision.gems[0].percent===.02&&socketInspect.gearDecision.gems[0].stat==='Defense','Gear Check exposes current socket contribution');
const otherClassRecipe=V33_EQUIPMENT_RECIPES.find(row=>row.classId==='WAYFINDER')!;
const otherClassInspect=itemInspectModel(state,otherClassRecipe.output.itemId);
ok(otherClassInspect.gearDecision?.compatible===false,'Gear Check prevents misleading loadout deltas for another class');
ok(JSON.stringify(stacks)===original,'Sorting does not mutate save stacks');
ok(transferAmount(3,10)===3,'Quantity clamps to owned count');
ok(transferAmount(25,'all')===25,'All transfer');
ok(transferAmount(25,1)===1,'Single transfer');
ok(foodHealingAmount(state,'COOKED_SILVERFIN')===22,'Food potency is independent of the current HP deficit');
ok(displayStat(foodHealingAmount(state,'COOKED_SILVERFIN'))===220,'Silverfin healing matches the reduced 220 HP display');
ok(recoveryAmount(state,'TRAVEL_RATION')===0,'No healing at full HP');
ok(recoveryAmount({...state,character:{...state.character!,currentHp:effectiveStats(state).hp-2}},'TRAVEL_RATION')===2,'Healing clamps to missing HP');
ok(transferError(state,'TRAVEL_RATION',5,'inventory')==='','Valid transfer');
ok(!!transferError({...state,bank:{stacks:[],capacity:0}},'TRAVEL_RATION',1,'inventory'),'Full destination rejected');
ok(!!transferError(state,'TRAVEL_RATION',100,'inventory'),'Insufficient quantity rejected');
ok(!!transferError(state,'TRAVEL_RATION',1,'bank'),'Empty bank cannot withdraw');
// Synthetic projection benchmark (not a device frame-rate measurement).
// Keep duplicate-ID behavior exactly the same as Array.find, including malformed legacy saves.
const copies=Array.from({length:6000},(_,index)=>({id:'forge-'+index,quality:index%101,locked:index%11===0}));
copies.push({id:'forge-0',quality:1000,locked:false});
const copyBefore=JSON.stringify(copies),lookupStart=Date.now(),indexed=indexInventoryGearCopies(copies),buildMs=Date.now()-lookupStart;
ok(indexed.size===6000&&indexed.get('forge-0')===copies[0],'Indexed lookup keeps first matching unique Forge record');
ok(indexed.get('missing')===undefined,'A missing/legacy instance ID remains unlinked');
const ids=Array.from({length:1500},(_,index)=>index%17===0?'not-linked-'+index:'forge-'+(index*17%6000));
let naiveChecksum=0,indexedChecksum=0;const slowStart=Date.now();
for(const id of ids)naiveChecksum+=copies.find(copy=>copy.id===id)?.quality??-1;
const scanMs=Date.now()-slowStart,fastStart=Date.now();
for(const id of ids)indexedChecksum+=indexed.get(id)?.quality??-1;
const indexedMs=Date.now()-fastStart;
ok(naiveChecksum===indexedChecksum,'Indexed gear lookup preserves all 1,500 synthetic item outcomes');
ok(JSON.stringify(copies)===copyBefore,'Building gear index cannot modify persisted equipment records');
console.log('PROFILE inventory gear lookup: 6001 records, 1500 lookups; linear scan '+scanMs+'ms, index build '+buildMs+'ms, indexed reads '+indexedMs+'ms (CI host only).');
// The shared inspection audit must not expose another character's carried copy,
// a different item, an equipped copy, or any location from an inconsistent audit.
const ownership:CraftedGearOwnershipAudit={linked:[
 {instanceId:'own',itemId:'gear',place:'inventory',holderCharacterId:'hero'},
 {instanceId:'other',itemId:'gear',place:'inventory',holderCharacterId:'alt'},
 {instanceId:'bank',itemId:'gear',place:'bank'},
 {instanceId:'worn',itemId:'gear',place:'equipped',holderCharacterId:'hero'},
 {instanceId:'different',itemId:'other-gear',place:'inventory',holderCharacterId:'hero'},
],unlocatedInstanceIds:['legacy'],unmarkedPhysicalCopies:1,problems:[],consistent:true};
const ownershipBefore=JSON.stringify(ownership);
ok(inventoryInspectedGearLocations(ownership,'gear','inventory','hero').map(row=>row.instanceId).join(',')==='own','Inspection returns only the active character\'s verified carried copy');
ok(inventoryInspectedGearLocations(ownership,'gear','bank','hero').map(row=>row.instanceId).join(',')==='bank','Shared bank inspection is independent of active character');
ok(inventoryInspectedGearLocations({...ownership,problems:['conflict']},'gear','inventory','hero').length===0,'Inspection fails closed on any ownership conflict');
ok(inventoryInspectedGearLocations(ownership,null,'bank','hero').length===0,'No inspected item yields no copy candidates');
ok(JSON.stringify(ownership)===ownershipBefore,'Inspection projection does not mutate the ownership audit');
const toolRows=[{id:'tool',itemId:'first'},{id:'tool',itemId:'second'},{id:'other-tool',itemId:'third'}];
const toolIndex=indexInventoryGearCopies(toolRows);
ok(toolIndex.get('tool')===toolRows.find(row=>row.id==='tool'),'Tool record indexing preserves first-match behavior on duplicate IDs');
ok(validateGatheringToolRoll(toolIndex.get('tool'),'second')===undefined,'Invalid or mismatched tool records remain unverified');
console.log('PASS: inventory search, NEW tracking, favorites, safe bulk actions, Quick Inspect gear decisions and availability, capacity status, sorting, transfer preflight and healing previews');
