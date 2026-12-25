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
// The compact cost preview also exposes the selected ingredient in the Codex.
const ingredientTag=recipes.match(/<IngredientList\b[^\n]*?\/>/)?.[0]??'';
assert.match(ingredientTag, /numberMode=\{state\.settings\.numberMode\}\s+compact\b/, 'Ingredient costs must remain compact and respect number mode');
assert.match(ingredientTag, /onInspect=\{setMaterialId\}/, 'Ingredient inspection must preserve the shared Codex link');
assert.ok(ingredients.includes('ItemArtwork itemId={input.itemId} size={compact?28:32}'));

assert.ok(recipes.includes('quantity=planningMax>0?Math.min(planningMax,Math.max(1,wantedQuantity)):1;'));
assert.ok(recipes.includes('externalQuantity!==undefined?quantityInputs:planningMax>0?quantityInputs:effectiveStatus.inputs'));
assert.ok(recipes.includes('input.quantity*(recipe.requiredKnowledgeId'));
assert.ok(recipes.includes('f(quantity*recipe.gold)'));
assert.ok(recipes.includes(':!canStartSelected&&!plannedCraftPreview?'));
assert.ok(recipes.includes('disabled={!canStartSelected||starting||craftPending}'));
assert.ok(recipes.includes('if(!onAlchemyStart||!canStartSelected||startingRef.current)return;'));
assert.ok(recipes.includes('if(!onProcessingStart||!canStartSelected||startingRef.current)return;'));

assert.ok(consumables.includes('selectedBatches[recipe.id]??1)):1;'));
assert.ok(consumables.includes('{planningMax(recipe)>0?<CraftQuantitySelector'));
assert.ok(consumables.includes('{planningMax(detail)>0?<CraftQuantitySelector'));
assert.ok(consumables.includes('disabled={busy||activeId===recipe.id||!canStart(recipe)}'));
assert.ok(consumables.includes('<IngredientList inputs={recipe.inputs.map'));
assert.ok(consumables.includes('<IngredientList inputs={detail.inputs.map'));
console.log('PASS: blocked crafting previews retain one-craft costs and disable unavailable actions');

const queue=read('QueueActivitySheet.tsx'),selector=read('CraftQuantitySelector.tsx');
assert.ok(recipes.includes('quantityMax>=quantity')&&!recipes.includes('<QueueActivitySheet'));
assert.ok(consumables.includes('count(recipe)>=chosen(recipe)')&&!consumables.includes('<QueueActivitySheet'));
assert.ok(!queue.includes('craftBatchCount')&&!queue.includes('faithPracticeCount')&&queue.includes('queuedActivityPlanningReadiness(state,job)'));
assert.ok(selector.includes('onPress={()=>choose(affordable)}')&&selector.includes('disabled={locked||affordable<1}'));
assert.ok(!recipes.includes('craftBatchCount:50')&&!consumables.includes('craftBatchCount:50'),'No unsupported count queue in recipe details');
assert.ok(selector.includes('!shared?<><View accessible')&&selector.includes('onEndEditing={()=>{editing.current=false;setDraft(String(lastSelected.current));}}'),'Recipe presets and quantity preview remain safe');
assert.ok(consumables.includes('{startAction(recipe)}')&&consumables.includes('{startAction(detail)}'),'Cooking and alchemy keep one consistent direct start');
assert.ok(queue.includes('lock=sharedActionLock??ownLock')&&queue.includes('if(!canSave||!job||lock.current')&&queue.includes('finally{lock.current=false;setBusy(false);onBusyChange?.(false)'),'Queue sends each confirmed action only once');
assert.ok(consumables.includes('if(busyRef.current)return;')&&consumables.includes('busyRef.current=true;setBusy(true)'));
console.log('PASS: direct crafting keeps quantity, and unsupported count scheduling is removed');
