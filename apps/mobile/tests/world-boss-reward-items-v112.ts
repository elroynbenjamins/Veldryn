/** World Boss reward items in the client: art ids, gathering equipment in a save, Sigil Shop collectibles, currency icon. */
import {strict as assert} from 'node:assert';
import * as fs from 'node:fs';
import {itemDef} from '../src/content/items';
import {WORLD_BOSS_GATHERING_PIECES_V64,WORLD_BOSS_GATHERING_SETS_V64,WORLD_BOSS_GATHERING_SLOTS} from '../src/content/world-boss-gathering-catalog-review';
import {worldBossItemArtId} from '../src/core/world-boss-item-art';
import {createCharacter,newGame,startGathering,claimActivity,previewActivityReward} from '../src/core/game';
import {totalXpAtLevel} from '../src/core/progression';
import type {GameState} from '../src/core/types';
import type {ItemRarity} from '../src/core/item-rarity';
import {grantWorldBossGearInstance,worldBossGearInstanceFromReceipt,worldBossGatheringGearEffects,equippedWorldBossGatheringPieces,
 normalizeWorldBossGatheringRoll,worldBossGatheringInnateSpeedBps,worldBossGatheringBonusRange,
 WORLD_BOSS_GATHERING_INNATE_SPEED_BASE_BPS,WORLD_BOSS_GATHERING_RARITY_SCALING,WORLD_BOSS_GATHERING_BONUS_RANGES_BPS,
 type WorldBossChestGearReceipt} from '../src/core/world-boss-gathering-gear';
import {craftedGearInstances,craftedGearStackRarity,normalizeCraftedGearInstances} from '../src/core/crafted-gear-instances';
import {auditCraftedGearOwnership,equipCraftedGearInstance,unequipCraftedGearInstance,moveCraftedGearInstance} from '../src/core/crafted-gear-ownership';
import {itemInspectModel} from '../src/core/item-inspect';
import {effectiveStats} from '../src/core/game';
import {gatheringBalanceProjection} from '../src/core/balance-projection';
import {GATHERING} from '../src/content/skills';
import {COLLECTIBLES,validateCollectibleCatalog} from '../src/content/collectibles';
import {WORLD_SIGIL_SHOP_COLLECTIBLES_V1,WORLD_SIGIL_SHOP_EMOTES_V1,WORLD_SIGIL_SHOP_COLLECTIBLE_IDS,WORLD_SIGIL_SHOP_ART_PENDING,worldSigilShopEmoteId} from '../src/content/world-sigil-shop-collectibles-v1';
import {collectibleCatalogForState,collectibleJournal,collectionBonusBreakdown,selectCollectible,unlockCollectible} from '../src/core/collectibles';
import {profileIconCollection} from '../src/core/profile-icons';
import {availableChatEmotes,chatUnavailableEmoteIds} from '../src/core/chat-emotes';
import {WORLD_SIGIL_EMOTE_IDS_V108} from '../../../backend/src/server/combat/v2/world-boss-sigil-shop-v108';
import {canUseProfileCosmetic} from '../src/core/profile-cosmetics';
import {profileRewardSource} from '../src/core/profile-customization';
import {WORLD_BOSS_MOBILE_RELEASED} from '../src/core/world-boss-readonly-snapshot';
import {rollWorldBossGatheringSlotV96,WORLD_BOSS_CHEST_POLICY_V96,WORLD_BOSS_GATHERING_BONUS_RANGES_V96} from '../../../backend/src/server/combat/world-boss-chest-policy-v96';
import {WORLD_BOSS_GATHERING_RARITY_V65} from '../../../backend/src/server/combat/world-boss-gathering-loot-v64';
import {WORLD_SIGIL_COLLECTIBLES_V108} from '../../../backend/src/server/combat/v2/world-boss-sigil-shop-v108';

const read=(path:string)=>fs.readFileSync(path,'utf8');

