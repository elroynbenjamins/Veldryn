/**
 * Mobile discoverability projection for the Shiverlake Tier 5 equipment that has
 * a canonical server-side dungeon drop source.
 *
 * Mirrors backend/src/server/equipment/dungeon-equipment-drops-v1.ts: COP_008
 * settles one piece per verified boss clear at 15%, with pity at 10 clears, drawn
 * from the pieces the character's class is eligible for. Class armaments only
 * appear for their own class; set pieces are unrestricted, because the catalogue
 * role is a stat profile rather than a restriction.
 *
 * This is display metadata only. It grants no drop, entitlement or reward.
 */
export interface DungeonEquipmentSource{
  itemId:string;
  dungeonId:string;
  dungeonName:string;
  minLevel:number;
  expectedMinutes:number;
  /** Chance that a clear awards some piece, before the per-item split. */
  sourceChance:number;
  pityClears:number;
  /** null for a set piece any class can receive. */
  classId:string|null;
}

const SHIVERLAKE=(itemId:string,classId:string|null=null):DungeonEquipmentSource=>({
  itemId,dungeonId:'COP_008',dungeonName:'Shiverlake Descent',minLevel:58,expectedMinutes:21,
  sourceChance:.15,pityClears:10,classId,
});

export const DUNGEON_EQUIPMENT_SOURCES:readonly DungeonEquipmentSource[]=[
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_AMULET'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_BOOTS'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_CAPE'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_GLOVES'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_CAPE'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_CHEST'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_HELMET'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_RING'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_CHEST'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_HELMET'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_LEGS'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_RING'),
  SHIVERLAKE('EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_CAPE'),
  SHIVERLAKE('EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_CHEST'),
  SHIVERLAKE('EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_HELMET'),
  SHIVERLAKE('EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_RING'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_BASTION','BASTION'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_DAWNKEEPER','DAWNKEEPER'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_DREADGUARD','DREADGUARD'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_HEXWEAVER','HEXWEAVER'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_IRONWARDEN','IRONWARDEN'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_KNIFE_DANCER','KNIFE_DANCER'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_RAVAGER','RAVAGER'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_STONECALLER','STONECALLER'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_WAYFINDER','WAYFINDER'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_BASTION','BASTION'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_DAWNKEEPER','DAWNKEEPER'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_HEXWEAVER','HEXWEAVER'),
  SHIVERLAKE('EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_IRONWARDEN','IRONWARDEN'),
] as const;

export function dungeonEquipmentSourcesForItem(itemId:string){
  return DUNGEON_EQUIPMENT_SOURCES.filter(source=>source.itemId===itemId);
}

/** Pieces a class can receive from this dungeon: every set piece plus its own armaments. */
export function dungeonEquipmentSourcesForClass(dungeonId:string,classId:string){
  return DUNGEON_EQUIPMENT_SOURCES.filter(source=>
    source.dungeonId===dungeonId&&(source.classId===null||source.classId===classId));
}
