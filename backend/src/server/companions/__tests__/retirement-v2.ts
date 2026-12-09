import {prepareCompanionTrialRetirement,assertCompanionTrialCommandEnabled,RETIRED_TRIAL_COMMANDS} from '../retirement-v2';
import {COMPANION_WEEKLY_CHALLENGES,COMPANION_SPECIAL_CHALLENGES,companionTrialSeasonDefinition} from '../content';
import {companionProvingGroundRotation,activeCompanionProvingGroundChallenges} from '../proving-grounds';
import {newCompanionTrialSeasonState,newCompanionTrialLifetimeStats,companionTrialWeekKey} from '../trial-season';
import {companionUnlockRequirementProgress} from '../progression-v2';
import type {CompanionTrialProgress,CompanionProvingGroundState,CompanionUnlockFacts} from '../domain';
const ok=(v:unknown,m:string)=>{if(!v)throw Error(m)};
const eq=(a:unknown,b:unknown,m:string)=>ok(JSON.stringify(a)===JSON.stringify(b),m+' '+JSON.stringify(a)+' != '+JSON.stringify(b));
const now=Date.UTC(2026,11,4),seasonKey='2026-12',weekKey=companionTrialWeekKey(now);
const featured=companionTrialSeasonDefinition(seasonKey).specialChallenges;
const monthly=COMPANION_WEEKLY_CHALLENGES.find(d=>d.id===featured[0])!;
ok(monthly,'missing fixture monthly reward');
const legacy=companionProvingGroundRotation(weekKey,true);
const weekly=legacy[0];
const p:CompanionTrialProgress={season:{...newCompanionTrialSeasonState(seasonKey),currentFloor:21,checkpointFloor:21,currentSeasonHighestFloor:20,firstClearFloors:[20],monthlyChallengeCompletion:{[monthly.id]:true,UNKNOWN:true},monthlyChallengeClaims:[],activeRun:{runId:'old',seasonKey,teamCompanionIds:['UNIT_001','UNIT_002','UNIT_003'],startedAt:new Date(now-1000).toISOString(),contentVersion:'1',currentFloor:21,startFloor:1,seed:'fixture',restrictionIds:[]}},lifetime:{...newCompanionTrialLifetimeStats(),lifetimeHighestFloor:20},archive:[]};
const proving:CompanionProvingGroundState={weekKey,completedIds:[weekly.id,'UNKNOWN'],claimedIds:[],progress:{[weekly.id]:weekly.targetCount}};
const input={trialProgress:p,provingGround:proving,now,hasEventCompanion:true};
const original=JSON.stringify(input),m=prepareCompanionTrialRetirement(input);
eq(JSON.stringify(input),original,'migration mutates source');
eq(m.releasedCompanionIds,['UNIT_001','UNIT_002','UNIT_003'],'wrong team release');
eq(m.trialProgress?.season.activeRun,undefined,'run not cleared');
eq(m.trialProgress?.lifetime,p.lifetime,'lifetime history lost');
eq(m.trialProgress?.season.firstClearFloors,p.season.firstClearFloors,'paid floor history lost');
eq(m.monthlyClaimIds,[monthly.id],'wrong monthly claims');
eq(m.weeklyClaimIds,[weekly.id],'wrong weekly claims');
eq(m.reward.gold,monthly.rewards.gold+weekly.rewards.gold,'incorrect Gold settlement');
eq(m.reward.bondstones,monthly.rewards.bondstones+weekly.rewards.bondstones,'incorrect Bondstone settlement');
eq(m.reward.materials.EVENT_BONDBLOOM,1+(monthly.rewards.materials?.EVENT_BONDBLOOM??0)+(weekly.rewards.materials?.EVENT_BONDBLOOM??0),'event material parity');
const replay=prepareCompanionTrialRetirement({...input,trialProgress:m.trialProgress,provingGround:m.provingGround,alreadyMigrated:true});
eq(replay.reward,{gold:0,companionEssence:0,bondstones:0,materials:{},rewardIds:[]},'replay minted rewards');
const flagsOnly=prepareCompanionTrialRetirement({...input,trialProgress:m.trialProgress,provingGround:m.provingGround});
eq(flagsOnly.reward,replay.reward,'claim markers fail retry');
const fresh=prepareCompanionTrialRetirement({now,hasEventCompanion:false});
eq(fresh.reward,replay.reward,'fresh account gets unearned rewards');
const previouslyClaimed=prepareCompanionTrialRetirement({...input,trialProgress:{...p,season:{...p.season,monthlyChallengeClaims:[monthly.id]}},provingGround:{...proving,claimedIds:[weekly.id]}});
eq(previouslyClaimed.reward,replay.reward,'already claimed rewards paid again');
for(const type of RETIRED_TRIAL_COMMANDS){let blocked=false;try{assertCompanionTrialCommandEnabled(type)}catch{blocked=true}ok(blocked,'old command accepted: '+type)}
for(const type of ['companion_special','companion_weekly','companion_assignment_claim'])assertCompanionTrialCommandEnabled(type);
for(let week=0;week<52;week++){const active=activeCompanionProvingGroundChallenges(now+week*7*86400000).definitions;eq(active.length,3,'rotation size');ok(active.every(d=>d.eventTypes.every(e=>!e.startsWith('trial_'))),'unreachable weekly challenge');}
const facts:CompanionUnlockFacts={highestTrialFloor:0,specialBossClears:new Set(),bossClearCounts:{},regionCompletion:new Set(),eventCompletion:new Set(),ownedCompanionIds:new Set(),ownedByRole:{tank:0,damage:0,support:0},bondTotal:0,levelTotal:0,achievements:new Set(),mastery:{},reputation:{},eventChallenges:new Set(),companionEssence:0};
for(const c of COMPANION_SPECIAL_CHALLENGES){const r=c.requirements.find(r=>typeof r.legacyTrialFloor==='number')!;ok(r&&r.target&&r.amount,'missing scouting gate '+c.id);const below=companionUnlockRequirementProgress(r,{...facts,mastery:{[r.target!]:r.amount!-1}});ok(!below.complete,'premature scouting unlock');const ready=companionUnlockRequirementProgress(r,{...facts,mastery:{[r.target!]:r.amount!}});ok(ready.complete&&ready.current===ready.total,'scouting gate not reached');const veteran=companionUnlockRequirementProgress(r,{...facts,highestTrialFloor:r.legacyTrialFloor!});ok(veteran.complete&&veteran.current===veteran.total,'veteran credit lost');}
for(const c of COMPANION_SPECIAL_CHALLENGES.filter(c=>c.rewardCompanionId.startsWith('UNIT_'))){
 ok(c.requirements.every(r=>r.type!=='trial_floor'),'retired floor is mandatory: '+c.id);
 const r=c.requirements.find(r=>r.alternativeRegionalLevelTotal!==undefined)!;
 ok(r?.originId&&r.alternativeRegionalLevelTotal,'missing non-scouting progression route: '+c.id);
 const origin=r.originId!,level=r.alternativeRegionalLevelTotal!;
 ok(!companionUnlockRequirementProgress(r,{...facts,levelTotalByOrigin:{[origin]:level-1}}).complete,'premature regional level unlock');
 const ready=companionUnlockRequirementProgress(r,{...facts,levelTotalByOrigin:{[origin]:level}});
 ok(ready.complete&&ready.current===ready.total,'regional levels must replace retired content without scouting or Trial history');
 ok(!companionUnlockRequirementProgress(r,{...facts,levelTotalByOrigin:{WRONG_REGION:level}}).complete,'other region must not count');
}
console.log('PASS retirement plan: historical reward parity, lock release, retries, command gate, 52 weekly rotations and regional unlocks');