// ── A. Art ids ────────────────────────────────────────────────────────────
const runtimeArt=read('src/theme/equipment-v2-runtime-art.generated.ts'),chestArt=read('src/theme/regional-chest-art.ts');
const artIds=new Set<string>();
for(const piece of WORLD_BOSS_GATHERING_PIECES_V64){
 const artId=worldBossItemArtId(piece.itemId)!;
 assert.match(artId,/^EQ2_WORLDBOSS_(WOODCUTTING|MINING|FISHING)_[A-Z_]+$/);
 assert.ok(runtimeArt.includes(`  ${artId}: require('../../assets/equipment-v2/icons/${artId}.webp')`),`${piece.itemId} -> ${artId} is not a registered icon`);
 assert.ok(fs.existsSync(`assets/equipment-v2/icons/${artId}.webp`),`${artId}.webp is missing`);
 artIds.add(artId);
}
assert.equal(artIds.size,30);
assert.equal(worldBossItemArtId('WB64_ROOTBOUND_HARVESTER_HELMET'),'EQ2_WORLDBOSS_WOODCUTTING_ROOTBOUND_HARVESTER_HELMET');
assert.equal(worldBossItemArtId('WB64_SUNFORGED_PROSPECTOR_OFFHAND'),'EQ2_WORLDBOSS_MINING_SUNFORGED_PROSPECTOR_OFFHAND');
assert.equal(worldBossItemArtId('WB64_RIMEBOUND_ANGLER_RING'),'EQ2_WORLDBOSS_FISHING_RIMEBOUND_ANGLER_RING');
for(const set of WORLD_BOSS_GATHERING_SETS_V64){
 const artId=worldBossItemArtId(set.chestId)!;
 assert.equal(artId,'WORLD_BOSS_CACHE_'+set.prefix.toUpperCase());
 assert.ok(chestArt.includes(`${artId}: require('../../assets/reward-chests/${artId}.webp')`));
 assert.ok(fs.existsSync(`assets/reward-chests/${artId}.webp`));
}
for(const other of ['IRON_SWORD','WB64_','WB64_ROOTBOUND_HARVESTER_SHIELD','WB64_UNKNOWN_CACHE','EQ2_WORLDBOSS_MINING_SUNFORGED_PROSPECTOR_RING',''])
 assert.equal(worldBossItemArtId(other),undefined);
// Both shared renderers resolve through the one helper, after the exact-id lookup.
const helper=read('src/theme/world-boss-item-art.ts');
assert.ok(helper.includes('equipmentV2RuntimeArtworkSource(artId)??worldBossCacheArt(artId)'));
assert.ok(read('src/components/ItemArtwork.tsx').includes('equipmentV2RuntimeArtworkSource(itemId)??worldBossItemArtworkSource(itemId)'));
const equipmentArtwork=read('src/components/EquipmentArtwork.tsx');
assert.ok(equipmentArtwork.includes('equipmentV2RuntimeArtworkSource(item.id)??worldBossItemArtworkSource(item.id)'));
assert.ok(equipmentArtwork.includes('Boolean(worldBossItemArtworkSource(item.id)??'));

// ── B. Gathering equipment in a save ──────────────────────────────────────
// The client's copy of the roll policy is pinned to the server's.
assert.equal(WORLD_BOSS_GATHERING_INNATE_SPEED_BASE_BPS,WORLD_BOSS_CHEST_POLICY_V96.innateGatheringSpeedBaseBps);
assert.deepEqual(WORLD_BOSS_GATHERING_BONUS_RANGES_BPS,WORLD_BOSS_GATHERING_BONUS_RANGES_V96);
for(const row of WORLD_BOSS_GATHERING_RARITY_V65)
 assert.deepEqual(WORLD_BOSS_GATHERING_RARITY_SCALING[row.rarity as ItemRarity],{multiplier:row.multiplier,affixScale:row.affixScale});
assert.equal(Object.keys(WORLD_BOSS_GATHERING_RARITY_SCALING).length,WORLD_BOSS_GATHERING_RARITY_V65.length);

