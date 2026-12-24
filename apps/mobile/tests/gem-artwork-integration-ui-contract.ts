export {};
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string;statSync:(path:string)=>{size:number}};
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
const read=(path:string)=>fs.readFileSync(path,'utf8');

const artwork=read('src/components/GemArtwork.tsx');
const itemArtwork=read('src/components/ItemArtwork.tsx');
const codex=read('src/components/GemCodexModal.tsx');
const enhancement=read('src/components/EquipmentEnhancementModal.tsx');
// RewardPopup delegates its loot surface to WelcomeBackSummary; keep the
// contract attached to the component that actually renders item tiles.
const rewards=read('src/components/WelcomeBackSummary.tsx');
const inspect=read('src/components/ItemQuickInspect.tsx');
const queue=read('src/components/EquipmentCraftQueuePanel.tsx');
const queueCore=read('src/core/equipment-crafting-queue.ts');
const pouch=read('src/components/GemPouchPanel.tsx');
const gemAssets=read('src/theme/gem-assets.ts');

ok(artwork.includes('gemArtworkCellV1'),'GemArtwork must resolve canonical atlas cells');
// Dedicated progression materials must bypass the legacy gem atlas everywhere
// GemArtwork is used (inventory, inspect, reward receipts and other item UI).
ok(artwork.includes('if(!identity&&resourceIconSource(itemId))return <ResourceArtwork itemId={itemId} size={size} framed={framed}/>'),
  'Gem Dust and catalysts must use their dedicated resource icons, not an empty atlas cell');
const ingredientAssets=read('src/theme/ingredient-assets.ts');
const resourceAssets=read('src/theme/resource-assets.ts');
ok(resourceAssets.includes('...ingredientIcons'),'Standalone ingredient icons must be registered as resources');
for(const [id,file] of [
  ['GEM_DUST','gem_dust.webp'],
  ['REGIONAL_CATALYST','regional_catalyst.webp'],
  ['RADIANT_CATALYST','radiant_catalyst_runtime.webp'],
]){
  ok(ingredientAssets.includes(`${id}:require('../../assets/ingredient-icons-v1/${file}')`),
    `Missing dedicated material icon registration for ${id}`);
  ok(fs.statSync(`assets/ingredient-icons-v1/${file}`).size>1000,
    `Missing or suspiciously small art for ${id}`);
}
ok(artwork.includes('gemVisualIdentityV1(itemId)')&&artwork.includes("identity?.raw")&&artwork.includes('G{identity.grade}'),'Gem artwork must use distinct family art, raw marker, and grade indicator');
ok(gemAssets.includes('gemVisualIdentityV1'),'Gem asset resolver must expose raw/refined tier identity');
ok(itemArtwork.includes('if(hasRawGemArtworkV1(itemId))return <GemArtwork'),'Unrefined items must not use one identical raw gem illustration');
ok(pouch.includes('GameModalSurface visible={!!selectedStack}')&&pouch.includes('if(gemSelectMode)toggleGemSelection(stack.itemId);else setSelected(stack.itemId)'),'Pouch taps must open an immediate inspection modal instead of offscreen details');
ok(/setSelected\(null\);(?:resetQty\(\);)?setPendingSell/.test(pouch)&&/setSelected\(null\);(?:resetQty\(\);)?setPendingDismantle/.test(pouch),'Destructive confirmations must close inspection modal to avoid nested Android modals');
ok(pouch.includes("type:'gem_refine'")&&pouch.includes('refinement.ready'),'Raw gems must expose guarded Enchanting refinement in their modal');
ok(itemArtwork.includes('hasGemArtworkV1(itemId)'),'Shared ItemArtwork must route gems and catalysts to GemArtwork');
ok(codex.includes('gemCodexArtIdV2(family.familyId,row.highestOwned??1)'),'Gem Codex family rows must show the correct 2.0 family art');
ok(codex.includes('gemCodexArtIdV2(familyId,toGrade):recipe.output.itemId')&&codex.includes('gemCodexArtIdV2(familyId,grade):recipe.output.itemId'),'Gem refine and combine rows must show the output gem art');
ok(codex.includes('gemCodexArtIdV2(familyId??legacyFamilyId,3,true)'),'Resonance Cache choices must show their unrefined Grade III gem art');
ok(enhancement.includes('itemId={gem.id} size={44}'),'Socket candidate rows must show the actual owned gem');
ok(enhancement.includes('gemResultBody'),'Socket result feedback must include gem art');
ok(enhancement.includes('gemCompareArt'),'Replace/extract confirmation must visually identify the selected gems');
ok(rewards.includes("import {ItemArtwork} from './ItemArtwork'"),'Reward popup must use the shared artwork resolver');
ok(rewards.includes('<ItemArtwork itemId={row.itemId} size={compact?28:32}/>'),'Reward summary must render raw and refined gem artwork through the shared resolver');
ok(inspect.includes('hasGemArtworkV1(item.id)'),'Quick inspect must render gem/catalyst art');
ok(queueCore.includes('outputItemId'),'Forge queue model must expose craft output identity');
ok(queue.includes('job.outputItemId'),'Forge queue rows must render their output art');

console.log('PASS: gem artwork is integrated across Codex, socketing, Forge, rewards, inspect, and shared item UI');
