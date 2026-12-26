import {accountExplorationProgress} from './account-exploration-progress';
import {accountEnchantingProgress} from './account-enchanting-progress';
import type {GameState,CharacterState,SkillState} from './types';
import {combinedClassCombatSkillProgress} from './class-skills';
import {CLASSES} from '../content/classes';
import {WORLD_ZONES,worldZoneInDevelopment} from '../content/world-map';
import {levelFromXp,gatheringLevelFromXp,accountExplorationLevelFromXp} from './progression';
import {snapshotCharacterWorldProgress,restoreCharacterWorldProgress} from './character-world-progress';
import {restoreCumulativeMonsterUnlocks,regionTravelLockReason} from './world-navigation';
import {ensurePersonalSeasonalState,personalSeasonalAccountView} from './personal-seasonal-state';
/** New accounts recruit one Tank, one Damage and one Support in any order. */
export const MAX_NEW_ACCOUNT_CHARACTERS=3;
// Third character requires 650 total account skill levels; previously earned slots remain unlocked.
export const CHARACTER_SLOT_THRESHOLDS=[0,250,650] as const;
export type AccountCharacterRole=(typeof CLASSES)[number]['role'];
export const REGION_AFK_MILESTONES=['SUNSCAR','FROSTMARCH','ASHLANDS'] as const;
export type RegionAfkMilestone=(typeof REGION_AFK_MILESTONES)[number];
// Hunting is retired; only the current profession roster and one combined Combat skill count.
const ENABLED_SKILLS=new Set(['mining','woodcutting','fishing','smithing','cooking','herbalism','alchemy','exploration','tailoring','enchanting','faith','forge']);
const GATHERING_SKILLS=new Set(['mining','woodcutting','fishing','herbalism']);
const safeLevel=(row:{xp?:number;skillId?:string}|null|undefined)=>typeof row?.xp==='number'&&Number.isFinite(row.xp)&&row.xp>=0?(GATHERING_SKILLS.has(row.skillId??'')?gatheringLevelFromXp(row.xp):levelFromXp(row.xp)):1;
export function characterSkillTotal(skills:SkillState[],character?:CharacterState|null){
 const ordinary=new Set<string>();let total=0;
 for(const s of skills){if(ENABLED_SKILLS.has(s.skillId)&&!ordinary.has(s.skillId)){ordinary.add(s.skillId);total+=safeLevel(s);}}
 if(character)total+=combinedClassCombatSkillProgress(character).level;
 return total;
}
/** Single roster total used by the UI and trusted roster creation. Until an
 * authoritative account migration exists, retain legacy personal skill credit.
 * After migration never count historical mirrors, even on parked characters. */
