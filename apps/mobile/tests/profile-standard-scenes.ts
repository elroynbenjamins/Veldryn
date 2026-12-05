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
