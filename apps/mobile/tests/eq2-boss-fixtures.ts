import {EQ2_GEAR_ITEMS} from '../src/content/equipment-v2-items';
import {LAUNCH_PIECES_V2} from '../src/content/equipment-v2-launch-preview.generated';
import {EQ2_DUNGEON_ARMOUR_PIECES_V2} from '../src/content/equipment-v2-dungeon-armour';
import {EQ2_DUNGEON_WEAPON_PIECES_V2} from '../src/content/equipment-v2-dungeon-weapons';
import {isEq2DungeonPiece} from '../src/content/equipment-v2-ids';
import {effectiveStats} from '../src/core/game';
import {characterTotalXpAtLevel} from '../src/core/progression';
import type {ClassId,GameState} from '../src/core/types';

const pieceRole=new Map(LAUNCH_PIECES_V2.map(piece=>[piece[0] as string,String(piece[4])]));
// Dungeon drops are deliberately stronger than Forge gear of the same tier, so they
// must not stand in for the ordinary copies the boss win-rate targets describe.
const dungeonDrops=new Set([...LAUNCH_PIECES_V2,...EQ2_DUNGEON_ARMOUR_PIECES_V2,...EQ2_DUNGEON_WEAPON_PIECES_V2].filter(piece=>isEq2DungeonPiece(piece[8])).map(piece=>piece[0] as string));
/** A full Equipment 2.0 outfit of one tier: the class weapon (and offhand, when the
 * class has one) plus role armour, preferring the role's largest set. Forge gear only. */
export function eq2Outfit(classId:ClassId,role:string,tier:number,level:number):Record<string,string>{
 const usable=EQ2_GEAR_ITEMS.filter(item=>!dungeonDrops.has(item.id)&&!item.id.startsWith('EQ2_PARTY_')&&item.equipmentTier===tier&&item.requiredLevel<=level&&(item.classRestriction===classId||(!item.classRestriction&&pieceRole.get(item.id)===role.toLowerCase())));
 const bySet=new Map<string,typeof usable>();
 for(const item of usable){const key=item.equipmentSetId??'';bySet.set(key,[...(bySet.get(key)??[]),item]);}
 const sets=[...bySet.entries()].filter(([key])=>key).sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));
 const outfit:Record<string,string>={};
 for(const [,items] of [...sets,['',bySet.get('')??[]] as [string,typeof usable]])for(const item of items)if(!outfit[item.slot])outfit[item.slot]=item.id;
 return outfit;
}
/** Wears the outfit as Forge copies of the given rarity: average stat roll, the given
 * quality. The Frost Wyrm ladder needs rungs above common, and rarity and quality are
 * one scale here: a step from common to rare is worth exactly one quality doubling, so
 * rare Q50 and common Q100 are the same square, and uncommon sits between them. */
export function wearRarity(base:GameState,equipment:Record<string,string>,rarity:string,quality:number,level:number):GameState{
 const c={...base.character!,level,xp:characterTotalXpAtLevel(level),equipment},ids:Record<string,string>={};
 const instances=Object.entries(equipment).map(([slot,itemId])=>{const id=`fixture:${c.id}:${slot}`;ids[slot]=id;
  return {id,itemId,ownerCharacterId:c.id,rarity,quality,statRoll:.5,acquireSource:'craft',sourceReceiptKey:id,createdAtMs:1,enhancement:{rank:0,failures:0,gemIds:[]}};});
 const next={...base,account:{...base.account,craftedGearInstances:instances},character:{...c,equipmentInstanceIds:ids}} as unknown as GameState;
 next.character!.currentHp=effectiveStats(next).hp;
 return next;
}

/** Wears the outfit as ordinary Forge copies: common rarity, the given quality. */
export function wearCommon(base:GameState,equipment:Record<string,string>,quality:number,level:number):GameState{return wearRarity(base,equipment,'common',quality,level);}

/** What a character is expected to bring to the Sand Tyrant on top of tier-4 gear:
 * every piece enchanted to +2, a Grade II stat gem in five pieces, and the Oathbound
 * Page (the rare companion earned from the Fallen Knight) at level 10, Bond 3. */
export const SUNSCAR_KIT={enchantRank:2,companionId:'UNIT_006',companionLevel:10,companionBond:3,
 gems:{weapon:'gem:stat_might:g2',chest:'gem:stat_vitality:g2',legs:'gem:stat_vitality:g2',helmet:'gem:stat_iron:g2',boots:'gem:stat_iron:g2'} as Record<string,string>} as const;
export function withSunscarKit(state:GameState):GameState{return withBossKit(state,SUNSCAR_KIT);}

/** What a character is expected to bring to the Frost Wyrm on top of tier-5 gear:
 * every piece enchanted to +3, a Grade III stat gem in five pieces, and the Rime Wolf
 * Pup (the Frostmarch companion earned from Frostwolf mastery) at level 25, Bond 5 —
 * the same reference preparation the server's Frostmarch balance profile names. */
export const FROSTMARCH_KIT={enchantRank:3,companionId:'UNIT_017',companionLevel:25,companionBond:5,
 gems:{weapon:'gem:stat_might:g3',chest:'gem:stat_vitality:g3',legs:'gem:stat_vitality:g3',helmet:'gem:stat_iron:g3',boots:'gem:stat_iron:g3'} as Record<string,string>} as const;
export function withFrostmarchKit(state:GameState):GameState{return withBossKit(state,FROSTMARCH_KIT);}

interface BossKit{enchantRank:number;companionId:string;companionLevel:number;companionBond:number;gems:Record<string,string>}
function withBossKit(state:GameState,kit:BossKit):GameState{
 const slotById=new Map(Object.entries(state.character!.equipmentInstanceIds??{}).map(([slot,id])=>[id as string,slot]));
 const instances=(state.account.craftedGearInstances??[]).map(instance=>{
  const gem=kit.gems[slotById.get(instance.id)??''];
  return {...instance,enhancement:{rank:kit.enchantRank,failures:0,gemIds:gem?[gem]:[],...(gem?{statGemId:gem}:{})}};
 });
 const id=kit.companionId;
 const next={...state,
  account:{...state.account,craftedGearInstances:instances,
   unlockedCombatCompanionIds:[...new Set([...(state.account.unlockedCombatCompanionIds??[]),id])],
   combatCompanionProgress:{...(state.account.combatCompanionProgress??{}),[id]:{level:kit.companionLevel,xp:0,ascensionTier:1,bondLevel:kit.companionBond,bondXp:0,bondCurveVersion:2,bondTraitUnlocked:false}}},
  character:{...state.character!,equippedCombatCompanionId:id}} as unknown as GameState;
 next.character!.currentHp=effectiveStats(next).hp;
 return next;
}
