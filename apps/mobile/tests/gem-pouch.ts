import {convertLegacyGemsV2,legacyGemConversionTargetV2,previewLegacyGemConversionV2} from '../src/core/legacy-gem-conversion-v2';
import {GEM_TRANSITION_ENABLED_V2,NATIVE_STAT_GEMS_ENABLED_V2,NATIVE_EFFECT_GEMS_ENABLED_V2} from '../src/content/gem-transition-v2';
import {totalXpAtLevel} from '../src/core/progression';
import {createCharacter,depositAllMaterials,depositToBank,newGame} from '../src/core/game';
import {switchAccountCharacter} from '../src/core/account-actions';
import {bulkTransferSelected} from '../src/core/inventory-bulk';
import {inventoryFeedbackIntent,resolveInventoryActionFeedback} from '../src/core/inventory-action-feedback';
import {gemSocketAvailable,gearEnhancement,socketGem,replaceGem,unsocketGem} from '../src/core/equipment-enhancement';
import {cancelEquipmentCraft,claimAllReadyEquipmentCrafts,claimForgeJob,startGemRefinement,startGemCombine} from '../src/core/equipment-crafting-queue';
import {gemDepositDestination,gemPouch,gemPouchUpgradePreview,gemStorageQuantity,migrateGemPouch,sellPouchGem,storePouchGem,upgradeGemPouch} from '../src/core/gem-pouch';
import {gemRefineRecipeIdV1,gemCombineRecipeIdV1,dismantleGemV1,isGemFamilyRecipeUnlockedV1} from '../src/core/gem-progression-v1';
import {gemPouchBonusDisplayV1} from '../src/core/gem-pouch-bonus-display';
import {MOBILE_GEM_FAMILIES_V1} from '../src/content/gems-v1';
import {normalizeSave} from '../src/core/save-normalization';
import {itemInspectModel} from '../src/core/item-inspect';
import {executeGameCommand,validateGameCommand} from '../src/core/game-commands';

function ok(value:unknown,message:string){if(!value)throw new Error(message)}
const emberBonus=gemPouchBonusDisplayV1('EMBER_SHARD');
ok(emberBonus.active&&emberBonus.bonus==='+1.6–2.4% Attack when socketed','Legacy Ember Shard must describe its real attack bonus, not generic material text');
ok(gemPouchBonusDisplayV1('WARD_SHARD').bonus.includes('+1.6–2.4% Defense'),'Legacy Ward Shard must show its defense bonus');
ok(gemPouchBonusDisplayV1('VITALITY_HEART_GEM').bonus.includes('+4–6% Max HP'),'Legacy Vitality Heart must show its HP bonus');
ok(gemPouchBonusDisplayV1('BOSSBANE_SIGIL').bonus.includes('+2.4–3.6% combat power against bosses'),'Legacy effect gems must show their actual combat effect');
const cutVitality=gemPouchBonusDisplayV1('gem:stat_vitality:g1');
ok(cutVitality.active&&cutVitality.bonus.includes('Max HP')&&cutVitality.bonus.includes('when socketed'),'Canonical stat gems must show their grade-dependent socket bonus');
const momentumBonus=gemPouchBonusDisplayV1('gem:effect_momentum:g1');
ok(momentumBonus.active&&momentumBonus.bonus.includes('stacking damage')&&momentumBonus.detail?.includes('Possible socket strength'),'Canonical effect gems must show both behavior and magnitude');
const unrefinedBonus=gemPouchBonusDisplayV1('raw_gem:stat_vitality:g1');
ok(!unrefinedBonus.active&&unrefinedBonus.bonus.includes('No active bonus')&&unrefinedBonus.detail?.includes('After refining'),'Unrefined gems must not imply a currently active buff');

const rawId='raw_gem:stat_vitality:g1',gemId='gem:stat_vitality:g1';
const start=createCharacter(newGame(0),'IRONWARDEN','Pouch Tester');

