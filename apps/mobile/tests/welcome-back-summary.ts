import {masteryProgressBar,queueSegmentShares,skillProgressBar,welcomeBackStatus,welcomeBackXpPerHour} from '../src/core/welcome-back-summary';
import {skillXpForNextLevel,totalXpAtLevel} from '../src/core/progression';
import {masteryPointsForRank} from '../src/core/profession-mastery-v40';
import type {ActiveActivity,RewardBundle} from '../src/core/types';

function ok(value:unknown,message:string){if(!value)throw new Error(message)}
function equal(actual:unknown,expected:unknown,message:string){if(actual!==expected)throw new Error(`${message}: ${String(actual)} !== ${String(expected)}`)}
const near=(actual:number,expected:number,message:string)=>ok(Math.abs(actual-expected)<1e-9,`${message}: ${actual} !== ${expected}`);

const base=(extra:Partial<RewardBundle>={}):RewardBundle=>({xp:0,gold:0,items:[],kills:0,elapsedSeconds:3600,...extra});
const mining:ActiveActivity={kind:'mining',targetId:'COPPER_VEIN',startedAtMs:0,lastClaimAtMs:0} as ActiveActivity;
const hunt:ActiveActivity={kind:'combat',targetId:'WOLF',startedAtMs:0,lastClaimAtMs:0} as ActiveActivity;

// Skill bars: progress inside the level reached, and where this session's gain starts.
{
 const floor=totalXpAtLevel(10),need=skillXpForNextLevel(10);
 const same=skillProgressBar({skillId:'mining',beforeLevel:10,afterLevel:10,xpGained:need/2,beforeXp:floor+need/4,afterXp:floor+need*3/4});
 near(same.fraction,0.75,'same-level bar fills to the new position');
 near(same.gainedFrom,0.25,'same-level gain starts at the old position');
 equal(same.next,11,'bar names the next level');
 const levelled=skillProgressBar({skillId:'mining',beforeLevel:9,afterLevel:10,xpGained:need,beforeXp:floor-need/2,afterXp:floor+need/2});
 near(levelled.fraction,0.5,'levelled bar shows progress inside the new level');
 equal(levelled.gainedFrom,0,'a level-up highlights the whole new-level portion');
 const legacy=skillProgressBar({skillId:'mining',beforeLevel:10,afterLevel:10,xpGained:need/4});
 ok(legacy.fraction>=0&&legacy.fraction<=1&&legacy.gainedFrom<=legacy.fraction,'reports without raw XP still produce a valid bar');
 const maxed=skillProgressBar({skillId:'mining',beforeLevel:99,afterLevel:100,xpGained:1,beforeXp:totalXpAtLevel(99),afterXp:totalXpAtLevel(100)});
 equal(maxed.maxed,true,'level 100 is shown as max');
}

// Mastery bars use the same shape.
{
 const floor=masteryPointsForRank(3),need=masteryPointsForRank(4)-floor;
 const bar=masteryProgressBar({actionId:'COPPER_VEIN',beforeRank:2,afterRank:3,pointsGained:need,beforePoints:floor-1,afterPoints:floor+Math.floor(need/2)});
 equal(bar.level,3,'mastery bar reports the reached rank');
 equal(bar.gainedFrom,0,'a rank-up highlights the whole new-rank portion');
 ok(bar.fraction>0&&bar.fraction<1,'mastery bar fraction is inside the rank');
 equal(masteryProgressBar({actionId:'X',beforeRank:50,afterRank:50,pointsGained:0,beforePoints:masteryPointsForRank(50),afterPoints:masteryPointsForRank(50)}).maxed,true,'R50 is mastered');
}

// Status: worst news first.
equal(welcomeBackStatus(base({xp:10}),mining).kind,'running','a single activity with no stop is still running');
const stopped=welcomeBackStatus(base({stoppedReason:'Out of food'}),hunt);
equal(stopped.kind,'stopped','a stopped hunt reports the stop');
equal(stopped.tone,'warning','a stop is a warning');
equal(stopped.reason,'Out of food','the stop reason is passed through');
equal(welcomeBackStatus(base(),mining,{stopReason:'Storage full'} as never).reason,'Storage full','the report stop reason is used when the bundle has none');
const segments:NonNullable<RewardBundle['activityResults']>=[
 {activity:mining,reward:base({elapsedSeconds:1800,xp:5}),goalReached:true},
 {activity:hunt,reward:base({elapsedSeconds:5400,xp:9}),goalReached:false},
];
equal(welcomeBackStatus(base({activityResults:segments,continuingActivity:{kind:'combat',targetId:'WOLF',queueGoalsCompleted:false}}),null).kind,'queue_running','a queue with a continuing activity is still running');
equal(welcomeBackStatus(base({activityResults:segments,continuingActivity:{kind:'combat',targetId:'WOLF',queueGoalsCompleted:true}}),null).kind,'queue_goals_done','completed queue goals are called out');
equal(welcomeBackStatus(base({activityResults:segments,queuePausedReason:'Missing Copper Ore'}),null).kind,'queue_paused','a paused queue outranks completion');
equal(welcomeBackStatus(base({activityResults:segments,queuePausedReason:'Missing Copper Ore',continuingActivity:{kind:'combat',targetId:'WOLF',queueGoalsCompleted:false}}),null).kind,'queue_waiting','a paused next step while one keeps running is a waiting queue');
equal(welcomeBackStatus(base({activityResults:[segments[0],{...segments[1],reward:base({stoppedReason:'Defeated'})}]}),null).reason,'Defeated','a queue that ended on a stop reports that stop');
equal(welcomeBackStatus(base({activityResults:segments}),null).kind,'finished','a fully finished queue reports completion');

// Rate and timeline shares.
equal(welcomeBackXpPerHour(base({xp:6000,elapsedSeconds:7200})),3000,'XP per hour uses the settled time');
equal(welcomeBackXpPerHour(base({xp:6000,elapsedSeconds:120})),undefined,'very short sessions show no rate');
const shares=queueSegmentShares(base({activityResults:segments}));
near(shares[0],0.25,'first segment share');
near(shares[1],0.75,'second segment share');
near(queueSegmentShares(base({activityResults:[{...segments[0],reward:base({elapsedSeconds:0})}]}))[0],1,'zero-time queues still draw one full segment');

console.log('PASS welcome-back summary orders status, progress bars and queue segments');
