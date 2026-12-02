/** Actual current-engine starter rehearsal. Legacy baseline, NOT Combat 2.0
 * release balance. Never inject gold, XP, equipment or ingredients.
 */
import {assert} from './test-assert';
import {CLASSES} from '../src/content/classes';
import {noviceRecipeId} from '../src/content/novice-sets';
import {claimActivity,claimQuest,craftRecipe,createCharacter,equipItem,newGame,startCombat,startGathering,stopActivity} from '../src/core/game';
import {executeGameCommand} from '../src/core/game-commands';
import {recipeAvailability} from '../src/core/playability';
import {normalizeSave} from '../src/core/save-normalization';
import {autoEatFoodOrder} from '../src/core/food-queue';
const start=Date.UTC(2026,11,2,12),minute=60_000;
const reports=[];
for(const c of CLASSES){
 let s=createCharacter(newGame(start),c.id,'Starter');
 const quantity=(itemId:string)=>s.inventory.stacks.filter(x=>x.itemId===itemId).reduce((n,x)=>n+x.quantity,0);
 assert.equal(quantity('TRAVEL_RATION'),10,c.id+' starter ration grant');
 assert.equal(quantity('COOKED_MEADOW_PERCH'),10,c.id+' starter backup grant');
 s=executeGameCommand(normalizeSave(structuredClone(s)),{type:'food',args:{id:'TRAVEL_RATION'}},start).state;
 s=executeGameCommand(s,{type:'food_queue',args:{ids:['COOKED_MEADOW_PERCH']}},start).state;
 assert.deepEqual(autoEatFoodOrder(s.character),['TRAVEL_RATION','COOKED_MEADOW_PERCH']);
 s=startCombat(s,'MOSS_RAT',start);
 const hunt=claimActivity(s,start+15*minute);
 s=hunt.state;
 assert.ok(hunt.reward.kills>0,c.id+' cannot complete a first Moss Rat');
 assert.ok((hunt.reward.foodConsumed??0)<=20,c.id+' spent more than starter food budget');
 assert.equal(claimActivity(s,start+15*minute).reward.kills,0,c.id+' duplicate same-time claim');
 const q=s.quests.find(x=>x.questId==='QST_001');
 assert.ok(q,c.id+' missing starter story objective');
 const huntQuestStatus=q.status;
 s=stopActivity(s,start+15*minute);
 if(q.status==='complete')s=claimQuest(s,'QST_001',start+15*minute);
 // Gather the actual starting resource nodes without synthetic grants.
 s=startGathering(s,'GREENFIELDS_COPPER_OUTCROP',start+15*minute);
 s=claimActivity(s,start+25*minute).state;
 s=stopActivity(s,start+25*minute);
 s=startGathering(s,'GREENWOOD_TREE',start+25*minute);
 s=claimActivity(s,start+35*minute).state;
 s=stopActivity(s,start+35*minute);
 const recipe=noviceRecipeId(c.id,'chest');
 const availability=recipeAvailability(s,recipe);
 const goldBefore=s.character!.gold;
 let equipped=false;
 if(availability.ready){
  s=craftRecipe(s,recipe,start+35*minute);
  s=equipItem(s,recipe.replace(/^CRAFT_/,''));
  equipped=s.character?.equipment.chest===recipe.replace(/^CRAFT_/,'');
  assert.ok(equipped,c.id+' crafted novice chest could not be equipped');
 }
 reports.push({classId:c.id,role:c.role,kills:hunt.reward.kills,foodConsumed:hunt.reward.foodConsumed??0,stoppedReason:hunt.reward.stoppedReason??null,huntQuestStatus,goldBeforeUpgrade:goldBefore,recipe,recipeReady:availability.ready,reason:availability.reason,inputs:availability.inputs,equipped});
}
assert.equal(reports.length,9,'all classes must be represented');
console.log(JSON.stringify({fixture:'CURRENT_ENGINE_STARTER_REHEARSAL_NOT_V2_BALANCE',horizonMinutes:35,reports}));
console.log('PASS nine-class current-engine starter rehearsal; affordability and quest outcomes reported, not approved 2.0 targets');
