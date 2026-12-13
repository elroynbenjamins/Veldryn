import {strict as assert} from 'node:assert';
import {reviewActivityLoadoutRoute} from '../src/core/activity-loadout-routing-review';

import {reviewActivityLoadoutUnlocks,type RegionalLoadoutUnlockProof} from '../src/core/activity-loadout-unlocks-review';
const regionalProof:RegionalLoadoutUnlockProof={accountId:'qa-account',characterId:'qa-character',
 region:'sunscar',encounterId:'qa-sunscar-final',settlementId:'qa-victory-1',
 outcome:'victory',encounterKind:'regional_final_boss',status:'committed'};
const frostProof:RegionalLoadoutUnlockProof={...regionalProof,region:'frostmarch',
 encounterId:'qa-frostmarch-final',settlementId:'qa-victory-2',characterId:'qa-other-character'};
const unlockContext={accountId:'qa-account',premiumSlots:0,
 finalBossIds:{sunscar:'qa-sunscar-final',frostmarch:'qa-frostmarch-final'},verifyPersisted:()=>true};
for(let premiumSlots=0;premiumSlots<=2;premiumSlots++)for(const proofs of [[],[regionalProof],[regionalProof,frostProof]]){
 const result=reviewActivityLoadoutUnlocks({...unlockContext,premiumSlots,proofs});
 assert.equal(result.slotCount,1+premiumSlots+proofs.length);
 assert.equal(result.canGrantSlots,false);
}
assert.equal(reviewActivityLoadoutUnlocks({...unlockContext,proofs:[regionalProof,regionalProof,
 {...regionalProof,settlementId:'qa-victory-3'},frostProof]}).slotCount,3);
for(const invalid of [
 {...unlockContext,proofs:[{...regionalProof,accountId:'foreign'}]},
 {...unlockContext,proofs:[{...regionalProof,encounterId:'qa-dungeon-boss'}]},
 {...unlockContext,proofs:[regionalProof],finalBossIds:{sunscar:null,frostmarch:null}},
 {...unlockContext,proofs:[regionalProof],verifyPersisted:()=>false},
 {...unlockContext,proofs:[regionalProof,{...frostProof,settlementId:regionalProof.settlementId}]},
]){
 let rejected=false;try{reviewActivityLoadoutUnlocks(invalid);}catch{rejected=true;}
 assert.equal(rejected,true);
}
console.log('ACTIVITY_LOADOUT_UNLOCK_REVIEW: 9 progression/entitlement cases, repeated victories, foreign and unverified proof rejected; no grants');

import {reviewGatheringSpeedV2,gatheringSpeedEffectiveRatingV2,reviewGatheringRewardChannelsV2} from '../src/core/gathering-speed-v2-review';
for(const [raw,effective] of [[0,0],[10000,10000],[15000,13750],[20000,17500],[25000,20000]]){
 assert.equal(gatheringSpeedEffectiveRatingV2(raw),effective);
}
for(const toolTimeMultiplier of [1.15,1,.8,.5,.2,0])for(const existingRateMultiplier of [1,1.1,1.5,2]){
 let previous=Infinity;
 for(let gearRatingBps=0;gearRatingBps<=30000;gearRatingBps+=100){
  const result=reviewGatheringSpeedV2({baseActionSeconds:10,toolTimeMultiplier,existingRateMultiplier,gearRatingBps,setTimeMultiplier:1});
  assert.ok(result.actionSeconds<=previous&&result.actionSeconds>=1);
  assert.equal(result.releaseReady,false);
  if(gearRatingBps===0)assert.equal(result.actionSeconds,Math.max(1,10*toolTimeMultiplier/existingRateMultiplier));
  previous=result.actionSeconds;
 }
}
const gearPace=reviewGatheringSpeedV2({baseActionSeconds:10,toolTimeMultiplier:.2,existingRateMultiplier:1,gearRatingBps:10000,setTimeMultiplier:.96});
assert.equal(gearPace.setRatingBps,417);
assert.equal(gearPace.actionSeconds,1);
assert.throws(()=>gatheringSpeedEffectiveRatingV2(-1));
assert.equal(reviewGatheringSpeedV2({baseActionSeconds:10,toolTimeMultiplier:0,existingRateMultiplier:1,gearRatingBps:0,setTimeMultiplier:1}).actionSeconds,1);
console.log('GATHERING_SPEED_V2_REVIEW: 7224 non-increasing pace cases; preserve legacy tool/buff baseline and positive action times');

