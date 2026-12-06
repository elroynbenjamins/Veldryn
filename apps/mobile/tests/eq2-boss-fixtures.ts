import {EQ2_GEAR_ITEMS} from '../src/content/equipment-v2-items';
import {LAUNCH_PIECES_V2} from '../src/content/equipment-v2-launch-preview.generated';
import {effectiveStats} from '../src/core/game';
import {characterTotalXpAtLevel} from '../src/core/progression';
import type {ClassId,GameState} from '../src/core/types';

const pieceRole=new Map(LAUNCH_PIECES_V2.map(piece=>[piece[0] as string,String(piece[4])]));
/** A full Equipment 2.0 outfit of one tier: the class weapon (and offhand, when the
 * class has one) plus role armour, preferring the role's largest set. */
export function eq2Outfit(classId:ClassId,role:string,tier:number,level:number):Record<string,string>{
 const usable=EQ2_GEAR_ITEMS.filter(item=>item.equipmentTier===tier&&item.requiredLevel<=level&&(item.classRestriction===classId||(!item.classRestriction&&pieceRole.get(item.id)===role.toLowerCase())));
 const bySet=new Map<string,typeof usable>();
 for(const item of usable){const key=item.equipmentSetId??'';bySet.set(key,[...(bySet.get(key)??[]),item]);}
 const sets=[...bySet.entries()].filter(([key])=>key).sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));
 const outfit:Record<string,string>={};
 for(const [,items] of [...sets,['',bySet.get('')??[]] as [string,typeof usable]])for(const item of items)if(!outfit[item.slot])outfit[item.slot]=item.id;
 return outfit;
}
/** Wears the outfit as ordinary Forge copies: common rarity, average stat roll, the given quality. */
export function wearCommon(base:GameState,equipment:Record<string,string>,quality:number,level:number):GameState{
 const c={...base.character!,level,xp:characterTotalXpAtLevel(level),equipment},ids:Record<string,string>={};
 const instances=Object.entries(equipment).map(([slot,itemId])=>{const id=`fixture:${c.id}:${slot}`;ids[slot]=id;
  return {id,itemId,ownerCharacterId:c.id,rarity:'common',quality,statRoll:.5,acquireSource:'craft',sourceReceiptKey:id,createdAtMs:1,enhancement:{rank:0,failures:0,gemIds:[]}};});
 const next={...base,account:{...base.account,craftedGearInstances:instances},character:{...c,equipmentInstanceIds:ids}} as unknown as GameState;
 next.character!.currentHp=effectiveStats(next).hp;
 return next;
}

/** What a character is expected to bring to the Sand Tyrant on top of tier-4 gear:
 * every piece enchanted to +2, a Grade II stat gem in five pieces, and the Oathbound
 * Page (the rare companion earned from the Fallen Knight) at level 10, Bond 3. */
export const SUNSCAR_KIT={enchantRank:2,companionId:'UNIT_006',companionLevel:10,companionBond:3,
 gems:{weapon:'gem:stat_might:g2',chest:'gem:stat_vitality:g2',legs:'gem:stat_vitality:g2',helmet:'gem:stat_iron:g2',boots:'gem:stat_iron:g2'} as Record<string,string>} as const;
export function withSunscarKit(state:GameState):GameState{
 const slotById=new Map(Object.entries(state.character!.equipmentInstanceIds??{}).map(([slot,id])=>[id as string,slot]));
 const instances=(state.account.craftedGearInstances??[]).map(instance=>{
  const gem=SUNSCAR_KIT.gems[slotById.get(instance.id)??''];
  return {...instance,enhancement:{rank:SUNSCAR_KIT.enchantRank,failures:0,gemIds:gem?[gem]:[],...(gem?{statGemId:gem}:{})}};
 });
 const id=SUNSCAR_KIT.companionId;
 const next={...state,
  account:{...state.account,craftedGearInstances:instances,
   unlockedCombatCompanionIds:[...new Set([...(state.account.unlockedCombatCompanionIds??[]),id])],
   combatCompanionProgress:{...(state.account.combatCompanionProgress??{}),[id]:{level:SUNSCAR_KIT.companionLevel,xp:0,ascensionTier:1,bondLevel:SUNSCAR_KIT.companionBond,bondXp:0,bondCurveVersion:2,bondTraitUnlocked:false}}},
  character:{...state.character!,equippedCombatCompanionId:id}} as unknown as GameState;
 next.character!.currentHp=effectiveStats(next).hp;
 return next;
}
