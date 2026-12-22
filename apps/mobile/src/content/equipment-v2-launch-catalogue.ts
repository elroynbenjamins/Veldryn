import {EQ2_SHARED_OFFHAND_RECIPE_CANDIDATES} from './equipment-v2-shared-offhand-recipes';
import type {LaunchPieceTupleV2} from './equipment-v2-launch-preview-types';
import {LAUNCH_PIECES_V2 as DESIGN_PIECES_V2} from './equipment-v2-launch-preview.generated';
import {EQUIPMENT_V2_CLASS_ALT_WEAPONS} from './equipment-v2-catalog';
import {PARTY_EVENT_PIECES,PARTY_EVENT_TIER_WEAR_LEVEL,partyEventSetCatalogueId} from './party-event-equipment';
import {EQ2_DUNGEON_WEAPON_PIECES_V2} from './equipment-v2-dungeon-weapons';
import {EQ2_DUNGEON_ARMOUR_PIECES_V2} from './equipment-v2-dungeon-armour';

/** The launch catalogue plus each class's alternate weapon and the T2/T4 dungeon gear,
 * which together are the list live content uses.
 *
 * The generated file stays the pinned design catalogue of 498 rows. Every class has a second
 * weapon archetype per tier (EQUIPMENT_V2_CLASS_ALT_WEAPONS), authored after that catalogue was
 * pinned, so its rows are derived here from the matching primary weapon: same tier, wear level,
 * profession, gold, XP and materials. Only the name and the authored stat profile differ, and
 * workshopProfileV2 reads the profile straight from the catalogue, so the two variants of a class
 * cost the same and spend the same budget on a different stat identity.
 */
const ALT_BY_CLASS=new Map(EQUIPMENT_V2_CLASS_ALT_WEAPONS.map(w=>[w.classId,w] as const));

const ALT_WEAPON_PIECES_V2:readonly LaunchPieceTupleV2[]=DESIGN_PIECES_V2.flatMap(row=>{
 const [id,name,tier,slot,role,classRestriction,,,acquisition,wearLevel,recipe]=row;
 if(slot!=='weapon'||!classRestriction||!recipe||!id.startsWith('EQ2_WEAPON_T'))return [];
 const alt=ALT_BY_CLASS.get(classRestriction);
 if(!alt)return [];
 // Primary weapon names are "<Tier region> <archetype>"; the alternate keeps the region word.
 const region=name.slice(0,name.indexOf(' '));
 const altRecipe=[recipe[0].replace('EQ2_WEAPON_','EQ2_ALT_WEAPON_'),...recipe.slice(1)] as unknown as typeof recipe;
 return [[
  'EQ2_ALT_WEAPON_T'+tier+'_'+classRestriction,region+' '+alt.name,tier,slot,role,classRestriction,
  null,null,acquisition,wearLevel,altRecipe,
 ] as LaunchPieceTupleV2];
});

/** Candidate release branch only; activation requires the full PR and Edge parity.
 * Legacy item and recipe IDs remain registered for existing copies and reserved jobs.
 */
const SHARED_OFFHAND_PIECES_V2:readonly LaunchPieceTupleV2[]=EQ2_SHARED_OFFHAND_RECIPE_CANDIDATES.map(p=>[
 p.id,p.name,p.tier,'offhand','all',null,null,null,p.tier===5?'craft_candidate':'t1_t4_craft_review',p.wearLevel,p.recipe,p.classRestrictions,
]);
/** Party Event gear: chest drops only, so no recipe. A weapon takes its class's combat role and
 * wear level from the crafted weapon of the same tier; set armour is worn by every class.
 */
const CRAFTED_WEAPON=new Map(DESIGN_PIECES_V2.filter(row=>row[0].startsWith('EQ2_WEAPON_T')&&row[5]).map(row=>[row[2]+':'+row[5],row] as const));
export const PARTY_EVENT_PIECES_V2:readonly LaunchPieceTupleV2[]=PARTY_EVENT_PIECES.map(piece=>[
 piece.id,piece.name,piece.tier,piece.slot,piece.classId?CRAFTED_WEAPON.get(piece.tier+':'+piece.classId)?.[4]??'damage':'all',piece.classId??null,
 piece.setKey?partyEventSetCatalogueId(piece.tier,piece.setKey):null,piece.setName??null,
 'party_event_drop',(piece.classId?CRAFTED_WEAPON.get(piece.tier+':'+piece.classId)?.[9]:null)??PARTY_EVENT_TIER_WEAR_LEVEL[piece.tier],null,
]);
export const LAUNCH_CATALOGUE_PIECES_V2:readonly LaunchPieceTupleV2[]=[...DESIGN_PIECES_V2,...ALT_WEAPON_PIECES_V2,...SHARED_OFFHAND_PIECES_V2,...EQ2_DUNGEON_ARMOUR_PIECES_V2,...EQ2_DUNGEON_WEAPON_PIECES_V2,...PARTY_EVENT_PIECES_V2];
