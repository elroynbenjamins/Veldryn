import type {CharacterState,GameState,SkillId} from './types';

// Fast early skill progression; the long grind comes from later levels, mastery and rare goals.
const SKILL_XP_SCALE = 1.6;
// Combat levels use a more long-term curve; earned XP and all profession XP stay unchanged.
// Old combat level 50's cumulative XP now lands at approximately combat level 37.
// This deliberately shortens the legacy curve without turning established mid-game
// characters into early-game characters (legacy level 32 maps to level 25).
const CHARACTER_XP_SCALE = 8.0;
const CHARACTER_XP_EXPONENT = 1.65;
// Class combat disciplines intentionally use the longer combat-only curve.
// Their legacy level-50 XP bank starts at class level 24.
const CLASS_COMBAT_XP_EXPONENT = 2.09;

export function baseXpForNextLevel(level:number):number {
  return Math.floor(90 * Math.pow(level, 1.42) + level * 35);
}
export function skillXpForNextLevel(level:number):number {
  return Math.floor(baseXpForNextLevel(level) * SKILL_XP_SCALE);
}
function gatheringXpMultiplier(level:number):number {
  if(level<=25)return 1;
  if(level<=45)return 1+(level-25)*0.04;
  if(level<=65)return 1.8+(level-45)*0.05;
  if(level<=85)return 2.8+(level-65)*0.035;
  return 3.5;
}
export function gatheringSkillXpForNextLevel(level:number):number {
  return Math.floor(skillXpForNextLevel(level)*gatheringXpMultiplier(level));
}
export function characterXpForNextLevel(level:number):number {
  return Math.floor(90 * Math.pow(level, CHARACTER_XP_EXPONENT) + level * 35) * CHARACTER_XP_SCALE;
}
export function classCombatSkillXpForNextLevel(level:number):number {
  return Math.floor(Math.floor(90 * Math.pow(level, CLASS_COMBAT_XP_EXPONENT) + level * 35) * SKILL_XP_SCALE);
}
/** Reference only: use earned XP to rebase prior combat levels, never overwrite stored XP. */
export function legacyCharacterXpForNextLevel(level:number):number {
  return Math.floor(baseXpForNextLevel(level) * CHARACTER_XP_SCALE);
}
function levelFromXpWith(totalXp:number, need:(l:number)=>number):number {
  let level=1, spent=0;
  while(level<100){const n=need(level); if(spent+n>totalXp)return level; spent+=n; level++;}
  return 100;
}
export function levelFromXp(totalXp:number):number { return levelFromXpWith(totalXp,skillXpForNextLevel); }
export function gatheringLevelFromXp(totalXp:number):number { return levelFromXpWith(totalXp,gatheringSkillXpForNextLevel); }
/** Account-wide Exploration only. Keep character-local legacy XP on the profession curve. */
export function accountExplorationXpMultiplierPercent(level:number):number {
  if(level<=5)return 150;
  if(level<=10)return 150+(level-5)*30;
  if(level<=30)return 300+(level-10)*10;
  if(level<=50)return 500+(level-30)*5;
  return 600;
}
export function accountExplorationXpForNextLevel(level:number):number {
  return Math.floor(skillXpForNextLevel(level)*accountExplorationXpMultiplierPercent(level)/100);
}
export function accountExplorationLevelFromXp(totalXp:number):number {
  return levelFromXpWith(totalXp,accountExplorationXpForNextLevel);
}
export function accountExplorationTotalXpAtLevel(level:number):number {
  return totalXpAtLevelWith(level,accountExplorationXpForNextLevel);
}
export function accountExplorationProgressWithinLevel(totalXp:number,level:number){
  return {current:Math.max(0,totalXp-accountExplorationTotalXpAtLevel(level)),need:accountExplorationXpForNextLevel(level)};
}
export function characterLevelFromXp(totalXp:number):number { return levelFromXpWith(totalXp,characterXpForNextLevel); }
export function classCombatSkillLevelFromXp(totalXp:number):number { return levelFromXpWith(totalXp,classCombatSkillXpForNextLevel); }
export function legacyCharacterLevelFromXp(totalXp:number):number { return levelFromXpWith(totalXp,legacyCharacterXpForNextLevel); }
function totalXpAtLevelWith(level:number,need:(l:number)=>number){let xp=0;for(let l=1;l<level;l++)xp+=need(l);return xp;}
export function totalXpAtLevel(level:number):number{return totalXpAtLevelWith(level,skillXpForNextLevel);}
export function gatheringTotalXpAtLevel(level:number):number{return totalXpAtLevelWith(level,gatheringSkillXpForNextLevel);}
export function characterTotalXpAtLevel(level:number):number{return totalXpAtLevelWith(level,characterXpForNextLevel);}
export function classCombatSkillTotalXpAtLevel(level:number):number{return totalXpAtLevelWith(level,classCombatSkillXpForNextLevel);}
export function legacyCharacterTotalXpAtLevel(level:number):number{return totalXpAtLevelWith(level,legacyCharacterXpForNextLevel);}
export function rebasedCombatLevelFromLegacyLevel(level:number):number{return characterLevelFromXp(legacyCharacterTotalXpAtLevel(level));}
/** A player's earned combat XP is the source of truth; level is a derived read model. */
export function rebaseCombatCharacter<T extends CharacterState>(character:T):T{
  if(!Number.isSafeInteger(character.xp)||character.xp<0)return character;
  const level=characterLevelFromXp(character.xp);
  const classSkills=character.classSkills?.map(skill=>{
    if(!Number.isSafeInteger(skill.xp)||skill.xp<0)return skill;
    const skillLevel=classCombatSkillLevelFromXp(skill.xp);
    return skillLevel===skill.level?skill:{...skill,level:skillLevel};
  });
  const classSkillsChanged=classSkills?.some((skill,index)=>skill!==character.classSkills?.[index])??false;
  return level===character.level&&!classSkillsChanged?character:{...character,level,...(classSkills?{classSkills}: {})};
}
/** Idempotently rebase both the equipped character and parked roster characters. */
export function rebaseCombatGameState(state:GameState):GameState{
  const character=state.character?rebaseCombatCharacter(state.character):null;
  const otherCharacters=state.otherCharacters?.map(entry=>{
    const rebased=rebaseCombatCharacter(entry.character);
    return rebased===entry.character?entry:{...entry,character:rebased};
  });
  if(character===state.character&&(!otherCharacters||otherCharacters.every((entry,index)=>entry===state.otherCharacters?.[index])))return state;
  return {...state,character,otherCharacters};
}
/** Class combat disciplines use a separate, steeper curve from profession XP. */
export function classCombatSkillProgressWithinLevel(totalXp:number,level:number){const floor=classCombatSkillTotalXpAtLevel(level);return{current:Math.max(0,totalXp-floor),need:classCombatSkillXpForNextLevel(level)};}
export function progressWithinLevel(totalXp:number,level:number){const floor=totalXpAtLevel(level);return{current:Math.max(0,totalXp-floor),need:skillXpForNextLevel(level)};}
export function gatheringProgressWithinLevel(totalXp:number,level:number){const floor=gatheringTotalXpAtLevel(level);return{current:Math.max(0,totalXp-floor),need:gatheringSkillXpForNextLevel(level)};}
/** Gathering professions use a steeper curve. Anything that handles "some skill" must pick the curve by id. */
const GATHERING_CURVE_SKILLS:ReadonlySet<string>=new Set<SkillId>(['mining','woodcutting','fishing','herbalism']);
export function skillLevelFromXp(skillId:SkillId,totalXp:number):number{return GATHERING_CURVE_SKILLS.has(skillId)?gatheringLevelFromXp(totalXp):levelFromXp(totalXp);}
export function skillTotalXpAtLevel(skillId:SkillId,level:number):number{return GATHERING_CURVE_SKILLS.has(skillId)?gatheringTotalXpAtLevel(level):totalXpAtLevel(level);}
export function skillProgressWithinLevel(skillId:SkillId,totalXp:number,level:number){return GATHERING_CURVE_SKILLS.has(skillId)?gatheringProgressWithinLevel(totalXp,level):progressWithinLevel(totalXp,level);}
export function characterProgressWithinLevel(totalXp:number,level:number){const floor=characterTotalXpAtLevel(level);return{current:Math.max(0,totalXp-floor),need:characterXpForNextLevel(level)};}
export const XP_SCALING={skill:SKILL_XP_SCALE,character:CHARACTER_XP_SCALE};
