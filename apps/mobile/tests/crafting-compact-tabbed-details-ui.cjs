'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'../',file),'utf8');

const recipe=read('src/components/RecipeCard.tsx');
const ingredient=read('src/components/IngredientList.tsx');
const equipment=read('src/components/SmithingCollection.tsx');
const browser=read('src/components/CraftingRecipeBrowser.tsx');
const language=read('src/i18n/gameplay.ts');

// Three mutually exclusive detail tabs replace the tall, stacked mastery/pace/source view.
assert.match(recipe,/useState<'materials'\|'stats'\|'progress'\|'rarity'\|'rolls'>\('materials'\)/);
assert.match(recipe,/accessibilityRole="tablist"/);
assert.match(recipe,/accessibilityRole="tab"/);
assert.ok(recipe.includes("output.type!=='gear'&&detailTab==='progress'")&&recipe.includes("output.type==='gear'&&detailTab==='materials'&&gearProgressOpen")&&recipe.includes('accessibilityState={{expanded:gearProgressOpen}}')&&recipe.includes('{pace?<View style={s.paceBox}'),'Retain progress and optional gear mastery');
assert.match(recipe,/detailTab==='stats'\?<>{recipe\.v33EquipmentTier/);
assert.match(recipe,/detailTab==='materials'\?<><Text/);
assert.match(recipe,/sourceHelpOpen\?<>{preparationRoute/);
assert.match(recipe,/accessibilityState=\{\{expanded:sourceHelpOpen\}\}/);

// Refinement pass 4: clearer labels and stable action summary with real quantity and work time.
assert.match(recipe,/detail==='materials'\?'Requirements'/);
assert.match(equipment,/gt\('Components'\)/);
assert.match(recipe,/gt\('Crafting summary'\)/);
assert.match(recipe,/totalMaterialUnits=quantityInputs\.reduce/);
assert.match(recipe,/workTime=timed\?duration/);
assert.match(recipe,/firstAvailableSource&&onNavigate/);
assert.match(recipe,/canQuickTrack&&preparationRoute&&onTrackPreparation/);
assert.match(recipe,/canQuickPrereq&&onCraftPrerequisites/);
assert.match(equipment,/materialUnits=\(status\?\.inputs\?\?\[\]\)\.reduce/);
for(const key of ['Professions','Components','Requirements','Crafting summary','Total cost','Missing a material?','No Gold refunded'])assert.ok(language.includes("'"+key+"':"),'Missing shared localization for '+key);

// Never remove item artwork to achieve a compact design. Show shortages first.
assert.match(ingredient,/ItemArtwork itemId=\{input\.itemId\} size=\{compact\?28:32\}/);
assert.match(ingredient,/const rows=compact\?\[\.\.\.inputs\]\.sort/);
assert.match(ingredient,/fontScale<1\.3/);
assert.match(ingredient,/enough\?' ✓':' !'/);
assert.match(recipe,/ItemArtwork itemId=\{first\.itemId\} size=\{22\}/);
assert.match(recipe,/externalQuantity\?\?quantity/);

// Equipment reuses the one detail view, not a second full RecipeCard accordion
// after a separate material grid. Its existing forge quantity and CTA still own crafting.
assert.match(equipment,/detailsOnly externalQuantity=\{craftCount\}/);
assert.match(equipment,/CraftQuantitySelector key=\{recipe\.id\} value=\{craftCount\}/);
assert.match(equipment,/void onCraft\(recipe\.id,craftCount\)/);
assert.doesNotMatch(equipment,/Details & sources/);
assert.doesNotMatch(equipment,/s\.ingredients\>\{status\.inputs\.map/);
assert.match(recipe,/ForgeOddsGuide key=\{output\.id\} itemId=\{output\.id\} forgeLevel=\{state\.skills\.find/);
assert.match(recipe,/WeaponBonusPool key=\{output\.id\}/);

// Normal recipe lists still open at most one recipe, with the same craft action.
assert.match(browser,/controlledExpanded=\{openRecipeKey===recipeGroup\.key\}/);
assert.match(recipe,/onExpandedChange\?\.\(open\)/);
assert.match(recipe,/\[wantedQuantity,setWantedQuantity\]=useState\(1\)/);
assert.match(recipe,/showCraftControls\?<View[^\n]*?\{startAction\}/);
assert.match(recipe,/<GameButton title=\{craftConfirmed/);
assert.ok(recipe.includes('onQueueCommand&&(alchemy||processing)')&&recipe.includes('quantityMax>=quantity')&&!recipe.includes('<QueueActivitySheet'),'Repeatable crafting keeps exact direct start quantity, not an unsupported duration queue');
for(const label of ['Stats','Progress','Materials & sources'])assert.ok(language.includes("'"+label+"'")||language.includes('"'+label+'"'),'Missing translation for '+label);
console.log('PASS: compact tabbed crafting details preserve icons, quantities, sources and forge actions');

assert.ok(equipment.includes('style={[s.professionHeader,')&&equipment.includes('style={[s.equipmentSelector,panel]}>{classScope}'),'Profession tier progression and class/set controls share compact containers');
assert.ok(equipment.indexOf('void onCraft(recipe.id,craftCount)')<equipment.indexOf('<RecipeCard key={recipe.id}')&&equipment.indexOf('<RecipeCard key={recipe.id}')<equipment.indexOf("gl('Set bonuses')")&&equipment.includes('[bonusesOpen,setBonusesOpen]=useState(false)'),'Set bonuses follow the craft action and requirements, remain collapsed by default');
assert.ok(equipment.includes('set.twoPiece,set.fourPiece,set.sixPiece,set.eightPiece,set.tenPiece')&&equipment.includes('size={artSize}')&&equipment.includes('size={Math.min(100,width*.25)}'),'Keep all set bonus thresholds and existing equipment artwork sizing');
assert.ok(recipe.includes('style={s.productionControls}')&&recipe.includes('style={s.craftSummary}')&&recipe.includes('f(quantity*recipe.gold)')&&recipe.includes('quantity*effectiveXpPerCraft'),'Quantity, exact costs and XP preview remain grouped');

assert.ok(recipe.includes("output.type==='gear'?(['materials','rarity','rolls'] as const):(['materials','stats','progress'] as const)")&&recipe.includes("output.type==='gear'&&detailTab==='rarity'")&&recipe.includes("output.type==='gear'&&detailTab==='rolls'"),'Gear uses three revised tabs; non-gear keeps original tabs');
assert.ok(recipe.includes('alwaysOpen textScale={state.settings.textScale??1}')&&recipe.includes('<WeaponBonusPool key={output.id} itemId={output.id} alwaysOpen/>'),'Dedicated equipment tabs have no nested disclosure');

 // Stats and Progress are read-only; Requirements alone owns recipe production.
 const toolPreview=read('src/components/ToolStatsPreview.tsx');
 assert.ok(recipe.includes("const showCraftControls=!detailsOnly&&detailTab==='materials';"));
 for(const marker of ['{showCraftControls?<View style={s.productionControls}>','{showCraftControls?<View style={[s.statusCallout','{showCraftControls?<View style={{flexDirection:','{showCraftControls&&actionError?'])assert.ok(recipe.includes(marker),'Missing tab guard '+marker);
 assert.ok(recipe.includes('<ToolStatsPreview key={tool.id} tool={tool}/>')&&recipe.includes("detailTab==='stats'&&!detailsOnly&&output.type!=='tool'"));
 assert.ok(recipe.includes("detailTab==='materials'&&output.type==='tool'")&&recipe.includes('toolBlueprintLearned'));
 assert.match(toolPreview,/useState<ItemRarity>\('uncommon'\)/);
 assert.match(toolPreview,/\[quality,setQuality\]=useState\(50\)/);
 assert.match(toolPreview,/accessibilityValue=\{\{min:0,max:100,now:quality\}\}/);
 assert.ok(toolPreview.includes('gatheringToolBaseReduction(1-tool.actionTimeMultiplier,{rarity,quality})'));
 assert.ok(toolPreview.includes('gatheringToolCombinedReduction(base,1-bps/10000)'));
 assert.ok(toolPreview.includes("gatheringToolBonusRange(tool.id,'speed',rarity)"));
 for(const stat of ['rarity','xp'])assert.ok(toolPreview.includes("gatheringToolBonusRange(tool.id,'"+stat+"',rarity)"));
 for(const label of ['Tier contribution','With a speed roll','Preview only · this tool, before other equipped tiers or buffs.','One random bonus per crafted tool.'])assert.ok(language.includes('"'+label+'"'));
 console.log('PASS: tool stat previews and requirements-only crafting controls');

 assert.ok(toolPreview.includes('GATHERING_TOOL_RARITY_CHANCES[value]*100')&&toolPreview.includes("gt('Chance')"),'Rarity picker displays actual tool mint odds');