import {buildGatheringBonusDisplayReview} from '../src/core/gathering-bonus-display-review';
for(const skill of ['mining','woodcutting','fishing'] as const)for(let pieces=0;pieces<=10;pieces++){
 const input={skill,matchingSetPieces:pieces,gearRatingBps:pieces*1000};
 const display=buildGatheringBonusDisplayReview(input);
 const pace=reviewGatheringSpeedV2({baseActionSeconds:1,toolTimeMultiplier:1,existingRateMultiplier:1,gearRatingBps:input.gearRatingBps,setTimeMultiplier:pieces>=8?.96:1});
 assert.equal(display.effectiveSpeedPercent,Math.round(pace.effectiveRatingBps)/100);
 assert.equal(display.rareConsumerAvailable,skill==='mining');
 assert.equal(display.unlockedThresholds.length,Math.floor(pieces/2));
 assert.equal(display.releaseReady,false);
}
const fullDisplay=buildGatheringBonusDisplayReview({skill:'mining',matchingSetPieces:10,gearRatingBps:10000});
assert.equal(fullDisplay.rawSpeedPercent,104.17);
assert.equal(fullDisplay.effectiveSpeedPercent,103.13);
assert.equal(fullDisplay.actionTimeReductionPercent,50.77);
assert.equal(fullDisplay.xpPercent,15);
assert.equal(Object.prototype.hasOwnProperty.call(fullDisplay,'yieldPercent'),false);
assert.equal(fullDisplay.rareRelativePercent,10);
assert.throws(()=>buildGatheringBonusDisplayReview({skill:'mining',matchingSetPieces:1,gearRatingBps:3000}));
console.log('GATHERING_BONUS_DISPLAY: 33 skill/set profiles use same review engine; raw/effective duration and rare-consumer clarity');

import {WORLD_BOSS_GATHERING_PIECES_V64 as catalogPieces108,WORLD_BOSS_GATHERING_SETS_V64 as catalogSets108,gatheringEquipmentDefinitionReview as catalogDef108} from '../src/content/world-boss-gathering-catalog-review';
import {reviewGatheringLoadoutCatalogV2 as catalogLoadout108,type GatheringLoadoutCopyReview} from '../src/core/gathering-loadout-catalog-review';
assert.equal(catalogPieces108.length,30);
assert.equal(new Set(catalogPieces108.map(x=>x.itemId)).size,30);
for(const set of catalogSets108){
 const pieces=catalogPieces108.filter(x=>x.setId===set.setId);
 assert.equal(pieces.length,10);
 const equipment=Object.fromEntries(pieces.map(p=>[p.slot,p.itemId]));
 const equipmentInstanceIds=Object.fromEntries(pieces.map(p=>[p.slot,'copy-'+p.slot]));
 const copies:GatheringLoadoutCopyReview[]=pieces.map(p=>({instanceId:'copy-'+p.slot,itemId:p.itemId,accountId:'catalog-owner',
 holderCharacterId:p.slot==='weapon'?null:'catalog-hero',location:p.slot==='weapon'?'bank':'inventory'}));
 const input={accountId:'catalog-owner',characterId:'catalog-hero',category:set.skill,equipment,equipmentInstanceIds,copies};
 const ready=catalogLoadout108(input);
 assert.equal(ready.matchingPieces,10);assert.equal(ready.offSkillPieces,0);assert.equal(ready.mayEquip,false);
 assert.equal(ready.requiresMixedEquipmentValidation,false);
 const offSkill=catalogLoadout108({...input,category:set.skill==='mining'?'fishing':'mining'});
 assert.equal(offSkill.matchingPieces,0);assert.equal(offSkill.offSkillPieces,10);
 for(const p of pieces){
  const def=catalogDef108(p.itemId)!;
  assert.equal(def.rollVersion,96);assert.equal(def.releaseReady,false);
  assert.deepEqual(def.combatStats,{attack:0,defense:0,hp:0});
  assert.equal(def.combatPowerBonus,0);
  assert.equal(def.equipRequirementsFinalized,false);
 }
 let rejected=0;
 for(const invalid of [
  {...input,category:'combat' as const},
  {...input,copies:copies.slice(1)},
  {...input,equipmentInstanceIds:{...equipmentInstanceIds,weapon:equipmentInstanceIds.offhand}},
  {...input,copies:copies.map(x=>x.instanceId==='copy-helmet'?{...x,holderCharacterId:'other-hero'}:x)},
  {...input,copies:copies.map(x=>x.instanceId==='copy-helmet'?{...x,location:'unclaimed' as const,holderCharacterId:null}:x)},
  {...input,equipment:{...equipment,helmet:'WB64_UNKNOWN'}},
 ]){try{catalogLoadout108(invalid);}catch{rejected++;}}
 assert.equal(rejected,6);
}
console.log('GATHERING_LOADOUT_CATALOG_V108: 30 gathering-only identities, same-skill/off-skill, exact bank/inventory copy, combat/foreign/unclaimed/duplicate/missing rejection');

