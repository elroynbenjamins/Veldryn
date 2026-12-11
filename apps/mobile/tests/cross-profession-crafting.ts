import {CROSS_PROFESSION_COMPONENT_ITEMS,CROSS_PROFESSION_COMPONENT_RECIPES} from '../src/content/cross-profession-components';
import {EQ2_RECLAMATION_RECIPES} from '../src/content/equipment-v2-materials';
import {V33_EQUIPMENT_RECIPES,CROSS_PROFESSION_ASSEMBLY_INPUTS} from '../src/content/equipment-recipes-v33';
import {RECIPES} from '../src/content/skills';
import {itemDef} from '../src/content/items';
import {newGame,createCharacter,claimActivity,stopActivity} from '../src/core/game';
import {executeGameCommand} from '../src/core/game-commands';
import {startEquipmentCraft} from '../src/core/equipment-crafting-queue';
import {processingAvailability,startProcessingBatch} from '../src/core/processing';
import {marketCatalogCandidate} from '../src/core/player-market-readiness';
import {groupTwoVariantCraftingRecipes} from '../src/core/crafting-recipe-variants';

function ok(value:unknown,message:string){if(!value)throw new Error(message);}
function equal(actual:unknown,expected:unknown,message:string){if(actual!==expected)throw new Error(message+' (expected '+expected+', got '+actual+')');}

const ids=new Set(CROSS_PROFESSION_COMPONENT_ITEMS.map(item=>item.id));
equal(ids.size,6,'Cross-profession item IDs must be unique');
equal(CROSS_PROFESSION_COMPONENT_RECIPES.length,8,'Six core recipes plus two optional recycling routes must be registered');

const strapStandard=CROSS_PROFESSION_COMPONENT_RECIPES.find(recipe=>recipe.id==='STITCH_REINFORCED_STRAPS')!;
const strapRecycled=CROSS_PROFESSION_COMPONENT_RECIPES.find(recipe=>recipe.id==='STITCH_RECYCLED_REINFORCED_STRAPS')!;
equal(strapStandard.inputs.map(input=>input.itemId+':'+input.quantity).join(','),'SUNSCALE:3,DUNEWOOD:4','Standard straps must use only Sunscale and Dunewood');
equal(strapRecycled.inputs.map(input=>input.itemId+':'+input.quantity).join(','),'TORN_OATHCLOTH:3,SUNSCALE:2,DUNEWOOD:2','Recycled straps must use Torn Oathcloth as their alternate source');

const grouped=groupTwoVariantCraftingRecipes(CROSS_PROFESSION_COMPONENT_RECIPES);
equal(grouped.length,6,'Two alternative component pairs must display as six craftable cards, not eight');
for(const outputId of ['REINFORCED_STRAPS','ARMOR_RIVETS']){
 const group=grouped.find(group=>group.recipes[0].output.itemId===outputId)!;
 equal(group.recipes.length,2,outputId+' should have a selectable recipe pair');
 equal(group.recipes[0].output.itemId,group.recipes[1].output.itemId,'Variants must yield the same material');
}
const noMerge=groupTwoVariantCraftingRecipes([strapStandard,{...strapRecycled,gold:strapRecycled.gold+1}]);
equal(noMerge.length,2,'Recipes with different gold costs must remain separate cards');
const threeWays=groupTwoVariantCraftingRecipes([strapStandard,strapRecycled,{...strapRecycled,id:'ANOTHER_STRAPS_ROUTE'}]);
equal(threeWays.length,3,'Three-route crafts must not be forced into the two-route switcher');
const lockedThird=groupTwoVariantCraftingRecipes([strapStandard,strapRecycled,{...strapRecycled,id:'KNOWLEDGE_STRAPS_ROUTE',requiredKnowledgeId:'knowledge_test'}]);
equal(lockedThird.length,3,'An ineligible third route must keep its own card and must not be hidden behind the pair');
const unrelated=groupTwoVariantCraftingRecipes([strapStandard,{...strapRecycled,output:{itemId:'ARMOR_RIVETS',quantity:1}}]);
equal(unrelated.length,2,'Different crafting outputs must not merge');

