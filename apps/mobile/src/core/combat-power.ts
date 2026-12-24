import {combatCompanionDef,COMPANION_RARITY_CONFIG} from '../content/combat-companions';
import {earlyLevelBaseStatScale} from './early-level-scaling';
import {CLASSES} from '../content/classes';
import {classScaledPower,classScaledRating} from './class-stat-identity';
import {companionCombatContribution} from './combat-companions';
import {activeCombatPowerReduction} from './combat-power-adjustment';
import {effectiveStats} from './game';
import type {NativeGemStatPreviewV2} from './native-gem-stat-preview-v2';
import type {ConfirmedTreeEffectsV2} from './stat-tree-stat-projection-v2';
import type {ClassId,GameState} from './types';
import {characterLevelFromXp,legacyCharacterLevelFromXp} from './progression';

export type CombatPowerBreakdownRow={id:'base'|'build'|'passives'|'stat_tree'|'allocation'|'companion'|'adjustment';label:string;value:number;detail:string};

export const MAX_COMPANION_COMBAT_POWER_SHARE=.18;

/** Reweight the displayed Combat Power split without changing its total.
 * This is rating attribution only: companion combat effects and expedition
 * Team Power use separate calculations and must not be nerfed here. */
export function redistributeCompanionCombatPower(personal:number,companion:number){
  const total=personal+companion;
  const reweightedCompanion=Math.min(companion,Math.floor(total*MAX_COMPANION_COMBAT_POWER_SHARE));
  const reallocated=companion-reweightedCompanion;
  return {total,player:personal+reallocated,companion:reweightedCompanion,reallocated};
}

/** The rebased Combat Level is numerically lower than the legacy one for the same
 * XP bank (legacy 50 -> 37, legacy 100 -> 70). The rating now reads that new
 * curve directly instead of the legacy level, so the level term is weighted back
 * up and the whole score gets a small boost: no established character loses
 * rating, and the band sits slightly higher than it did before. */
const COMBAT_POWER_LEVEL_WEIGHT=17;
const COMBAT_POWER_BOOST=1.04;
const statScore=(stats:{hp:number;attack:number;defense:number;power?:number;critChance?:number;critMultiplier?:number;accuracy?:number;evasion?:number;haste?:number;armor?:number;ward?:number;tenacity?:number;potency?:number;penetration?:number;classHealing?:number},level:number,classId:ClassId)=>Math.max(0,Math.round(COMBAT_POWER_BOOST*(
  // Per-class primary-stat weighting: the rating must value the stats a class
  // actually fights with, or it understates every Tank build. See CLASS_COMBAT_SCALING.
  classScaledRating(classId,stats.attack,stats.defense,stats.hp)+(stats.power??0)*4+level*COMBAT_POWER_LEVEL_WEIGHT+
  (stats.critChance??0)*220+(stats.critMultiplier??1.5)*18+(stats.accuracy??.84)*45+
  (stats.evasion??.04)*50+(stats.haste??.05)*150+
  (stats.armor??0)*110+(stats.ward??0)*140+(stats.tenacity??0)*60+
  (stats.potency??0)*80+(stats.penetration??0)*135+Math.max(0,(stats.classHealing??1)-1)*80),
));

/** A readable build comparison score, not a replacement for encounter damage simulation.
 * Stat rows are exact marginal projections; the personal-weighting row explicitly
 * shows any companion rating redistribution, preserving the same total score. */