// All four gathering skills have a dedicated routing category in the 2.0
// design. This does not invent a fourth World Boss gear set or grant slots.
const categories=['combat','mining','woodcutting','fishing','herbalism'] as const;
const availablePresets=categories.map((category,slotIndex)=>({id:'qa-'+category,slotIndex}));
const bindings=categories.map((category,slotIndex)=>({category,slotIndex,presetId:'qa-'+category}));
for(let slotCount=1;slotCount<=5;slotCount++){
 for(let i=0;i<categories.length;i++){
  const input={slotCount,autoSwitch:true,activity:categories[i],bindings,availablePresets};
  const result=reviewActivityLoadoutRoute(input);
  assert.equal(result.decision,i<slotCount?'candidate':'locked');
  assert.equal(result.presetId,i<slotCount?'qa-'+categories[i]:null);
  assert.equal(result.mayEquip,false);assert.equal(result.releaseReady,false);
  assert.equal(reviewActivityLoadoutRoute({...input,autoSwitch:false}).decision,'manual');
 }
}
const routeContext={slotCount:5,autoSwitch:true,activity:'herbalism',bindings,availablePresets};
assert.equal(reviewActivityLoadoutRoute({...routeContext,bindings:bindings.slice(0,4)}).decision,'unassigned');
assert.equal(reviewActivityLoadoutRoute({...routeContext,availablePresets:availablePresets.slice(0,4)}).decision,'missing');
assert.equal(reviewActivityLoadoutRoute({...routeContext,activity:'smithing'}).decision,'manual');
assert.throws(()=>reviewActivityLoadoutRoute({...routeContext,bindings:[bindings[0],{...bindings[1],category:'combat'}]}));
// Two activities may point at the same build, so sharing a slot is allowed and
// resolves to the preset living there. Only a repeated category is rejected.
const shared=reviewActivityLoadoutRoute({...routeContext,activity:bindings[1].category,
 bindings:[bindings[0],{...bindings[1],slotIndex:bindings[0].slotIndex,presetId:bindings[0].presetId}]});
assert.equal(shared.decision,'candidate');
assert.equal(shared.presetId,bindings[0].presetId);
assert.throws(()=>reviewActivityLoadoutRoute({...routeContext,availablePresets:[availablePresets[0],{...availablePresets[1],id:availablePresets[0].id}]}));
console.log('ACTIVITY_LOADOUT_ROUTING: 25 slot/category pairs and fail-closed routing; no equip or slot grant');

import {savedLoadoutProtection} from '../src/core/activity-loadout-protection';
import {normalizeCharacterLoadouts,saveCharacterLoadout,renameCharacterLoadout,deleteCharacterLoadout,applyCharacterLoadout,characterLoadoutSlotCount} from '../src/core/character-loadouts';
import {canDisposeLegacyEquipment} from '../src/core/equipment-enhancement';
import type {GameState,CharacterLoadoutPreset} from '../src/core/types';
import {ITEMS} from '../src/content/items';
import {isReleasedEquipmentItemId} from '../src/content/equipment-release';
const legacyWeapon=ITEMS.find(i=>i.type==='gear'&&i.slot==='weapon'&&(!i.classRestriction||i.classRestriction==='IRONWARDEN')&&isReleasedEquipmentItemId(i.id));
assert.ok(legacyWeapon);
const savedPreset:CharacterLoadoutPreset={id:'locked-five',slotIndex:4,name:'Locked fifth',classId:'IRONWARDEN',equipment:{weapon:legacyWeapon.id},createdAtMs:1,updatedAtMs:1};
// Minimal detached state: none of these review operations may equip or claim.
const protectedState={character:{id:'qa-active',classId:'IRONWARDEN',equipment:{},savedLoadouts:[savedPreset]},account:{entitlements:{}},inventory:{stacks:[{itemId:legacyWeapon.id,quantity:3}]},bank:{stacks:[]},overflow:{stacks:[]},otherCharacters:[]} as unknown as GameState;
// Both loadouts belong to every account; no entitlement raises or lowers it.
assert.equal(characterLoadoutSlotCount(protectedState),2);
assert.equal(normalizeCharacterLoadouts([savedPreset],'IRONWARDEN')[0].slotIndex,4);
assert.deepEqual(normalizeCharacterLoadouts([savedPreset],'IRONWARDEN',1),[]);
assert.throws(()=>applyCharacterLoadout(protectedState,savedPreset.id));
assert.throws(()=>renameCharacterLoadout(protectedState,savedPreset.id,'New name',2));
assert.deepEqual(deleteCharacterLoadout(protectedState,savedPreset.id).character!.savedLoadouts,[...normalizeCharacterLoadouts([savedPreset],'IRONWARDEN')]);
const saved=saveCharacterLoadout(protectedState,0,'Active setup',2);
assert.deepEqual(saved.character!.savedLoadouts!.map(p=>p.slotIndex),[0,4]);
assert.equal(savedLoadoutProtection(protectedState,legacyWeapon.id).protected,true);
assert.equal(canDisposeLegacyEquipment(protectedState,legacyWeapon.id,'inventory',1),false);
const exactPreset={...savedPreset,equipmentInstanceIds:{weapon:'copy-qa'}};
const exactState={...protectedState,character:{...protectedState.character!,savedLoadouts:[exactPreset]}};
assert.equal(savedLoadoutProtection(exactState,legacyWeapon.id,'copy-qa').protected,true);
assert.equal(savedLoadoutProtection(exactState,legacyWeapon.id,'copy-other').protected,false);
assert.equal(savedLoadoutProtection(exactState,legacyWeapon.id).protected,false);
const parked={...exactState,character:{...exactState.character!,savedLoadouts:[]},otherCharacters:[{character:{...exactState.character!,id:'qa-parked',savedLoadouts:[exactPreset]}}] as GameState['otherCharacters']};
assert.equal(savedLoadoutProtection(parked,legacyWeapon.id,'copy-qa').references[0].characterId,'qa-parked');
assert.equal(protectedState.character!.savedLoadouts!.length,1);
console.log('ACTIVITY_LOADOUT_LOCKED_PROTECTION: stable locked slot indexes, preserved presets, exact/legacy and parked-character disposal fences');

