import {V33_EQUIPMENT_RECIPES} from '../src/content/equipment-recipes-v33';
import {claimOverflowToBank,createCharacter,depositToBank,equipItem,newGame,sellItem,stackItems,unequipItem} from '../src/core/game';
import {claimAllReadyEquipmentCrafts,claimEquipmentCraft,equipmentCraftingQueue,startEquipmentCraft} from '../src/core/equipment-crafting-queue';
import {CRAFTED_COMMON_CHANCE,CRAFTED_UNCOMMON_CHANCE,CRAFTED_RARE_CHANCE,CRAFTED_EPIC_CHANCE,CRAFTED_LEGENDARY_CHANCE,CRAFTED_MYTHIC_CHANCE,craftedGearRarity,craftedGearRarityOutcomes,craftedRarityStatMultiplier} from '../src/core/crafted-gear-rarity';
import {MAX_CRAFTED_GEAR_INSTANCES,TARGET_CRAFTED_GEAR_COPIES_PER_ITEM,bestCraftedInstanceForItem,craftedGearCopyCapacity,craftedGearInstances,craftedGearStackRarity,equippedCraftedGearRarity,craftedGearQualityRoll,craftedGearQualityFromUnitRoll,craftedGearQualityChanceAtLeast,CRAFTED_GEAR_QUALITY_POWER,craftedGearDisplayQuality,craftedGearQualityMultiplier,craftClaimSubRoll,effectiveOwnedGearRarity,normalizeCraftedGearInstances,createCraftedGearInstance,craftedGearLegacyOwnershipAudit} from '../src/core/crafted-gear-instances';
import {enhancedGearStats,upgradeQuote} from '../src/core/equipment-enhancement';
import {equipmentDecisionModel} from '../src/core/equipment-decision';
import {itemDef} from '../src/content/items';
import {itemRarity} from '../src/core/item-rarity';
import {executeGameCommand} from '../src/core/game-commands';
import {normalizeSave} from '../src/core/save-normalization';
import {craftedGearCanAutoSell,planCraftedGearRetention,compareCraftedGearRetentionPower} from '../src/core/crafted-gear-retention';
import {proposeCraftedGearSettlement} from '../src/core/crafted-gear-settlement';
import {applyCharacterLoadout,saveCharacterLoadout} from '../src/core/character-loadouts';
import {auditCraftedGearOwnership,craftedGearCopiesAt,moveCraftedGearInstance,setCraftedGearInstanceLock} from '../src/core/crafted-gear-ownership';

function ok(value:unknown,message:string){if(!value)throw new Error(message)}

ok(CRAFTED_COMMON_CHANCE===.891,'Common-base Forge result chance must be exactly 89.10%');
ok(CRAFTED_UNCOMMON_CHANCE===.07,'Forge Uncommon result chance must be exactly 7%');
ok(CRAFTED_RARE_CHANCE===.03,'Forge Rare result chance must be exactly 3%');
ok(CRAFTED_EPIC_CHANCE===.006,'Forge Epic result chance must remain 0.60%');
ok(CRAFTED_LEGENDARY_CHANCE===.002,'Forge Legendary result chance must be exactly 0.20%');
ok(CRAFTED_MYTHIC_CHANCE===.001,'Forge Mythic result chance must remain 0.10%');

const recipe=V33_EQUIPMENT_RECIPES.find(row=>row.output.itemId==='T1P_001')!;
const base=itemRarity(itemDef(recipe.output.itemId));
ok(base==='common','T1P_001 must remain a useful Common baseline fixture');
ok(craftedGearRarity(recipe.output.itemId,0)==='mythic','Roll 0 should proc Mythic');
ok(craftedGearRarity(recipe.output.itemId,.000999)==='mythic','Mythic range should cover [0,0.001)');
ok(craftedGearRarity(recipe.output.itemId,.001)==='legendary','Legendary must start after Mythic');
ok(craftedGearRarity(recipe.output.itemId,.002999)==='legendary','Legendary must cover its complete 0.20% band');
ok(craftedGearRarity(recipe.output.itemId,.003)==='epic','Epic must begin after Mythic and Legendary');
ok(craftedGearRarity(recipe.output.itemId,.008999)==='epic','Epic must retain its full 0.60% band');
ok(craftedGearRarity(recipe.output.itemId,.009)==='rare','Rare must begin immediately after Epic');
ok(craftedGearRarity(recipe.output.itemId,.038999)==='rare','Rare must cover its full 3% band');
ok(craftedGearRarity(recipe.output.itemId,.039)==='uncommon','Uncommon must begin after Rare');
ok(craftedGearRarity(recipe.output.itemId,.108999)==='uncommon','Uncommon must cover its 7% band');
ok(craftedGearRarity(recipe.output.itemId,.109)==='common','The remaining Common range begins after all upgrade bands');
ok(craftedGearRarity(recipe.output.itemId,.999999)==='common','The highest valid roll must retain base Common');
const commonOutcomes=craftedGearRarityOutcomes(recipe.output.itemId);
ok(commonOutcomes.map(row=>row.rarity).join(',')==='common,uncommon,rare,epic,legendary,mythic',
  'The odds guide must show all six Forge rarities for Common-base equipment');
ok(Math.abs(commonOutcomes.reduce((sum,row)=>sum+row.chance,0)-1)<1e-12,
  'Final Forge rarity outcomes must add to 100%');
const expectedRarityChances=[.891,.07,.03,.006,.002,.001];
const expectedRarityStats=[1,1.12,1.28,1.5,1.8,2];
ok(commonOutcomes.every((row,index)=>Math.abs(row.chance-expectedRarityChances[index])<1e-12),
  'Displayed Forge probabilities must exactly match the full six-tier roll table');
ok(commonOutcomes.every((row,index)=>Math.abs(row.statMultiplier-expectedRarityStats[index])<1e-12),
  'Displayed rarity effects must use the actual stat multipliers, including Mythic 2×');


const tiers=['T1','T2','T3','T4','T5','T6','T7','T8','T9'] as const;
const sampleRolls=[0,.000999,.001,.002999,.003,.008999,.009,.038999,.039,.108999,.109,.5,.999999];
for(const tier of tiers){
  const tierRecipe=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier===tier);
  ok(tierRecipe, 'Missing Forge recipe fixture for '+tier);
  const itemId=tierRecipe!.output.itemId;
  const tierOutcomes=craftedGearRarityOutcomes(itemId);
  ok(tierOutcomes.map(row=>row.rarity).join(',')==='common,uncommon,rare,epic,legendary,mythic',
    'All equipment tiers must expose all six Forge rarities: '+tier);
  ok(tierOutcomes.every((row,index)=>Math.abs(row.chance-expectedRarityChances[index])<1e-12),
    'Forge rarity percentages must match T1 for '+tier);
  for(const roll of sampleRolls){
    ok(craftedGearRarity(itemId,roll)===craftedGearRarity(recipe.output.itemId,roll),
      'Forge rarity result must match T1 at tier '+tier+' and roll '+roll);
  }
}
const t9=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier==='T9')!;
ok(itemRarity(itemDef(t9.output.itemId))==='mythic','T9 authored tier metadata remains Mythic');
ok(craftedGearRarity(t9.output.itemId,.5)==='common','T9 normal Forge roll must no longer be guaranteed Mythic');
ok(craftedGearRarity(t9.output.itemId,.0005)==='mythic','T9 Mythic Forge chance must be the same 0.10% as T1');

