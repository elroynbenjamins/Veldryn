/** 2.0 cutover candidate. Only call inside an authoritative account transaction.
 * Rewards and claimed markers must commit atomically. No client supplied facts. */
import {COMPANION_WEEKLY_CHALLENGES,companionTrialSeasonDefinition} from './content';
import {companionProvingGroundRotation} from './proving-grounds';
import {companionTrialSeasonKey,companionTrialWeekKey} from './trial-season';
import type {CompanionTrialProgress,CompanionProvingGroundState} from './domain';

export const RETIRED_TRIAL_COMMANDS:ReadonlySet<string>=new Set([
 'companion_trial_start','companion_trial_fight','companion_trial_floor','companion_trial_resolve_floor',
 'companion_trial_formation','companion_trial_abandon','companion_monthly',
]);
export function assertCompanionTrialCommandEnabled(type:string){
 if(RETIRED_TRIAL_COMMANDS.has(type))throw Error('companion_trials_retired');
}

export function prepareCompanionTrialRetirement(input:{trialProgress?:CompanionTrialProgress;provingGround?:CompanionProvingGroundState;now:number;hasEventCompanion:boolean;alreadyMigrated?:boolean}){
 if(!Number.isSafeInteger(input.now)||input.now<0)throw Error('invalid_retirement_time');
 let trialProgress=input.trialProgress,provingGround=input.provingGround;
 const reward={gold:0,companionEssence:0,bondstones:0,materials:{} as Record<string,number>,rewardIds:[] as string[]};
 const monthlyClaimIds:string[]=[],weeklyClaimIds:string[]=[];
 const releasedCompanionIds=[...new Set(trialProgress?.season.activeRun?.teamCompanionIds??[])];
 function add(r:{gold:number;companionEssence:number;bondstones:number;materials?:Record<string,number>;rewardIds?:string[]}){
  reward.gold+=r.gold;reward.companionEssence+=r.companionEssence;reward.bondstones+=r.bondstones;
  for(const [id,n] of Object.entries(r.materials??{}))reward.materials[id]=(reward.materials[id]??0)+n;
  reward.rewardIds=[...new Set([...reward.rewardIds,...(r.rewardIds??[])])];
 }
 if(trialProgress){
  const season=trialProgress.season;
  const claims=new Set(season.monthlyChallengeClaims??[]);
  if(!input.alreadyMigrated&&/^\d{4}-(0[1-9]|1[0-2])$/.test(season.seasonKey)&&season.seasonKey<=companionTrialSeasonKey(input.now)){
   const eligible=companionTrialSeasonDefinition(season.seasonKey).specialChallenges;
   for(const id of eligible){
    if(season.monthlyChallengeCompletion?.[id]!==true||claims.has(id))continue;
    const def=COMPANION_WEEKLY_CHALLENGES.find(d=>d.id===id);
    if(!def)continue;
    add(def.rewards);claims.add(id);monthlyClaimIds.push(id);
   }
  }
  trialProgress={...trialProgress,season:{...season,activeRun:undefined,currentFloor:season.checkpointFloor,monthlyChallengeClaims:[...claims]}};
 }
 if(provingGround&&!input.alreadyMigrated&&/^\d{4}-\d{2}-\d{2}$/.test(provingGround.weekKey)&&provingGround.weekKey<=companionTrialWeekKey(input.now)){
  const claimed=new Set(provingGround.claimedIds);
  for(const def of companionProvingGroundRotation(provingGround.weekKey,true)){
   if(!provingGround.completedIds.includes(def.id)||claimed.has(def.id))continue;
   add(def.rewards);claimed.add(def.id);weeklyClaimIds.push(def.id);
   if(input.hasEventCompanion)reward.materials.EVENT_BONDBLOOM=(reward.materials.EVENT_BONDBLOOM??0)+1;
  }
  provingGround={...provingGround,claimedIds:[...claimed]};
 }
 return {trialProgress,provingGround,reward,monthlyClaimIds,weeklyClaimIds,releasedCompanionIds,migrated:true as const};
}
