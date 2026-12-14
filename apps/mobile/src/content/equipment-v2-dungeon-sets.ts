import type {LaunchPieceTupleV2} from './equipment-v2-launch-preview-types';

/**
 * Asterfall Tier 2 and Sunscar Tier 4 dungeon sets, promoted for 2.1.
 *
 * Their artwork was generated, accepted and registered long before this, as
 * `equipment-v2-staged-art-identities.generated.ts` records: the art exists for
 * exactly these ids, so nothing new is drawn and no id is invented here. What
 * was missing was a catalogue row, which is why they could never drop.
 *
 * The pinned 498-row design catalogue is deliberately not edited. These rows are
 * composed alongside it in `equipment-v2-launch-catalogue.ts`, the same way the
 * class alternate weapons and the shared off-hands already are.
 *
 * Each region's chest draws from its own sets, one per role, mirroring the
 * Frostmarch Tier 5 sets already in the catalogue:
 *   tank Rimevanguard / support Frosthymn / damage Cantorshard.
 * Dungeon pieces carry no recipe: a chest is their only source.
 */

const WEAR_LEVEL_BY_TIER={2:16,4:44} as const;

type DungeonSetRow=readonly [
 setKey:string,setName:string,role:'tank'|'damage'|'support',
 pieces:readonly (readonly [slot:LaunchPieceTupleV2[3],itemId:string])[],
];

/** Slot nouns copied from the Tier 5 dungeon rows so naming stays consistent. */
const SLOT_NOUN:Readonly<Record<string,string>>={
 amulet:'Amulet',boots:'Boots',cape:'Mantle',chest:'Chestpiece',
 gloves:'Gloves',helmet:'Helm',legs:'Legguards',ring:'Ring',
};

const ASTERFALL_T2:readonly DungeonSetRow[]=[
 ['heartward','Heartward','tank',[['amulet','EQ2_DUNGEON_T2_HEARTWARD_AMULET'],['chest','EQ2_DUNGEON_T2_HEARTWARD_CHEST'],['helmet','EQ2_DUNGEON_T2_HEARTWARD_HELMET'],['legs','EQ2_DUNGEON_T2_HEARTWARD_LEGS']]],
 ['lifebloom','Lifebloom','support',[['amulet','EQ2_DUNGEON_T2_LIFEBLOOM_AMULET'],['cape','EQ2_DUNGEON_T2_LIFEBLOOM_CAPE'],['chest','EQ2_DUNGEON_T2_LIFEBLOOM_CHEST'],['gloves','EQ2_DUNGEON_T2_LIFEBLOOM_GLOVES']]],
 ['thornstrider','Thornstrider','damage',[['boots','EQ2_DUNGEON_T2_THORNSTRIDER_BOOTS'],['cape','EQ2_DUNGEON_T2_THORNSTRIDER_CAPE'],['gloves','EQ2_DUNGEON_T2_THORNSTRIDER_GLOVES'],['ring','EQ2_DUNGEON_T2_THORNSTRIDER_RING']]],
];
const SUNSCAR_T4:readonly DungeonSetRow[]=[
 ['heliarch_guard','Heliarch Guard','tank',[['cape','EQ2_DUNGEON_T4_HELIARCH_GUARD_CAPE'],['chest','EQ2_DUNGEON_T4_HELIARCH_GUARD_CHEST'],['helmet','EQ2_DUNGEON_T4_HELIARCH_GUARD_HELMET'],['legs','EQ2_DUNGEON_T4_HELIARCH_GUARD_LEGS']]],
 ['mirageveil_oracle','Mirageveil Oracle','support',[['cape','EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_CAPE'],['chest','EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_CHEST'],['gloves','EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_GLOVES'],['ring','EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_RING']]],
 ['sphinxclaw_pursuit','Sphinxclaw Pursuit','damage',[['amulet','EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_AMULET'],['boots','EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_BOOTS'],['gloves','EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_GLOVES'],['helmet','EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_HELMET']]],
];

/**
 * Item ids are written out in full rather than assembled from the set key,
 * because the id is what the art registry, the chest pools and the save data all
 * key on: it has to be greppable, and a renamed set must never silently retarget
 * a piece of art.
 */
function buildSets(region:'Asterfall'|'Sunscar',tier:2|4,sets:readonly DungeonSetRow[]):readonly LaunchPieceTupleV2[]{
 return sets.flatMap(([setKey,setName,role,pieces])=>pieces.map(([slot,itemId]):LaunchPieceTupleV2=>[
  itemId,`${region} ${setName} ${SLOT_NOUN[slot]}`,tier,slot,role,null,
  `eq2_dungeon_${region.toLowerCase()}_t${tier}_${setKey}`,`${region} ${setName}`,
  'dungeon_drop_candidate',WEAR_LEVEL_BY_TIER[tier],null,
 ]));
}

export const EQ2_DUNGEON_SET_PIECES_V2:readonly LaunchPieceTupleV2[]=[
 ...buildSets('Asterfall',2,ASTERFALL_T2),
 ...buildSets('Sunscar',4,SUNSCAR_T4),
];