export function combatPowerRating(state:GameState,confirmedTree?:ConfirmedTreeEffectsV2,nativeGemPreview?:NativeGemStatPreviewV2){
  const character=state.character;
  if(!character)return {total:0,unadjustedTotal:0,player:0,companion:0,rows:[] as CombatPowerBreakdownRow[]};
  // Combat Level follows the rebased curve here too; the weight and boost above keep the rating from dropping.
  const powerLevel=Number.isSafeInteger(character.xp)&&character.xp>=0?characterLevelFromXp(character.xp):Math.max(1,character.level);
  const stats=effectiveStats(state,confirmedTree,undefined,nativeGemPreview),player=statScore(stats,powerLevel,character.classId);
  const beforeTree=confirmedTree?statScore(effectiveStats(state,undefined,undefined,nativeGemPreview),powerLevel,character.classId):player;
  const role=CLASSES.find(def=>def.id===character.classId)?.role;
  const baseScale=earlyLevelBaseStatScale(character.level),baseHp=Math.ceil(character.hp*baseScale),baseAttack=character.attack*baseScale,baseDefense=character.defense*baseScale;
  const base=statScore({
    hp:baseHp,attack:baseAttack,defense:baseDefense,
    // Match the derived Power term in effectiveStats; keep the rebased rating level weight separate.
    power:Math.round(classScaledPower(character.classId,baseAttack,baseDefense,baseHp)+legacyCharacterLevelFromXp(character.xp)*2.5),
    critChance:role==='Damage'?.10:.05,critMultiplier:1.5,
    accuracy:.84,evasion:role==='Damage'?.07:.04,haste:.05,
  },powerLevel,character.classId);
  // Project the same character without equipment. This preserves genuine
  // class/Faith/permanent effects while removing gear, sets and all socket
  // gems. Differences telescope to the exact displayed player rating.
  const unequipped:GameState={...state,character:{...character,equipment:{},equipmentInstanceIds:{}}};
  const withoutGear=statScore(effectiveStats(unequipped),powerLevel,character.classId);
  const build=beforeTree-withoutGear;
  const passive=withoutGear-base;
  const id=character.equippedCombatCompanionId,def=id?combatCompanionDef(id):undefined,progress=id?state.account.combatCompanionProgress?.[id]:undefined;
  const contribution=companionCombatContribution(state);
  const rawCompanion=def&&progress
    ?Math.round((def.baseStats.power*18+def.baseStats.defense*10+def.baseStats.hp*.3)*(1+(progress.level-1)*.025+progress.ascensionTier*.1+progress.bondLevel*.01)*COMPANION_RARITY_CONFIG[def.rarity].targetPowerMultiplier+player*contribution.contributionPct)
    :0;
  const rating=redistributeCompanionCombatPower(player,rawCompanion);
  const rows:CombatPowerBreakdownRow[]=[
    {id:'base',label:'Class base',value:base,detail:`Level ${character.level} base stats`},
    {id:'build',label:'Gear, sets & gems',value:build,detail:'Equipped stat gains and build effects'},
    {id:'passives',label:'Other character bonuses',value:passive,detail:'Class training, Faith, preparation and permanent boosts'},
  ];
  if(confirmedTree&&Object.values(confirmedTree).some(value=>value!==0))rows.push({id:'stat_tree',label:'Stat Tree',value:player-beforeTree,detail:'Confirmed active-build stat contribution; conditional combat effects not rated separately'});
  if(rating.reallocated>0)rows.push({id:'allocation',label:'Personal power weighting',value:rating.reallocated,detail:'Combat Power shifted from the companion rating; actual stats and effects are unchanged'});
  rows.push({id:'companion',label:'Combat companion',value:rating.companion,detail:def&&progress?`${def.name} · Lv. ${progress.level} · Bond ${progress.bondLevel}`:'No combat companion equipped'});
  // Rating-only server adjustment. Real stats are untouched, and unadjustedTotal
  // stays available for the few places that turn the rating into combat strength.
  const reduction=Math.min(rating.total,activeCombatPowerReduction(state)),total=rating.total-reduction;
  if(reduction>0)rows.push({id:'adjustment',label:'Temporary adjustment',value:-reduction,detail:'Temporary Combat Power change; actual stats and effects are unchanged'});
  const companion=Math.min(rating.companion,total);
  return {total,unadjustedTotal:rating.total,player:total-companion,companion,rows};
}

/** Combat Power is already an integer rating; never apply displayStat's legacy stat multiplier. */
export function signedCombatPower(delta:number,language?:string):string{
 return (delta>=0?'+':'')+delta.toLocaleString(language);
}
