#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=relative=>fs.readFileSync(path.join(root,relative),'utf8');
const weaponDir=path.join(root,'apps/mobile/assets/equipment-2-0/weapons-chat');
const glyphDir=path.join(root,'apps/mobile/assets/combat-glyphs-v2');
const weaponRegistry=read('apps/mobile/src/theme/equipment-v2-weapon-art.generated.ts');
const glyphRegistry=read('apps/mobile/src/theme/combat-glyph-assets.generated.ts');
const catalog=read('apps/mobile/src/content/equipment-v2-launch-preview.generated.ts').split('export const LAUNCH_MATERIALS_V2',1)[0];

const weaponAssets=fs.readdirSync(weaponDir).filter(x=>x.endsWith('.webp')).sort();
const weaponRequires=[...weaponRegistry.matchAll(/weapons-chat\/([A-Z0-9_]+\.webp)'\)/g)].map(x=>x[1]).sort();
const weaponArtIds=[...weaponRegistry.matchAll(/^  "([A-Z0-9_]+)": require/gm)].map(x=>x[1]);
assert.equal(weaponAssets.length,108);
assert.equal(weaponArtIds.length,109);
assert.deepEqual([...new Set(weaponRequires)].sort(),weaponAssets);

const itemIds=[...weaponRegistry.matchAll(/^  (EQ2_[A-Z0-9_]+): "[A-Z0-9_]+",$/gm)].map(x=>x[1]);
assert.equal(itemIds.length,61);
const catalogIds=new Set([...catalog.matchAll(/^\["(EQ2_[A-Z0-9_]+)"/gm)].map(x=>x[1]));
assert.deepEqual(itemIds.filter(id=>!catalogIds.has(id)),[]);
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
assert.match(read('apps/mobile/src/screens/SkillsV2PreviewScreen.tsx'),/<CombatGlyph kind="cooldown"/);
const companionPanel=read('apps/mobile/src/components/CombatCompanionPanel.tsx');
for(const kind of ['single_target','multi_target','duration','execute','cleanse'])assert.match(companionPanel,new RegExp(`['"]${kind}['"]`));
const syncReference=read('apps/mobile/src/components/ClassSyncReferenceV2.tsx');
assert.match(syncReference,/lifesteal_strength_pct:'life_steal'/);
assert.match(syncReference,/execute_damage_pct:'execute'/);
console.log('Chat icon wiring validated: 109 weapon identities, 108 unique assets, 70 live item bindings, 12 combat glyphs.');