import {reviewSaveInactiveLoadout} from '../src/core/activity-loadout-editor-review';
import {createCharacter,newGame} from '../src/core/game';
import {unlockCollectible,selectCollectible,collectionBonusBreakdown} from '../src/core/collectibles';
import {totalXpAtLevel} from '../src/core/progression';
let editorState=createCharacter(newGame(1000),'IRONWARDEN','Preset QA');
editorState={...editorState,quests:editorState.quests.map(q=>q.questId==='QST_003'?{...q,status:'claimed' as const}:q),
 character:{...editorState.character!,faith:{favoriteBlessingIds:['EMBER_VOW'],hideWeakerBlessings:false,xp:totalXpAtLevel(40),selectedBlessingId:'EMBER_VOW'}},
 account:{...editorState.account,entitlements:{vip:true,vip_plus:true}}};
editorState=unlockCollectible(unlockCollectible(editorState,'PET_001'),'PET_018');
editorState=selectCollectible(editorState,'pet','PET_001');
const editorBefore=JSON.stringify(editorState);
const draft={name:'Alternate',equipment:{...editorState.character!.equipment},equipmentInstanceIds:{...(editorState.character!.equipmentInstanceIds??{})},
 petId:'PET_018',faithSelections:{combat:'SUNFIRE_VOW',gathering:'VERDANT_WHISPER',production:'ARTISANS_PRAYER',experience:'LANTERN_OF_WISDOM'}};
const reviewed=reviewSaveInactiveLoadout(editorState,1,draft,2000);
assert.deepEqual(reviewed.preset.faithSelections,draft.faithSelections);
assert.equal(reviewed.preset.petId,'PET_018');
assert.equal(reviewed.applied,false);assert.equal(reviewed.persisted,false);
assert.equal(JSON.stringify(editorState),editorBefore);
assert.deepEqual(reviewed.state.activity,editorState.activity);
assert.deepEqual(reviewed.state.account,editorState.account);
assert.deepEqual(reviewed.state.inventory,editorState.inventory);
assert.deepEqual(reviewed.state.character?.equipment,editorState.character?.equipment);
assert.deepEqual(reviewed.state.character?.faith,editorState.character?.faith);
assert.equal(reviewed.state.character?.selectedCosmeticPetId,'PET_001');
const storedEditor=normalizeCharacterLoadouts(reviewed.state.character!.savedLoadouts,'IRONWARDEN');
assert.deepEqual(storedEditor[0].faithSelections,draft.faithSelections);
assert.equal(storedEditor[0].petId,'PET_018');
const legacySave=saveCharacterLoadout(reviewed.state,1,'Retained metadata',3000);
assert.deepEqual(legacySave.character!.savedLoadouts![0].faithSelections,draft.faithSelections);
assert.equal(legacySave.character!.savedLoadouts![0].petId,'PET_018');
assert.throws(()=>reviewSaveInactiveLoadout(editorState,4,draft,2000));
assert.throws(()=>reviewSaveInactiveLoadout(editorState,1,{...draft,petId:'PET_042'},2000));
assert.throws(()=>reviewSaveInactiveLoadout(editorState,1,{...draft,faithSelections:{gathering:'EMBER_VOW'}},2000));
assert.throws(()=>reviewSaveInactiveLoadout(editorState,1,{...draft,faithSelections:{combat:'DAWN_COVENANT'}},2000));
assert.throws(()=>reviewSaveInactiveLoadout(editorState,1,{...draft,faithSelections:{events:'FESTIVAL_FAVOR'} as never},2000));
assert.throws(()=>reviewSaveInactiveLoadout(editorState,1,{...draft,equipment:{weapon:'not-an-item'},equipmentInstanceIds:{}},2000));
const cleared=reviewSaveInactiveLoadout(reviewed.state,1,{...draft,petId:null,faithSelections:{}},3000);
assert.equal(cleared.preset.petId,null);assert.deepEqual(cleared.preset.faithSelections,{});
assert.equal(cleared.state.character?.selectedCosmeticPetId,'PET_001');
console.log('ACTIVITY_LOADOUT_INACTIVE_EDITOR: actual inventory and pet ownership, four grouped selections, locked/invalid rejection, legacy save metadata roundtrip, no effect application');

