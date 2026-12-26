import {classSkillsFor} from '../content/class-skills';
import {mealSpeedFactor} from './meal-buffs';
import {classCombatSkillLevelFromXp,classCombatSkillTotalXpAtLevel} from './progression';
import {combatXpProgressV2,combatTotalXpForLevelV2,COMBAT_LEVEL_CAP_V2} from './combat-xp-curve-v2';
import type {CharacterState,ClassId,GameState,RewardBundle} from './types';
/** @deprecated 2.0 always uses balanced; kept for save compat. */
export type TrainingFocus='balanced'|'primary'|'secondary';
export interface ClassSkillState{skillId:string;xp:number;level:number;}
export interface ClassDrills{lastClaimAtMs:number;progressMs:number;focus:TrainingFocus;xpPerDrill:number;}
export const MAX_CLASS_SKILL_XP=classCombatSkillTotalXpAtLevel(100);
export const CLASS_DRILL_BASE_XP=24;
/** The two saved XP banks remain wire-compatible; only their combined total can grow. */
export const MAX_COMBINED_CLASS_XP= combatTotalXpForLevelV2(COMBAT_LEVEL_CAP_V2);
export interface ClassPassiveLegacyV3{version:3;characterId:string;classId:ClassId;originalXp:readonly [number,number];originalFractionalXp:readonly [number,number]}
export function classPassiveLegacyV3(c:CharacterState):ClassPassiveLegacyV3{
 const rows=characterClassSkills(c),prior=c.classPassiveLegacyV3,original=prior?.originalXp;
 const valid=prior?.version===3&&prior.characterId===c.id&&prior.classId===c.classId&&Array.isArray(original)&&original.length===2&&original.every((xp,i)=>Number.isSafeInteger(xp)&&xp>=0&&xp<=rows[i].xp)&&Array.isArray(prior.originalFractionalXp)&&prior.originalFractionalXp.length===2&&prior.originalFractionalXp.every(x=>Number.isFinite(x)&&x>=0&&x<1);
 return valid?prior:{version:3,characterId:c.id,classId:c.classId,originalXp:[rows[0].xp,rows[1].xp],originalFractionalXp:[carryFor(c,rows[0].skillId),carryFor(c,rows[1].skillId)]};
}
export const combinedClassXpRaw=(c:CharacterState)=>characterClassSkills(c).reduce((sum,row)=>sum+row.xp,0);
export const combinedClassXpRoom=(c:CharacterState)=>Math.max(0,MAX_COMBINED_CLASS_XP-combinedClassXpRaw(c));
function carryFor(c:CharacterState,skillId:string){const v=c.classSkillRemainders?.[skillId];return typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(.999999999,v)):0;}
export const normalizeTrainingFocus=(v:unknown):TrainingFocus=>v==='primary'||v==='secondary'?v:'balanced';
export function normalizeClassSkills(id:ClassId,raw:unknown):ClassSkillState[]{
 const rows=Array.isArray(raw)?raw:[];
 return classSkillsFor(id).map(d=>{const entry=rows.find(r=>r?.skillId===d.id);const xp=typeof entry?.xp==='number'&&Number.isFinite(entry.xp)?Math.max(0,Math.min(MAX_CLASS_SKILL_XP,Math.floor(entry.xp))):0;return {skillId:d.id,xp,level:classCombatSkillLevelFromXp(xp)};});
}
export const characterClassSkills=(c:CharacterState)=>normalizeClassSkills(c.classId,c.classSkills);
export function awardCombatClassXp(c:CharacterState,kills:number,perKill:number,_firstFocus?:TrainingFocus,firstMultiplier?:number,averageMultiplier?:number){
 kills=Number.isFinite(kills)?Math.floor(kills):0;
 if(kills<=0||!Number.isFinite(perKill)||perKill<=0)return {character:c,awards:characterClassSkills(c).map(s=>({skillId:s.skillId,xp:0}))};
 const totalPool=kills*perKill;
 const result=awardClassSkillXp(c,totalPool);
 return {character:result.character,awards:result.awards};
}
export function normalizeClassDrills(raw:any):ClassDrills|undefined{
 if(!raw||!Number.isSafeInteger(raw.lastClaimAtMs)||raw.lastClaimAtMs<0)return undefined;
 return {lastClaimAtMs:raw.lastClaimAtMs,progressMs:Math.min(59999,Math.max(0,Math.floor(Number(raw.progressMs)||0))),focus:normalizeTrainingFocus(raw.focus),xpPerDrill:Math.max(CLASS_DRILL_BASE_XP,Math.min(120,Number(raw.xpPerDrill)||CLASS_DRILL_BASE_XP))};
}
/** XP split between the class's [primary, secondary] disciplines for a training focus. */
export function trainingFocusShares(focus:TrainingFocus):readonly [number,number]{
 return focus==='primary'?[.75,.25]:focus==='secondary'?[.25,.75]:[.5,.5];
}
/** Legacy bank shapes and individual carry remain supported. All new credit is
 * constrained by one combined level-60 room; existing excess is never erased. */