/** Server rolls with scripted entropy: rarity sample, quality sample, then the bonus draws at their maximum. */
const RARITY_SAMPLE:Record<ItemRarity,number>={mythic:0,legendary:1_000,epic:3_000,rare:9_000,uncommon:39_000,common:109_000};
function serverRoll(bossId:'hollowroot'|'sunscar'|'frostmarch',slot:(typeof WORLD_BOSS_GATHERING_SLOTS)[number],rarity:ItemRarity,qualitySample:number,sourceKey:string):WorldBossChestGearReceipt{
 const script=[RARITY_SAMPLE[rarity],qualitySample];let index=0;
 const roll=rollWorldBossGatheringSlotV96(bossId,slot,max=>index<script.length?script[index++]:max-1);
 assert.equal(roll.rarity,rarity);
 return {...roll,instanceId:'wbgear:'+sourceKey};
}
// Every rarity, at both quality extremes and in between, survives normalisation unchanged.
let accepted=0;
for(const rarity of Object.keys(RARITY_SAMPLE) as ItemRarity[])for(const qualitySample of [0,250_000,999_999]){
 const gear=serverRoll('sunscar','ring',rarity,qualitySample,`parity:${rarity}:${qualitySample}`);
 const roll=normalizeWorldBossGatheringRoll(gear.itemId,gear.rarity,gear.quality,gear)!;
 assert.ok(roll,`server roll rejected: ${rarity} Q${gear.quality}`);
 assert.equal(roll.gatheringSpeedBasisPoints,gear.gatheringSpeedBasisPoints);
 assert.equal(roll.gatheringSpeedBasisPoints,worldBossGatheringInnateSpeedBps(rarity,gear.quality));
 assert.deepEqual(roll.bonusStats,gear.bonusStats);
 assert.equal(roll.bonusStats.length,['epic','legendary','mythic'].includes(rarity)?2:1);
 for(const bonus of roll.bonusStats)assert.equal(bonus.bonusBasisPoints,worldBossGatheringBonusRange(bonus.stat,rarity)[1]);
 accepted++;
}
assert.equal(accepted,18);

const time=Date.UTC(2026,11,21,10);
let state:GameState=createCharacter(newGame(time),'IRONWARDEN','Sigil QA');
state={...state,character:{...state.character!,level:75,xp:totalXpAtLevel(75)},skills:state.skills.map(row=>({...row,level:75,xp:totalXpAtLevel(75)}))};
const heroId=state.character!.id;
const helmet=serverRoll('hollowroot','helmet','mythic',999_999,'evt1:acct1:damage:1');
assert.equal(helmet.itemId,'WB64_ROOTBOUND_HARVESTER_HELMET');assert.equal(helmet.quality,100);assert.equal(helmet.gatheringSpeedBasisPoints,2500);

// (1) Granted into Inventory: one record, one tagged stack, correct presentation.
const granted=grantWorldBossGearInstance(state,helmet,'inventory',time);
assert.equal(grantWorldBossGearInstance(granted,helmet,'inventory',time),granted,'replaying a receipt changes nothing');
const record=craftedGearInstances(granted).find(row=>row.id===helmet.instanceId)!;
assert.deepEqual(record,{id:'wbgear:evt1:acct1:damage:1',itemId:'WB64_ROOTBOUND_HARVESTER_HELMET',ownerCharacterId:heroId,rarity:'mythic',quality:100,
 locked:false,statRoll:undefined,weaponBonuses:undefined,weaponBonusRollVersion:undefined,equipmentBonuses:undefined,equipmentBonusRollVersion:undefined,
 acquireSource:'world_boss_chest',gatheringRoll:{rollVersion:96,skill:'woodcutting',gatheringSpeedBasisPoints:2500,bonusStats:helmet.bonusStats},
 sourceReceiptKey:'evt1:acct1:damage:1',createdAtMs:time,
 enhancement:{rank:0,failures:0,statGemId:undefined,effectGemId:undefined,statGemRollPercent:undefined,effectGemRollPercent:undefined,gemIds:[]}});