let state=createCharacter(newGame(0),recipe.classId,'Instance Crafter','male');
state={...state,character:{...state.character!,level:recipe.characterLevel,gold:500000,equipmentPouch:{capacity:30,stacks:Array.from({length:30},()=>({itemId:V33_EQUIPMENT_RECIPES.find(row=>row.output.itemId!==recipe.output.itemId)!.output.itemId,quantity:1}))}},skills:state.skills.map(row=>row.skillId==='smithing'?{...row,level:Math.max(10,recipe.level),xp:50000}:row),inventory:{...state.inventory,capacity:80,stacks:recipe.inputs.map(input=>({itemId:input.itemId,quantity:input.quantity*4}))},bank:{...state.bank,capacity:200,stacks:[]}};
const beforeStats=enhancedGearStats(state,recipe.output.itemId),beforeQuote=upgradeQuote(state,recipe.output.itemId);

let started=startEquipmentCraft(state,recipe.id,1000);state=started.state;
let job=equipmentCraftingQueue(state)[0];
const epicClaim=claimEquipmentCraft(state,job.id,job.completesAtMs,.004);
state=epicClaim.state;
ok(epicClaim.result.rarity==='epic'&&epicClaim.result.qualityProc,'Trusted .004 claim roll should produce an Epic rarity upgrade');
ok(epicClaim.result.itemName===itemDef(recipe.output.itemId).name,'Trusted Forge results must include the actual equipment name for System chat');
ok(epicClaim.result.crafterName==='Instance Crafter','Trusted Forge results must use the owning character name for System chat');
ok(craftedGearInstances(state).length===1,'Claimed Forge gear must create a persisted instance');
ok(craftedGearInstances(state)[0].id.includes(job.id),'Crafted instance identity must derive from its authoritative Forge receipt');
ok(epicClaim.result.quality!==undefined&&epicClaim.result.quality>=0&&epicClaim.result.quality<=100,'Crafted equipment must persist a bounded 0–100 quality roll');
ok(epicClaim.result.quality===craftedGearQualityRoll(.004,job.id),'Quality must be deterministic from the trusted roll and job ID');
ok(craftedGearQualityRoll(.123456,'job-a')===craftedGearQualityRoll(.123456,'job-a'),'Retry must retain the same quality');
ok(craftedGearQualityRoll(.5,'quality-edge-12')===0,'New Forge quality rolls must be able to reach Q0');
ok(craftedGearQualityRoll(.5,'quality-edge-9')===100,'New Forge quality rolls must be able to reach Q100');

ok(CRAFTED_GEAR_QUALITY_POWER===1.25,'Forge quality bias must be deliberately gentle');
ok(craftedGearQualityFromUnitRoll(0)===0&&craftedGearQualityFromUnitRoll(.999999)===100,
  'Weighted quality still permits both endpoints, Q0 and Q100');
ok(craftedGearQualityFromUnitRoll(.5)<50,'Weighted quality should modestly favor lower results');
ok(craftedGearQualityFromUnitRoll(.9)<90,'An upper-decile random draw should not automatically give Q90+');
ok(craftedGearQualityChanceAtLeast(90)<.09&&craftedGearQualityChanceAtLeast(90)>.08,
  'Q90+ should occur about 8.8% of the time, down from uniform 10.9%');
ok(craftedGearQualityChanceAtLeast(75)<.22&&craftedGearQualityChanceAtLeast(75)>.20,
  'Q75+ should occur about 21% of the time');
ok(craftedGearQualityChanceAtLeast(100)>0&&craftedGearQualityChanceAtLeast(100)<.01,
  'Perfect Q100 items must remain obtainable but uncommon');
for(const sample of [0,.001,.12,.25,.5,.75,.95,.999999]){
  const result=craftedGearQualityFromUnitRoll(sample);
  ok(Number.isInteger(result)&&result>=0&&result<=100,'All weighted Forge quality outcomes stay in Q0–Q100');
}
for(const invalid of [-1,1,NaN,Infinity]){
  let rejected=false;try{craftedGearQualityFromUnitRoll(invalid)}catch{rejected=true}
  ok(rejected,'Invalid quality RNG input must fail closed');
}

ok(craftedGearInstances(state)[0].enhancement.rank===0&&craftedGearInstances(state)[0].enhancement.gemIds.length===0,'Fresh crafted instance must start unenhanced and unsocketed');
ok(effectiveOwnedGearRarity(state,recipe.output.itemId)==='epic','Best owned crafted copy should become effective rarity');
ok(craftedRarityStatMultiplier(recipe.output.itemId,'epic')>1,'Epic T1 proc must provide a real stat multiplier');
const epicStats=enhancedGearStats(state,recipe.output.itemId),epicQuote=upgradeQuote(state,recipe.output.itemId);
ok(epicStats.attack>beforeStats.attack||epicStats.defense>beforeStats.defense||epicStats.hp>beforeStats.hp,'Epic crafted copy must improve effective gear stats');
ok(epicQuote.gold>beforeQuote.gold,'Higher forged rarity must increase upgrade Gold cost');

started=startEquipmentCraft(state,recipe.id,job.completesAtMs+1);state=started.state;
job=equipmentCraftingQueue(state).find(row=>row.recipeId===recipe.id)!;
const commonClaim=claimEquipmentCraft(state,job.id,job.completesAtMs,.5);
state=commonClaim.state;
ok(commonClaim.result.rarity==='common','Second non-proc craft should preserve Common rarity');
ok(commonClaim.result.duplicateCount===1,'Second crafted copy should report one duplicate copy');
ok(craftedGearInstances(state).length===2,'Duplicate gear crafts must remain distinct owned instances');
ok(auditCraftedGearOwnership(state).consistent,'New Forge claims must physically link both distinct equipment copies to their authoritative instance records');
ok(craftedGearCopyCapacity(state,recipe.output.itemId).count===2&&craftedGearCopyCapacity(state,recipe.output.itemId).remaining===TARGET_CRAFTED_GEAR_COPIES_PER_ITEM-2,'Per-item copy capacity must count account owned copies');
const copiesAtCap=Array.from({length:TARGET_CRAFTED_GEAR_COPIES_PER_ITEM},(_,i)=>({
  ...craftedGearInstances(state)[0],id:`fixture-cap:${i}`,sourceReceiptKey:`fixture-cap:${i}`,rarity:'mythic' as const,quality:100,locked:false,
}));
const cappedInventory={...state.inventory,stacks:[
  ...state.inventory.stacks.filter(row=>row.itemId!==recipe.output.itemId),
  ...copiesAtCap.map(row=>({itemId:row.itemId,quantity:1,instanceId:row.id})),
]};
const cappedSeed={...state,inventory:cappedInventory,account:{...state.account,craftedGearInstances:copiesAtCap,craftedGearAutoSellMode:'off' as const}};
ok(auditCraftedGearOwnership(cappedSeed).consistent,'All 25 physical tagged copies must be correctly linked before mass-crafting settlement');

