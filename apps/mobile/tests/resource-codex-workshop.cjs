'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const workshop=read('src/components/WorkshopV2.tsx'),codex=read('src/screens/ResourceCodexScreen.tsx');
assert.match(workshop,/<ResourceCodexDetailSheet/);
assert.doesNotMatch(workshop,/MaterialSourceInspectorV2/);
assert.match(codex,/export function ResourceCodexDetailSheet/);
assert.match(codex,/<ResourceCodexDetailSheet/);
assert.match(workshop,/if\(patch.screen\)onScreenChange/);
assert.match(workshop,/key=\{v.screen\+/);
assert.match(workshop,/onPress=\{\(\)=>openMaterial\(itemId\)\}/);
for(const p of ['src/screens/ForgeScreen.tsx','src/screens/ForgeV2Screen.tsx','src/screens/SkillsScreen.tsx'])assert.match(read(p),/onOpenCompanions=/);
console.log('PASS: shared Codex material sheet, stable Workshop return, all live Forge hosts');

for(const p of ['src/components/RecipeCard.tsx','src/components/GatheringActivityList.tsx'])assert.match(read(p),/<ResourceCodexDetailSheet/);
assert.match(read('src/components/IngredientList.tsx'),/accessibilityHint=\{accountText\(language,'Where to get it'\)\}/);
assert.match(codex,/recipes.slice\(0,recipeLimit\)/);
assert.match(read('src/core/resource-codex.ts'),/kind:'contracts'/);
const ts=require('typescript');for(const p of ['src/screens/ResourceCodexScreen.tsx','src/components/WorkshopV2.tsx','src/components/RecipeCard.tsx','src/components/IngredientList.tsx','src/components/GatheringActivityList.tsx']){const ast=ts.createSourceFile(p,read(p),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);assert.deepEqual(ast.parseDiagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')),[],p+' must parse');}

for(const p of ['src/components/ToolRecipeInlinePanel.tsx','src/components/ItemQuickInspect.tsx']){const c=read(p);assert.match(c,/<ResourceCodexDetailSheet embedded/);const ast=ts.createSourceFile(p,c,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);assert.deepEqual(ast.parseDiagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')),[],p+' must parse');}
assert.match(codex,/if\(embedded\)return <View/,'Existing native sheets use embedded Codex details, not a second Modal');