const stack=granted.inventory.stacks.find(row=>row.instanceId===helmet.instanceId)!;
assert.deepEqual(stack,{itemId:helmet.itemId,quantity:1,instanceId:helmet.instanceId});
const def=itemDef(helmet.itemId);
assert.equal(def.name,'Rootbound Crown');assert.equal(def.slot,'helmet');assert.equal(def.type,'gear');
assert.match(def.passive!,/Rootbound Harvester gathering equipment/);
assert.equal(craftedGearStackRarity(granted,stack),'mythic');
let audit=auditCraftedGearOwnership(granted);
assert.deepEqual(audit.problems,[]);
assert.deepEqual(audit.linked.find(row=>row.instanceId===helmet.instanceId),{instanceId:helmet.instanceId,itemId:helmet.itemId,place:'inventory',holderCharacterId:heroId,slot:undefined});
const inspect=itemInspectModel(granted,helmet.itemId,helmet.instanceId);
assert.equal(inspect.rarityId,'mythic');assert.equal(inspect.selectedQuality,100);
assert.deepEqual(inspect.stats,{hp:0,attack:0,defense:0});
assert.ok(inspect.effectLines.includes('Woodcutting speed +25%'),inspect.effectLines.join(' | '));
assert.equal(inspect.effectLines.filter(line=>line.startsWith('Gathering roll · Woodcutting ')).length,2);
// The save round-trip keeps the roll; a tampered roll is dropped, and the piece stays owned but inert.
const stored=JSON.parse(JSON.stringify(granted.account.craftedGearInstances));
assert.deepEqual(normalizeCraftedGearInstances(stored)[0].gatheringRoll,record.gatheringRoll);
for(const tamper of [
 (row:any)=>{row.gatheringRoll.gatheringSpeedBasisPoints=9000;},
 (row:any)=>{row.gatheringRoll.bonusStats[0].bonusBasisPoints+=1;},
 (row:any)=>{row.gatheringRoll.skill='mining';},
 (row:any)=>{row.gatheringRoll.bonusStats.push({...row.gatheringRoll.bonusStats[0]});},
 (row:any)=>{row.gatheringRoll.rollVersion=95;},
 (row:any)=>{row.rarity='legendary';},
 (row:any)=>{row.quality=99;},
]){
 const copy=JSON.parse(JSON.stringify(stored));tamper(copy[0]);
 const normalized=normalizeCraftedGearInstances(copy);
 assert.equal(normalized.length,1);assert.equal(normalized[0].gatheringRoll,undefined);
}
// A Forge copy can never claim the World Boss source or a gathering roll.
const forged=normalizeCraftedGearInstances([{id:'gear:x',itemId:'IRON_SWORD',ownerCharacterId:heroId,rarity:'mythic',quality:100,acquireSource:'world_boss_chest',gatheringRoll:record.gatheringRoll}]);
if(forged.length){assert.equal(forged[0].acquireSource,'craft');assert.equal(forged[0].gatheringRoll,undefined);}
assert.throws(()=>worldBossGearInstanceFromReceipt({...helmet,instanceId:'gear:evt1'},heroId,time),/invalid_receipt/);
assert.throws(()=>worldBossGearInstanceFromReceipt({...helmet,gatheringSpeedBasisPoints:2501},heroId,time),/invalid_roll/);

