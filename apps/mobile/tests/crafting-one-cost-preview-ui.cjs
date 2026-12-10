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
assert.ok(recipes.includes(':!canStartSelected&&!sharedQueue?'));
assert.ok(recipes.includes('disabled={!canStartSelected||starting||queueBusy||craftPending}'));
assert.ok(recipes.includes('if(!onAlchemyStart||!canStartSelected||queueBusy||startingRef.current)return;'));
assert.ok(recipes.includes('if(!onProcessingStart||!canStartSelected||queueBusy||startingRef.current)return;'));

assert.ok(consumables.includes('selectedBatches[recipe.id]??1)):1;'));
assert.ok(consumables.includes('{planningMax(recipe)>0?<CraftQuantitySelector'));
assert.ok(consumables.includes('{planningMax(detail)>0?<CraftQuantitySelector'));
assert.ok(consumables.includes('disabled={busy||queueBusy||activeId===recipe.id||!canStart(recipe)}'));
assert.ok(consumables.includes('<IngredientList inputs={recipe.inputs.map'));
assert.ok(consumables.includes('<IngredientList inputs={detail.inputs.map'));
console.log('PASS: blocked crafting previews retain one-craft costs and disable unavailable actions');

const queue=read('QueueActivitySheet.tsx'),selector=read('CraftQuantitySelector.tsx');
assert.ok(recipes.includes('sharedCraftCount={quantity}')&&recipes.includes('quantityMax>=quantity'));
assert.ok(consumables.includes('sharedCraftCount={chosen(recipe)}')&&consumables.includes('sharedCraftCount={chosen(detail)}')&&consumables.includes('count(recipe)>=chosen(recipe)'));
assert.ok(queue.includes('const count=shared?sharedCraftCount!:Number(amount)')&&queue.includes('if(shared)return')&&queue.includes('queuedActivityPlanningReadiness(state,job)'));
assert.ok(selector.includes('onPress={()=>choose(affordable)}')&&selector.includes('disabled={locked||affordable<1}'));
assert.ok(!recipes.includes('craftBatchCount:50')&&!consumables.includes('craftBatchCount:50'),'No independent default batch selection in recipe details');

assert.ok(selector.includes('!shared?<><View accessible')&&selector.includes('onEndEditing={()=>{editing.current=false;setDraft(String(lastSelected.current));}}'),'Compact shared editor has no long-range slider; blur cannot overwrite a preset with a stale draft');
assert.ok(queue.includes("title={gt('Queue')+' '+f(count)}")&&queue.includes("gt('Queue · current task 4h')"),'Queue action names its chosen quantity and discloses the handoff independently');
assert.ok(consumables.includes('startAction={startAction(recipe)}')&&consumables.includes('startAction={startAction(detail)}'),'Cooking and alchemy use one consistent start action');

 // Both commands must acquire the very same synchronous ref. State-only
 // disabled flags cannot prevent Start+Queue taps in the same React batch.
 assert.ok(queue.includes('const actionLock=sharedActionLock??busyRef;'));
 assert.ok(queue.includes('if(!canSave||actionLock.current)return;actionLock.current=true;'));
 assert.ok(queue.includes('finally{actionLock.current=false;setBusy(false);onBusyChange?.(false);}'));
 assert.ok(recipes.includes('sharedCraftCount={quantity} sharedActionLock={startingRef}'));
 assert.ok(consumables.includes('sharedCraftCount={chosen(recipe)} sharedActionLock={busyRef}'));
 assert.ok(consumables.includes('sharedCraftCount={chosen(detail)} sharedActionLock={busyRef}'));
 assert.ok(consumables.includes('if(busyRef.current)return;')&&consumables.includes('busyRef.current=true;setBusy(true)'));
 console.log('PASS: start and queue share a synchronous cross-action submission guard');
