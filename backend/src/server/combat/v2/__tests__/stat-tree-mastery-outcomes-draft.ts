import {summarizeMasteryOutcomeDraft,compareMasteryOutcomeDraft,type MasteryOutcomeReasonDraft} from '../stat-tree-mastery-outcomes-draft';
function equal(actual:unknown,expected:unknown){if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('assert_equal '+JSON.stringify({actual,expected}));}
function actor(hp:number,maxHp:number,damageDone=0,healingDone=0){return {hp,alive:hp>0,definition:{stats:{maxHp}},damageDone,healingDone};}
function outcome(reason:MasteryOutcomeReasonDraft,durationMs:number,players:ReturnType<typeof actor>[],enemyHp:number){return summarizeMasteryOutcomeDraft({reason,victory:reason==='victory',durationMs,players,enemies:[actor(enemyHp,1000)]});}
const wipe=outcome('wipe',20000,[actor(0,100,100),actor(0,300,200,40)],700);
const fasterWipe=outcome('wipe',10000,[actor(0,100,150),actor(0,300,200,50)],650);
const timeout=outcome('timeout',60000,[actor(100,100,200),actor(100,300,300,60)],500);
const win=outcome('victory',30000,[actor(50,100,600),actor(250,300,400,80)],0);
const fastWin=outcome('victory',25000,[actor(100,100,700),actor(300,300,300,100)],0);
equal(timeout.teamHpFraction,.5);
equal(compareMasteryOutcomeDraft(fasterWipe,wipe),{beforeReason:'wipe',afterReason:'wipe',durationDeltaMs:-10000,killTimeDeltaMs:null,wipeTimeDeltaMs:-10000,teamSurvivorsDelta:0,teamHpFractionDelta:0,enemyHpFractionDelta:-.05,teamDamageDelta:50,teamHealingDelta:10});
equal(compareMasteryOutcomeDraft(win,wipe),{beforeReason:'wipe',afterReason:'victory',durationDeltaMs:10000,killTimeDeltaMs:null,wipeTimeDeltaMs:null,teamSurvivorsDelta:2,teamHpFractionDelta:.75,enemyHpFractionDelta:-.7,teamDamageDelta:700,teamHealingDelta:40});
equal(compareMasteryOutcomeDraft(timeout,wipe).wipeTimeDeltaMs,null);
equal(compareMasteryOutcomeDraft(timeout,win).killTimeDeltaMs,null);
equal(compareMasteryOutcomeDraft(fastWin,win).killTimeDeltaMs,-5000);
equal(compareMasteryOutcomeDraft(win,win).teamHpFractionDelta,0);
equal(compareMasteryOutcomeDraft(win,fastWin).killTimeDeltaMs,5000);
let rejected=false;try{outcome('timeout',1000,[actor(101,100)],500);}catch{rejected=true;}equal(rejected,true);
rejected=false;try{summarizeMasteryOutcomeDraft({reason:'wipe',victory:true,durationMs:1000,players:[actor(0,100)],enemies:[actor(100,100)]});}catch{rejected=true;}equal(rejected,true);
console.log('PASS: mastery outcome comparisons, weighted team health, outcome transitions and invalid result rejection (10 checks)');