const mergeBase=storePouchGem({...start,character:{...start.character!,gold:5000},skills:start.skills.map(row=>row.skillId==='enchanting'?{...row,level:8}:row)},'gem:stat_might:g1',3);
ok(gemPouch(mergeBase).stacks.find(row=>row.itemId==='gem:stat_might:g1')?.quantity===3,'Merge regression starts with all three gems in shared Gem Pouch');
let favMergeBlocked=false;
try{executeGameCommand({...mergeBase,settings:{...mergeBase.settings,favoriteItemIds:['gem:stat_might:g1']}},{type:'gem_combine',args:{familyId:'stat_might',grade:1}},1000)}catch(error){favMergeBlocked=String(error).includes('Unfavorite')}
ok(favMergeBlocked,'Server must not consume favorited pouch gems during merge');
let lockMergeBlocked=false;
try{executeGameCommand({...mergeBase,settings:{...mergeBase.settings,lockedItemIds:['gem:stat_might:g1']}},{type:'gem_combine',args:{familyId:'stat_might',grade:1}},1000)}catch(error){lockMergeBlocked=String(error).includes('Unfavorite')}
ok(lockMergeBlocked,'Server must not consume locked pouch gems during merge');
const mergeStarted=executeGameCommand(mergeBase,{type:'gem_combine',args:{familyId:'stat_might',grade:1}},1000).state;
const mergeXpBefore=mergeStarted.skills.find(row=>row.skillId==='enchanting')!.xp;
ok(mergeXpBefore===mergeBase.skills.find(row=>row.skillId==='enchanting')!.xp,'Starting a merge must not award XP before a completed Forge claim');
ok(gemStorageQuantity(mergeStarted,'gem:stat_might:g1')===0,'Starting a Gem Pouch merge consumes exactly three source gems');
const mergeJob=mergeStarted.account.equipmentCraftingQueue?.find(row=>row.recipeId==='gem_combine:stat_might:g1');
ok(!!mergeJob,'Gem Pouch merge must enter the existing authoritative Forge queue');
const successfulMerge=claimForgeJob(mergeStarted,mergeJob!.id,mergeJob!.completesAtMs,0);
const mergeClaimed=successfulMerge.state;
ok(successfulMerge.gemSucceeded===true&&gemPouch(mergeClaimed).stacks.some(row=>row.itemId===(GEM_TRANSITION_ENABLED_V2?'gem:stat2_might:g2':'gem:stat_might:g2')&&row.quantity===1),'Successful merge returns upgraded gem to shared Gem Pouch');
// New combinations are probabilistic (G1 -> G2 = 90%). A failed claim
// destroys one of the three reserved gems and refunds two to shared storage.
const failedMerge=claimForgeJob(mergeStarted,mergeJob!.id,mergeJob!.completesAtMs,0.99);
ok(failedMerge.gemSucceeded===false,'Trusted roll above G1 success threshold must fail');
ok(gemStorageQuantity(failedMerge.state,'gem:stat_might:g1')===2&&gemStorageQuantity(failedMerge.state,(GEM_TRANSITION_ENABLED_V2?'gem:stat2_might:g2':'gem:stat_might:g2'))===0,'Failed merge returns exactly two reserved gems without creating the upgraded gem');
ok(!failedMerge.state.account.equipmentCraftingQueue?.some(row=>row.id===mergeJob!.id),'Failed gem merge settles its Forge job exactly once');
ok(mergeJob!.xpPerCraft!==undefined&&mergeJob!.xpPerCraft>0,'Gem combination must snapshot positive Enchanting XP in the Forge job');
ok(mergeClaimed.skills.find(row=>row.skillId==='enchanting')!.xp-mergeXpBefore===Math.floor(mergeJob!.xpPerCraft!+1e-9),'Claiming a completed merge awards the configured Enchanting XP to its owner');
let repeatMergeClaimBlocked=false;try{claimForgeJob(mergeClaimed,mergeJob!.id,mergeJob!.completesAtMs)}catch{repeatMergeClaimBlocked=true}
ok(repeatMergeClaimBlocked,'A finished merge cannot be claimed twice to duplicate Enchanting XP');