export function accountSkillLevel(state:GameState){
 if(!state.character)return 0;
 const exploration=accountExplorationProgress(state);
 const enchanting=accountEnchantingProgress(state);
 const faith=state.account.faithProgress;
 const sharedFaith=faith?.version===1&&Number.isSafeInteger(faith.earnedXp)&&faith.earnedXp>=0?faith:undefined;
 const personal=(skills:SkillState[],character:CharacterState)=>characterSkillTotal(skills.filter(s=>!(exploration&&s.skillId==='exploration')&&!(enchanting&&s.skillId==='enchanting')&&!(sharedFaith&&s.skillId==='faith')),character);
 let total=personal(state.skills,state.character);
 for(const entry of state.otherCharacters??[])total+=personal(entry.skills,entry.character);
 if(exploration)total+=accountExplorationLevelFromXp(exploration.xp);
 if(enchanting)total+=safeLevel({xp:enchanting.xp});
 if(sharedFaith)total+=safeLevel({xp:sharedFaith.earnedXp});
 return total;
}
export function accountCharacters(state:GameState){return [{character:state.character!},...(state.otherCharacters??[])].filter(entry=>entry.character);}
export function occupiedCharacterRoles(state:GameState):AccountCharacterRole[]{
 const occupied=new Set(accountCharacters(state).map(entry=>CLASSES.find(def=>def.id===entry.character.classId)?.role).filter((role):role is AccountCharacterRole=>!!role));
 return (['Tank','Damage','Support'] as const).filter(role=>occupied.has(role));
}
export function unlockedCharacterSlots(state:GameState){
 const saved=Number(state.account.unlockedCharacterSlots??0),earned=Number.isFinite(saved)?Math.max(0,Math.floor(saved)):0;
 const shared=accountExplorationProgress(state);
 const slotTotal=accountSkillLevel(state);
 const threshold=CHARACTER_SLOT_THRESHOLDS.filter(n=>n<=slotTotal).length;
 // Existing four/five-character rosters remain readable and switchable; no NEW slot opens beyond three.
 return Math.min(5,Math.max(accountCharacters(state).length,shared?.retainedSlots??1,Math.min(MAX_NEW_ACCOUNT_CHARACTERS,Math.max(1,earned,threshold))));
}
const MILESTONE_ZONE_ID:Record<string,string>={SUNSCAR:'SAFFRON_GATE',FROSTMARCH:'THAWGATE'};
/** Per-character travel proofs count account-wide, and earned region milestones stay earned across deletion and switching. */
export function accountRegionAfkUnlocked(state:GameState,id:RegionAfkMilestone):boolean{
 const zoneId=MILESTONE_ZONE_ID[id]??id;
 const zone=WORLD_ZONES.find(row=>row.id===zoneId);
 if(!zone||worldZoneInDevelopment(zone))return false;
 if(state.account.earnedAfkRegionIds?.includes(id))return true;
 const targetIndex=WORLD_ZONES.findIndex(row=>row.id===zoneId);
 const roster=[{character:state.character,currentRegionId:state.currentRegionId,defeatedBossIds:state.defeatedBossIds,exploredRouteIds:state.exploredRouteIds},...(state.otherCharacters??[])];
 return roster.some(entry=>{
  if(!entry.character)return false;
  const visitedIndex=WORLD_ZONES.findIndex(row=>row.id===entry.currentRegionId);
  if(visitedIndex>=targetIndex&&!worldZoneInDevelopment(WORLD_ZONES[visitedIndex]))return true;
  const personal={...state,character:entry.character,defeatedBossIds:entry.defeatedBossIds??[],exploredRouteIds:entry.exploredRouteIds??[]};
  return !regionTravelLockReason(personal,zone);
 });
}
export function recordAccountProgress(state:GameState){
 const slots=unlockedCharacterSlots(state);
 const regions=REGION_AFK_MILESTONES.filter(id=>accountRegionAfkUnlocked(state,id));
 // The former fourth-character Forge reward is retained as an independent 1,050 account-skill milestone.
 const forgeMastery1050Earned=state.account.forgeMastery1050Earned===true||Number(state.account.unlockedCharacterSlots??0)>=4||accountSkillLevel(state)>=1050;
 return {...state,account:{...state.account,unlockedCharacterSlots:slots,forgeMastery1050Earned,earnedAfkRegionIds:[...regions]}};
}
export function characterCreationError(state:GameState){
 if(!state.character)return undefined;
 const count=accountCharacters(state).length;
 if(count>=MAX_NEW_ACCOUNT_CHARACTERS)return 'Maximum 3 characters: one Tank, one Damage and one Support.';
 if(count>=unlockedCharacterSlots(state))return `Requires ${CHARACTER_SLOT_THRESHOLDS[count]} account skill levels to unlock the next character slot.`;
 return undefined;
}
/** Persistent account-wide creation attention, derived from the exact roster gate.
 * No acknowledgement flag: the ready slot remains available until actually filled. */
export function readyCharacterSlot(state:GameState):number|undefined{
 if(!state.character||characterCreationError(state))return undefined;
 return accountCharacters(state).length+1;
}
export function projectCharacter(state:GameState,id:string){
 state=restoreCumulativeMonsterUnlocks(ensurePersonalSeasonalState(state));
 if(state.character?.id===id)return state;
 const index=(state.otherCharacters??[]).findIndex(x=>x.character.id===id);if(index<0)throw new Error('Character is not owned.');
 const active={character:structuredClone(state.character!),inventory:structuredClone(state.inventory),overflow:structuredClone(state.overflow),activity:structuredClone(state.activity),skills:structuredClone(state.skills),quests:structuredClone(state.quests),currentRegionId:state.currentRegionId,...snapshotCharacterWorldProgress(state)};
 const target=state.otherCharacters![index];const rest=state.otherCharacters!.slice();rest[index]=active;
 return restoreCumulativeMonsterUnlocks({...state,...restoreCharacterWorldProgress(target),character:target.character,inventory:target.inventory,overflow:target.overflow,activity:target.activity,skills:target.skills,quests:target.quests,currentRegionId:target.currentRegionId,otherCharacters:rest,account:personalSeasonalAccountView(state.account,target.character)});
}
