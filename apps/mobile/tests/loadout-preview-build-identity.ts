/**
 * Previewing a saved build reads THAT build, not a hybrid of it and the one the
 * character is wearing. The Loadouts screen used to swap equipment ids alone, so
 * a build's items were rated with the worn build's gear copies, companion, food,
 * pet and blessings; an empty build also kept the worn copies' markers. Native
 * stat gems are projected from the copies the build itself names, because a
 * saved build's copies sit in the Bank, where the worn-gear projection refuses.
 */
import assert from 'node:assert/strict';
import type {CharacterLoadoutPreset,GameState} from '../src/core/types';
import {ITEMS} from '../src/content/items';
import {isReleasedEquipmentItemId} from '../src/content/equipment-release';
import {characterLoadoutPreviewState} from '../src/core/character-loadouts';
import {projectSavedLoadoutNativeStatGemsV2,projectWornNativeStatGemsV2} from '../src/core/native-gem-stat-preview-v2';

const helmets=ITEMS.filter(i=>i.type==='gear'&&i.slot==='helmet'
 &&(!i.classRestriction||i.classRestriction==='IRONWARDEN')&&isReleasedEquipmentItemId(i.id));
assert.ok(helmets.length>=1,'fixture needs a helmet');
const helmet=helmets[0];
const MIGHT='gem:stat2_might:g3';

const instance=(id:string,gemId?:string)=>({
 id,itemId:helmet.id,ownerCharacterId:'hero-1',rarity:'rare',quality:50,acquireSource:'craft',
 sourceReceiptKey:id,createdAtMs:1,
 enhancement:{rank:0,failures:0,gemIds:gemId?[gemId]:[],...(gemId?{statGemId:gemId,statGemRollPercent:100}:{})},
});

const preset=(over:Partial<CharacterLoadoutPreset>={}):CharacterLoadoutPreset=>({
 id:'loadout-2',slotIndex:1,name:'B',classId:'IRONWARDEN',equipment:{},createdAtMs:1,updatedAtMs:1,...over,
} as CharacterLoadoutPreset);

const base=():GameState=>({
 character:{id:'hero-1',classId:'IRONWARDEN',level:20,xp:0,hp:100,attack:10,defense:10,currentHp:100,
  equipment:{helmet:helmet.id},equipmentInstanceIds:{helmet:'worn-copy'},
  equippedCombatCompanionId:'worn-companion',equippedFoodId:'worn-food',selectedCosmeticPetId:'worn-pet',
  equipmentPouch:{stacks:[]},savedLoadouts:[]},
 account:{entitlements:{},craftedGearInstances:[instance('worn-copy',MIGHT),instance('saved-copy',MIGHT)]},
 inventory:{stacks:[]},bank:{stacks:[{itemId:helmet.id,instanceId:'saved-copy',quantity:1}]},
 overflow:{stacks:[]},otherCharacters:[],skills:[],
} as unknown as GameState);

// A saved build is previewed with its OWN copies and selections ---------------
{
 const state=base();
 const view=characterLoadoutPreviewState(state,preset({
  equipment:{helmet:helmet.id},equipmentInstanceIds:{helmet:'saved-copy'},
  companionId:'saved-companion',foodId:'saved-food',petId:'saved-pet',
 }));
 assert.equal(view.character!.equipmentInstanceIds!.helmet,'saved-copy','the build is rated with its own copy');
 assert.equal(view.character!.equippedCombatCompanionId,'saved-companion','and its own companion');
 assert.equal(view.character!.equippedFoodId,'saved-food','and its own food');
 assert.equal(view.character!.selectedCosmeticPetId,'saved-pet','and its own pet');
 assert.equal(state.character!.equipmentInstanceIds!.helmet,'worn-copy','the character itself is untouched');
}

// An empty build carries no copy markers over from the worn one ---------------
{
 const view=characterLoadoutPreviewState(base(),preset());
 assert.deepEqual(view.character!.equipment,{},'no equipment');
 assert.deepEqual(view.character!.equipmentInstanceIds,{},'and no stale copy markers');
 assert.equal(view.character!.equippedCombatCompanionId,undefined,'and no companion');
}

// A pet the build never captured is left alone; an explicit "none" is honoured -
{
 assert.equal(characterLoadoutPreviewState(base(),preset()).character!.selectedCosmeticPetId,'worn-pet',
  'a build with no captured pet does not clear the pet');
 assert.equal(characterLoadoutPreviewState(base(),preset({petId:null})).character!.selectedCosmeticPetId,undefined,
  'a build that captured "no pet" clears it');
}

// Blessings come from the build when it saved any ------------------------------
{
 const state=base();
 state.character!.faith={xp:0,selectedBlessingIds:{}} as any;
 const view=characterLoadoutPreviewState(state,preset({faithSelections:{combat:'blessing_x'} as any}));
 assert.equal((view.character!.faith as any).selectedBlessingIds.combat,'blessing_x','the build chooses its blessing');
}

// Gems are read from the build's copy even while it sits in the Bank ----------
{
 const state=base();
 const projected=projectSavedLoadoutNativeStatGemsV2(state,'IRONWARDEN',{helmet:helmet.id},{helmet:'saved-copy'});
 assert.ok((projected.attack_pct??0)>0,'the banked copy still reports its Might gem');
 const view=characterLoadoutPreviewState(state,preset({
  equipment:{helmet:helmet.id},equipmentInstanceIds:{helmet:'saved-copy'},
 }));
 assert.throws(()=>projectWornNativeStatGemsV2(view),'the worn-gear projection refuses a build that is not worn');
 assert.deepEqual(projectSavedLoadoutNativeStatGemsV2(view,'IRONWARDEN',view.character!.equipment,view.character!.equipmentInstanceIds),
  projected,'so the preview uses the saved-build projection instead');
}

// An UNSAVED slot has no build to project: the state is returned untouched, and
// the screen shows that slot no stats rather than the worn character's --------
{
 const state=base();
 for(const empty of [null,undefined])
  assert.equal(characterLoadoutPreviewState(state,empty),state,'an unsaved slot projects nothing');
}

// An unresolvable copy contributes nothing rather than failing the preview ----
{
 assert.deepEqual(projectSavedLoadoutNativeStatGemsV2(base(),'IRONWARDEN',{helmet:helmet.id},{helmet:'gone'}),{},
  'a copy that is gone grants no gem stats');
 assert.deepEqual(projectSavedLoadoutNativeStatGemsV2(base(),'DAWNKEEPER',{helmet:helmet.id},{helmet:'saved-copy'}),{},
  'a copy this class cannot wear grants no gem stats');
}

console.log('loadout-preview-build-identity: ok');