const base={...start,account:{...start.account,gemPouchMigrationDone:false},character:{...start.character!,level:70,gold:100000},inventory:{capacity:3,stacks:[{itemId:rawId,quantity:1},{itemId:'WISP_DUST',quantity:2}]},bank:{...start.bank,capacity:0,stacks:[]}};
const recipe=gemRefineRecipeIdV1('stat_vitality',1);
const reserved=startGemRefinement(base,recipe,1000);
const migratedInputs=migrateGemPouch(base);
ok(gemPouch(migratedInputs).stacks.some(row=>row.itemId===rawId),'Raw gems migrated into the pouch must be usable by Enchanting');
const pouchStarted=startGemRefinement(migratedInputs,recipe,1000);
const pouchClaimed=claimForgeJob(pouchStarted.state,pouchStarted.job.id,pouchStarted.job.completesAtMs);
ok(gemStorageQuantity(pouchClaimed.state,rawId)===0&&gemPouch(pouchClaimed.state).stacks.some(row=>row.itemId===gemId),'A gem crafted from pouch-owned inputs must return to the pouch');
const equipped={...pouchClaimed.state,character:{...pouchClaimed.state.character!,equipment:{...pouchClaimed.state.character!.equipment,weapon:'basic_sword'}}};
const socketed=socketGem(equipped,'basic_sword',gemId);
ok(gemStorageQuantity(socketed,gemId)===0,'Socketing must consume gems directly from the pouch');
let extractionRejected=false;
try{unsocketGem(socketed,'basic_sword',0)}catch(error){extractionRejected=String(error).includes('cannot be extracted')}
ok(extractionRejected,'Installed gems must not be extracted from the shared pouch');
ok(gemStorageQuantity(socketed,gemId)===0,'Rejected extraction must not refund a socketed gem');
const filler=MOBILE_GEM_FAMILIES_V1.slice(0,30).map(family=>({itemId:'raw_gem:'+family.familyId+':g1',quantity:2}));
ok(filler.length===30,'The regression must fill all 30 pouch slots');
const fullPouch={...reserved.state,account:{...reserved.state.account,gemPouch:{capacity:30,stacks:filler}}};

const existingStack={...fullPouch,inventory:{capacity:1,stacks:[{itemId:gemId,quantity:8}]}};
const stacked=claimForgeJob(existingStack,reserved.job.id,reserved.job.completesAtMs);
ok(stacked.state.inventory.stacks[0].quantity===9,'Full pouch must still allow stacking a claim into legacy Inventory');
ok(stacked.state.account.equipmentCraftingQueue?.length===0,'Successful gem claim removes the job exactly once');

const fullStorage={...fullPouch,inventory:{capacity:1,stacks:[{itemId:'WISP_DUST',quantity:1}]}};
let errorMessage='';
try{claimForgeJob(fullStorage,reserved.job.id,reserved.job.completesAtMs)}catch(error){errorMessage=error instanceof Error?error.message:''}
ok(errorMessage.includes('Gem Pouch, Inventory and Bank are full'),'A genuinely full account must show the complete storage failure reason');
const blocked=claimAllReadyEquipmentCrafts(fullStorage,reserved.job.completesAtMs,.5);
ok(blocked.claimed.length===0&&blocked.blocked.length===1,'Bulk claim must keep the unclaimable gem job pending');
ok(blocked.state.account.equipmentCraftingQueue?.some(row=>row.id===reserved.job.id),'Blocked claims must never delete crafted gems');

ok(gemPouchUpgradePreview(fullStorage)?.capacity===40,'First upgrade increases pouch from 30 to 40');
ok(validateGameCommand({type:'gem_pouch_upgrade'}).type==='gem_pouch_upgrade','Authoritative command accepts Gem Pouch upgrades');
const upgraded=executeGameCommand(fullStorage,{type:'gem_pouch_upgrade'},reserved.job.completesAtMs,{});
ok(gemPouch(upgraded.state).capacity===40,'Upgrades must be applied by the authoritative command path');
ok(upgraded.state.character!.gold===fullStorage.character!.gold-5000,'Upgrades charge Gold exactly once');
const recovered=claimForgeJob(upgraded.state,reserved.job.id,reserved.job.completesAtMs+1);
ok(gemPouch(recovered.state).stacks.some(stack=>stack.itemId===gemId&&stack.quantity===1),'Upgrading must unblock pending gem claims');
ok(!recovered.state.account.equipmentCraftingQueue?.length,'Recovered claim must settle once');

