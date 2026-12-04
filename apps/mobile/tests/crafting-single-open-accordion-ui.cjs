'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'../',file),'utf8');
const browser=read('src/components/CraftingRecipeBrowser.tsx');
const card=read('src/components/RecipeCard.tsx');
const skills=read('src/screens/SkillsScreen.tsx');

// The browser is the single owner of which recipe is expanded, even across
// readiness groups and paired crafting-method variants.
assert.match(browser,/const \[expandedRecipeKey,setExpandedRecipeKey\]=useState<string\|null\|undefined>\(undefined\)/);
assert.match(browser,/initialExpandedKey=variantGroups\.find\(group=>group\.recipes\.some\(recipe=>recipe\.id===preferredRecipeId\)\)\?\.key\?\?null/);
assert.match(browser,/controlledExpanded=\{openRecipeKey===recipeGroup\.key\}/);
assert.match(browser,/onExpandedChange=\{open=>setExpandedRecipeKey\(open\?recipeGroup\.key:null\)\}/);

// RecipeCard remains usable as an independent disclosure elsewhere, while the
// crafting browser controls it through the same header, chevron and help tap.
assert.match(card,/expanded=controlledExpanded\?\?localExpanded/);
assert.match(card,/if\(controlledExpanded===undefined\)setLocalExpanded\(open\);onExpandedChange\?\.\(open\)/);
assert.match(card,/const toggleDetails=\(\)=>setExpanded\(value=>!value\)/);
assert.match(card,/onPress=\{\(\)=>setExpanded\(true\)\}/);
assert.match(card,/\[wantedQuantity,setWantedQuantity\]=useState\(1\)/,'changing accordion state must not wipe the quantity selection');
assert.match(skills,/\[expandedToolId,setExpandedToolId\]=useState/,'gathering tools also stay one-expanded-at-a-time');
console.log('PASS: crafting recipe accordion has one expanded card, with deep links and quantities preserved');

// Regression: a six-recipe Ready now section must not lose two recipes when
// Needs requirements and Locked are present (e.g. Aster-iron Ingot).
assert.match(browser,/initialRecipeLimits:Record<RecipeGroupTone,number>=\{ready:12,needs:4,locked:4\}/);
assert.match(browser,/group\.rows\.slice\(0,limits\[group\.tone\]\)/);
assert.match(browser,/group\.rows\.length>limits\[group\.tone\]\?\x60\$\{limits\[group\.tone\]\}\/\$\{group\.rows\.length\}\x60:group\.rows\.length/);
assert.match(browser,/group\.rows\.length>limits\[group\.tone\]\?<GameButton[^\n]+onPress=\{\(\)=>showMore\(group\.tone\)\}/);
assert.match(browser,/setLimits\(current=>\(\{\.\.\.current,\[tone\]:current\[tone\]\+12\}\)\)/);
assert.doesNotMatch(browser,/limit\/Math\.max\(1,groups\.length\)/);
assert.match(browser,/readyOnly\?ready\.length===0:matching\.length===0/);
console.log('PASS: independent crafting section limits, local pagination and empty craftable filter');
