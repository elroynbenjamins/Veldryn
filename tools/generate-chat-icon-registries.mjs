#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const weaponDir=path.join(root,'apps/mobile/assets/equipment-2-0/weapons-chat');
const glyphDir=path.join(root,'apps/mobile/assets/combat-glyphs-v2');
const themeDir=path.join(root,'apps/mobile/src/theme');

// Preserve accepted identity names without shipping byte-identical files.
const weaponArtAliases={
 T4_IRONWARDEN_GLASSBOUND_WARDBLADE:'T4_IRONWARDEN_GLASSBOUND_WARDBLADE_DIAGONAL',
};

const weaponItemArt={
 basic_sword:'STARTER_BASIC_SWORD',
 basic_tower_shield:'STARTER_BASIC_TOWER_SHIELD',
 basic_chained_weapon:'STARTER_BASIC_CHAINED_WEAPON',
 basic_bow:'STARTER_BASIC_BOW',
 basic_two_handed_weapon:'STARTER_BASIC_TWO_HANDED_WEAPON',
 basic_wand:'STARTER_BASIC_WAND',
 basic_main_hand_blade:'STARTER_BASIC_MAIN_HAND_BLADE',
 basic_mace:'STARTER_BASIC_MACE',
 basic_staff:'STARTER_BASIC_STAFF',

 EQ2_WEAPON_T1_IRONWARDEN:'WEX_T1_001_RIVERSTONE_GUARDBLADE',
 EQ2_WEAPON_T1_WAYFINDER:'WEX_T1_002_BOARTUSK_TRAILBOW',
 EQ2_WEAPON_T1_DAWNKEEPER:'WEX_T1_003_MOSSBOUND_GRACE_CROZIER',
 EQ2_WEAPON_T1_HEXWEAVER:'WEX_T1_004_WISPTHREAD_HEXROD',

 EQ2_WEAPON_T2_IRONWARDEN:'T2_ROOTBOUND_HEARTWARD_ROOTHEART_OATHBLADE',
 EQ2_OFFHAND_T2_IRONWARDEN:'T2_ROOTBOUND_HEARTWARD_ROOTGUARD_BUCKLER',
 EQ2_OFFHAND_T2_BASTION:'T2_ROOTBOUND_HEARTWARD_BRIARWALL_SHIELD',
 EQ2_WEAPON_T2_DREADGUARD:'T2_ROOTBOUND_HEARTWARD_ROOTCOIL_SCOURGE',
 EQ2_WEAPON_T2_DAWNKEEPER:'T2_ROOTBOUND_LIFEBLOOM_BLOOMWARD_MACE',
 EQ2_OFFHAND_T2_DAWNKEEPER:'T2_ROOTBOUND_LIFEBLOOM_SEEDHEART_RELIC',
 EQ2_WEAPON_T2_STONECALLER:'T2_ROOTBOUND_LIFEBLOOM_VERDANT_RESONANCE_STAFF',
 EQ2_WEAPON_T2_WAYFINDER:'T2_ROOTBOUND_THORNSTRIDER_BRAMBLEBOW',
 EQ2_WEAPON_T2_RAVAGER:'T2_ROOTBOUND_THORNSTRIDER_BRIARCLEAVER',
 EQ2_OFFHAND_T2_HEXWEAVER:'T2_ROOTBOUND_THORNSTRIDER_BRIARHEX_FOCUS',
 EQ2_WEAPON_T2_HEXWEAVER:'T2_ROOTBOUND_THORNSTRIDER_BRIARHEX_ROD',
 EQ2_WEAPON_T2_KNIFE_DANCER:'T2_ROOTBOUND_THORNSTRIDER_TWIN_THORNFANGS',

 EQ2_WEAPON_T3_BASTION:'WEX_T3_001_SUNSCALE_WARMAUL',
 EQ2_WEAPON_T3_KNIFE_DANCER:'WEX_T3_002_MIRAGEFANG_SPLITBLADES',
 EQ2_WEAPON_T3_DAWNKEEPER:'T3_DAWNKEEPER_OATHLIGHT_GRACE_MACE',
 EQ2_OFFHAND_T3_DAWNKEEPER:'T3_DAWNKEEPER_OATHLIGHT_PILGRIM_RELIC',
 EQ2_WEAPON_T3_STONECALLER:'T3_STONECALLER_OATHROOT_RESONANCE_STAFF',
 EQ2_WEAPON_T3_RAVAGER:'WEX_T3_004_SUNSTONE_REPRISAL_GREATBLADE',

 EQ2_WEAPON_T4_BASTION:'T4_BASTION_GLASSBOUND_BASTION_MAUL',
 EQ2_OFFHAND_T4_BASTION:'T4_BASTION_GLASSBOUND_TOWER_SHIELD',
 EQ2_WEAPON_T4_KNIFE_DANCER:'T4_BLADEDANCER_GLASSBOUND_TWINBLADES',
 EQ2_WEAPON_T4_DAWNKEEPER:'T4_DAWNKEEPER_GLASSBOUND_GRACE_MACE',
 EQ2_OFFHAND_T4_DAWNKEEPER:'T4_DAWNKEEPER_GLASSBOUND_PILGRIM_RELIC',
 EQ2_WEAPON_T4_DREADGUARD:'T4_DREADGUARD_GLASSBOUND_CHAIN_SCOURGE',
 EQ2_WEAPON_T4_HEXWEAVER:'T4_HEXWEAVER_GLASSBOUND_HEXROD',
 EQ2_OFFHAND_T4_HEXWEAVER:'T4_HEXWEAVER_GLASSBOUND_THREAD_FOCUS',
 EQ2_WEAPON_T4_IRONWARDEN:'T4_IRONWARDEN_GLASSBOUND_WARDBLADE_DIAGONAL',
 EQ2_OFFHAND_T4_IRONWARDEN:'T4_IRONWARDEN_GLASSBOUND_GUARDIAN_SHIELD',
 EQ2_WEAPON_T4_RAVAGER:'T4_RAVAGER_GLASSBOUND_RIMECLEAVER_GREATBLADE',
 EQ2_WEAPON_T4_STONECALLER:'T4_STONECALLER_GLASSBOUND_RESONANCE_STAFF',
 EQ2_WEAPON_T4_WAYFINDER:'T4_WAYFINDER_GLASSBOUND_FROSTBOW',

 EQ2_WEAPON_T5_BASTION:'T5_BASTION_FROSTMARCH_RIMEBRAND_MAUL',
 EQ2_OFFHAND_T5_BASTION:'T5_BASTION_FROSTMARCH_SNOWVEIL_TOWER_SHIELD',
 EQ2_WEAPON_T5_KNIFE_DANCER:'T5_BLADEDANCER_FROSTMARCH_STORMTHREAD_TWINBLADES',
 EQ2_WEAPON_T5_DAWNKEEPER:'T5_DAWNKEEPER_FROSTMARCH_WINTERROOT_GRACE_MACE',
 EQ2_OFFHAND_T5_DAWNKEEPER:'T5_DAWNKEEPER_FROSTMARCH_ECHOHIDE_PILGRIM_RELIC',
 EQ2_WEAPON_T5_DREADGUARD:'T5_DREADGUARD_FROSTMARCH_WHITEFANG_CHAIN_SCOURGE',
 EQ2_WEAPON_T5_HEXWEAVER:'T5_HEXWEAVER_FROSTMARCH_AVALANCHE_HEXROD',
 EQ2_OFFHAND_T5_HEXWEAVER:'T5_HEXWEAVER_FROSTMARCH_DAWNWEAVE_THREAD_FOCUS',
 EQ2_WEAPON_T5_IRONWARDEN:'T5_IRONWARDEN_FROSTMARCH_OATHBLADE',
 EQ2_OFFHAND_T5_IRONWARDEN:'T5_IRONWARDEN_FROSTMARCH_RIMEWATCH_SHIELD',
 EQ2_WEAPON_T5_RAVAGER:'T5_RAVAGER_FROSTMARCH_NIGHTGLASS_GREATBLADE',
 EQ2_WEAPON_T5_STONECALLER:'T5_STONECALLER_FROSTMARCH_SHARDRUNNER_RESONANCE_STAFF',
 EQ2_WEAPON_T5_WAYFINDER:'T5_WAYFINDER_FROSTMARCH_FARWIND_BOW',

 EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_BASTION:'T5_BASTION_FROSTMARCH_RIMEBRAND_MAUL',
 EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_BASTION:'T5_BASTION_RIMEVANGUARD_TOWER_SHIELD',
 EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_KNIFE_DANCER:'T5_BLADEDANCER_CANTORSHARD_TWINBLADES',
 EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_DAWNKEEPER:'T5_DAWNKEEPER_FROSTHYMN_GRACE_MACE',
 EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_DAWNKEEPER:'T5_DAWNKEEPER_FROSTHYMN_PILGRIM_RELIC',
 EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_DREADGUARD:'T5_DREADGUARD_CANTORSHARD_CHAIN_SCOURGE',
 EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_HEXWEAVER:'T5_HEXWEAVER_CANTORSHARD_HEXROD',
 EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_HEXWEAVER:'T5_FROSTMARCH_NIGHTGLASS_ORACLE_LENS',
 EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_IRONWARDEN:'T5_IRONWARDEN_BELLWAKE_OATHBLADE',
 EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_IRONWARDEN:'T5_FROSTMARCH_RIMEWATCH_FORTRESS_SHIELD',
 EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_RAVAGER:'T5_RAVAGER_RIMEVANGUARD_GREATBLADE',
 EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_STONECALLER:'T5_STONECALLER_FROSTHYMN_RESONANCE_STAFF',
 EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_WAYFINDER:'T5_WAYFINDER_BELLWAKE_FROSTBOW',
};

