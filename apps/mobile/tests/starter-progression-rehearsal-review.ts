/** Actual current-engine starter rehearsal. Legacy baseline, NOT Combat 2.0
 * release balance. Never inject gold, XP, equipment or ingredients.
 */
import {assert} from './test-assert';
import {CLASSES} from '../src/content/classes';
import {tutorialFirstArmorRecipe} from '../src/core/first-session-tutorial-visual';
import {RECIPES} from '../src/content/skills';
import {processingAvailability,startProcessingBatch} from '../src/core/processing';
import {equipmentCraftAvailability,startEquipmentCraft,claimEquipmentCraft} from '../src/core/equipment-crafting-queue';
import {equipCraftedGearInstance} from '../src/core/crafted-gear-ownership';
import {claimActivity,claimQuest,createCharacter,newGame,startCombat,startGathering,stopActivity} from '../src/core/game';
import {executeGameCommand} from '../src/core/game-commands';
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
 if(s.quests.find(row=>row.questId==='QST_002')?.status==='complete')s=claimQuest(s,'QST_002',start+25*minute);
 s=startGathering(s,'GREENWOOD_TREE',start+25*minute);
 s=claimActivity(s,start+35*minute).state;
 s=stopActivity(s,start+35*minute);
 const first=tutorialFirstArmorRecipe(c.id);
 assert.ok(first,c.id+' has no Equipment 2.0 starter armor recipe');
 const recipe=first!.id;
 let craftAt=start+35*minute;
 // Process earned raw materials using real timed batches; no resources or gold are granted.
 for(const input of first!.inputs){
  const held=[...s.inventory.stacks,...s.bank.stacks].filter(row=>row.itemId===input.itemId).reduce((n,row)=>n+row.quantity,0);
  if(held>=input.quantity)continue;
  const part=RECIPES.find(row=>row.output.itemId===input.itemId&&row.repeatableTraining);
  if(!part)continue;
  const batches=Math.ceil((input.quantity-held)/part.output.quantity);
  if(!processingAvailability(s,part.id,batches,false,craftAt).ready)continue;
  s=startProcessingBatch(s,part.id,batches,craftAt);
  craftAt+=Math.ceil(s.activity!.processing!.cycleSeconds*batches)*1000;
  s=claimActivity(s,craftAt).state;
  s=stopActivity(s,craftAt);
 }
 const availability=equipmentCraftAvailability(s,recipe,craftAt);
 const goldBefore=s.character!.gold;
 let equipped=false;
 if(availability.ready){
  const started=startEquipmentCraft(s,recipe,craftAt);
  const claimed=claimEquipmentCraft(started.state,started.job.id,started.job.completesAtMs+1,.5);
  s=equipCraftedGearInstance(claimed.state,claimed.instance.id);
  equipped=Object.values(s.character!.equipment).includes(first!.output.itemId);
  assert.ok(equipped,c.id+' crafted Equipment 2.0 armor could not be equipped');
 }
 assert.ok(equipped,c.id+' did not complete starter armor with earned quest rewards and materials: '+availability.reason);
 reports.push({classId:c.id,role:c.role,kills:hunt.reward.kills,foodConsumed:hunt.reward.foodConsumed??0,stoppedReason:hunt.reward.stoppedReason??null,huntQuestStatus,goldBeforeUpgrade:goldBefore,recipe,recipeReady:availability.ready,reason:availability.reason,inputs:availability.inputs,equipped});
}
assert.equal(reports.length,9,'all classes must be represented');
console.log(JSON.stringify({fixture:'CURRENT_ENGINE_STARTER_REHEARSAL_NOT_V2_BALANCE',horizonMinutes:35,reports}));
console.log('PASS nine-class current-engine starter rehearsal; affordability and quest outcomes reported, not approved 2.0 targets');