const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
const recipeCardSource=fs.readFileSync('src/components/RecipeCard.tsx','utf8');
const browserSource=fs.readFileSync('src/components/CraftingRecipeBrowser.tsx','utf8');
const craftingDetailSource=fs.readFileSync('src/i18n/crafting-details.ts','utf8');
for(const label of ['Standard','Recycled','Reclaimed','CRAFTING METHOD','Same item, different materials']){
 ok(craftingDetailSource.includes("'"+label+"':["),'Each recipe method must have translations: '+label);
}
ok(browserSource.includes('groupTwoVariantCraftingRecipes(recipes)'),'Crafting browser must group the two-recipe materials');
ok(browserSource.includes('selected.status')&&browserSource.includes('recipe={selected.recipe}'),'Selected method must supply its own status and ingredients');
ok(browserSource.includes('group.rows.some(row=>row.status.ready)'),'Ready Only must show outputs if either crafting route is available');
ok(browserSource.includes('setSelectedVariants(current=>({...current,[recipeGroup.key]:id}))'),'Method choice must be stored for the output, not globally');
ok(recipeCardSource.includes('variantRecipes?.length===2'),'Switcher must appear only for genuine two-route craftables');
ok(recipeCardSource.includes('onSelectVariant(candidate.id)'),'Recipe selection must update the active recipe ID');
ok(recipeCardSource.includes('accessibilityState={{selected,disabled:starting}}'),'Selected crafting route must be announced accessibly');
ok(recipeCardSource.includes('onProcessingStart(recipe.id,quantity)'),'Selected recipe ID must reach authoritative processing');
ok(!recipeCardSource.includes('componentRoute?<Text'),'Do not show redundant per-card labels above the new switcher');

for(const item of CROSS_PROFESSION_COMPONENT_ITEMS){
 equal(itemDef(item.id).type,'material','Every component must be a registered material');
 ok(marketCatalogCandidate(item.id),'Shared components must be eligible for future player trading');
 const recipes=CROSS_PROFESSION_COMPONENT_RECIPES.filter(recipe=>recipe.output.itemId===item.id);
 equal(recipes.length,['ARMOR_RIVETS','REINFORCED_STRAPS'].includes(item.id)?2:1,'Every component has a canonical recipe and only the two chosen components have recycling alternatives');
 for(const recipe of recipes){
  ok(recipe.repeatableTraining,'Every component route must provide repeatable profession XP');
  ok(recipe.xp>0,'Every component craft must award XP');
  ok(recipe.inputs.length>0&&recipe.inputs.every(input=>!ids.has(input.itemId)),'Component recipes must not depend on other components or create circular crafting chains');
  ok(RECIPES.some(row=>row.id===recipe.id),'Shared component recipe must be registered in the global catalog');
 }
}
for(const skillId of ['smithing','tailoring'] as const){
 const recipes=CROSS_PROFESSION_COMPONENT_RECIPES.filter(recipe=>recipe.skillId===skillId);
 equal(recipes.length,4,'Each profession must have three core components and one optional recycling route');
 ok(recipes.some(recipe=>recipe.level===1),'Every class needs a profession training recipe at level 1');
}

const crossTiers=new Set(Object.keys(CROSS_PROFESSION_ASSEMBLY_INPUTS));
let affected=0;
for(const gear of V33_EQUIPMENT_RECIPES){
 const opposite=gear.skillId==='smithing'?'tailoring':'smithing';
 const assembly=CROSS_PROFESSION_ASSEMBLY_INPUTS[gear.v33EquipmentTier];
 const cross=gear.inputs.filter(input=>ids.has(input.itemId));
 if(assembly){
   affected++;
   equal(cross.length,1,'Every T1–T4 gear piece must require exactly one opposite-profession component');
   equal(cross[0].itemId,assembly[gear.skillId],'Cross component must come from opposite profession');
   ok(cross[0].quantity>=1,'Shared component quantity must remain positive');
   if(gear.v33EquipmentTier==='T2')equal(cross[0].quantity,gear.v33Path==='Alternate'?2:1,'Only T2 Alternate pieces require one additional cross-profession component');
   const producer=CROSS_PROFESSION_COMPONENT_RECIPES.find(recipe=>recipe.output.itemId===cross[0].itemId)!;
   equal(producer.skillId,opposite,'Component producer must be opposite of assembly skill');
 }else equal(cross.length,0,'T5+ material costs must remain unchanged until a separate tier balance pass');
}
equal(crossTiers.size,4,'Cross-profession rollout must be limited to T1–T4');
equal(affected,720,'All nine classes, two paths and ten slots across T1–T4 must have cross-profession inputs');