const stackedPouch=storePouchGem(storePouchGem(start,gemId,3),gemId,2);
const inspection=itemInspectModel(stackedPouch,gemId);
ok(inspection.pouchQuantity===5&&inspection.totalQuantity===5,'Item Quick Inspect must count account-wide Gem Pouch gems in total ownership');
const saleBase={...stackedPouch,character:{...stackedPouch.character!,gold:100}};
const sold=executeGameCommand(saleBase,{type:'gem_pouch_sell',args:{itemId:gemId,quantity:2}},1000);
ok(gemStorageQuantity(sold.state,gemId)===3,'Selling gems must remove only the requested pouch units');
ok(sold.state.character!.gold===100+2*120,'Selling Cut gems credits the canonical per-gem Gold value');
let favoriteBlocked=false;try{sellPouchGem({...saleBase,settings:{...saleBase.settings,favoriteItemIds:[gemId]}},gemId,1)}catch{favoriteBlocked=true}
ok(favoriteBlocked,'Favorite gems must remain protected from pouch selling');
let lockedBlocked=false;try{sellPouchGem({...saleBase,settings:{...saleBase.settings,lockedItemIds:[gemId]}},gemId,1)}catch{lockedBlocked=true}
ok(lockedBlocked,'Locked gems must remain protected from pouch selling');
let oversellBlocked=false;try{sellPouchGem(saleBase,gemId,6)}catch{oversellBlocked=true}
ok(oversellBlocked,'Pouch selling cannot mint Gold from nonexistent gems');
ok(gemPouch(stackedPouch).stacks.length===1&&gemStorageQuantity(stackedPouch,gemId)===5,'Matching gems must occupy a single pouch slot');

const oldSave={...start,account:{...start.account,gemPouch:undefined,gemPouchMigrationDone:false},inventory:{...start.inventory,stacks:[{itemId:gemId,quantity:3},{itemId:'WISP_DUST',quantity:1}]},bank:{...start.bank,stacks:[{itemId:gemId,quantity:2},{itemId:rawId,quantity:1}]}};
const migrated=normalizeSave(oldSave);
ok(gemStorageQuantity(migrated,gemId)===5&&gemPouch(migrated).stacks.find(row=>row.itemId===gemId)?.quantity===5,'Existing Inventory and Bank gems must migrate without loss');
ok(migrated.inventory.stacks.every(row=>row.itemId!=='gem:stat_vitality:g1')&&migrated.bank.stacks.every(row=>row.itemId!=='gem:stat_vitality:g1'),'Migrated gem stacks must not also remain in legacy storage');
const twice=normalizeSave(migrated);
ok(gemStorageQuantity(twice,gemId)===5,'Loading an already migrated save must not duplicate gems');

const excessId='gem:stat_might:g5';
const crowded={...start,account:{...start.account,gemPouch:{capacity:30,stacks:filler},gemPouchMigrationDone:false},inventory:{...start.inventory,stacks:[{itemId:excessId,quantity:2}]}};
const preserved=migrateGemPouch(crowded);
ok(gemPouch(preserved).stacks.length===30&&gemStorageQuantity(preserved,excessId)===2,'Migration cannot discard gems when every pouch slot is taken');
let noGold=false;try{upgradeGemPouch({...start,character:{...start.character!,level:10,gold:0}})}catch{noGold=true}
ok(noGold,'Pouch upgrades must require the authored Gold price');

// Depositing a gem (including raw/unrefined gems) must use the shared Gem Pouch
// rather than the ordinary account Bank, whether submitted singly or in bulk.
const carried={...start,inventory:{...start.inventory,stacks:[{itemId:gemId,quantity:5},{itemId:rawId,quantity:3}]}};
const depositIntent=inventoryFeedbackIntent(carried,{kind:'deposit',itemId:gemId,quantity:2});
const deposited=executeGameCommand(carried,{type:'deposit',args:{id:gemId,quantity:2}},1000).state;
ok(gemDepositDestination(carried,gemId)==='gem_pouch','New gem should prefer a free pouch slot');
ok(gemPouch(deposited).stacks.some(stack=>stack.itemId===gemId&&stack.quantity===2),'Normal Deposit sends a gem to the pouch');
ok(deposited.bank.stacks.every(stack=>stack.itemId!==gemId),'Normal Deposit must not bypass the pouch for Bank');
ok(deposited.inventory.stacks.some(stack=>stack.itemId===gemId&&stack.quantity===3),'Deposit removes exactly the requested number from Inventory');
ok(resolveInventoryActionFeedback(depositIntent,carried)===null,'Pouch feedback waits for committed state');
ok(resolveInventoryActionFeedback(depositIntent,deposited)?.message.includes('Gem Pouch'),'Successful pouch deposit reports its actual destination');
const rawDeposited=depositToBank(deposited,rawId,3);
ok(gemPouch(rawDeposited).stacks.some(stack=>stack.itemId===rawId&&stack.quantity===3),'Unrefined gems use the pouch too');