// (2) It is worn in the ordinary equipment slot, through the ordinary exact-copy reducers, by any class.
assert.deepEqual(worldBossGatheringGearEffects(granted,'woodcutting'),{rateMultiplier:1,xpMultiplier:1,rareChanceMultiplier:1,pieces:0,gearRatingBps:0,skillXpAffixBps:0,rareChanceAffixBps:0},'owned but not worn gives nothing');
const combatBefore=effectiveStats(granted);
const priorHelmet=granted.character!.equipment.helmet;
let worn=equipCraftedGearInstance(granted,helmet.instanceId);
assert.equal(worn.character!.equipment.helmet,helmet.itemId);assert.equal(worn.character!.equipmentInstanceIds!.helmet,helmet.instanceId);
assert.equal(worn.inventory.stacks.some(row=>row.instanceId===helmet.instanceId),false);
assert.equal(auditCraftedGearOwnership(worn).linked.find(row=>row.instanceId===helmet.instanceId)!.place,'equipped');
if(!priorHelmet)assert.deepEqual({hp:effectiveStats(worn).hp,attack:effectiveStats(worn).attack,defense:effectiveStats(worn).defense},{hp:combatBefore.hp,attack:combatBefore.attack,defense:combatBefore.defense},'no combat stats');
for(const classId of ['HEXWEAVER','WAYFINDER','BASTION'] as const){
 let other:GameState=createCharacter(newGame(time),classId,'Class QA');
 const weapon=serverRoll('frostmarch','weapon','common',500_000,'class:'+classId+':weapon'),offhand=serverRoll('frostmarch','offhand','common',500_000,'class:'+classId+':offhand');
 other=grantWorldBossGearInstance(grantWorldBossGearInstance(other,weapon,'inventory',time),offhand,'inventory',time);
 other=equipCraftedGearInstance(equipCraftedGearInstance(other,weapon.instanceId),offhand.instanceId);
 assert.equal(equippedWorldBossGatheringPieces(other,'fishing').length,2,classId+' wears the weapon and offhand');
}

