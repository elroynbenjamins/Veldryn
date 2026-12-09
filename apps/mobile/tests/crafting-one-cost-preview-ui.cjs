'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const read = file => fs.readFileSync('src/components/' + file, 'utf8');
const equipment = read('SmithingCollection.tsx');
const recipes = read('RecipeCard.tsx');
const consumables = read('ConsumableWorkshop.tsx');

// An unavailable recipe is a one-craft cost preview, never a zero-cost recipe.
assert.ok(equipment.includes('craftCount=craftMax?Math.min(craftMax,Math.max(1,requestedCraftCount)):1;'));
assert.ok(equipment.includes('detailsOnly externalQuantity={craftCount}'));
assert.ok(recipes.includes('Math.max(1,externalQuantity??quantity)'));
assert.ok(equipment.includes('recipe.gold*craftCount'));
assert.ok(equipment.includes("craftMax<1?unavailableCraftLabel:craftCount+' × '"));
assert.ok(equipment.includes('disabled={!ready||craftMax<1||craftPending}'));
const ingredients=read('IngredientList.tsx');
assert.ok(recipes.includes('numberMode={state.settings.numberMode} compact/>'));
assert.ok(ingredients.includes('ItemArtwork itemId={input.itemId} size={compact?28:32}'));

assert.ok(recipes.includes('quantity=planningMax>0?Math.min(planningMax,Math.max(1,wantedQuantity)):1;'));
assert.ok(recipes.includes('externalQuantity!==undefined?quantityInputs:planningMax>0?quantityInputs:effectiveStatus.inputs'));
assert.ok(recipes.includes('input.quantity*(recipe.requiredKnowledgeId'));
assert.ok(recipes.includes('f(quantity*recipe.gold)'));
assert.ok(recipes.includes(':!canStartSelected?'));
assert.ok(recipes.includes('disabled={!canStartSelected||starting||queueBusy||craftPending}'));
assert.ok(recipes.includes('if(!onAlchemyStart||!canStartSelected||queueBusy||startingRef.current)return;'));
assert.ok(recipes.includes('if(!onProcessingStart||!canStartSelected||queueBusy||startingRef.current)return;'));

assert.ok(consumables.includes('selectedBatches[recipe.id]??1)):1;'));
assert.ok(consumables.includes('{planningMax(recipe)>0?<CraftQuantitySelector'));
assert.ok(consumables.includes('{planningMax(detail)>0?<CraftQuantitySelector'));
assert.ok(consumables.includes(":!canStart(recipe)?gt('Requirements missing'):gt('Brew')"));
assert.ok(consumables.includes('<IngredientList inputs={recipe.inputs.map'));
assert.ok(consumables.includes('<IngredientList inputs={detail.inputs.map'));
console.log('PASS: blocked crafting previews retain one-craft costs and disable unavailable actions');

const queue=read('QueueActivitySheet.tsx'),selector=read('CraftQuantitySelector.tsx');
assert.ok(recipes.includes('sharedCraftCount={quantity}')&&recipes.includes('quantityMax>=quantity'));
assert.ok(consumables.includes('sharedCraftCount={chosen(recipe)}')&&consumables.includes('sharedCraftCount={chosen(detail)}')&&consumables.includes('count(recipe)>=chosen(recipe)'));
assert.ok(queue.includes('const count=shared?sharedCraftCount!:Number(amount)')&&queue.includes('if(shared)return')&&queue.includes('queuedActivityPlanningReadiness(state,job)'));
assert.ok(selector.includes('onPress={()=>select(affordable)}')&&selector.includes('disabled={locked||affordable<1}'));
assert.ok(!recipes.includes('craftBatchCount:50')&&!consumables.includes('craftBatchCount:50'),'No independent default batch selection in recipe details');