const weaponFiles=fs.readdirSync(weaponDir).filter(x=>x.endsWith('.webp')).sort();
const weaponAssetIds=weaponFiles.map(x=>path.basename(x,'.webp'));
const weaponIds=[...weaponAssetIds,...Object.keys(weaponArtAliases)].sort();
for(const [itemId,artId] of Object.entries(weaponItemArt)){
 if(!weaponIds.includes(artId))throw new Error(`${itemId} references missing ${artId}`);
}
for(const [alias,target] of Object.entries(weaponArtAliases)){
 if(!weaponAssetIds.includes(target))throw new Error(`${alias} aliases missing ${target}`);
}
const weaponRequires=weaponIds.map(id=>{
 const assetId=weaponArtAliases[id]??id;
 return `  ${JSON.stringify(id)}: require('../../assets/equipment-2-0/weapons-chat/${assetId}.webp'),`;
}).join('\n');
const itemMappings=Object.entries(weaponItemArt).sort(([a],[b])=>a.localeCompare(b)).map(([itemId,artId])=>`  ${itemId}: ${JSON.stringify(artId)},`).join('\n');
const weaponSource=`// Generated by tools/generate-chat-icon-registries.mjs. Do not hand-edit.\nimport type {ImageSourcePropType} from 'react-native';\n\nexport const equipmentV2WeaponArtworkByArtId:Readonly<Record<string,ImageSourcePropType>>={\n${weaponRequires}\n};\n\nexport const equipmentV2WeaponArtIdByItemId:Readonly<Partial<Record<string,string>>>={\n${itemMappings}\n};\n\nexport function equipmentV2WeaponArtworkSource(itemId:string):ImageSourcePropType|undefined{\n const artId=equipmentV2WeaponArtIdByItemId[itemId];\n return artId?equipmentV2WeaponArtworkByArtId[artId]:undefined;\n}\n`;
fs.writeFileSync(path.join(themeDir,'equipment-v2-weapon-art.generated.ts'),weaponSource);