import {captureActivityLoadoutSelections,saveActivityLoadoutReview,applyActivityLoadoutSelectionsReview,reviewActivityLoadoutTransition} from '../src/core/activity-loadout-transition-review';
import {selectedFaithBlessing,selectedFaithBlessings,updateFaithPreference,normalizeFaith} from '../src/core/faith';
import {characterPermanentMultipliers} from '../src/core/permanent-boosts';
import {claimActivity} from '../src/core/game';
const groupStart=applyActivityLoadoutSelectionsReview(editorState,{petId:'PET_001',faithSelections:{combat:'EMBER_VOW',gathering:'VERDANT_WHISPER',production:'ARTISANS_PRAYER',experience:'LANTERN_OF_WISDOM'}},1000);
assert.equal(selectedFaithBlessings(groupStart).length,4);
assert.equal(selectedFaithBlessing(groupStart,'combat')?.id,'EMBER_VOW');
const baselineMultipliers=characterPermanentMultipliers(editorState),groupMultipliers=characterPermanentMultipliers(groupStart);
assert.ok(groupMultipliers.gatheringSpeedMultiplier>baselineMultipliers.gatheringSpeedMultiplier);
assert.ok(groupMultipliers.craftingSpeedMultiplier>baselineMultipliers.craftingSpeedMultiplier);
assert.ok(groupMultipliers.skillXpMultiplier>baselineMultipliers.skillXpMultiplier);
assert.equal(groupMultipliers.attackMultiplier,baselineMultipliers.attackMultiplier);
assert.equal(selectedFaithBlessings(editorState).length,1);
assert.deepEqual(normalizeFaith(groupStart.character!.faith).selectedBlessingIds,groupStart.character!.faith?.selectedBlessingIds);
assert.equal(selectedFaithBlessing(updateFaithPreference(groupStart,'blessing','SUNFIRE_VOW'),'gathering')?.id,'VERDANT_WHISPER');
assert.equal(selectedFaithBlessings(applyActivityLoadoutSelectionsReview(groupStart,{faithSelections:{}},1000)).length,0);
let routedState=saveActivityLoadoutReview(groupStart,0,'Woodcutting',1000);
const selectionSource=JSON.stringify(routedState);
const combatGroup=applyActivityLoadoutSelectionsReview(routedState,{petId:'PET_018',faithSelections:{combat:'SUNFIRE_VOW'}},1000);
// Recovered from #1925: selecting an active pet must not change owned passive bonuses,
// unlocks, Faith XP or display preferences. Omitted metadata differs from explicit clear.
const ownedPassives=(s:GameState)=>collectionBonusBreakdown(s).map(x=>[x.target,x.ownedAppliedBps]).sort();
assert.deepEqual(ownedPassives(combatGroup),ownedPassives(routedState));
assert.deepEqual(combatGroup.account.unlockedCosmeticPetIds,routedState.account.unlockedCosmeticPetIds);
assert.equal(combatGroup.character?.faith?.xp,routedState.character?.faith?.xp);
assert.deepEqual(combatGroup.character?.faith?.favoriteBlessingIds,routedState.character?.faith?.favoriteBlessingIds);
assert.equal(combatGroup.character?.faith?.hideWeakerBlessings,routedState.character?.faith?.hideWeakerBlessings);
assert.equal(JSON.stringify(routedState),selectionSource);
assert.equal(applyActivityLoadoutSelectionsReview(combatGroup,{},1000).character?.selectedCosmeticPetId,'PET_018');
assert.equal(applyActivityLoadoutSelectionsReview(combatGroup,{petId:null,faithSelections:{}},1000).character?.selectedCosmeticPetId,undefined);
assert.throws(()=>applyActivityLoadoutSelectionsReview(combatGroup,{petId:'PET_042'},1000));
assert.throws(()=>applyActivityLoadoutSelectionsReview(combatGroup,{faithSelections:{gathering:'EMBER_VOW'}},1000));
assert.throws(()=>applyActivityLoadoutSelectionsReview(combatGroup,{faithSelections:{combat:'DAWN_COVENANT'}},1000));
routedState=saveActivityLoadoutReview(combatGroup,1,'Combat',1000);
assert.equal(captureActivityLoadoutSelections(routedState).faithSelections?.combat,'SUNFIRE_VOW');
const routeConfig={autoSwitch:true,bindings:[{category:'woodcutting' as const,slotIndex:0,presetId:'loadout-1'},{category:'combat' as const,slotIndex:1,presetId:'loadout-2'}],verifyNoFrozenEncounter:()=>true};
const directWood=reviewActivityLoadoutTransition({...routeConfig,state:routedState,nowMs:2000,target:{kind:'gathering',id:'GREENWOOD_TREE'}});
assert.equal(directWood.state.activity?.kind,'woodcutting');
assert.equal(directWood.state.character?.selectedCosmeticPetId,'PET_001');
assert.equal(directWood.state.character?.equippedFoodId,routedState.character?.equippedFoodId);
assert.equal(directWood.persisted,false);
const directBefore=JSON.stringify(directWood.state),expectedClaim=claimActivity(JSON.parse(directBefore),62000);
const directCombat=reviewActivityLoadoutTransition({...routeConfig,state:directWood.state,nowMs:62000,target:{kind:'combat',id:'MOSS_RAT'}});
assert.equal(directCombat.state.activity?.kind,'combat');
assert.equal(directCombat.state.character?.selectedCosmeticPetId,'PET_018');
assert.equal(selectedFaithBlessing(directCombat.state,'combat')?.id,'SUNFIRE_VOW');
assert.deepEqual(directCombat.reward,expectedClaim.reward);
assert.equal(directCombat.state.activity?.startedAtMs,62000);
assert.equal(directCombat.persisted,false);assert.equal(directCombat.releaseReady,false);
assert.throws(()=>reviewActivityLoadoutTransition({...routeConfig,state:directWood.state,nowMs:62000,target:{kind:'combat',id:'MOSS_RAT'},verifyNoFrozenEncounter:()=>false}));
assert.throws(()=>reviewActivityLoadoutTransition({...routeConfig,state:directWood.state,nowMs:62000,target:{kind:'combat',id:'MOSS_RAT'},bindings:[routeConfig.bindings[0]]}));
const invalidSaved={...directWood.state,character:{...directWood.state.character!,savedLoadouts:directWood.state.character!.savedLoadouts?.map(row=>row.id==='loadout-2'?{...row,petId:'PET_042'}:row)}};
const invalidSavedBefore=JSON.stringify(invalidSaved);
assert.throws(()=>reviewActivityLoadoutTransition({...routeConfig,state:invalidSaved,nowMs:62000,target:{kind:'combat',id:'MOSS_RAT'}}));
assert.equal(JSON.stringify(invalidSaved),invalidSavedBefore);
assert.equal(JSON.stringify(directWood.state),directBefore);
console.log('ACTIVITY_LOADOUT_DIRECT: grouped bonus consumers, legacy compatibility, actual settlement parity, detached switch and reservation fence');

