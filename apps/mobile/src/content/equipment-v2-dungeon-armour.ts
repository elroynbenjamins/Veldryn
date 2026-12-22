import type {GearSlot} from '../core/types';
import type {LaunchPieceTupleV2} from './equipment-v2-launch-preview-types';

/** Dungeon-drop armour of the Tier 2 and Tier 4 dungeons.
 *
 * The Shiverlake (T5) sets are rows of the pinned launch catalogue, so they are live items with
 * stats, names and set bonuses. The Rootbound Sanctuary (Asterfall, T2) and Buried Observatory
 * (Sunscar, T4) sets were authored after that catalogue was pinned: their ids reached the
 * regional chest reward table and the icon registry, but never the item catalogue, so a chest
 * could hand out a piece that resolved to no name, slot or stats. These rows close that gap.
 *
 * The item ids are fixed by the reward table (see the regional chest migrations) and must not
 * be renamed. Everything else mirrors the Shiverlake rows:
 * - `<Dungeon> <Set> <Slot noun>` names, `eq2_dungeon_<dungeon>_t<n>_<set>` catalogue set id, so
 *   `isEq2DungeonSet` gives the set its 1.25x bonus and `isEq2DungeonPiece` the 1.22x stat
 *   premium over a crafted piece of the same tier and slot.
 * - Four pieces per set, which the set runtime reads as 2pc and 4pc bonus steps.
 * - Wear level matches the dungeon's weapons: the tier's crafted level plus four.
 */

const SLOT_NOUN:Readonly<Record<string,string>>={
 amulet:'Amulet',boots:'Boots',cape:'Mantle',chest:'Chestpiece',
 gloves:'Gloves',helmet:'Helm',legs:'Legguards',ring:'Ring',
};

type DungeonSet={set:string;name:string;role:'tank'|'damage'|'support';slots:readonly GearSlot[]};
type Dungeon={tier:2|4;prefix:string;idTier:string;wearLevel:number;sets:readonly DungeonSet[]};

const DUNGEONS:readonly Dungeon[]=[
 {
  tier:2,prefix:'Rootbound',idTier:'T2',wearLevel:16,
  sets:[
   {set:'heartward',name:'Heartward',role:'tank',slots:['amulet','chest','helmet','legs']},
   {set:'lifebloom',name:'Lifebloom',role:'support',slots:['amulet','cape','chest','gloves']},
   {set:'thornstrider',name:'Thornstrider',role:'damage',slots:['boots','cape','gloves','ring']},
  ],
 },
 {
  tier:4,prefix:'Observatory',idTier:'T4',wearLevel:44,
  sets:[
   {set:'heliarch_guard',name:'Heliarch Guard',role:'tank',slots:['cape','chest','helmet','legs']},
   {set:'mirageveil_oracle',name:'Mirageveil Oracle',role:'support',slots:['cape','chest','gloves','ring']},
   {set:'sphinxclaw_pursuit',name:'Sphinxclaw Pursuit',role:'damage',slots:['amulet','boots','gloves','helmet']},
  ],
 },
];

export const EQ2_DUNGEON_ARMOUR_PIECES_V2:readonly LaunchPieceTupleV2[]=DUNGEONS.flatMap(d=>
 d.sets.flatMap(s=>s.slots.map((slot):LaunchPieceTupleV2=>[
  'EQ2_DUNGEON_'+d.idTier+'_'+s.set.toUpperCase()+'_'+slot.toUpperCase(),
  d.prefix+' '+s.name+' '+SLOT_NOUN[slot],
  d.tier,slot,s.role,null,
  'eq2_dungeon_'+d.prefix.toLowerCase()+'_t'+d.tier+'_'+s.set,d.prefix+' '+s.name,
  'dungeon_drop_candidate',d.wearLevel,null,
 ])));
