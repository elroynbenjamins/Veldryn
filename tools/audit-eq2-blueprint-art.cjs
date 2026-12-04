'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const inventory=JSON.parse(read('docs/art/eq2-blueprint-art-coverage.json'));
const pieces=read('apps/mobile/src/content/equipment-v2-launch-preview.generated.ts').split('export const LAUNCH_MATERIALS_V2')[0].split('\n').filter(l=>l.startsWith('["')).map(l=>JSON.parse(l.replace(/,$/,'')));
const recipeByBlueprint=new Map();
for(const p of pieces){const id=p[10]?.[6];if(!id)continue;if(!recipeByBlueprint.has(id))recipeByBlueprint.set(id,[]);recipeByBlueprint.get(id).push(p[0]);}
assert.equal(recipeByBlueprint.size,4);assert.equal([...recipeByBlueprint.values()].flat().length,20);
assert.equal(inventory.rows.length,10);assert.equal(new Set(inventory.rows.map(r=>r.id)).size,10);
for(const row of inventory.rows){
 const actual=recipeByBlueprint.get(row.id);
 assert.equal(!!actual,row.inLaunchBrowser,row.id);
 if(actual)assert.deepEqual(actual.slice().sort(),row.pieceIds);
}
const renderer=read('apps/mobile/src/components/ReviewBlueprintArtworkV2.tsx');
const known=[...renderer.matchAll(/^\s*'(EQ2_BP_[A-Z0-9_]+)',/gm)].map(m=>m[1]);
assert.deepEqual(known.sort(),[...recipeByBlueprint.keys()].sort());
assert.ok(renderer.includes('knownMasterIds.has(blueprintId)'));
assert.ok(renderer.includes("require('../../assets/ingredient-icons-v1/astral_script_icon.webp')"));
assert.ok(fs.existsSync(path.join(root,inventory.fallback.path)));
const browser=read('apps/mobile/src/components/EquipmentCraftingV2CataloguePreview.tsx');
assert.ok(browser.includes('blueprintId={route.blueprintId}'));
assert.ok(browser.includes('Acquisition unverified'));
assert.ok(!read('apps/mobile/src/components/ItemArtwork.tsx').includes('ReviewBlueprintArtworkV2'));
console.log('PASS: 4 launch master blueprint fallback bindings, 20 gated designs, 6 non-launch candidate identities; no dedicated art claim');