const belowCapCopies=copiesAtCap.slice(0,-1);
const belowCapSeed={...cappedSeed,
  inventory:{...cappedInventory,stacks:cappedInventory.stacks.filter(row=>row.instanceId!==copiesAtCap[copiesAtCap.length-1].id)},
  account:{...cappedSeed.account,craftedGearInstances:belowCapCopies},
};
const belowCapStart=startEquipmentCraft(belowCapSeed,recipe.id,job.completesAtMs+5000).state;
const belowCapJob=equipmentCraftingQueue(belowCapStart)[0];
const twentyFifthClaim=claimEquipmentCraft(belowCapStart,belowCapJob.id,belowCapJob.completesAtMs,.5);
ok(craftedGearCopyCapacity(twentyFifthClaim.state,recipe.output.itemId).count===TARGET_CRAFTED_GEAR_COPIES_PER_ITEM
  &&auditCraftedGearOwnership(twentyFifthClaim.state).consistent,
  'The 25th identical gear copy must remain claimable with auto-sell disabled');

const cappedStart=startEquipmentCraft(cappedSeed,recipe.id,job.completesAtMs+10000).state;
const cappedJob=equipmentCraftingQueue(cappedStart)[0];
let copyLimitRefused=false;try{claimEquipmentCraft(cappedStart,cappedJob.id,cappedJob.completesAtMs,.5)}catch(error){copyLimitRefused=error instanceof Error&&error.message.includes('copy limit')}
ok(copyLimitRefused,'Without opt-in, a 26th Forge copy must be held ready, never placed over the 25-copy cap');
const opted=executeGameCommand(cappedStart,{type:'gear_autosell',args:{enabled:true}},cappedJob.completesAtMs-100).state;
const beforeAutoGold=opted.character!.gold;
let rolledCopyBlocked=false;
try{claimEquipmentCraft(opted,cappedJob.id,cappedJob.completesAtMs,.5)}
catch(error){rolledCopyBlocked=error instanceof Error&&error.message.includes('Bonus stat rolls need your choice')}
ok(rolledCopyBlocked,'Even with Keep Best enabled, full-cap rolled gear must require manual stat-choice review');
ok(opted.character!.gold===beforeAutoGold
 &&craftedGearCopyCapacity(opted,recipe.output.itemId).count===TARGET_CRAFTED_GEAR_COPIES_PER_ITEM
 &&auditCraftedGearOwnership(opted).consistent
 &&equipmentCraftingQueue(opted).some(row=>row.id===cappedJob.id),
 'Refused rolled Forge claim must preserve Gold, all original copies and the claimable job');
const replaceCopies=copiesAtCap.map(row=>({...row,rarity:'common' as const,quality:0}));
const upgradeSeed={...cappedSeed,account:{...cappedSeed.account,craftedGearInstances:replaceCopies,craftedGearAutoSellMode:'keep_best_seven' as const}};
const upgradeStarted=startEquipmentCraft(upgradeSeed,recipe.id,job.completesAtMs+12000).state;
const upgradeJob=equipmentCraftingQueue(upgradeStarted)[0];
let rolledUpgradeBlocked=false;
try{claimEquipmentCraft(upgradeStarted,upgradeJob.id,upgradeJob.completesAtMs,.002)}
catch(error){rolledUpgradeBlocked=error instanceof Error&&error.message.includes('Bonus stat rolls need your choice')}
ok(rolledUpgradeBlocked,'At capacity, an apparently stronger rarity or quality must not auto-evict another rolled build');
ok(auditCraftedGearOwnership(upgradeStarted).consistent
 &&equipmentCraftingQueue(upgradeStarted).some(row=>row.id===upgradeJob.id)
 &&upgradeStarted.account.craftedGearInstances?.length===TARGET_CRAFTED_GEAR_COPIES_PER_ITEM,
 'Blocked stronger Forge roll must retain existing copies and the ready receipt');
const protectedCopies=replaceCopies.map(row=>({...row,locked:true}));
const protectedStarted=startEquipmentCraft({...upgradeSeed,account:{...upgradeSeed.account,craftedGearInstances:protectedCopies}},recipe.id,job.completesAtMs+13000).state;
const protectedJob=equipmentCraftingQueue(protectedStarted)[0];
let pendingProtected=false;try{claimEquipmentCraft(protectedStarted,protectedJob.id,protectedJob.completesAtMs,.002)}catch(error){pendingProtected=error instanceof Error&&(error.message.includes('manual review')||error.message.includes('Bonus stat rolls need your choice'))}
ok(pendingProtected,'If all prior copies are locked, the higher-tier result must stay pending for manual selection');

const physicalAudit=craftedGearLegacyOwnershipAudit(state,recipe.output.itemId);
ok(physicalAudit.recordedCraftedCopies===2&&physicalAudit.physicalCopies===2,'Legacy ownership audit must reconcile two Forge copies with their two physical stacks');
ok(physicalAudit.verifiedForAutoSell===false,'Matching legacy stock counts must never authorize a sale by instance ID');
const orphanAudit=craftedGearLegacyOwnershipAudit({...state,inventory:{...state.inventory,stacks:state.inventory.stacks.filter(row=>row.itemId!==recipe.output.itemId)}},recipe.output.itemId);
ok(orphanAudit.minimumUnlocatedInstanceCount>=1,'Removing stack evidence must surface unlocated record risk rather than silently deleting ownership');
const otherCharacterId='account-alt',otherCharacterAudit=craftedGearLegacyOwnershipAudit({...state,otherCharacters:[{character:{...state.character!,id:otherCharacterId,equipment:{weapon:recipe.output.itemId}},inventory:{stacks:[],capacity:10},overflow:{stacks:[],expiresAtMs:null},activity:null,skills:state.skills,quests:state.quests,currentRegionId:'Greenfields'}]},recipe.output.itemId);
ok(otherCharacterAudit.equippedCopies>=1&&otherCharacterAudit.physicalCopies===physicalAudit.physicalCopies+1,'Legacy audit must count equipment worn by an alternate account character');
const accountWithExtraGear={...state,otherCharacters:[{character:{...state.character!,id:otherCharacterId,equipment:{weapon:recipe.output.itemId}},inventory:{stacks:[],capacity:10},overflow:{stacks:[],expiresAtMs:null},activity:null,skills:state.skills,quests:state.quests,currentRegionId:'Greenfields'}]};
ok(craftedGearCopyCapacity(accountWithExtraGear,recipe.output.itemId).count===3,'25-copy projection must count legacy physical gear not yet linked to a Forge instance');
ok(craftedGearCopyCapacity(accountWithExtraGear,recipe.output.itemId).verified===false,'Legacy stock-count agreement must not be mistaken for verified item identity');


