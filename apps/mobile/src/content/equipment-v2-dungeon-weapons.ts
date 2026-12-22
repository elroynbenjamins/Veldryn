import type {ClassId} from '../core/types';
import type {EquipmentV2Profile} from '../core/equipment-crafting-v2-foundation';
import type {LaunchPieceTupleV2} from './equipment-v2-launch-preview-types';
import {EQUIPMENT_V2_CLASS_WEAPONS} from './equipment-v2-catalog';

/** Dungeon-drop weapons and off-hands of the Tier 2 and Tier 4 dungeons.
 *
 * The Tier 5 dungeon (Shiverlake) already ships a weapon and off-hand per class inside the
 * pinned launch catalogue; the Rootbound Sanctuary (Asterfall, T2) and Buried Observatory
 * (Sunscar, T4) dungeons only ship armour there, so their armaments are authored here and
 * appended to the live catalogue exactly like the alternate weapons and shared off-hands.
 *
 * Rules these rows follow, matching the Shiverlake rows:
 * - Every class keeps its primary archetype (EQUIPMENT_V2_CLASS_WEAPONS): a Ravager drop is a
 *   greatblade, not a sword. Off-hands exist only for the four one-handed classes.
 * - `dungeon_drop_candidate` acquisition, so `isEq2DungeonPiece` gives them the dungeon stat
 *   premium (EQ2_DUNGEON_SET_STAT_MULTIPLIER) and no recipe is generated.
 * - No `setId`: like every other weapon and off-hand they carry no set bonus, so the three
 *   armour sets of each dungeon stay the only set-bonus source.
 * - Wear level is the tier's crafted weapon level plus four, the same step Shiverlake takes
 *   over the Tier 5 crafted weapons (52 -> 56).
 */

/** Dungeon by tier: id fragment, display prefix and the wear level of its drops. */
const DUNGEONS=[
 {tier:2 as const,key:'ROOTBOUND',prefix:'Rootbound',wearLevel:16},
 {tier:4 as const,key:'OBSERVATORY',prefix:'Observatory',wearLevel:44},
];

type ArmamentName={weapon:string;offhand?:string};
/** Per-dungeon, per-class item names. The weapon keeps the class archetype's silhouette. */
const NAMES:Readonly<Record<string,Readonly<Record<ClassId,ArmamentName>>>>={
 ROOTBOUND:{
  IRONWARDEN:{weapon:'Heartwood Oathblade',offhand:'Heartwood Buckler'},
  BASTION:{weapon:'Bulwark Shieldblade',offhand:'Bulwark Tower Shield'},
  DREADGUARD:{weapon:'Stranglevine Scourge'},
  WAYFINDER:{weapon:'Thornsong Bow'},
  RAVAGER:{weapon:'Briarsplitter Greatblade'},
  HEXWEAVER:{weapon:'Spiteburr Wand',offhand:'Spiteburr Focus'},
  KNIFE_DANCER:{weapon:'Nettlefang Blades'},
  DAWNKEEPER:{weapon:'Seedlight Mace',offhand:'Seedlight Relic'},
  STONECALLER:{weapon:'Greenheart Staff'},
 },
 OBSERVATORY:{
  IRONWARDEN:{weapon:'Sunward Longsword',offhand:'Sun-Mirror Buckler'},
  BASTION:{weapon:'Solarglass Shieldblade',offhand:'Solar Aegis'},
  DREADGUARD:{weapon:'Solar Chain Scourge'},
  WAYFINDER:{weapon:'Glassfin Longbow'},
  RAVAGER:{weapon:'Gilded Greatblade'},
  HEXWEAVER:{weapon:'Amber Hexrod',offhand:'Oracle Lens'},
  KNIFE_DANCER:{weapon:'Glassfang Twinblades'},
  DAWNKEEPER:{weapon:'Star-Script Crozier',offhand:'Pilgrim Star Relic'},
  STONECALLER:{weapon:'Astral Resonance Staff'},
 },
};

const ROLE_BY_CLASS:Readonly<Record<ClassId,'tank'|'damage'|'support'>>={
 IRONWARDEN:'tank',BASTION:'tank',DREADGUARD:'tank',
 WAYFINDER:'damage',RAVAGER:'damage',HEXWEAVER:'damage',KNIFE_DANCER:'damage',
 DAWNKEEPER:'support',STONECALLER:'support',
};

/** Off-hands only exist for classes whose primary weapon leaves a hand free. */
const ONE_HANDED=new Set<ClassId>(EQUIPMENT_V2_CLASS_WEAPONS.filter(w=>w.hands==='one').map(w=>w.classId));

export const EQ2_DUNGEON_WEAPON_PIECES_V2:readonly LaunchPieceTupleV2[]=DUNGEONS.flatMap(d=>
 EQUIPMENT_V2_CLASS_WEAPONS.flatMap(archetype=>{
  const classId=archetype.classId,names=NAMES[d.key][classId],role=ROLE_BY_CLASS[classId];
  const rows:LaunchPieceTupleV2[]=[[
   'EQ2_DUNGEON_'+d.key+'_T'+d.tier+'_WEAPON_'+classId,d.prefix+' '+names.weapon,
   d.tier,'weapon',role,classId,null,null,'dungeon_drop_candidate',d.wearLevel,null,
  ]];
  if(ONE_HANDED.has(classId)&&names.offhand)rows.push([
   'EQ2_DUNGEON_'+d.key+'_T'+d.tier+'_OFFHAND_'+classId,d.prefix+' '+names.offhand,
   d.tier,'offhand',role,classId,null,null,'dungeon_drop_candidate',d.wearLevel,null,
  ]);
  return rows;
 }));

/** Weapon archetype of a dungeon-drop armament, keyed by item id.
 *
 * Dungeon weapons are not catalogue recipes, so the Workshop cannot read their profile or hand
 * count from EQUIPMENT_V2_PIECES. Without this map a dungeon weapon falls back to its role's
 * default profile and is budgeted as one-handed, which silently halves every two-handed and
 * dual-wield drop. Keyed by the `_WEAPON_<CLASS>` suffix so Shiverlake's rows resolve too.
 */
export function eq2DungeonWeaponArchetype(itemId:string):{profile:EquipmentV2Profile;hands:'one'|'two'|'dual'}|undefined{
 const match=/^EQ2_DUNGEON_[A-Z0-9_]*?_T[1-5]_WEAPON_([A-Z_]+)$/.exec(itemId);
 if(!match)return undefined;
 const archetype=EQUIPMENT_V2_CLASS_WEAPONS.find(w=>w.classId===match[1]);
 return archetype?{profile:archetype.profile,hands:archetype.hands}:undefined;
}