for(const [classId,profession] of [['IRONWARDEN','tailoring'],['WAYFINDER','smithing']] as const){
 const gear=V33_EQUIPMENT_RECIPES.find(recipe=>recipe.skillId===profession&&recipe.classId!==classId&&recipe.v33EquipmentTier==='T1')!;
 ok(gear,'Need a foreign-class gear recipe for the cross-class forge check');
 let state=createCharacter(newGame(0),classId,'Gear Crafter');
 state={...state,character:{...state.character!,level:gear.characterLevel,gold:gear.gold+1},skills:state.skills.map(s=>s.skillId===profession?{...s,level:gear.level}:s),inventory:{...state.inventory,stacks:gear.inputs.map(input=>({...input}))}};
 const started=startEquipmentCraft(state,gear.id,1000);
 equal(started.job.recipeId,gear.id,'Foreign class must be able to start the forge');
 equal(started.job.reservedInputs?.length,gear.inputs.length,'Cross-profession component reservations must be recorded');
}
for(const recipe of [...CROSS_PROFESSION_COMPONENT_RECIPES,...EQ2_RECLAMATION_RECIPES]){
 let state=createCharacter(newGame(0),'IRONWARDEN','Material Crafter');
 state={...state,character:{...state.character!,gold:recipe.gold+1},skills:state.skills.map(s=>s.skillId===recipe.skillId?{...s,level:recipe.level}:s),inventory:{...state.inventory,stacks:recipe.inputs.map(input=>({...input}))}};
 const status=processingAvailability(state,recipe.id,1);
 ok(status.ready,'Component must be eligible for timed production: '+recipe.id+' ('+status.reason+')');
 const started=startProcessingBatch(state,recipe.id,1,1000);
 equal(started.activity?.processing?.recipeId,recipe.id,'Timed component crafting must reserve the expected output');

 // Exercise the same server-authoritative command path used by the online
 // gameplay handler, not only the lower-level processing primitive. One set
 // of ingredients is supplied so automatic batch selection must equal one.
 const commanded=executeGameCommand(state,{type:'processing_start',args:{id:recipe.id}},1000).state;
 equal(commanded.activity?.kind,'processing','Component command must start timed processing: '+recipe.id);
 equal(commanded.activity?.processing?.recipeId,recipe.id,'Component command must preserve recipe identity: '+recipe.id);
 equal(commanded.activity?.processing?.remainingBatches,1,'Component command must reserve exactly one available batch: '+recipe.id);

 // Failure/reconnect safety: cancelling before a cycle finishes must return
 // every reserved ingredient and all Gold, without granting an output.
 const cancelled=stopActivity(commanded);
 equal(cancelled.activity,null,'Cancelling timed component processing must clear its reservation: '+recipe.id);
 equal(cancelled.character!.gold,state.character!.gold,'Cancelling must refund reserved Gold exactly once: '+recipe.id);
 for(const input of recipe.inputs){
  equal(cancelled.inventory.stacks.find(stack=>stack.itemId===input.itemId)?.quantity??0,
   input.quantity,'Cancelling must refund the exact component input: '+recipe.id+'/'+input.itemId);
 }
 equal(cancelled.inventory.stacks.find(stack=>stack.itemId===recipe.output.itemId)?.quantity??0,
  0,'Cancelling must not invent an output: '+recipe.id);

 equal(commanded.character!.gold,state.character!.gold-recipe.gold,'Component command must reserve Gold once: '+recipe.id);
 for(const input of recipe.inputs){
  equal(commanded.inventory.stacks.find(stack=>stack.itemId===input.itemId)?.quantity??0,0,'Component ingredients must be reserved: '+recipe.id+'/'+input.itemId);
 }
 const settled=claimActivity(commanded,1000+commanded.activity!.processing!.cycleSeconds*1000+1000).state;
 equal(settled.inventory.stacks.find(stack=>stack.itemId===recipe.output.itemId)?.quantity??0,recipe.output.quantity,'Component settlement must grant exactly one output: '+recipe.id);
 equal(settled.activity?.processing?.remainingBatches??0,0,'Component batch must not remain claimable: '+recipe.id);
}
console.log('PASS: T1–T4 equipment requires tradeable, class-independent Smithing and Tailoring components with repeatable XP and no material cycles');