ok(new Set(craftedGearInstances(state).map(row=>row.id)).size===2,'Duplicate crafted copies need distinct instance IDs');

const legacyState={...state,inventory:{...state.inventory,stacks:state.inventory.stacks.map(row=>row.itemId===recipe.output.itemId?{itemId:row.itemId,quantity:row.quantity}:row)}};
const legacyLinkAudit=auditCraftedGearOwnership(legacyState);
ok(legacyLinkAudit.unlocatedInstanceIds.length===2&&!legacyLinkAudit.consistent,'Legacy untagged Forge copies must remain unverified, never guessed');
ok(legacyLinkAudit.unmarkedPhysicalCopies===2,'Untagged physical copies of an owned crafted item must remain visible in the migration audit');
const legacyIndex=legacyState.inventory.stacks.findIndex(row=>row.itemId===recipe.output.itemId&&row.instanceId===undefined);
const originalLegacyId=craftedGearInstances(legacyState)[0].id;
const manuallyLinked=executeGameCommand(legacyState,{type:'gear_link_legacy',args:{instanceId:originalLegacyId,from:'inventory',stackIndex:legacyIndex}},1180).state;
ok(manuallyLinked.inventory.stacks.some(row=>row.instanceId===originalLegacyId),'Manual legacy reconciliation must attach the original Forge receipt to the chosen physical item');
ok(auditCraftedGearOwnership(manuallyLinked).unlocatedInstanceIds.length===1,'Matching one legacy copy must not guess which remaining copy owns the other Forge roll');
let repeatedLinkDenied=false;try{executeGameCommand(manuallyLinked,{type:'gear_link_legacy',args:{instanceId:originalLegacyId,from:'inventory',stackIndex:legacyIndex}},1181)}catch{repeatedLinkDenied=true}
ok(repeatedLinkDenied,'A legacy Forge receipt already linked to one item cannot be reused to create another');
const originalLegacyRecords=craftedGearInstances(manuallyLinked);
ok(originalLegacyRecords.length===2&&originalLegacyRecords[0].quality===craftedGearInstances(legacyState)[0].quality,'Legacy reconciliation must never reroll, delete or duplicate forged equipment');

const ownedIds=craftedGearInstances(state).map(row=>row.id);
let taggedIndex=0;
const taggedState={...state,inventory:{...state.inventory,stacks:state.inventory.stacks.map(row=>
  row.itemId===recipe.output.itemId?{...row,instanceId:ownedIds[taggedIndex++]}:row)}};
const linkedAudit=auditCraftedGearOwnership(taggedState);
ok(linkedAudit.consistent&&linkedAudit.linked.length===2,'Explicit instance markers should verify exactly two physical Forge copies');
const legacyQ50State={...taggedState,account:{...taggedState.account,craftedGearInstances:craftedGearInstances(taggedState).map((row,i)=>i===0?{...row,quality:undefined}:row)}};
const explicitQ50State={...taggedState,account:{...taggedState.account,craftedGearInstances:craftedGearInstances(taggedState).map((row,i)=>i===0?{...row,quality:50}:row)}};
const oldQ50Equipped=executeGameCommand(legacyQ50State,{type:'gear_equip',args:{instanceId:ownedIds[0]}},1199).state;
const newQ50Equipped=executeGameCommand(explicitQ50State,{type:'gear_equip',args:{instanceId:ownedIds[0]}},1199).state;
const oldStats=enhancedGearStats(oldQ50Equipped,recipe.output.itemId),q50Stats=enhancedGearStats(newQ50Equipped,recipe.output.itemId);
ok(oldStats.hp===q50Stats.hp&&oldStats.attack===q50Stats.attack&&oldStats.defense===q50Stats.defense,
  'Legacy Q50 must give the exact same effective equipment stats as a new Q50 Forge roll');
ok(auditCraftedGearOwnership(oldQ50Equipped).consistent,'Equipping a legacy quality receipt must not alter physical ownership');
const equippedStatsAtQuality=(quality:number)=>{
  const adjusted={...taggedState,account:{...taggedState.account,craftedGearInstances:craftedGearInstances(taggedState).map((row,i)=>i===0?{...row,quality}:row)}};
  const equipped=executeGameCommand(adjusted,{type:'gear_equip',args:{instanceId:ownedIds[0]}},1199).state;
  return enhancedGearStats(equipped,recipe.output.itemId);
};
const q0Stats=equippedStatsAtQuality(0),q100Stats=equippedStatsAtQuality(100);
ok((['hp','attack','defense'] as const).some(stat=>q50Stats[stat]>0),
  'Equipment fixture must have meaningful base stats for quality scaling tests');
for(const stat of ['hp','attack','defense'] as const){
  if(q50Stats[stat]===0)continue;
  ok(Math.abs(q0Stats[stat]/q50Stats[stat]-.75)<1e-9,
    'Equipped Q0 must grant exactly 75% of the Q50 stat value for '+stat);
  ok(Math.abs(q100Stats[stat]/q50Stats[stat]-1.25)<1e-9,
    'Equipped Q100 must grant exactly 125% of the Q50 stat value for '+stat);
}
const equippedByCommand=executeGameCommand(taggedState,{type:'gear_equip',args:{instanceId:ownedIds[0]}},1200);
ok(equippedByCommand.state.character?.equipmentInstanceIds?.[itemDef(recipe.output.itemId).slot!]===ownedIds[0],'Validated game command must equip the selected exact-copy receipt');
ok(auditCraftedGearOwnership(equippedByCommand.state).consistent,'Equipped exact-copy command must preserve ownership audit consistency');
const loadoutWithCopy=saveCharacterLoadout({...equippedByCommand.state,character:{...equippedByCommand.state.character!,equippedFoodId:undefined}},0,'Exact sword',1210);
ok(loadoutWithCopy.character!.savedLoadouts?.[0]?.equipmentInstanceIds?.[itemDef(recipe.output.itemId).slot!]===ownedIds[0],'Saved loadouts must persist the specific rarity/quality equipment instance');
const loadoutCleared=executeGameCommand(loadoutWithCopy,{type:'gear_unequip',args:{instanceId:ownedIds[0]}},1211).state;
let loadoutDisposalDenied=false;try{executeGameCommand(loadoutCleared,{type:'gear_sell',args:{instanceId:ownedIds[0]}},1212)}catch(error){loadoutDisposalDenied=error instanceof Error&&error.message.includes('saved loadout')}
ok(loadoutDisposalDenied,'Saved loadout references must protect their physical equipment copies from sale');
const restoredExactLoadout=applyCharacterLoadout(loadoutCleared,loadoutWithCopy.character!.savedLoadouts![0].id);
ok(restoredExactLoadout.character?.equipmentInstanceIds?.[itemDef(recipe.output.itemId).slot!]===ownedIds[0],'Applying a saved loadout must re-equip the exact selected equipment copy');
ok(auditCraftedGearOwnership(restoredExactLoadout).consistent,'A saved exact-copy loadout apply must not duplicate equipment');