const sameGemFiller={...fullPouch,inventory:{...fullPouch.inventory,stacks:[{itemId:filler[0].itemId,quantity:7}]}};
const stackedIntoFull=depositToBank(sameGemFiller,filler[0].itemId,7);
ok(gemPouch(stackedIntoFull).stacks.find(stack=>stack.itemId===filler[0].itemId)?.quantity===9,'Full pouch still stacks an already owned gem type');
ok(stackedIntoFull.bank.stacks.every(stack=>stack.itemId!==filler[0].itemId),'Existing pouch stack never unnecessarily uses Bank');

const fullPouchDeposit={...fullPouch,inventory:{...fullPouch.inventory,stacks:[{itemId:gemId,quantity:4}]},bank:{...fullPouch.bank,capacity:120,stacks:[]}};
ok(gemDepositDestination(fullPouchDeposit,gemId)==='bank','A new gem type goes to Bank when pouch slots are full');
const bankIntent=inventoryFeedbackIntent(fullPouchDeposit,{kind:'deposit',itemId:gemId,quantity:4});
const bankFallback=depositToBank(fullPouchDeposit,gemId,4);
ok(bankFallback.bank.stacks.some(stack=>stack.itemId===gemId&&stack.quantity===4),'Full pouch falls back to Bank');
ok(gemPouch(bankFallback).stacks.length===30,'Bank fallback must not overfill pouch');
ok(resolveInventoryActionFeedback(bankIntent,bankFallback)?.message.includes('Bank'),'Fallback reports Bank instead of Gem Pouch');
const noRoom={...fullPouchDeposit,bank:{...fullPouchDeposit.bank,capacity:0,stacks:[]}};
let noRoomError='';try{depositToBank(noRoom,gemId,4)}catch(e){noRoomError=e instanceof Error?e.message:''}
ok(noRoomError==='Gem Pouch and Bank are full','A full pouch AND Bank must reject without silently losing inventory');
ok(noRoom.inventory.stacks[0].quantity===4&&gemStorageQuantity(noRoom,gemId)===4,'Failed deposit leaves original ownership unchanged');

const bulkBase={...start,inventory:{...start.inventory,stacks:[{itemId:gemId,quantity:2},{itemId:'COPPER_ORE',quantity:5}]}};
const bulkIntent=inventoryFeedbackIntent(bulkBase,{kind:'bulk_transfer',direction:'deposit',stacks:2,units:7});
const bulkDeposited=bulkTransferSelected(bulkBase,[gemId,'COPPER_ORE'],'inventory');
ok(gemPouch(bulkDeposited).stacks.find(stack=>stack.itemId===gemId)?.quantity===2,'Bulk deposit routes selected gems to pouch');
ok(bulkDeposited.bank.stacks.find(stack=>stack.itemId==='COPPER_ORE')?.quantity===5,'Bulk deposit routes ordinary materials to Bank');
ok(resolveInventoryActionFeedback(bulkIntent,bulkDeposited)?.message.includes('Bulk deposit complete'),'Bulk feedback works when some items go to pouch');

