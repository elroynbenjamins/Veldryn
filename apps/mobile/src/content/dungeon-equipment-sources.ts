/**
 * Mobile discoverability projection for dungeon equipment.
 *
 * Mirrors backend/src/server/equipment/dungeon-equipment-drops-v1.ts. Equipment
 * is not a per-clear drop: clearing each of a region's two dungeons for the
 * first time earns that region's equipment chest, and one more chest a week can
 * be bought from the Dungeon Marks shop. Opening one awards a single piece of
 * that region's sets with its own rarity, quality and stat roll.
 *
 * Set pieces are listed for every class, because a catalogue role is a stat
 * profile rather than a restriction. Class armaments are listed only for their
 * own class, which is the one case the equip path hard-restricts.
 *
 * This is display metadata only. It grants no drop, entitlement or reward.
 */
export interface DungeonEquipmentSource{
  itemId:string;
  region:'Asterfall'|'Sunscar'|'Frostmarch';
  tier:2|4|5;
  minLevel:number;
  /** The dungeons whose first clear earns this region's chest. */
  firstClearDungeons:readonly string[];
  /** Marks price of the weekly chest in the Dungeon Marks shop. */
  shopMarks:number;
  /** null for a set piece any class can receive. */
  classId:string|null;
}

interface RegionChestMeta{
  region:DungeonEquipmentSource['region'];
  tier:DungeonEquipmentSource['tier'];
  minLevel:number;
  firstClearDungeons:readonly string[];
  shopMarks:number;
}

const ASTERFALL:RegionChestMeta={region:'Asterfall',tier:2,minLevel:10,firstClearDungeons:['Rootbound Vault','Lanternwatch Descent'],shopMarks:900};
const SUNSCAR:RegionChestMeta={region:'Sunscar',tier:4,minLevel:32,firstClearDungeons:['Buried Observatory','Mirage Well'],shopMarks:1700};
const FROSTMARCH:RegionChestMeta={region:'Frostmarch',tier:5,minLevel:52,firstClearDungeons:['Shiverlake Descent','Choir Caverns'],shopMarks:2500};

const piece=(meta:RegionChestMeta,itemId:string,classId:string|null=null):DungeonEquipmentSource=>
  ({itemId,classId,...meta});

export const DUNGEON_EQUIPMENT_SOURCES:readonly DungeonEquipmentSource[]=[
  piece(ASTERFALL,'EQ2_DUNGEON_T2_HEARTWARD_AMULET'),
  piece(ASTERFALL,'EQ2_DUNGEON_T2_HEARTWARD_CHEST'),
  piece(ASTERFALL,'EQ2_DUNGEON_T2_HEARTWARD_HELMET'),
  piece(ASTERFALL,'EQ2_DUNGEON_T2_HEARTWARD_LEGS'),
  piece(ASTERFALL,'EQ2_DUNGEON_T2_LIFEBLOOM_AMULET'),
  piece(ASTERFALL,'EQ2_DUNGEON_T2_LIFEBLOOM_CAPE'),
  piece(ASTERFALL,'EQ2_DUNGEON_T2_LIFEBLOOM_CHEST'),
  piece(ASTERFALL,'EQ2_DUNGEON_T2_LIFEBLOOM_GLOVES'),
  piece(ASTERFALL,'EQ2_DUNGEON_T2_THORNSTRIDER_BOOTS'),
  piece(ASTERFALL,'EQ2_DUNGEON_T2_THORNSTRIDER_CAPE'),
  piece(ASTERFALL,'EQ2_DUNGEON_T2_THORNSTRIDER_GLOVES'),
  piece(ASTERFALL,'EQ2_DUNGEON_T2_THORNSTRIDER_RING'),
  piece(SUNSCAR,'EQ2_DUNGEON_T4_HELIARCH_GUARD_CAPE'),
  piece(SUNSCAR,'EQ2_DUNGEON_T4_HELIARCH_GUARD_CHEST'),
  piece(SUNSCAR,'EQ2_DUNGEON_T4_HELIARCH_GUARD_HELMET'),
  piece(SUNSCAR,'EQ2_DUNGEON_T4_HELIARCH_GUARD_LEGS'),
  piece(SUNSCAR,'EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_CAPE'),
  piece(SUNSCAR,'EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_CHEST'),
  piece(SUNSCAR,'EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_GLOVES'),
  piece(SUNSCAR,'EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_RING'),
  piece(SUNSCAR,'EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_AMULET'),
  piece(SUNSCAR,'EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_BOOTS'),
  piece(SUNSCAR,'EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_GLOVES'),
  piece(SUNSCAR,'EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_HELMET'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_AMULET'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_BOOTS'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_CAPE'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_GLOVES'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_CAPE'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_CHEST'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_HELMET'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_RING'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_CHEST'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_HELMET'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_LEGS'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_RING'),
  piece(FROSTMARCH,'EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_CAPE'),
  piece(FROSTMARCH,'EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_CHEST'),
  piece(FROSTMARCH,'EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_HELMET'),
  piece(FROSTMARCH,'EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_RING'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_BASTION','BASTION'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_DAWNKEEPER','DAWNKEEPER'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_DREADGUARD','DREADGUARD'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_HEXWEAVER','HEXWEAVER'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_IRONWARDEN','IRONWARDEN'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_KNIFE_DANCER','KNIFE_DANCER'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_RAVAGER','RAVAGER'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_STONECALLER','STONECALLER'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_WAYFINDER','WAYFINDER'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_BASTION','BASTION'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_DAWNKEEPER','DAWNKEEPER'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_HEXWEAVER','HEXWEAVER'),
  piece(FROSTMARCH,'EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_IRONWARDEN','IRONWARDEN'),
] as const;

export function dungeonEquipmentSourcesForItem(itemId:string){
  return DUNGEON_EQUIPMENT_SOURCES.filter(source=>source.itemId===itemId);
}

/** Pieces a class can receive from a region's chest: every set piece plus its own armaments. */
export function dungeonEquipmentSourcesForClass(region:string,classId:string){
  return DUNGEON_EQUIPMENT_SOURCES.filter(source=>
    source.region===region&&(source.classId===null||source.classId===classId));
}