let equippedSaleDenied=false;try{executeGameCommand(equippedByCommand.state,{type:'gear_sell',args:{instanceId:ownedIds[0]}},1201)}catch(error){equippedSaleDenied=error instanceof Error&&error.message.includes('Unequip')}
ok(equippedSaleDenied,'An equipped exact gear copy must never be sold without unequipping');
const unequippedByCommand=executeGameCommand(equippedByCommand.state,{type:'gear_unequip',args:{instanceId:ownedIds[0]}},1202);
ok(auditCraftedGearOwnership(unequippedByCommand.state).consistent&&
  unequippedByCommand.state.inventory.stacks.some(row=>row.instanceId===ownedIds[0]),'Validated unequip must restore the identical instance to Inventory');
const lockedByCommand=executeGameCommand(unequippedByCommand.state,{type:'gear_lock',args:{instanceId:ownedIds[0],locked:true}},1203);
let lockedSaleDenied=false;try{executeGameCommand(lockedByCommand.state,{type:'gear_sell',args:{instanceId:ownedIds[0]}},1204)}catch(error){lockedSaleDenied=error instanceof Error&&error.message.includes('locked')}
ok(lockedSaleDenied,'Server command must refuse to sell a locked individual copy');
const movedByCommand=executeGameCommand(unequippedByCommand.state,{type:'gear_move',args:{instanceId:ownedIds[0],to:'bank'}},1205);
ok(movedByCommand.state.bank.stacks.some(row=>row.instanceId===ownedIds[0]),'Validated exact bank command should retain the original instance ID');
const beforeBankGold=movedByCommand.state.bank.gold??0;
const soldByCommand=executeGameCommand(movedByCommand.state,{type:'gear_sell',args:{instanceId:ownedIds[0]}},1206);
ok((soldByCommand.state.bank.gold??0)-beforeBankGold===itemDef(recipe.output.itemId).value,'Selling a specified Bank copy must credit exactly one vendor reward to Bank');
ok(craftedGearInstances(soldByCommand.state).every(row=>row.id!==ownedIds[0])&&auditCraftedGearOwnership(soldByCommand.state).consistent,'Exact-copy sale must remove physical and unique records together without touching other copies');
let replayedSaleDenied=false;try{executeGameCommand(soldByCommand.state,{type:'gear_sell',args:{instanceId:ownedIds[0]}},1207)}catch{replayedSaleDenied=true}
ok(replayedSaleDenied,'Repeated exact-item sale must not credit Gold again');

const extraLegacyCopy={...taggedState,bank:{...taggedState.bank,stacks:[...taggedState.bank.stacks,{itemId:recipe.output.itemId,quantity:1}]}};
ok(auditCraftedGearOwnership(extraLegacyCopy).unmarkedPhysicalCopies===1&&!auditCraftedGearOwnership(extraLegacyCopy).consistent,'An additional unmarked physical copy must prevent an exact-ownership all-clear');
ok(craftedGearCopiesAt(taggedState,recipe.output.itemId,'inventory').length===2,'Copy selection must use exact inventory instance markers');
const commonEquippedById=executeGameCommand(taggedState,{type:'gear_equip',args:{instanceId:ownedIds[1]}},1198).state;
const epicEquippedById=executeGameCommand(taggedState,{type:'gear_equip',args:{instanceId:ownedIds[0]}},1199).state;
const gearSlot=itemDef(recipe.output.itemId).slot!;
ok(craftedGearStackRarity(taggedState,{itemId:recipe.output.itemId,instanceId:ownedIds[0]})==='epic',
  'Epic inventory copy must retain a purple rarity border');
ok(craftedGearStackRarity(taggedState,{itemId:recipe.output.itemId,instanceId:ownedIds[1]})==='common',
  'Common copy of the same item must keep its own grey border, not borrow the Epic rarity');
ok(craftedGearStackRarity(legacyState,{itemId:recipe.output.itemId})==='common',
  'Untracked legacy equipment must show base rarity without guessing a Forge receipt');
ok(equippedCraftedGearRarity(commonEquippedById,gearSlot)==='common'&&equippedCraftedGearRarity(epicEquippedById,gearSlot)==='epic',
  'Character slots must display the exact equipped copy rarity when switching between copies');
ok(equipmentDecisionModel(commonEquippedById,recipe.output.itemId).rarity==='common'&&equipmentDecisionModel(epicEquippedById,recipe.output.itemId).rarity==='epic',
  'Character comparison and enhancement summaries must match the physically equipped copy');
const commonActualStats=enhancedGearStats(commonEquippedById,recipe.output.itemId);
const epicActualStats=enhancedGearStats(epicEquippedById,recipe.output.itemId);
ok(epicActualStats.hp>commonActualStats.hp||epicActualStats.attack>commonActualStats.attack||epicActualStats.defense>commonActualStats.defense,'Equipped combat stats must reflect the selected unique rarity/quality roll, not the strongest item in Bank');

const firstCopy=ownedIds[0],firstGold=taggedState.character!.gold;
const bankTransfer=moveCraftedGearInstance(taggedState,firstCopy,'bank');
ok(bankTransfer.bank.stacks.some(row=>row.instanceId===firstCopy)&&
  !bankTransfer.inventory.stacks.some(row=>row.instanceId===firstCopy),'Exact transfer must remove and re-add only the selected copy');
ok(auditCraftedGearOwnership(bankTransfer).consistent,'Bank transfer must not orphan or duplicate Forge identity');
ok(bankTransfer.character!.gold===firstGold,'Inventory-to-Bank equipment transfer must not create or spend Gold');
const backTransfer=moveCraftedGearInstance(bankTransfer,firstCopy,'inventory');
ok(auditCraftedGearOwnership(backTransfer).consistent&&
  backTransfer.inventory.stacks.filter(row=>row.instanceId===firstCopy).length===1,'Bank return must restore the original instance ID');
const lockedOnce=setCraftedGearInstanceLock(taggedState,firstCopy,true);
ok(craftedGearInstances(lockedOnce).find(row=>row.id===firstCopy)?.locked===true,'Lock command must protect only the selected physical copy');
ok(craftedGearInstances(lockedOnce).find(row=>row.id===ownedIds[1])?.locked!==true,'Locking a copy must not lock every item of its base type');
ok(normalizeSave(lockedOnce).account.craftedGearInstances?.find(row=>row.id===firstCopy)?.locked===true,'Save migration must preserve per-copy protection');
const unlockedOnce=setCraftedGearInstanceLock(lockedOnce,firstCopy,false);
ok(craftedGearInstances(unlockedOnce).find(row=>row.id===firstCopy)?.locked===false,'Unlock should be reversible and exact');
let legacyLockDenied=false;try{setCraftedGearInstanceLock(legacyState,firstCopy,true)}catch(error){legacyLockDenied=error instanceof Error&&error.message.includes('not verified')}
ok(legacyLockDenied,'Never allow a per-copy lock action against an unlocated legacy receipt');

ok(backTransfer.inventory.stacks.filter(row=>row.itemId===recipe.output.itemId).length===2,'Exact transfer must preserve duplicate copies of the same item definition');

