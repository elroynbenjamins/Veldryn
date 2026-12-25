#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=relative=>fs.readFileSync(path.join(root,relative),'utf8');
const weaponDir=path.join(root,'apps/mobile/assets/equipment-v2/weapons');
const glyphDir=path.join(root,'apps/mobile/assets/combat-glyphs-v2');
const weaponRegistry=read('apps/mobile/src/theme/equipment-v2-weapon-art.generated.ts');
const glyphRegistry=read('apps/mobile/src/theme/combat-glyph-assets.generated.ts');

const weaponAssets=fs.readdirSync(weaponDir).filter(x=>x.endsWith('.webp')).sort();
const weaponRequires=[...weaponRegistry.matchAll(/equipment-v2\/weapons\/([A-Z0-9_]+\.webp)'\)/g)].map(x=>x[1]).sort();
const weaponArtIds=[...weaponRegistry.matchAll(/^  "([A-Z0-9_]+)": require/gm)].map(x=>x[1]);
assert.equal(weaponAssets.length,239);
assert.equal(weaponArtIds.length,240);
assert.deepEqual([...new Set(weaponRequires)].sort(),weaponAssets);

const itemIds=[...weaponRegistry.matchAll(/^  (EQ2_[A-Z0-9_]+): "[A-Z0-9_]+",$/gm)].map(x=>x[1]);
assert.equal(itemIds.length,236);
// The compiled catalogue also knows the alternate, dungeon and off-hand weapons.
const {ITEMS}=createRequire(import.meta.url)('../apps/mobile/.core-build/apps/mobile/src/content/items.js');
const catalogIds=new Set(ITEMS.map(item=>item.id));
assert.deepEqual(itemIds.filter(id=>!catalogIds.has(id)),[]);
// Five shared off-hands without art of their own borrow the same-tier picture of an off-hand their whole class can use.
const itemById=new Map(ITEMS.map(item=>[item.id,item])),wears=item=>item.classRestrictions??[item.classRestriction];
for(const [key,standIn] of Object.entries({BLOOD_TALISMAN:'WAR_CHARM',REINFORCED_QUIVER:'QUIVER',WARD_FOCUS:'ARCANE_FOCUS',SMOKE_BOMB:'THROWING_KNIVES',EARTH_TOTEM:'ARCANE_FOCUS'}))for(const tier of [1,2,3,4,5]){
 const item=itemById.get(`EQ2_OFFHAND_T${tier}_${key}`),shown=itemById.get(`EQ2_OFFHAND_T${tier}_${standIn}`);
 assert(item&&shown,`${key} and ${standIn} exist at tier ${tier}`);assert.equal(item.equipmentTier,shown.equipmentTier);
 assert(wears(item).every(classId=>wears(shown).includes(classId)),`${key} borrows from its own class`);
 assert(weaponRegistry.includes(`  ${item.id}: "${weaponAssets.includes(item.id+'.webp')?item.id:shown.id}",\n`),`${item.id} shows its own art or that of ${shown.id}`);
}
// Every shared off-hand has a picture, and every screen that shows gear asks the same renderer for it.
for(const item of ITEMS)if(/^EQ2_OFFHAND_T\d_/.test(item.id))assert(itemIds.includes(item.id),`${item.id} has a picture`);
for(const file of ['components/ItemCard','components/EquipmentSlot','components/ItemQuickInspect','components/ForgeChatInspectModal','screens/MarketGearScreen','screens/CharacterScreen'])assert.match(read(`apps/mobile/src/${file}.tsx`),/<EquipmentArtwork\b/,file);
const starterIds=['basic_sword','basic_tower_shield','basic_chained_weapon','basic_bow','basic_two_handed_weapon','basic_wand','basic_main_hand_blade','basic_mace','basic_staff'];
for(const id of starterIds)assert.match(weaponRegistry,new RegExp(`^  ${id}: "STARTER_[A-Z0-9_]+",$`,'m'));

const glyphAssets=fs.readdirSync(glyphDir).filter(x=>x.endsWith('.webp')).sort();
const glyphRequires=[...glyphRegistry.matchAll(/combat-glyphs-v2\/(COMBAT_GLYPH_[A-Za-z_]+\.webp)'\)/g)].map(x=>x[1]).sort();
assert.equal(glyphAssets.length,12);
assert.deepEqual(glyphRequires,glyphAssets);

const equipmentRenderer=read('apps/mobile/src/components/EquipmentArtwork.tsx');
assert.match(equipmentRenderer,/equipmentV2WeaponArtworkSource\(item\.id\)/);
assert.match(equipmentRenderer,/resizeMode="contain"/);
const combatGlyph=read('apps/mobile/src/components/CombatGlyph.tsx');
assert.match(combatGlyph,/combatGlyphSource\(kind\)/);
assert.match(read('apps/mobile/src/components/creation/ClassCombatOverview.tsx'),/<CombatGlyph kind="cooldown"/);
// The skill cards name their cooldown in text since 8 December 2026, without a glyph.
assert.doesNotMatch(read('apps/mobile/src/screens/SkillsV2PreviewScreen.tsx'),/<CombatGlyph kind="cooldown"/);
const companionPanel=read('apps/mobile/src/components/CombatCompanionPanel.tsx');
for(const kind of ['single_target','multi_target','duration','execute','cleanse'])assert.match(companionPanel,new RegExp(`['"]${kind}['"]`));
const syncReference=read('apps/mobile/src/components/ClassSyncReferenceV2.tsx');
assert.match(syncReference,/lifesteal_strength_pct:'life_steal'/);
assert.match(syncReference,/execute_damage_pct:'execute'/);
console.log('Chat icon wiring validated: 240 weapon identities, 239 unique assets, 245 item bindings, 12 combat glyphs.');