// The canonical GameState.account (including Gem Pouch and capacity upgrades)
// is shared between character snapshots and survives character switches.
const otherCharacterId='Pouch-account-second-character';
const shared={...deposited,otherCharacters:[{character:{...deposited.character!,id:otherCharacterId,name:'Second Character'},inventory:{stacks:[],capacity:30},overflow:{stacks:[],expiresAtMs:null},activity:null,skills:deposited.skills,quests:deposited.quests,currentRegionId:deposited.currentRegionId}]};
const switched=switchAccountCharacter(shared,otherCharacterId,1000);
ok(switched.character?.id===otherCharacterId&&gemPouch(switched).stacks.find(stack=>stack.itemId===gemId)?.quantity===2,'Gem Pouch is shared across all account characters');
ok(gemPouch(normalizeSave(switched)).stacks.find(stack=>stack.itemId===gemId)?.quantity===2,'Account shared Gem Pouch survives save normalization');
ok(depositAllMaterials({...rawDeposited,inventory:{...rawDeposited.inventory,stacks:[{itemId:'COPPER_ORE',quantity:1}]}}).bank.stacks.some(s=>s.itemId==='COPPER_ORE'),'Ordinary auto-deposit materials still use Bank');

console.log('PASS: account-shared Gem Pouch deposits, fallbacks, feedback, migration, stacking, recovery, upgrades');