export function awardClassSkillXp(c:CharacterState,pool:number,_focus?:TrainingFocus){
 const rows=characterClassSkills(c),room=combinedClassXpRoom(c),oldTotal=combinedClassXpRaw(c),legacy=classPassiveLegacyV3(c);
 if(room===0)return {character:{...c,classPassiveLegacyV3:legacy},awards:rows.map(row=>({skillId:row.skillId,xp:0}))};
 const carry=rows.reduce((sum,row)=>sum+carryFor(c,row.skillId),0),requested=Number.isFinite(pool)?Math.max(0,pool):0;
 const exact=Math.min(room,requested+carry),whole=Math.floor(exact+1e-9),gain=Math.min(room,whole);
 // Odd units alternate by total XP, so chunking cannot favor one old bank.
 const primary=Math.floor(gain/2)+(gain%2&&oldTotal%2===0?1:0),amounts=[primary,gain-primary];
 const remainders=Object.fromEntries(rows.map((row,i)=>[row.skillId,i===0&&gain<room?Math.max(0,exact-whole):0]));
 const classSkills=rows.map((row,i)=>({...row,xp:row.xp+amounts[i],level:classCombatSkillLevelFromXp(row.xp+amounts[i])}));
 return {character:{...c,classPassiveLegacyV3:legacy,classSkills,classSkillRemainders:remainders},awards:rows.map((row,i)=>({skillId:row.skillId,xp:amounts[i]}))};
}
/** Clamp a trusted preview reward again after any downstream XP modifier. */
export function clampClassSkillReward(c:CharacterState,reward:RewardBundle):RewardBundle{
 if(!reward.classSkillXp)return reward;
 const rows=characterClassSkills(c),room=combinedClassXpRoom(c);let left=room;
 const classSkillXp=rows.map(row=>{const amount=reward.classSkillXp!.find(entry=>entry.skillId===row.skillId)?.xp??0;const xp=Math.min(left,Number.isFinite(amount)?Math.max(0,Math.floor(amount)):0);left-=xp;return {skillId:row.skillId,xp};});
 return {...reward,classSkillXp,nextCombatClassSkillRemainders:room===0?c.classSkillRemainders:left===0?Object.fromEntries(rows.map(row=>[row.skillId,0])):reward.nextCombatClassSkillRemainders};
}
/** Class passive bonuses. Primary stats are multipliers (baseline 1).
 * Secondary ratings are fractional bonuses (baseline 0) except classHealing.
 * Keep the caps modest: class identity should not replace gear progression.
 */
export interface ClassSkillEffects{
 attack:number;hp:number;defense:number;accuracy:number;evasion:number;
 haste:number;ward:number;penetration:number;potency:number;classHealing:number;
}
export function classPassiveEffectsFor(classId:ClassId,a:number,b:number):ClassSkillEffects{
 const base:ClassSkillEffects={attack:1,hp:1,defense:1,accuracy:0,evasion:0,haste:0,ward:0,penetration:0,potency:0,classHealing:1};
 switch(classId){
  case 'IRONWARDEN':return {...base,defense:1+.08*a,ward:.05*b};
  case 'BASTION':return {...base,defense:1+.10*a,ward:.06*b};
  case 'DREADGUARD':return {...base,attack:1+.07*a,ward:.05*b};
  case 'DAWNKEEPER':return {...base,attack:1+.04*a,classHealing:1+.10*a,hp:1+.06*b,ward:.04*b};
  case 'WAYFINDER':return {...base,attack:1+.07*a,accuracy:.04*b,haste:.02*b};
  case 'RAVAGER':return {...base,attack:1+.07*a+.02*b,penetration:.05*b};
  case 'HEXWEAVER':return {...base,attack:1+.07*a+.02*b,potency:.05*b};
  case 'KNIFE_DANCER':return {...base,attack:1+.03*a,haste:.04*a,accuracy:.03*b,evasion:.06*b};
  case 'STONECALLER':return {...base,attack:1+.04*a,classHealing:1+.08*a,defense:1+.08*b,ward:.03*b};
 }
 return base;
}
/** Historical formula used only for the already-running old hunt and legacy detail readers. */
export function legacyCharacterClassEffects(c:CharacterState):ClassSkillEffects{
 const [a,b]=characterClassSkills(c).map(row=>(row.level-1)/99);return classPassiveEffectsFor(c.classId,a,b);
}
/** Only visible level progression grants new passive power. Imported veterans keep
 * their exact historical per-discipline floor until the unified curve catches it. */