import {reviewCombatLoadoutReservation,activityLoadoutSnapshotDigest,type LoadoutEncounterKind} from '../../../backend/online/activity-loadout-reservation-review';
const reservationScope={accountId:'qa-account',characterId:routedState.character!.id,sourceRevision:7,reservationId:'qa-reservation',encounterKind:'dungeon' as LoadoutEncounterKind};
const reservationBefore=JSON.stringify(routedState),reservationDigest=activityLoadoutSnapshotDigest(routedState);
const reservationInput={state:routedState,nowMs:1000,scope:reservationScope,config:routeConfig,verifyPersistedState:(scope:typeof reservationScope,digest:string)=>scope.sourceRevision===7&&scope.accountId===reservationScope.accountId&&digest===reservationDigest,verifyReservationCustody:()=>true};
for(const encounterKind of ['dungeon','guild_boss','world_boss','party_event','regional_final_boss'] as const){
 const request={...reservationInput,scope:{...reservationScope,encounterKind}};
 const prepared=reviewCombatLoadoutReservation(request);
 assert.equal(prepared.projection.presetId,'loadout-2');
 assert.equal(prepared.projection.petId,'PET_018');
 assert.equal(prepared.projection.faithSelections.combat,'SUNFIRE_VOW');
 assert.equal(prepared.persisted,false);assert.equal(prepared.canReserve,false);assert.equal(prepared.canAuthorizeCombat,false);
 assert.equal(Boolean(prepared.dungeonRecord),encounterKind==='dungeon');
 assert.equal(prepared.digest,reviewCombatLoadoutReservation(request).digest);
 assert.equal(JSON.stringify(routedState),reservationBefore);
}
assert.throws(()=>reviewCombatLoadoutReservation({...reservationInput,scope:{...reservationScope,sourceRevision:8}}));
assert.throws(()=>reviewCombatLoadoutReservation({...reservationInput,scope:{...reservationScope,accountId:'foreign'}}));
assert.throws(()=>reviewCombatLoadoutReservation({...reservationInput,config:{...routeConfig,verifyNoFrozenEncounter:()=>false}}));
assert.throws(()=>reviewCombatLoadoutReservation({...reservationInput,verifyReservationCustody:()=>false}));
assert.throws(()=>reviewCombatLoadoutReservation({...reservationInput,state:directWood.state}));
assert.throws(()=>reviewCombatLoadoutReservation({...reservationInput,config:{...routeConfig,bindings:routeConfig.bindings.slice(0,1)}}));
// A verification callback may not silently change the routing, source,
// or reservation being reviewed. Preserve original test fixtures.
assert.throws(()=>activityLoadoutSnapshotDigest(new Array(1)),/loadout_snapshot_invalid_value/);
const changedRoute={...routeConfig,bindings:[...routeConfig.bindings]};
assert.throws(()=>reviewCombatLoadoutReservation({...reservationInput,config:changedRoute,
 verifyPersistedState:()=>{changedRoute.bindings.pop();return true;}}),/loadout_reservation_unverified_state/);
const changedCustodyRoute={...routeConfig,bindings:[...routeConfig.bindings]};
assert.throws(()=>reviewCombatLoadoutReservation({...reservationInput,config:changedCustodyRoute,
 verifyReservationCustody:()=>{changedCustodyRoute.autoSwitch=false;return true;}}),/loadout_reservation_custody_rejected/);