const nativeRawId='raw_gem:stat2_fortitude:g1',nativeGemId='gem:stat2_fortitude:g1';
let nativeState=storePouchGem({...start,character:{...start.character!,gold:100000},skills:start.skills.map(row=>row.skillId==='enchanting'?{...row,level:20,xp:totalXpAtLevel(20)}:row),inventory:{...start.inventory,stacks:[{itemId:'WISP_DUST',quantity:2}]}},nativeRawId,1);
nativeState=storePouchGem(nativeState,nativeGemId,2);
nativeState=storePouchGem(nativeState,'gem:stat_iron:g1',2);
nativeState=storePouchGem(nativeState,'gem:stat_ward:g1',2);
ok(gemStorageQuantity(nativeState,nativeRawId)===1,'Native raw gem survives pouch normalization');
const nativeJob=startGemRefinement(nativeState,gemRefineRecipeIdV1('stat2_fortitude',1),1000);
nativeState=claimForgeJob(nativeJob.state,nativeJob.job.id,nativeJob.job.completesAtMs).state;
ok(gemStorageQuantity(nativeState,nativeGemId)===3&&gemStorageQuantity(nativeState,nativeRawId)===0,'Refine yields exactly one native refined gem');
const nativeMerge=startGemCombine(nativeState,gemCombineRecipeIdV1('stat2_fortitude',1),nativeJob.job.completesAtMs+1000);
const nativeFailed=claimForgeJob(nativeMerge.state,nativeMerge.job.id,nativeMerge.job.completesAtMs,.99).state;
ok(gemStorageQuantity(nativeFailed,nativeGemId)===2&&gemStorageQuantity(nativeFailed,'gem:stat2_fortitude:g2')===0,'Native failure returns two original gems');
const nativeSucceeded=claimForgeJob(nativeMerge.state,nativeMerge.job.id,nativeMerge.job.completesAtMs,0).state;
ok(gemStorageQuantity(nativeSucceeded,'gem:stat2_fortitude:g2')===1&&gemStorageQuantity(nativeSucceeded,nativeGemId)===0,'Native merge creates its own higher grade');
ok(gemStorageQuantity(nativeSucceeded,'gem:stat_iron:g1')===2&&gemStorageQuantity(nativeSucceeded,'gem:stat_ward:g1')===2,'Legacy sibling stacks are never consumed');
const nativeDismantled=dismantleGemV1(nativeSucceeded,'gem:stat2_fortitude:g2',1);
ok(gemStorageQuantity(nativeDismantled,'gem:stat2_fortitude:g2')===0&&gemStorageQuantity(nativeDismantled,'GEM_DUST')===3,'Native dismantling conserves dust and identity');
ok(isGemFamilyRecipeUnlockedV1({...start,account:{...start.account,unlockedKnowledgeIds:['recipe_gem_flow']}},'effect2_cadence'),'Historical recipe knowledge carries forward without rewriting IDs');
// A deliberately equipped real gear definition is required: the old test
// could pass by hitting the unrelated not-equipped error before the gate.
const nativeSocketBase=storePouchGem({...nativeState,character:{...nativeState.character!,equipment:{...nativeState.character!.equipment,weapon:'basic_sword'}}},'gem:effect2_cadence:g1',1);
const nativeSocketOccupied=socketGem(nativeSocketBase,'basic_sword','gem:stat_iron:g1',.5);
const socketBefore=JSON.stringify(gearEnhancement(nativeSocketOccupied,'basic_sword'));
const nativeGuardState=JSON.stringify(nativeSocketOccupied);
if(NATIVE_STAT_GEMS_ENABLED_V2&&NATIVE_EFFECT_GEMS_ENABLED_V2){
 ok(gemSocketAvailable('gem:stat_iron:g1')&&gemSocketAvailable(nativeGemId)&&gemSocketAvailable('gem:effect2_cadence:g1'),'Native 2.0 families become socketable once the cutover is on');
}else{
ok(gemSocketAvailable('gem:stat_iron:g1')&&!gemSocketAvailable(nativeGemId)&&!gemSocketAvailable('gem:effect2_cadence:g1'),'Only legacy socket families are currently available');
for(const gem of [nativeGemId,'gem:effect2_cadence:g1']){
 for(const action of [socketGem,replaceGem]){
  let blocked=false;try{action(nativeSocketOccupied,'basic_sword',gem,0)}catch(error){blocked=String(error).includes('not yet available for socketing')}
  ok(blocked,'Native gem must reach the exact release fence, not an unrelated validation error');
 }
 for(const type of ['socket','replace_socket']){
  let blocked=false;try{executeGameCommand(nativeSocketOccupied,{type,args:{id:'basic_sword',gemId:gem}},nativeJob.job.completesAtMs+1000,{randomRoll:0})}catch(error){blocked=String(error).includes('not yet available for socketing')}
  ok(blocked,'Trusted command must reject unsupported native sockets');
 }
}
ok(JSON.stringify(nativeSocketOccupied)===nativeGuardState&&JSON.stringify(gearEnhancement(nativeSocketOccupied,'basic_sword'))===socketBefore,'Rejected sockets never change gems or equipment');
}
// Branch from a reserved merge to test cancellation without consuming
// the independent success/failure fixtures above.
const cancelledNative=cancelEquipmentCraft(nativeMerge.state,nativeMerge.job.id,nativeMerge.job.startedAtMs);
ok(gemStorageQuantity(cancelledNative.state,nativeGemId)===3&&gemPouch(cancelledNative.state).stacks.some(row=>row.itemId===nativeGemId&&row.quantity===3),'Native cancellation refunds all three original gems to shared pouch');
ok(gemStorageQuantity(cancelledNative.state,'gem:stat_iron:g1')===2&&gemStorageQuantity(cancelledNative.state,'gem:stat_ward:g1')===2,'Cancelling cannot refund predecessor families');
ok(!cancelledNative.state.account.equipmentCraftingQueue?.some(row=>row.id===nativeMerge.job.id),'Cancellation clears reservation exactly once');
let repeatCancelBlocked=false;try{cancelEquipmentCraft(cancelledNative.state,nativeMerge.job.id,nativeMerge.job.startedAtMs)}catch{repeatCancelBlocked=true}
ok(repeatCancelBlocked,'Cancelled job cannot refund twice');
// Synthetic legacy duplicate rows in Inventory while the shared pouch is
// full: one three-gem refund must produce 2+3+3, not 2+3+3+3.
const duplicateRefundBase={...nativeMerge.state,account:{...nativeMerge.state.account,gemPouch:{capacity:30,stacks:filler}},inventory:{...nativeMerge.state.inventory,stacks:[{itemId:nativeGemId,quantity:2},{itemId:nativeGemId,quantity:3}]}};
const duplicateRefund=cancelEquipmentCraft(duplicateRefundBase,nativeMerge.job.id,nativeMerge.job.startedAtMs).state;
ok(gemStorageQuantity(duplicateRefund,nativeGemId)===8,'Full-pouch cancellation increases total duplicate stack quantity only once');
ok(duplicateRefund.inventory.stacks.filter(row=>row.itemId===nativeGemId).map(row=>row.quantity).join(',')==='5,3','Refund preserves the untouched duplicate row');