const composed=stackItems([{itemId:recipe.output.itemId,quantity:1,instanceId:firstCopy}], [{itemId:'TRAVEL_RATION',quantity:2},{itemId:'TRAVEL_RATION',quantity:3}]);
ok(composed.find(row=>row.instanceId===firstCopy)?.quantity===1&&
  composed.find(row=>row.itemId==='TRAVEL_RATION')?.quantity===5,'Stack aggregation must retain unique copy receipts while combining ordinary resources');
let duplicateMergeDenied=false;try{stackItems([{itemId:recipe.output.itemId,quantity:1,instanceId:firstCopy}],[{itemId:recipe.output.itemId,quantity:1,instanceId:firstCopy}])}catch(error){duplicateMergeDenied=error instanceof Error&&error.message.includes('Duplicate')}
ok(duplicateMergeDenied,'Stack aggregation must reject duplicated physical equipment identity');
let genericSaleDenied=false;try{sellItem(taggedState,recipe.output.itemId,1)}catch(error){genericSaleDenied=error instanceof Error&&error.message.includes('individual equipment copy')}
ok(genericSaleDenied,'Legacy item-type selling must not silently sell a uniquely identified forged copy');
let genericDepositDenied=false;try{depositToBank(taggedState,recipe.output.itemId,1)}catch(error){genericDepositDenied=error instanceof Error&&error.message.includes('individual equipment copy')}
ok(genericDepositDenied,'Legacy item-type Bank transfers must not strip the copy identity');

const craftedSlot=itemDef(recipe.output.itemId).slot!;
const equippedTagged={...taggedState,character:{...taggedState.character!,equipment:{...taggedState.character!.equipment,[craftedSlot]:recipe.output.itemId},equipmentInstanceIds:{[craftedSlot]:firstCopy}}};
let legacyUnequipDenied=false;try{unequipItem(equippedTagged,craftedSlot)}catch(error){legacyUnequipDenied=error instanceof Error&&error.message.includes('exact equipped copy')}
ok(legacyUnequipDenied,'Legacy unequip must reject an instance-bound slot until exact-copy movement is available');
let legacySwapDenied=false;try{equipItem(equippedTagged,recipe.output.itemId)}catch(error){legacySwapDenied=error instanceof Error&&error.message.includes('exact equipped copy')}
ok(legacySwapDenied,'Legacy item-type equip must never silently overwrite a bound instance ID');

const toOverflow={...bankTransfer,
  bank:{...bankTransfer.bank,stacks:bankTransfer.bank.stacks.filter(row=>row.instanceId!==firstCopy)},
  overflow:{stacks:[{itemId:recipe.output.itemId,quantity:1,instanceId:firstCopy}],expiresAtMs:123456}};
const collectedOverflow=claimOverflowToBank(toOverflow);
ok(collectedOverflow.bank.stacks.some(row=>row.instanceId===firstCopy)&&
  collectedOverflow.overflow.stacks.length===0,'Overflow-to-Bank routing must preserve an individual gear receipt');

const duplicateMarkerState={...taggedState,bank:{...taggedState.bank,stacks:[...taggedState.bank.stacks,{itemId:recipe.output.itemId,quantity:1,instanceId:firstCopy}]}};
ok(auditCraftedGearOwnership(duplicateMarkerState).problems.some(message=>message.includes('Duplicate physical copy')),'Duplicate instance markers must be rejected');
let conflictBlocked=false;try{moveCraftedGearInstance(duplicateMarkerState,firstCopy,'bank')}catch(error){conflictBlocked=error instanceof Error&&error.message.includes('identity conflict')}
ok(conflictBlocked,'Moving equipment with a duplicate physical copy marker must fail closed');
const mismatchState={...taggedState,inventory:{...taggedState.inventory,stacks:taggedState.inventory.stacks.map(row=>row.instanceId===firstCopy?{...row,itemId:'TRAVEL_RATION'}:row)}};
ok(auditCraftedGearOwnership(mismatchState).problems.some(message=>message.includes('definition mismatch')),'A forged instance must never be assigned to a different base item');

ok(bestCraftedInstanceForItem(state,recipe.output.itemId)?.rarity==='epic','Lower-rarity duplicate must not displace the better owned copy');
ok(effectiveOwnedGearRarity(state,recipe.output.itemId)==='epic','Best-copy compatibility layer must retain Epic effective rarity');

const subA=craftClaimSubRoll(.123456,'job-a'),subB=craftClaimSubRoll(.123456,'job-b');
ok(subA>=0&&subA<1&&subB>=0&&subB<1&&subA!==subB,'Claim All must derive stable independent per-job sub-rolls');

let online=createCharacter(newGame(0),recipe.classId,'Online Crafter','male');
online={...online,character:{...online.character!,level:recipe.characterLevel,gold:500000,equipmentPouch:{capacity:30,stacks:Array.from({length:30},()=>({itemId:V33_EQUIPMENT_RECIPES.find(row=>row.output.itemId!==recipe.output.itemId)!.output.itemId,quantity:1}))}},skills:online.skills.map(row=>row.skillId==='smithing'?{...row,level:10,xp:50000}:row),inventory:{...online.inventory,stacks:recipe.inputs.map(input=>({itemId:input.itemId,quantity:input.quantity}))}};
// Pre-cutover legacy reservation fixture; public starts are now retired.
const commandStart=startEquipmentCraft(online,recipe.id,2000);
const onlineJob=equipmentCraftingQueue(commandStart.state)[0];
let trustedRequired=false;try{executeGameCommand(commandStart.state,{type:'craft_claim',args:{id:onlineJob.id}},onlineJob.completesAtMs)}catch(error){trustedRequired=error instanceof Error&&error.message==='trusted_random_required'}
ok(trustedRequired,'Authoritative Forge claim must reject settlement without trusted randomness');
const commandClaim=executeGameCommand(commandStart.state,{type:'craft_claim',args:{id:onlineJob.id}},onlineJob.completesAtMs,{randomRoll:.0005});
ok(commandClaim.message?.startsWith('MYTHIC '),'Authoritative claim should expose Mythic result in player-facing message');
ok(craftedGearInstances(commandClaim.state)[0]?.rarity==='mythic','Authoritative trusted roll must persist Mythic instance rarity');

const normalized=normalizeSave({...state,version:6} as any);
ok(normalized.account.craftedGearInstances?.length===2,'Save normalization must preserve crafted gear instances');
ok(normalized.account.craftedGearInstances?.some(row=>row.rarity==='epic'),'Save normalization must preserve crafted instance rarity');
ok(normalized.account.craftedGearInstances?.every(row=>row.quality!==undefined),'Save normalization must preserve deterministic crafted quality');
ok(craftedGearQualityMultiplier(0)===0.75&&craftedGearQualityMultiplier(25)===0.875&&
  craftedGearQualityMultiplier(50)===1&&craftedGearQualityMultiplier(75)===1.125&&craftedGearQualityMultiplier(100)===1.25,
  'Forge Q0 to Q100 must scale 75–125% with an exact neutral Q50 midpoint');
