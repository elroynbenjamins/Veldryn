import {createCharacter,newGame} from '../src/core/game';
import {STANDARD_SET_SCENES,standardSetScene} from '../src/core/profile-standard-scenes';
import {canUseProfileCosmetic,profileCosmeticReleased} from '../src/core/profile-cosmetics';
import {collectibleCatalogForState,collectionBonusBreakdown} from '../src/core/collectibles';
import {WAVE2_SETS} from '../src/core/profile-cosmetic-wave2';
function ok(value:unknown,message:string){if(!value)throw new Error(message);}

ok(STANDARD_SET_SCENES.length===8,'one matching scene per standard animated set');
ok(new Set(STANDARD_SET_SCENES.map(row=>row.sceneId)).size===8,'distinct scene IDs');
for(const set of WAVE2_SETS)ok(STANDARD_SET_SCENES.some(row=>row.borderId===set.borderId),'wave 2 set has a scene slot: '+set.id);
ok(standardSetScene('bg_forest_sanctum')===null&&standardSetScene(undefined)===null,'ordinary backgrounds are not set scenes');

const base=createCharacter(newGame(0),'IRONWARDEN','Scene Test');
const catalog=collectibleCatalogForState(base);
for(const row of STANDARD_SET_SCENES){
 ok(!catalog.some(entry=>entry.id===row.sceneId),'scene is not a collectible with a bonus: '+row.sceneId);
 ok(!canUseProfileCosmetic(base,'background',row.sceneId),'scene locked without its frame: '+row.setKey);
 ok(!profileCosmeticReleased(base,'background',row.sceneId),'unowned scene stays undiscoverable: '+row.setKey);
 const owner={...base,account:{...base.account,unlockedProfileBorderIds:[row.borderId],unlockedProfileBackgroundIds:[]}};
 ok(canUseProfileCosmetic(owner,'background',row.sceneId),'owning the frame owns the scene: '+row.setKey);
 ok(profileCosmeticReleased(owner,'background',row.sceneId),'owned scene is released to its owner: '+row.setKey);
 for(const other of STANDARD_SET_SCENES.filter(o=>o.sceneId!==row.sceneId))ok(!canUseProfileCosmetic(owner,'background',other.sceneId),'no cross-set scene access');
 ok(JSON.stringify(collectionBonusBreakdown(owner))===JSON.stringify(collectionBonusBreakdown({...owner,account:{...owner.account,unlockedProfileBorderIds:[]}})),'set ownership adds no collection bonus: '+row.setKey);
}
console.log('PASS standard set scenes: frame-derived ownership, art-gated, pure cosmetic');


// Target rework must not change any current ownership or grant rules before cutover.
import {STANDARD_REWORK_TARGET_SETS,STANDARD_REWORK_LEGACY_KEYS,STANDARD_REWORK_REPLACEMENTS,STANDARD_REWORK_RETAINED_KEYS} from '../src/core/profile-standard-rework';
import {profileEffectDefinition,profileAnimatedBorderDefinition} from '../src/core/profile-effects';
import {PROFILE_COSMETIC_PORTRAITS} from '../src/core/profile-cosmetic-icons';
ok(STANDARD_REWORK_TARGET_SETS.length===8,'approved rework has exactly eight target sets');
ok(new Set(STANDARD_REWORK_TARGET_SETS.map(row=>row.setKey)).size===8,'target identities unique');
ok(new Set(STANDARD_REWORK_TARGET_SETS.map(row=>row.backgroundFile)).size===8,'one distinct uploaded background per target');
for(const key of STANDARD_REWORK_RETAINED_KEYS){
 const old=STANDARD_SET_SCENES.find(row=>row.setKey===key),target=STANDARD_REWORK_TARGET_SETS.find(row=>row.setKey===key);
 ok(old&&target&&old.sceneId===target.sceneId&&old.borderId===target.borderId,'retained set keeps IDs: '+key);
}
for(const key of STANDARD_REWORK_LEGACY_KEYS){
 ok(STANDARD_SET_SCENES.some(row=>row.setKey===key),'legacy ownership registry retained: '+key);
 ok(!STANDARD_REWORK_TARGET_SETS.some(row=>row.setKey===key),'legacy excluded from target: '+key);
}
const reservedIds=STANDARD_REWORK_REPLACEMENTS.flatMap(row=>[row.sceneId,row.borderId,row.effectId,...row.iconIds]);
ok(new Set(reservedIds).size===15,'replacement piece IDs unique');
for(const row of STANDARD_REWORK_REPLACEMENTS){
 ok(!row.ready&&!standardSetScene(row.sceneId),'pending scenes not live');
 ok(!profileEffectDefinition(row.effectId)&&!profileAnimatedBorderDefinition(row.borderId),'pending frame and effect not live');
 ok(row.iconIds.every(id=>!PROFILE_COSMETIC_PORTRAITS.some(p=>p.id===id)),'pending portraits not live');
 ok(!canUseProfileCosmetic(base,'background',row.sceneId),'pending background not granted to fresh player');
}
console.log('PASS standard rework target catalogue and legacy preservation fences');


// Owner review fixture: same ownership shape as the production owner, without
// embedding an account ID or granting anything from the client.
import {PROFILE_COSMETIC_WARDROBE_COLLECTIONS} from '../src/content/profile-cosmetic-store';
import {quickCosmeticSets} from '../src/core/profile-quick-set-equip';
const retainedCollections=PROFILE_COSMETIC_WARDROBE_COLLECTIONS.filter(row=>STANDARD_REWORK_RETAINED_KEYS.some(key=>key===row.id));
ok(retainedCollections.length===5,'all five retained collections resolve in current wardrobe');
const retainedOwner={...base,account:{...base.account,entitlements:{...base.account.entitlements,profile_cosmetics_tester_v1:true},unlockedProfileBorderIds:retainedCollections.map(row=>row.border.itemId),unlockedProfileEffectIds:retainedCollections.map(row=>row.effect.itemId),unlockedProfileIconIds:retainedCollections.flatMap(row=>[...row.set.iconIds])}};
const ownerChoices=quickCosmeticSets(retainedOwner);
for(const row of retainedCollections){
 const choices=ownerChoices.find(set=>set.id===row.id)?.choices;
 ok(choices?.length===2,'owner can quick-equip both portraits: '+row.id);
 ok(choices?.every(choice=>choice.patch.frame===row.border.itemId&&choice.patch.effect===row.effect.itemId&&row.set.iconIds.some(id=>id===choice.patch.icon)),'owner receives correct frame and effect: '+row.id);
}
const freshChoices=quickCosmeticSets(base);
ok(retainedCollections.every(row=>!freshChoices.some(set=>set.id===row.id)),'fresh unowned account does not see retained sets in quick equip');
ok(STANDARD_REWORK_REPLACEMENTS.every(row=>!ownerChoices.some(set=>set.id===row.setKey)),'unfinished replacements never appear in owner quick equip');
console.log('PASS retained owner quick-equip and pending replacement visibility');
