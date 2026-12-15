/** Bounded nonpaying multi-encounter replay of the ordinary hunt planner.
 * A plan is created once at the encounter boundary, and held until its
 * final strike. Partial advances consume only the elapsed strikes/procs.
 * The projected offensive checkpoint becomes authoritative for this
 * REVIEW cursor only after the actual lethal hit. No save/claim writes.
 * Fixed environment, no candy time warping, preparation depletion,
 * incoming HP, food or support settlement in this offensive comparison.
 */
import {regionalHuntPlan,regionalHuntSetPlanReview23,type RegionalHuntOptions,type RegionalHuntPlan} from './ordinary-hunt';
import {freshHuntOffensiveCheckpoint23,type HuntOffensiveCheckpoint23,type HuntOffensiveSet23,type HuntSetProc23} from './party-hunt-reactive-review-23';
const VERSION='party-hunt-session-23-review' as const;
interface FrozenEncounter {
 readonly startMs:number;
 readonly plan:RegionalHuntPlan;
 readonly procs:readonly HuntSetProc23[];
 readonly nextCheckpoint:HuntOffensiveCheckpoint23|null;
}
export interface HuntSessionReview23{
 readonly version:typeof VERSION;
 readonly startMs:number;
 readonly throughMs:number;
 readonly options:RegionalHuntOptions;
 readonly seedPrefix:string;
 readonly firstIndex:number;
 readonly completed:number;
 readonly setId:HuntOffensiveSet23|null;
 readonly checkpoint:HuntOffensiveCheckpoint23|null;
 readonly encounter:FrozenEncounter|null;
 readonly strikeCursor:number;
 readonly procCursor:number;
 readonly enemyHp:number;
 readonly enemySwings:number;
 readonly totalProcs:number;
}
function fail(reason:string):never{throw Error('party_hunt_session_23_'+reason);}
function time(v:number){if(!Number.isSafeInteger(v)||v<0)fail('invalid_time');}
const maxHp=(o:RegionalHuntOptions)=>Math.max(1,Math.ceil(o.monsterHp));
const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x)) as T;
export function beginHuntSessionReview23(options:RegionalHuntOptions,startMs:number,setId:HuntOffensiveSet23|null):HuntSessionReview23{
 time(startMs);
 if(!options.compactSkills||!Number.isFinite(options.monsterHp)||options.monsterHp<=0)fail('invalid_options');
 const match=/^(.*:)(\d+)$/.exec(options.seed);
 if(!match||!Number.isSafeInteger(Number(match[2])))fail('invalid_encounter_seed');
 const fixed=clone(options);
 return {version:VERSION,startMs,throughMs:startMs,options:fixed,seedPrefix:match[1],firstIndex:Number(match[2]),
  completed:0,setId,checkpoint:setId?freshHuntOffensiveCheckpoint23(setId,startMs):null,
  encounter:null,strikeCursor:0,procCursor:0,enemyHp:maxHp(fixed),enemySwings:0,totalProcs:0};
}
function freezeEncounter(s:HuntSessionReview23):FrozenEncounter{
 const index=s.firstIndex+s.completed;
 if(!Number.isSafeInteger(index))fail('invalid_encounter_index');
 const options={...s.options,seed:s.seedPrefix+index};
 if(s.setId!==null){
  if(!s.checkpoint)fail('missing_offensive_checkpoint');
  const r=regionalHuntSetPlanReview23(options,{setId:s.setId,elite:false},{startMs:s.throughMs,checkpoint:s.checkpoint});
  return {startMs:s.throughMs,plan:r.plan,procs:r.procs,nextCheckpoint:r.nextCheckpoint};
 }
 return {startMs:s.throughMs,plan:regionalHuntPlan(options),procs:[],nextCheckpoint:null};
}
/** Cursor is an internal in-process review value, not trusted client JSON.
 * The 5 minute / 128 encounter bound makes comparisons cheap and finite.
 * A single advance can stop partway through a fight without replanning it. */
export function advanceHuntSessionReview23(previous:HuntSessionReview23,throughMs:number){
 time(throughMs);
 if(previous.version!==VERSION||throughMs<previous.throughMs||throughMs-previous.startMs>300000)fail('invalid_review_window');
 let s={...previous};
 const emitted:HuntSetProc23[]=[];
 while(s.throughMs<throughMs){
  if(s.completed>=128)fail('encounter_bound');
  const e=s.encounter??freezeEncounter(s),finish=e.startMs+Math.round(e.plan.cycleSeconds*1000);
  if(finish<=e.startMs||s.throughMs<e.startMs||s.throughMs>=finish)fail('invalid_frozen_encounter');
  const until=Math.min(throughMs,finish);
  let hp=s.enemyHp,swings=s.enemySwings,i=s.strikeCursor,j=s.procCursor;
  while(i<e.plan.strikes.length&&e.startMs+Math.round(e.plan.strikes[i].atSeconds*1000)<=until){
   const hit=e.plan.strikes[i++];
   if(hit.actor==='player')hp=Math.max(0,hp-hit.damage);
   else swings++;
  }
  while(j<e.procs.length&&e.procs[j].atMs<=until)emitted.push(e.procs[j++]);
  s={...s,throughMs:until,encounter:e,strikeCursor:i,procCursor:j,enemyHp:hp,enemySwings:swings,
   totalProcs:s.totalProcs+j-s.procCursor};
  if(until===finish){
   if(hp>1e-6||i!==e.plan.strikes.length||j!==e.procs.length||
    (e.nextCheckpoint!==null&&e.nextCheckpoint.throughMs!==finish))fail('incomplete_lethal_boundary');
   s={...s,completed:s.completed+1,checkpoint:e.nextCheckpoint,encounter:null,strikeCursor:0,procCursor:0,enemyHp:maxHp(s.options)};
  }
 }
 return {cursor:s,procs:emitted,reviewOnly:true as const};
}
export function summarizeHuntSessionReview23(s:HuntSessionReview23){
 return {throughMs:s.throughMs,completed:s.completed,enemySwings:s.enemySwings,enemyHp:s.enemyHp,
  elapsedMs:s.throughMs-s.startMs,totalProcs:s.totalProcs,partialEncounter:s.encounter!==null,
  committedCheckpoint:s.checkpoint};
}