export function characterClassEffects(c:CharacterState):ClassSkillEffects{
 const fraction=(combinedClassCombatSkillProgress(c).level-1)/(COMBAT_LEVEL_CAP_V2-1);
 const [a,b]=classPassiveLegacyV3(c).originalXp.map(xp=>Math.max(fraction,(classCombatSkillLevelFromXp(xp)-1)/99));
 return classPassiveEffectsFor(c.classId,a,b);
}
/** Legacy rank consumers take an equivalent rank, not a second trainable level.
 * Ceil preserves the old authored 1–100 scale while the visible level is 1–60. */
export function classTechniqueRankV3(c:CharacterState,legacyHunt=false){
 if(legacyHunt)return characterClassSkills(c)[0].level;
 const visible=(combinedClassCombatSkillProgress(c).level-1)/(COMBAT_LEVEL_CAP_V2-1);
 return Math.max(classCombatSkillLevelFromXp(classPassiveLegacyV3(c).originalXp[0]),1+Math.ceil(visible*99-1e-9));
}
/** The old policy is scoped to the precise existing hunt, never a new activity. */
export function isLegacyPassiveHuntV3(state:GameState,targetId:string|undefined){
 return targetId!==undefined&&state.activity?.kind==='combat'&&state.activity.targetId===targetId&&state.activity.classPassivePolicyV3!==3;
}
export function huntClassPassiveEffects(state:GameState,targetId:string|undefined):ClassSkillEffects{
 const c=state.character!;return isLegacyPassiveHuntV3(state,targetId)?legacyCharacterClassEffects(c):characterClassEffects(c);
}
export function settleClassDrills(state:GameState,now:number,capSeconds:number):{state:GameState;reward:RewardBundle}{
 const c=state.character,drill=normalizeClassDrills(c?.classTraining);const empty:RewardBundle={xp:0,gold:0,kills:0,items:[],elapsedSeconds:0};
 if(!c||!drill||!Number.isFinite(now)||now<=drill.lastClaimAtMs)return {state,reward:empty};
 const rawSpeed=mealSpeedFactor(c,'noncombat');
 // speed divides qualifying time below; never let a malformed meal buff produce Infinity/NaN.
 const speed=Number.isFinite(rawSpeed)&&rawSpeed>0?rawSpeed:1;
 const elapsed=Math.min(Math.max(0,Number.isFinite(capSeconds)?capSeconds:0)*1000,now-drill.lastClaimAtMs);
 const total=elapsed*speed+drill.progressMs,actions=Math.floor(total/60000);
 let character=c;const awards:Record<string,number>={};
 const apply=(count:number)=>{if(!count)return;const earned=awardClassSkillXp(character,drill.xpPerDrill*count);character=earned.character;for(const a of earned.awards)awards[a.skillId]=(awards[a.skillId]??0)+a.xp;};
 let completed=combinedClassXpRoom(c)===0?0:Math.min(1,actions);
 apply(completed);
 const remainingToCap=Math.max(0,Math.ceil((combinedClassXpRoom(character)-characterClassSkills(character).reduce((sum,s)=>sum+carryFor(character,s.skillId),0))/drill.xpPerDrill));
 const rest=Math.min(Math.max(0,actions-completed),remainingToCap);
 apply(rest);completed+=rest;
 const capped=combinedClassXpRoom(character)===0;
 character={...character,classTraining:capped?undefined:{...drill,lastClaimAtMs:now,progressMs:Math.floor(total%60000),focus:'balanced'}};
 const qualified=capped?Math.max(0,Math.min(elapsed,(completed*60000-drill.progressMs)/speed)):elapsed;
 return {state:{...state,character},reward:{...empty,elapsedSeconds:Math.floor(elapsed/1000),qualifyingActivitySeconds:Math.floor(qualified/1000),trainingActions:completed,classSkillXp:Object.entries(awards).map(([skillId,xp])=>({skillId,xp}))}};
}

/** One combined Combat level using the 2.0 XP curve (cap 60).
 * Sums both discipline XP banks and maps the total onto the v2 floor table. */
export function combinedClassCombatSkillProgress(c:CharacterState){
 const xp=Math.min(MAX_COMBINED_CLASS_XP,combinedClassXpRaw(c));
 return combatXpProgressV2(xp);
}