// Opt-in cutover review: ordinary live callers still reserve legacy output.
const transitionBase=storePouchGem(storePouchGem({...nativeState,account:{...nativeState.account,equipmentCraftingQueue:[]}},'gem:stat_iron:g1',1),'gem:stat_ward:g1',1);
const oldMerge=startGemCombine(transitionBase,gemCombineRecipeIdV1('stat_iron',1),50000,1);
const newMerge=startGemCombine(transitionBase,gemCombineRecipeIdV1('stat_iron',1),50000,2);
ok(newMerge.recipe.output.itemId==='gem:stat2_fortitude:g2'&&newMerge.job.gemMergeOutputVersion===2,'New reservation freezes native output');
ok(claimForgeJob(oldMerge.state,oldMerge.job.id,oldMerge.job.completesAtMs,0).state.account.gemPouch?.stacks.some(r=>r.itemId==='gem:stat_iron:g2'),'Previously queued merge preserves old output');
const transitionSuccess=claimForgeJob(newMerge.state,newMerge.job.id,newMerge.job.completesAtMs,0).state;
ok(gemStorageQuantity(transitionSuccess,'gem:stat2_fortitude:g2')===1&&gemStorageQuantity(transitionSuccess,'gem:stat_ward:g1')===3,'Legacy merge consumes only identical family and grade');
const transitionFailure=claimForgeJob(newMerge.state,newMerge.job.id,newMerge.job.completesAtMs,.99).state;
ok(gemStorageQuantity(transitionFailure,'gem:stat_iron:g1')===2&&gemStorageQuantity(transitionFailure,'gem:stat2_fortitude:g2')===0,'Failed merge refunds original legacy inputs');
const mixedInsufficient=storePouchGem({...transitionBase,account:{...transitionBase.account,gemPouch:{capacity:30,stacks:[{itemId:'gem:stat_iron:g1',quantity:2}]}}},'gem:stat_ward:g1',1);
let crossBlocked=false;try{startGemCombine(mixedInsufficient,gemCombineRecipeIdV1('stat_iron',1),50000,2)}catch{crossBlocked=true}
ok(crossBlocked,'Cross-family merge cannot use successor siblings');
const conversionBase=storePouchGem(transitionBase,'raw_gem:effect_flow:g3',2);
const convertRows=[{itemId:'gem:stat_iron:g1',quantity:2},{itemId:'gem:stat_ward:g1',quantity:1},{itemId:'raw_gem:effect_flow:g3',quantity:2}];
const beforeConversion=JSON.stringify(conversionBase),quote=previewLegacyGemConversionV2(conversionBase,convertRows);
ok(quote.total===5&&quote.gold===0&&JSON.stringify(conversionBase)===beforeConversion,'Quote is free and read-only');
const converted=convertLegacyGemsV2(conversionBase,convertRows,true).state;
ok(gemStorageQuantity(converted,'gem:stat2_fortitude:g1')===gemStorageQuantity(conversionBase,'gem:stat2_fortitude:g1')+3,'Conversion grants one per source, even with common successor');
ok(gemStorageQuantity(converted,'raw_gem:effect2_cadence:g3')===2,'Raw conversion preserves grade and raw status');
ok(converted.character!.gold===conversionBase.character!.gold,'No conversion gold charge');
ok(legacyGemConversionTargetV2('EMBERHEART_GEM')==='gem:stat2_might:g2','Historical tier II preserved');
let protectedBlocked=false;try{convertLegacyGemsV2({...conversionBase,settings:{...conversionBase.settings,lockedItemIds:['gem:stat_iron:g1']}},convertRows,true)}catch{protectedBlocked=true}
ok(protectedBlocked,'Protected row blocks entire conversion');
let releaseBlocked=false;try{executeGameCommand(conversionBase,{type:'gem_convert_legacy',args:{rows:convertRows.map(row=>({...row,expectedOutputId:legacyGemConversionTargetV2(row.itemId)!}))}},50000)}catch(error){releaseBlocked=String(error).includes('not yet available')}
ok(GEM_TRANSITION_ENABLED_V2?!releaseBlocked:releaseBlocked,GEM_TRANSITION_ENABLED_V2?'Live conversion is open once the gem transition is on':'Release fence blocks live conversion until native combat is ready');