const normalizedZeroQuality=normalizeCraftedGearInstances([{...craftedGearInstances(state)[0],quality:0}]);
ok(normalizedZeroQuality.length===1&&normalizedZeroQuality[0].quality===0,
  'Q0 must survive save normalization as a real Forge roll rather than becoming legacy/undefined');
const oldForgeRecord={...craftedGearInstances(state)[0],quality:undefined,locked:true,enhancement:{...craftedGearInstances(state)[0].enhancement,rank:2}};
const normalizedOldForge=normalizeSave({...state,account:{...state.account,craftedGearInstances:[oldForgeRecord,...craftedGearInstances(state).slice(1)]}} as any);
const restoredOldForge=craftedGearInstances(normalizedOldForge)[0];
ok(restoredOldForge.quality===undefined&&craftedGearDisplayQuality(restoredOldForge)===50,
  'Older Forge receipts must display Q50 without forging a historical quality roll');
ok(restoredOldForge.id===oldForgeRecord.id&&restoredOldForge.statRoll===oldForgeRecord.statRoll&&restoredOldForge.locked===true&&restoredOldForge.enhancement.rank===2,
  'Legacy Q50 compatibility must preserve the original receipt, stat variance, lock and upgrade data');
ok(auditCraftedGearOwnership(normalizedOldForge).consistent===auditCraftedGearOwnership(state).consistent,
  'Displaying legacy Q50 must never create or change physical equipment ownership');

const oversized=Array.from({length:MAX_CRAFTED_GEAR_INSTANCES+1},(_,i)=>({...craftedGearInstances(state)[0],id:`oversized:${i}`,sourceReceiptKey:`oversized:${i}`}));
ok(normalizeCraftedGearInstances(oversized).length===oversized.length,'Legacy over-cap saves must never silently lose crafted instances during normalization');
let capacityError=false;
try{createCraftedGearInstance({...state,account:{...state.account,craftedGearInstances:oversized}},{itemId:recipe.output.itemId,ownerCharacterId:state.character!.id,jobId:'overflow',createdAtMs:99999,roll:.9})}
catch(error){capacityError=error instanceof Error&&error.message.includes('storage is full')}
ok(capacityError,'New crafting must fail rather than evicting an existing copy at the global safety boundary');
const fullQueueState={...commandStart.state,account:{...commandStart.state.account,craftedGearInstances:oversized}};
const beforeQueueIds=equipmentCraftingQueue(fullQueueState).map(row=>row.id);
const safelyBlocked=claimAllReadyEquipmentCrafts(fullQueueState,onlineJob.completesAtMs,.41);
ok(safelyBlocked.claimed.length===0&&safelyBlocked.blocked.length===1,'Mass claim must leave the full-cap equipment result blocked, not crash or auto-delete');
ok(equipmentCraftingQueue(safelyBlocked.state).map(row=>row.id).join(',')===beforeQueueIds.join(','),'A blocked Forge receipt must remain ready to claim after freeing space');
ok(craftedGearInstances(safelyBlocked.state).length===oversized.length,'Mass-claim storage failure must never evict equipment');

ok(TARGET_CRAFTED_GEAR_COPIES_PER_ITEM===25,'Players must be able to keep 25 copies of each base equipment item');
// The quality-only auto-retention policy remains valid for historical unrolled
// copies. Modern 1.0.11 rolled equipment must instead require manual review.
const rolledTemplate=craftedGearInstances(state)[0];
const copyTemplate={...rolledTemplate,weaponBonuses:undefined,equipmentBonuses:undefined};
const atLimitCopies=Array.from({length:TARGET_CRAFTED_GEAR_COPIES_PER_ITEM},(_,i)=>({
  instance:{...copyTemplate,id:`quality-${i}`,sourceReceiptKey:`quality-${i}`,rarity:'common' as const,quality:10+i*3},
  location:'inventory' as const,holderCharacterId:state.character!.id,ownershipVerified:true,protectionsVerified:true,locked:false,favorite:false,savedLoadout:false,
}));
const incomingLow={...copyTemplate,id:'new-low',quality:0,rarity:'common' as const};
const incomingHigh={...copyTemplate,id:'new-high',quality:90,rarity:'epic' as const};
ok(planCraftedGearRetention(atLimitCopies.slice(0,TARGET_CRAFTED_GEAR_COPIES_PER_ITEM-1),incomingHigh,'off').action==='keep','Copy limit should not affect crafts below 25, even when auto-sell is disabled');
ok(planCraftedGearRetention(atLimitCopies.slice(0,TARGET_CRAFTED_GEAR_COPIES_PER_ITEM-1).map((entry,i)=>i===0?{...entry,instance:{...entry.instance,quality:undefined}}:entry),incomingHigh,'keep_best_seven').action==='keep','Legacy unrolled equipment must remain claimable while still below the copy limit');
ok(planCraftedGearRetention(atLimitCopies,incomingHigh,'off').action==='manual_review','Mass craft auto-sell must be opt-in, never default');
const rolledDecision=planCraftedGearRetention(atLimitCopies,{
 ...incomingHigh,weaponBonuses:rolledTemplate.weaponBonuses,equipmentBonuses:rolledTemplate.equipmentBonuses,
},'keep_best_seven');
ok(rolledDecision.action==='manual_review'&&rolledDecision.reason==='weapon_bonus_choice',
 'Even a stronger modern rolled copy must not be auto-discarded or replace another player build');
const lowDecision=planCraftedGearRetention(atLimitCopies,incomingLow,'keep_best_seven');
ok(lowDecision.action==='sell_incoming'&&lowDecision.instanceId==='new-low','A weaker new roll should sell itself and preserve all 25 originals');
const highDecision=planCraftedGearRetention(atLimitCopies,incomingHigh,'keep_best_seven');
ok(highDecision.action==='sell_existing'&&highDecision.instanceId==='quality-0','A better new roll should replace the weakest unprotected copy');
ok(compareCraftedGearRetentionPower(incomingHigh,atLimitCopies[6].instance)>0,'High-quality Epic should beat mid-quality Common on actual stat multiplier');
ok(compareCraftedGearRetentionPower({...incomingLow,quality:100,rarity:'common'}, {...incomingLow,id:'low-uncommon',quality:0,rarity:'uncommon'})>0,
  'Expanded quality range can outweigh a minor rarity upgrade; auto-retention must compare actual stats');