const glyphFiles=fs.readdirSync(glyphDir).filter(x=>x.endsWith('.webp')).sort();
const glyphRows=glyphFiles.map(file=>{
 const stem=path.basename(file,'.webp').replace(/^COMBAT_GLYPH_/,'');
 const kind=stem.toLowerCase();
 return {file,kind};
});
const glyphUnion=glyphRows.map(x=>JSON.stringify(x.kind)).join('|');
const glyphRequires=glyphRows.map(({file,kind})=>`  ${JSON.stringify(kind)}: require('../../assets/combat-glyphs-v2/${file}'),`).join('\n');
const glyphSource=`// Generated by tools/generate-chat-icon-registries.mjs. Do not hand-edit.\nimport type {ImageSourcePropType} from 'react-native';\n\nexport type CombatGlyphKind=${glyphUnion};\nexport const combatGlyphArtwork:Readonly<Record<CombatGlyphKind,ImageSourcePropType>>={\n${glyphRequires}\n};\nexport function combatGlyphSource(kind:CombatGlyphKind){return combatGlyphArtwork[kind];}\n`;
fs.writeFileSync(path.join(themeDir,'combat-glyph-assets.generated.ts'),glyphSource);

console.log(`Registered ${weaponIds.length} weapon art identities from ${weaponAssetIds.length} unique assets, ${Object.keys(weaponItemArt).length} item bindings and ${glyphRows.length} combat glyphs.`);