// (3) The rolled bonuses apply to the matching skill only, in the real reward reducer.
const effects=worldBossGatheringGearEffects(worn,'woodcutting');
const speedAffix=helmet.bonusStats.find(b=>b.stat==='gathering_speed')?.bonusBasisPoints??0,xpAffix=helmet.bonusStats.find(b=>b.stat==='skill_xp')?.bonusBasisPoints??0,rareAffix=helmet.bonusStats.find(b=>b.stat==='gathering_rarity_chance')?.bonusBasisPoints??0;
assert.equal(effects.pieces,1);assert.equal(effects.gearRatingBps,2500+speedAffix);
assert.ok(Math.abs(effects.rateMultiplier-(1+(2500+speedAffix)/10000))<1e-12);
assert.ok(Math.abs(effects.xpMultiplier-(1+xpAffix/10000))<1e-12);
assert.ok(Math.abs(effects.rareChanceMultiplier-(1+rareAffix/10000))<1e-12);
for(const skill of ['mining','fishing','herbalism'] as const)assert.equal(worldBossGatheringGearEffects(worn,skill).pieces,0,'no off-skill benefit');
const settle=(source:GameState,target:string)=>{
 const started=startGathering(source,target,time),at=time+3_600_000;
 const preview=previewActivityReward(structuredClone(started),at),claim=claimActivity(structuredClone(started),at);
 assert.equal(preview.kills,claim.reward.kills);assert.equal(preview.xp,claim.reward.xp);
 return claim.reward;
};
const plainWood=settle(granted,'GREENWOOD_TREE'),gearWood=settle(worn,'GREENWOOD_TREE');
assert.ok(plainWood.kills>0);
const actionRatio=gearWood.kills/plainWood.kills;
assert.ok(Math.abs(actionRatio-effects.rateMultiplier)<.02,`one hour of Woodcutting: ${plainWood.kills} -> ${gearWood.kills} actions, expected x${effects.rateMultiplier}`);
const xpPerAction=(reward:{xp:number;kills:number})=>reward.xp/reward.kills;
assert.ok(Math.abs(xpPerAction(gearWood)/xpPerAction(plainWood)-effects.xpMultiplier)<.01,'Skill XP per action follows the XP roll');
const plainOre=settle(granted,'GREENFIELDS_COPPER_OUTCROP'),gearOre=settle(worn,'GREENFIELDS_COPPER_OUTCROP');
assert.equal(gearOre.kills,plainOre.kills,'a Woodcutting piece does nothing for Mining');assert.equal(gearOre.xp,plainOre.xp);
// The displayed pace agrees with the settled pace.
const tree=GATHERING.find(row=>row.id==='GREENWOOD_TREE')!;
const plainProjection=gatheringBalanceProjection(granted,tree,1,time),gearProjection=gatheringBalanceProjection(worn,tree,1,time);
assert.ok(Math.abs(plainProjection.cycleSeconds/gearProjection.cycleSeconds-effects.rateMultiplier)<1e-9);
assert.ok(Math.abs(gearProjection.xpPerHour/plainProjection.xpPerHour-effects.rateMultiplier*effects.xpMultiplier)<1e-9);
// A record whose roll no longer validates is inert when worn.
const inert:GameState={...worn,account:{...worn.account,craftedGearInstances:worn.account.craftedGearInstances!.map(row=>row.id===helmet.instanceId?{...row,rarity:'legendary' as const}:row)}};
assert.equal(worldBossGatheringGearEffects(inert,'woodcutting').pieces,0);
// Unequip and bank custody use the same exact copy.
let stowed=unequipCraftedGearInstance(worn,helmet.instanceId);
assert.equal(worldBossGatheringGearEffects(stowed,'woodcutting').pieces,0);
if(auditCraftedGearOwnership(stowed).linked.find(row=>row.instanceId===helmet.instanceId)!.place==='equipment_pouch')stowed=moveCraftedGearInstance(stowed,helmet.instanceId,'inventory');
stowed=moveCraftedGearInstance(stowed,helmet.instanceId,'bank');
assert.deepEqual(stowed.bank.stacks.find(row=>row.instanceId===helmet.instanceId),{itemId:helmet.itemId,quantity:1,instanceId:helmet.instanceId});
// Granted straight into the Bank.
const banked=grantWorldBossGearInstance(state,helmet,'bank',time);
audit=auditCraftedGearOwnership(banked);
assert.deepEqual(audit.problems,[]);assert.equal(audit.linked.find(row=>row.instanceId===helmet.instanceId)!.place,'bank');
// A full ten-piece set: every slot counts once and the reviewed thresholds apply.
let full=state;
for(const slot of WORLD_BOSS_GATHERING_SLOTS){
 const gear=serverRoll('sunscar',slot,'mythic',999_999,'full:'+slot);
 full=equipCraftedGearInstance(grantWorldBossGearInstance(full,gear,'inventory',time),gear.instanceId);
}
const fullEffects=worldBossGatheringGearEffects(full,'mining');
assert.equal(fullEffects.pieces,10);
assert.ok(fullEffects.rateMultiplier>1&&fullEffects.rateMultiplier<=6.75&&fullEffects.xpMultiplier<=1.48&&fullEffects.rareChanceMultiplier<=1.925,'inside the reward reducer guard rails');
assert.ok(fullEffects.xpMultiplier>=1.15,'2/4/10-piece Skill XP thresholds');
assert.ok(fullEffects.rareChanceMultiplier>=1.1,'6-piece rare-find threshold');
assert.ok(settle(full,'GREENFIELDS_COPPER_OUTCROP').kills>plainOre.kills);

// ── C. World Sigil Shop collectibles ──────────────────────────────────────
validateCollectibleCatalog();
assert.equal(WORLD_SIGIL_SHOP_COLLECTIBLE_IDS.length,12);
assert.deepEqual([...WORLD_SIGIL_SHOP_COLLECTIBLE_IDS].sort(),WORLD_SIGIL_COLLECTIBLES_V108.map(row=>row.itemId).sort(),'the same 12 ids the server shop sells');
const TARGET_COPY:Record<string,string>={herbalismSpeed:'+2% Herbalism Speed',gatheringYield:'+2% Gathering Yield',hp:'+3% Maximum HP',
 craftingSpeed:'+2% Crafting Speed',gold:'+2% combat Gold',attack:'+3% Attack',fishingSpeed:'+2% Fishing Speed',actionSpeed:'+2% Action Speed',defense:'+3% Defense'};