const tieDecision=planCraftedGearRetention(atLimitCopies,{...atLimitCopies[0].instance,id:'equal-new'},'keep_best_seven');
ok(tieDecision.action==='sell_incoming','Equal-strength rolls must keep the older existing equipment');
const partlyProtected=atLimitCopies.map((entry,i)=>({...entry,locked:i===0}));
const protectedDecision=planCraftedGearRetention(partlyProtected,incomingHigh,'keep_best_seven');
ok(protectedDecision.action==='sell_existing'&&protectedDecision.instanceId==='quality-1','Auto-sell must skip locked copies and target the next-lowest eligible item');
const protectedUpgrade=planCraftedGearRetention(partlyProtected,{...incomingLow,quality:11},'keep_best_seven');
ok(protectedUpgrade.action==='manual_review','A new roll stronger than the weakest protected copy must not be auto-sold just because weaker eligible copies do not exist');
const allProtected=atLimitCopies.map(entry=>({...entry,locked:true}));
const blockedDecision=planCraftedGearRetention(allProtected,incomingHigh,'keep_best_seven');
ok(blockedDecision.action==='manual_review'&&blockedDecision.reason==='no_eligible_copy','Do not sell valuable new results if all existing copies are protected');
ok(!craftedGearCanAutoSell({...atLimitCopies[0],ownershipVerified:undefined}),'Ownership must be independently verified before auto-sale');
ok(!craftedGearCanAutoSell({...atLimitCopies[0],protectionsVerified:undefined}),'Missing protection verification must fail closed');
ok(!craftedGearCanAutoSell({...atLimitCopies[0],locked:undefined}),'Missing lock state must fail closed');
ok(!craftedGearCanAutoSell({...atLimitCopies[0],favorite:undefined}),'Missing favorite state must fail closed');
ok(!craftedGearCanAutoSell({...atLimitCopies[0],savedLoadout:undefined}),'Missing loadout state must fail closed');
ok(!craftedGearCanAutoSell({...atLimitCopies[0],holderCharacterId:undefined}),'Unknown current inventory holder must prevent sale and misrouted Gold');
ok(!craftedGearCanAutoSell({...atLimitCopies[0],location:'equipped'}),'Equipped copies must never be auto-sold');
ok(!craftedGearCanAutoSell({...atLimitCopies[0],location:'unknown'}),'Legacy ambiguous storage must never be auto-sold');
ok(!craftedGearCanAutoSell({...atLimitCopies[0],savedLoadout:true}),'Saved loadout copies must never be auto-sold');
ok(!craftedGearCanAutoSell({...atLimitCopies[0],instance:{...atLimitCopies[0].instance,locked:true}}),'Persisted per-instance locks must override an otherwise eligible auto-sale snapshot');
ok(!craftedGearCanAutoSell({...atLimitCopies[0],favorite:true}),'Favorite copies must never be auto-sold');
ok(!craftedGearCanAutoSell({...atLimitCopies[0],instance:{...atLimitCopies[0].instance,enhancement:{...atLimitCopies[0].instance.enhancement,rank:1}}}),'Enhanced equipment must never be auto-sold');
ok(!craftedGearCanAutoSell({...atLimitCopies[0],instance:{...atLimitCopies[0].instance,enhancement:{...atLimitCopies[0].instance.enhancement,effectGemId:'SWIFT_SIGIL'}}}),'Socketed equipment must never be auto-sold');
ok(planCraftedGearRetention([...atLimitCopies,atLimitCopies[0]],incomingHigh,'keep_best_seven').action==='manual_review','Pre-existing over-limit records must require manual review instead of eviction');
ok(planCraftedGearRetention(atLimitCopies.map((entry,i)=>i===0?{...entry,instance:{...entry.instance,quality:undefined}}:entry),incomingHigh,'keep_best_seven').action==='manual_review','Legacy unrolled quality must not be silently ranked or deleted');
ok(normalizeSave({...state,account:{...state.account,craftedGearAutoSellMode:'keep_best_seven'}} as any).account.craftedGearAutoSellMode==='keep_best_seven','Explicit Keep Best legacy preference must survive save normalization');
ok(normalizeSave({...state,account:{...state.account,craftedGearAutoSellMode:undefined}} as any).account.craftedGearAutoSellMode==='off','Older saves must default to auto-sell off');

const settlementInput={existing:atLimitCopies,incoming:incomingHigh,incomingStorage:'inventory' as const,incomingHolderCharacterId:state.character!.id,mode:'keep_best_seven' as const,committedReceiptKeys:[] as string[]};
const proposedUpgrade=proposeCraftedGearSettlement(settlementInput);
ok(proposedUpgrade.status==='ready'&&proposedUpgrade.instances.length===TARGET_CRAFTED_GEAR_COPIES_PER_ITEM,'Prepared settlement must preserve 25 copies without mutating state');
ok(proposedUpgrade.status==='ready'&&proposedUpgrade.receipt.soldInstanceId==='quality-0'&&proposedUpgrade.receipt.action==='sell_existing','Prepared Forge proposal must select the exact weakest instance');
ok(proposedUpgrade.status==='ready'&&proposedUpgrade.receipt.credit?.destination==='character'&&proposedUpgrade.receipt.credit?.characterId===state.character!.id,'Proposed vendor Gold must target the current verified item holder');
ok(atLimitCopies[0].instance.id==='quality-0'&&atLimitCopies.length===TARGET_CRAFTED_GEAR_COPIES_PER_ITEM,'Preparing settlement must not mutate originals');
const bankProposal=proposeCraftedGearSettlement({...settlementInput,existing:atLimitCopies.map((entry,i)=>i===0?{...entry,location:'bank' as const,holderCharacterId:undefined}:entry)});
ok(bankProposal.status==='ready'&&bankProposal.receipt.credit?.destination==='bank','Selling a Bank-owned exact instance must credit Bank Gold');
const incomingBankProposal=proposeCraftedGearSettlement({...settlementInput,incoming:incomingLow,incomingStorage:'bank',incomingHolderCharacterId:undefined});
ok(incomingBankProposal.status==='ready'&&incomingBankProposal.receipt.action==='sell_incoming'&&incomingBankProposal.receipt.credit?.destination==='bank','A weak freshly forged Bank-bound copy should sell itself into Bank Gold');
const manualProposal=proposeCraftedGearSettlement({...settlementInput,mode:'off'});
ok(manualProposal.status==='blocked'&&manualProposal.instances.length===TARGET_CRAFTED_GEAR_COPIES_PER_ITEM,'Auto-sell off must prepare no disposal and retain original ownership');
const unverifiedProposal=proposeCraftedGearSettlement({...settlementInput,existing:atLimitCopies.map(entry=>({...entry,ownershipVerified:undefined}))});
ok(unverifiedProposal.status==='blocked','Missing ownership proof must block an existing-copy replacement proposal');
let duplicateReceiptDenied=false;
try{proposeCraftedGearSettlement({...settlementInput,committedReceiptKeys:[incomingHigh.sourceReceiptKey]})}
catch(error){duplicateReceiptDenied=error instanceof Error&&error.message==='Forge receipt already settled'}
ok(duplicateReceiptDenied,'Proposed Forge replacement must reject already settled receipts to prevent double Gold');
let absentHolderDenied=false;
try{proposeCraftedGearSettlement({...settlementInput,incomingHolderCharacterId:undefined})}
catch(error){absentHolderDenied=error instanceof Error&&error.message.includes('incoming inventory owner')}
ok(absentHolderDenied,'Proposed seller must not guess the incoming inventory Gold recipient');


console.log('PASS: Forge rarity, unique quality, 25-copy policy, opt-in retention plan and no-loss bounds are covered');