const guardState=structuredClone(routedState);
const guardConfig={...routeConfig,verifyNoFrozenEncounter:()=>{guardState.character!.currentHp+=1;return true;}};
assert.throws(()=>reviewCombatLoadoutReservation({...reservationInput,state:guardState,config:guardConfig}),/loadout_reservation_invalid_scope/);
let guardCalls=0;
const secondGuardState=structuredClone(routedState);
const secondGuardConfig={...routeConfig,verifyNoFrozenEncounter:()=>{if(++guardCalls===2)secondGuardState.character!.currentHp+=1;return true;}};
assert.throws(()=>reviewCombatLoadoutReservation({...reservationInput,state:secondGuardState,config:secondGuardConfig}),/loadout_reservation_unverified_state/);
assert.equal(guardCalls,2);
assert.equal(JSON.stringify(routedState),reservationBefore);
console.log('ACTIVITY_LOADOUT_RESERVATION_INTEGRITY: five adversarial digest/routing/state checks; unchanged source');
console.log('ACTIVITY_LOADOUT_RESERVATION: five encounter scopes, source revision and copy custody, deterministic no-write projections');

import {enqueueActivity} from '../src/core/activity-queue';
import {reviewActivityLoadoutQueueStart,reviewActivityLoadoutOfflineClaim} from '../src/core/activity-loadout-transition-review';
let queued=enqueueActivity(routedState,{kind:'gathering',targetId:'GREENWOOD_TREE',goal:{kind:'duration_seconds',value:60}});
queued=enqueueActivity(queued,{kind:'combat',targetId:'MOSS_RAT',goal:{kind:'duration_seconds',value:60}});
const queueInitial=reviewActivityLoadoutQueueStart(queued,2000,routeConfig).state;
assert.equal(queueInitial.activity?.kind,'woodcutting');
assert.equal(queueInitial.character?.selectedCosmeticPetId,'PET_001');
const queueSnapshot=JSON.stringify(queueInitial);
const queueBoundary=reviewActivityLoadoutOfflineClaim(queueInitial,62000,routeConfig);
assert.equal(queueBoundary.state.activity?.kind,'combat');
assert.equal(queueBoundary.state.activity?.startedAtMs,62000);
assert.equal(queueBoundary.state.character?.selectedCosmeticPetId,'PET_018');
const queueLate=reviewActivityLoadoutOfflineClaim(queueInitial,92000,routeConfig);
assert.equal(queueLate.state.activity?.kind,'combat');
assert.equal(queueLate.state.character?.faith?.selectedBlessingIds?.combat,'SUNFIRE_VOW');
assert.equal(queueLate.reward.activityResults?.some(row=>row.activity.kind==='woodcutting'),true);
assert.equal(queueLate.reward.activityResults?.some(row=>row.activity.kind==='combat'),true);
const queueSplit=reviewActivityLoadoutOfflineClaim(queueBoundary.state,92000,routeConfig);
assert.deepEqual(queueLate.state.character?.equipment,queueSplit.state.character?.equipment);
assert.equal(queueLate.state.character?.xp,queueSplit.state.character?.xp);
assert.equal(queueLate.state.character?.gold,queueSplit.state.character?.gold);
assert.deepEqual(queueLate.state.inventory,queueSplit.state.inventory);
assert.equal(JSON.stringify(queueInitial),queueSnapshot);
const paused=reviewActivityLoadoutOfflineClaim(queueInitial,62000,{...routeConfig,bindings:[routeConfig.bindings[0]]});
assert.equal(paused.state.activity,null);
assert.equal(paused.state.character?.activityQueue?.length,1);
assert.equal(paused.state.character?.activityQueuePausedReason,'loadout_combat_setup_confirmation_required');
assert.equal(paused.state.character?.selectedCosmeticPetId,'PET_001');
assert.throws(()=>reviewActivityLoadoutOfflineClaim(queueInitial,62000,{...routeConfig,verifyNoFrozenEncounter:()=>false}));
console.log('ACTIVITY_LOADOUT_QUEUE_REVIEW: actual offline handoffs, split claim parity, missing combat preset pause and reservation fence');


// Omission of the optional hook is exact legacy behavior, not an implicit auto-switch.
import {startNextQueuedActivity} from '../src/core/game';
assert.deepEqual(startNextQueuedActivity(JSON.parse(JSON.stringify(queued)),2000),startNextQueuedActivity(JSON.parse(JSON.stringify(queued)),2000,undefined));
assert.deepEqual(claimActivity(JSON.parse(queueSnapshot),62000),claimActivity(JSON.parse(queueSnapshot),62000,undefined));
assert.throws(()=>reviewActivityLoadoutQueueStart(queued,2000,{...routeConfig,verifyNoFrozenEncounter:()=>false}));
assert.equal(JSON.stringify(queueInitial),queueSnapshot);