for(const shop of WORLD_SIGIL_COLLECTIBLES_V108){
 if(shop.slot==='emote'){
  const emote=WORLD_SIGIL_SHOP_EMOTES_V1.find(row=>row.id===shop.itemId)!;
  assert.equal(emote.name,shop.name);assert.equal(shop.activeBonus,null);
  // Client and server agree on which chat emote the item unlocks.
  assert.equal(emote.emoteId,WORLD_SIGIL_EMOTE_IDS_V108[shop.itemId]);assert.equal(worldSigilShopEmoteId(shop.itemId),emote.emoteId);
  continue;
 }
 const row=WORLD_SIGIL_SHOP_COLLECTIBLES_V1.find(item=>item.id===shop.itemId)!;
 assert.equal(row.kind,shop.slot);assert.equal(row.name,shop.name);assert.equal(row.description,shop.description);
 assert.equal(TARGET_COPY[row.target],shop.activeBonus,row.id+' applies the bonus the shop advertises');
 assert.equal(row.activeBps,shop.slot==='pet'?300:200);assert.equal(row.ownedBps,50);
 assert.ok(COLLECTIBLES.includes(row));
}
// All twelve have delivered artwork: none is pending, each is registered in its surface's art registry, and the file exists.
assert.deepEqual(WORLD_SIGIL_SHOP_ART_PENDING,[]);
{
 const registry={EMOTE:'src/theme/chat-emote-assets.ts',BORDER:'src/theme/profile-border-assets.ts',BACKGROUND:'src/theme/profile-background-assets.ts',PET:'src/theme/dungeon-shop-pet-art.ts'} as const;
 for(const id of WORLD_SIGIL_SHOP_COLLECTIBLE_IDS){
  // An emote is registered under the chat emote it unlocks, not under the shop item.
  const lines=read(registry[id.split('_').pop() as keyof typeof registry]).split('\n').filter(line=>line.includes(worldSigilShopEmoteId(id)??id));
  const paths=lines.map(line=>/require\('\.\.\/\.\.\/(assets\/[^']+)'\)/.exec(line)?.[1]).filter((p):p is string=>!!p);
  assert.ok(paths.length>=1,id+' has no registered artwork');
  for(const p of paths)assert.ok(fs.existsSync(p),p+' is registered but missing');
 }
}
// Unowned and unreleased: not discoverable. Owned: listed, selectable, and paying its bonus.
const fresh=state;
if(!WORLD_BOSS_MOBILE_RELEASED){
 assert.equal(collectibleCatalogForState(fresh).some(row=>row.id.startsWith('WBS_')),false);
 assert.equal(profileIconCollection(fresh).some(row=>row.id.startsWith('WBS_')),false);
}
let owner=fresh;
for(const row of WORLD_SIGIL_SHOP_COLLECTIBLES_V1)owner=unlockCollectible(owner,row.id);
owner={...owner,account:{...owner.account,unlockedEmoteIds:[...(owner.account.unlockedEmoteIds??[]),...WORLD_SIGIL_SHOP_EMOTES_V1.map(row=>row.emoteId)]}};
assert.deepEqual(owner.account.unlockedProfileBorderIds!.filter(id=>id.startsWith('WBS_')),['WBS_HOLLOWROOT_BORDER','WBS_SUNSCAR_BORDER','WBS_FROSTMARCH_BORDER']);
assert.deepEqual(owner.account.unlockedProfileBackgroundIds!.filter(id=>id.startsWith('WBS_')),['WBS_HOLLOWROOT_BACKGROUND','WBS_SUNSCAR_BACKGROUND','WBS_FROSTMARCH_BACKGROUND']);
assert.deepEqual(owner.account.unlockedCosmeticPetIds!.filter(id=>id.startsWith('WBS_')),['WBS_HOLLOWROOT_PET','WBS_SUNSCAR_PET','WBS_FROSTMARCH_PET']);
const journal=collectibleJournal(owner).filter(row=>row.id.startsWith('WBS_'));
assert.equal(journal.length,9);assert.ok(journal.every(row=>row.owned&&row.rarity==='Epic'));
for(const row of WORLD_SIGIL_SHOP_COLLECTIBLES_V1){
 assert.ok(canUseProfileCosmetic(owner,row.kind,row.id));
 assert.equal(profileRewardSource(owner,row.kind as 'background'|'border',row.id).label,'World Sigil Shop');
}
assert.equal(canUseProfileCosmetic(fresh,'border','WBS_SUNSCAR_BORDER'),false);
assert.throws(()=>selectCollectible(fresh,'border','WBS_SUNSCAR_BORDER'),/not owned/);
const bonus=(source:GameState,target:string)=>collectionBonusBreakdown(source).find(row=>row.target===target)?.appliedBps??0;
const baseCrafting=bonus(fresh,'craftingSpeed');
assert.equal(bonus(owner,'craftingSpeed'),baseCrafting+50,'+0.50% while owned');
const framed=selectCollectible(owner,'border','WBS_SUNSCAR_BORDER');
assert.equal(framed.character!.profileBorderId,'WBS_SUNSCAR_BORDER');
assert.equal(bonus(framed,'craftingSpeed'),baseCrafting+250,'+2% more while selected');
assert.equal(selectCollectible(owner,'background','WBS_FROSTMARCH_BACKGROUND').character!.profileBackgroundId,'WBS_FROSTMARCH_BACKGROUND');
// The shop sells no portraits. Its emotes are usable in chat by their owner only.
assert.equal(profileIconCollection(owner).some(row=>row.id.startsWith('WBS_')),false);
const emoteIds:string[]=WORLD_SIGIL_SHOP_EMOTES_V1.map(row=>row.emoteId);
assert.deepEqual(emoteIds,['emote_rooted','emote_sunforged_flex','emote_frozen_tears']);
const said=emoteIds.map(id=>':'+id+':').join(' ');
assert.deepEqual(chatUnavailableEmoteIds(said,fresh.account.unlockedEmoteIds??[]),emoteIds,'an account that has not bought them cannot send them');
assert.deepEqual(chatUnavailableEmoteIds(said,owner.account.unlockedEmoteIds??[]),[]);
assert.deepEqual(availableChatEmotes(owner.account.unlockedEmoteIds??[]).filter(row=>emoteIds.includes(row.id)).map(row=>row.label),['Rooted','Sunforged Flex','Frozen Tears']);
assert.equal(availableChatEmotes(fresh.account.unlockedEmoteIds??[]).some(row=>emoteIds.includes(row.id)),false);
// The profile editor keeps owned, art-less scenes and frames selectable behind its neutral placeholder.
const editor=read('src/components/ProfileEditor.tsx');
assert.ok(editor.includes("item.kind==='background'&&!PROFILE_BACKGROUND_PREVIEWS.some(preview=>preview.id===item.id)&&canUseProfileCosmetic(state,'background',item.id)"));
assert.ok(editor.includes("item.kind==='border'&&!profileBorderSourceById.has(item.id)&&canUseProfileCosmetic(state,'border',item.id)"));

// ── D. Currency icon ──────────────────────────────────────────────────────
const sigil=read('src/components/WorldSigilIcon.tsx'),marks=read('src/components/ExpeditionMarkIcon.tsx');
assert.match(sigil,/export function WorldSigilIcon\(\{size=28\}:\{size\?:number\}\)/);
assert.match(marks,/export function ExpeditionMarkIcon\(\{size=28\}:\{size\?:number\}\)/,'same contract as the Expedition Marks icon');
assert.ok(sigil.includes("require('../../assets/currency/world-sigils.webp')")&&fs.existsSync('assets/currency/world-sigils.webp'),'uses the delivered currency image');
assert.ok(sigil.includes('accessible={false}')&&sigil.includes('importantForAccessibility="no-hide-descendants"'));

console.log('PASS: World Boss reward items — 30 icons + 3 chests mapped, gathering equipment owned/worn/applied, 12 Sigil Shop collectibles registered');
