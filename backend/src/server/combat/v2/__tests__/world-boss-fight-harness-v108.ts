/**
 * Hidden QA harness: World Boss attempts for on-band fixture characters
 * (class, specialization, preparation grade), never real saves. The fight is
 * the production module `world-boss-fight-v109`; the characters are compiled
 * under the real World Boss combat policy (V111) by the same snapshot path a
 * saved character takes.
 */
import type {WorldBossWarCampLevelsV11} from '../../world-boss-war-camp-v11';
import type {ClassIdV2} from '../build-contract';
import type {WorldBossReviewId,WorldBossReviewPhase} from '../world-boss-authored-review';
import type {WorldBossReviewTactic} from '../world-boss-preparation-review';
import {fightWorldBossRosterV109,type WorldBossCompiledCharacterV109} from '../world-boss-fight-v109';
import {fixtureCharacterV111} from './world-boss-roster-fixture-v111';

const HERO_NAMES:Readonly<Partial<Record<ClassIdV2,string>>>={IRONWARDEN:'Aldric',WAYFINDER:'Sera',STONECALLER:'Ilsa',RAVAGER:'Brannoc',HEXWEAVER:'Vex'};
/** grade 0: common, quality 50. grade 1: rare, quality 75, one 3 % affix per piece. */
export interface HarnessMemberV108{readonly classId:ClassIdV2;readonly spec:0|1;readonly grade:0|1;}
export interface HarnessFightInputV108{
 readonly bossId:WorldBossReviewId;readonly phase:WorldBossReviewPhase;
 readonly members:readonly HarnessMemberV108[];
 readonly seed:string;
 readonly accountId?:string;readonly eventId?:string;readonly attempt?:number;
 readonly tactic?:WorldBossReviewTactic;
 readonly camp?:WorldBossWarCampLevelsV11;
 /** Balance sweeps only. The season runtime never passes this. */
 readonly pressure?:number;
 readonly durationMs?:number;
 readonly guardMax?:number;
}
const cache=new Map<string,WorldBossCompiledCharacterV109>();
/** Fixture characters compiled the way a real roster source hands characters over. */
export function harnessCharactersV108(bossId:WorldBossReviewId,members:readonly HarnessMemberV108[],accountId:string):WorldBossCompiledCharacterV109[]{
 if(members.length<1||members.length>3||new Set(members.map(m=>m.classId)).size!==members.length)
  throw Error('world_boss_v108_harness_roster');
 return members.map(m=>{
  const key=[bossId,m.classId,m.spec,m.grade,accountId].join('|');
  let hit=cache.get(key);
  if(!hit){hit=fixtureCharacterV111({...m,bossId,accountId,name:HERO_NAMES[m.classId]});cache.set(key,hit);}
  return hit;
 });
}
export const harnessFightInputV108=(input:HarnessFightInputV108)=>{
 const accountId=input.accountId??'QA_WB108_ACCOUNT';
 return {bossId:input.bossId,phase:input.phase,seed:input.seed,accountId,eventId:input.eventId??'QA_WB108_EVENT',
  attempt:input.attempt??1,reservationId:'QA_WB108_RESERVATION',tactic:input.tactic,camp:input.camp,pressure:input.pressure,
  durationMs:input.durationMs,guardMax:input.guardMax,characters:harnessCharactersV108(input.bossId,input.members,accountId)};
};
export function fightWorldBossV108(input:HarnessFightInputV108){
 return fightWorldBossRosterV109(harnessFightInputV108(input));
}
export type HarnessFightV108=ReturnType<typeof fightWorldBossV108>;