import {reviewGatheringSettlementV2,type FrozenGatheringRateReview} from '../../../backend/online/gathering-speed-settlement-review';
const frozenGathering:FrozenGatheringRateReview={accountId:'qa-account',characterId:directWood.state.character!.id,
 activityId:'qa-activity',skill:'woodcutting',targetId:'GREENWOOD_TREE',startedAtMs:2000,
 gearRatingBps:0,matchingSetPieces:0,exactCopyIds:[],equippedReceiptDigest:'a'.repeat(64)};
const gatherSource=JSON.stringify(directWood.state);
let lastActions=-1;
for(const gearRatingBps of [0,5000,10000,15000,20000,25000,30000]){
 const frozen={...frozenGathering,gearRatingBps,matchingSetPieces:gearRatingBps?10:0,
 exactCopyIds:gearRatingBps?Array.from({length:10},(_,i)=>'qa-copy-'+i):[]};
 const stateDigest=activityLoadoutSnapshotDigest(directWood.state),frozenDigest=activityLoadoutSnapshotDigest(frozen);
 const input={accountId:'qa-account',state:directWood.state,nowMs:602000,sourceRevision:7,frozen,
 verifyPersisted:(account:string,revision:number,stateHash:string,rateHash:string)=>account==='qa-account'&&revision===7&&stateHash===stateDigest&&rateHash===frozenDigest};
 const result=reviewGatheringSettlementV2(input);
 assert.equal(result.preview.kills,result.candidateReward.kills);
 assert.equal(result.preview.xp,result.candidateReward.xp);
 assert.ok(result.candidateReward.kills>lastActions);
 if(!gearRatingBps)assert.deepEqual(result.candidateReward,result.baselineReward);
 else assert.ok(result.candidateReward.kills>result.baselineReward.kills);
 assert.equal(result.persisted,false);assert.equal(result.rewardGranted,false);
 assert.equal(result.candidateReward.elapsedSeconds,result.baselineReward.elapsedSeconds);
 assert.equal(JSON.stringify(directWood.state),gatherSource);
 lastActions=result.candidateReward.kills;
 console.log('GATHERING_SETTLEMENT_RATE',JSON.stringify({gearRatingBps,effective:result.pace.effectiveRatingBps,baselineActions:result.baselineReward.kills,reviewActions:result.candidateReward.kills,xp:result.candidateReward.xp}));
 assert.throws(()=>reviewGatheringSettlementV2({...input,frozen:{...frozen,startedAtMs:1000}}));
 assert.throws(()=>reviewGatheringSettlementV2({...input,frozen:{...frozen,gearRatingBps:gearRatingBps+100}}));
 assert.throws(()=>reviewGatheringSettlementV2({...input,verifyPersisted:()=>false}));
}
console.log('GATHERING_SETTLEMENT_REVIEW: actual 10-minute reward engine, unchanged elapsed time, preview/settlement action and XP parity, independent frozen receipt fence');


// Same exact speed, with XP channels: no direct primary yield change.
const channelFrozen={...frozenGathering,gearRatingBps:10000,matchingSetPieces:10,exactCopyIds:Array.from({length:10},(_,i)=>'qa-copy-'+i)};
function channelReview(frozen:FrozenGatheringRateReview){const digest=activityLoadoutSnapshotDigest(frozen);return reviewGatheringSettlementV2({accountId:'qa-account',state:directWood.state,nowMs:602000,sourceRevision:7,frozen,verifyPersisted:(account,rev,source,hash)=>account==='qa-account'&&rev===7&&source===activityLoadoutSnapshotDigest(directWood.state)&&hash===digest});}
const speedOnly=channelReview(channelFrozen),combinedChannels=channelReview({...channelFrozen,rewardChannels:{skillXpAffixBps:3300,rareChanceAffixBps:8250}});
assert.equal(speedOnly.candidateReward.kills,combinedChannels.candidateReward.kills);
assert.deepEqual(speedOnly.candidateReward.items,combinedChannels.candidateReward.items);
assert.ok(combinedChannels.candidateReward.xp>speedOnly.candidateReward.xp);
assert.equal(combinedChannels.preview.xp,combinedChannels.candidateReward.xp);
assert.equal(combinedChannels.channels?.xpMultiplier,1.48);
console.log('GATHERING_CHANNELS: same-speed XP bonus, no extra primary yield, verified frozen snapshot');

// Restore original #1925 set-channel boundary coverage: no gear yield grant.
for(let pieces=0;pieces<=10;pieces++){
 const channels=reviewGatheringRewardChannelsV2({matchingSetPieces:pieces});
 assert.equal(channels.setXpBps,(pieces>=2?300:0)+(pieces>=4?400:0)+(pieces>=10?800:0));
 assert.equal(Object.prototype.hasOwnProperty.call(channels,'yieldMultiplier'),false);
 assert.equal(channels.setRareBps,pieces>=6?1000:0);
}
assert.throws(()=>reviewGatheringRewardChannelsV2({matchingSetPieces:0,skillXpAffixBps:1}));
assert.throws(()=>reviewGatheringRewardChannelsV2({matchingSetPieces:10,rareChanceAffixBps:8251}));
