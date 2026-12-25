/**
 * World Boss V112 — sizing the shared health pool (rules only; the queries are covered by
 * `backend/tests/world-boss-sizing-sql-v112.mjs`).
 *
 * Build with tsconfig.online.json and run from `backend`.
 */
import {strict as assert} from 'node:assert';
import {WORLD_BOSS_ROLE_BENCHMARKS_V108} from '../../src/server/combat/v2/world-boss-balance-v108';
import {WORLD_BOSS_ROTATION_V108,createWorldBossEventV108} from '../../src/server/combat/v2/world-boss-season-v108';
import {WORLD_BOSS_SIZING_DEFAULTS_V112,WORLD_BOSS_SIZING_DEFAULT_ROLE_MIX_V112,WORLD_BOSS_SIZING_PHASE_SHARES_V112,sizeWorldBossEventV112,
 summariseWorldBossActivityV112,worldBossAssumptionsFromPreviousV112,worldBossMeasuredStrengthV112,worldBossSizingAverageImpactV112,
 worldBossSizingPartyBenchmarkV112,worldBossStrengthScaleFromPreviousV112,
 type WorldBossSizingActivityV112,type WorldBossSizingPreviousEventV112} from '../../src/server/combat/v2/world-boss-sizing-v112';
import {formatWorldBossEventSizeV112,proposeWorldBossEventSizeV112} from '../world-boss-size-event-v112';
import {measureWorldBossStrengthV112,readWorldBossSaveSampleV112} from '../world-boss-measure-strength-v112';
import {WB_ROLE,wbAccountState} from './world-boss-fixtures-v112';

const throwsCode=(work:()=>unknown,code:string)=>assert.throws(work,(e:Error)=>e.message==='world_boss_v112_sizing_'+code,code);
const roleOf=(classId:string)=>WB_ROLE[classId as keyof typeof WB_ROLE];
const base={eligibleAccounts:2_000,partyOfThreeShare:.5,onBandShare:.6};

// 1. The phases cover the whole pool, and the reference party is the frozen benchmarks.
{
 const s=WORLD_BOSS_SIZING_PHASE_SHARES_V112;
 assert.ok(Math.abs(s.armored+s.exposed+s.enraged-1)<1e-9);
 const row=WORLD_BOSS_ROLE_BENCHMARKS_V108.hollowroot.exposed[2];
 assert.equal(Math.round(worldBossSizingPartyBenchmarkV112('hollowroot','exposed',3,{tank:1,damage:1,support:1})),row.tank+row.damage+row.support);
 throwsCode(()=>worldBossSizingPartyBenchmarkV112('hollowroot','exposed',1),'invalid_party');
 throwsCode(()=>worldBossSizingPartyBenchmarkV112('hollowroot','exposed',4),'invalid_party');
 throwsCode(()=>worldBossSizingPartyBenchmarkV112('hollowroot','exposed',3,{tank:0,damage:0,support:0}),'invalid_role_mix');
}

// 2. A proposal is a pool the season rules accept, for every boss, and it scales with the audience.
for(const bossId of WORLD_BOSS_ROTATION_V108){
 const p=sizeWorldBossEventV112({bossId,...base});
 createWorldBossEventV108({eventId:'QA_SIZE',bossId,startsAtMs:1,endsAtMs:2,worldMaxHp:p.worldMaxHp});
 assert.equal(p.expectedParticipants,1_000);assert.equal(p.expectedAttempts,2_400);
 assert.equal(p.averageImpact,Math.round(worldBossSizingAverageImpactV112(.6)*100)/100);
 assert.ok(Math.abs(p.worldMaxHp/(WORLD_BOSS_SIZING_DEFAULTS_V112.killShare*p.expectedDamage)-1)<.006,bossId+': the pool is the kill share of the expected damage');
 const twice=sizeWorldBossEventV112({bossId,...base,eligibleAccounts:4_000});
 assert.ok(Math.abs(twice.worldMaxHp/p.worldMaxHp-2)<.02,bossId+': twice the accounts, twice the pool');
 // Three significant figures: the number reads as an estimate.
 assert.equal(Number(p.worldMaxHp.toPrecision(3)),p.worldMaxHp);
 // The expected turnout kills the boss about three quarters of the way through; half the turnout does not.
 const at=(turnout:number)=>p.scenarios.find(s=>s.turnout===turnout)!;
 assert.equal(at(1).defeated,true);assert.ok(Math.abs(at(1).defeatedAfterShare!-.75)<.02,bossId+': falls near the kill share');
 assert.equal(at(.75).remainingBps<=60,true,bossId+': a turnout at the kill share just about finishes it');
 assert.equal(at(.5).defeated,false);assert.ok(at(.5).remainingBps>2_000&&at(.5).remainingBps<4_500,bossId+': half the turnout leaves about a third');
 assert.ok(at(2).defeatedAfterShare!<.4);
 for(let i=1;i<p.scenarios.length;i++)assert.ok(p.scenarios[i].remainingBps<=p.scenarios[i-1].remainingBps);
}

// 3. Every input moves the pool the way it should.
{
 const p=sizeWorldBossEventV112({bossId:'sunscar',...base}).worldMaxHp;
 const bigger=(input:Parameters<typeof sizeWorldBossEventV112>[0],why:string)=>assert.ok(sizeWorldBossEventV112(input).worldMaxHp>p,why);
 bigger({bossId:'sunscar',...base,onBandShare:.9},'more parties at level');
 bigger({bossId:'sunscar',...base,partyOfThreeShare:1},'more parties of three');
 bigger({bossId:'sunscar',...base,roleMix:{tank:0,damage:1,support:0}},'more damage dealers');
 bigger({bossId:'sunscar',...base,assumptions:{participationRate:.8}},'more of them show up');
 bigger({bossId:'sunscar',...base,assumptions:{killShare:.9}},'a later kill');
 assert.ok(sizeWorldBossEventV112({bossId:'sunscar',...base,assumptions:{attemptsPerParticipant:1.5}}).worldMaxHp<p);
 // An undefined assumption (a flag that was not passed) keeps the default.
 assert.equal(sizeWorldBossEventV112({bossId:'sunscar',...base,assumptions:{participationRate:undefined}}).worldMaxHp,p);
 assert.deepEqual(sizeWorldBossEventV112({bossId:'sunscar',...base,roleMix:WORLD_BOSS_SIZING_DEFAULT_ROLE_MIX_V112}).worldMaxHp,p);
 throwsCode(()=>sizeWorldBossEventV112({bossId:'sunscar',...base,eligibleAccounts:0}),'invalid_activity');
 throwsCode(()=>sizeWorldBossEventV112({bossId:'sunscar',...base,onBandShare:1.2}),'invalid_activity');
 throwsCode(()=>sizeWorldBossEventV112({bossId:'nobody' as 'sunscar',...base}),'invalid_activity');
 for(const bad of [{participationRate:0},{attemptsPerParticipant:3.1},{onBandImpact:1.5},{underBandImpact:0},{killShare:1.1}])
  throwsCode(()=>sizeWorldBossEventV112({bossId:'sunscar',...base,assumptions:bad}),'invalid_assumptions');
}

// 4. The activity query's counts become the sizing inputs.
const activity:WorldBossSizingActivityV112={weeklyEligible:[1_000,950,1_050,1_000],partyOfThree:400,
 levelBuckets:{'10':200,'20':300,'25':100,'40':250,'55':150},classes:{IRONWARDEN:300,RAVAGER:900,HEXWEAVER:600,DAWNKEEPER:600}};
{
 const hollow=summariseWorldBossActivityV112(activity,'hollowroot',roleOf);
 assert.equal(hollow.eligibleAccounts,1_000);assert.equal(hollow.partyOfThreeShare,.4);assert.equal(hollow.fourWeekAverage,1_000);
 assert.equal(hollow.trendWarning,false);
 // Level 25 band, margin 5: parties averaging 20 and up count.
 assert.equal(hollow.onBandShare,.8);
 assert.equal(summariseWorldBossActivityV112(activity,'sunscar',roleOf).onBandShare,.4);
 assert.equal(summariseWorldBossActivityV112(activity,'frostmarch',roleOf).onBandShare,.15);
 assert.deepEqual(hollow.roleMix,{tank:.125,damage:.625,support:.25});
 // A week far from the four-week average is flagged, in both directions.
 assert.equal(summariseWorldBossActivityV112({...activity,weeklyEligible:[1_600,900,800,700]},'hollowroot',roleOf).trendWarning,true);
 assert.equal(summariseWorldBossActivityV112({...activity,weeklyEligible:[500,1_100,1_200,1_200]},'hollowroot',roleOf).trendWarning,true);
 // No class counts: the nine-class mix stands in.
 assert.deepEqual(summariseWorldBossActivityV112({...activity,classes:{}},'hollowroot',roleOf).roleMix,WORLD_BOSS_SIZING_DEFAULT_ROLE_MIX_V112);
 throwsCode(()=>summariseWorldBossActivityV112({...activity,weeklyEligible:[]},'hollowroot',roleOf),'invalid_activity');
 throwsCode(()=>summariseWorldBossActivityV112({...activity,weeklyEligible:[0]},'hollowroot',roleOf),'invalid_activity');
 throwsCode(()=>summariseWorldBossActivityV112({...activity,partyOfThree:1_001},'hollowroot',roleOf),'invalid_activity');
}

// 5. From the second event on, the previous event's real turnout replaces the guesses.
const previous:WorldBossSizingPreviousEventV112={eventId:'EVT_HOLLOW_1',bossId:'hollowroot',worldMaxHp:300_000_000,remainingHp:0,
 participants:300,attempts:810,impact:567,eligibleBefore:1_200};
{
 const measured=worldBossAssumptionsFromPreviousV112(previous,{eligibleAccounts:1_000,averageImpact:.7});
 assert.equal(measured.participationRate,.25);assert.equal(measured.attemptsPerParticipant,2.7);
 // Real Impact was 0.7 per attempt, as predicted: the Impact assumptions stay.
 assert.equal(measured.onBandImpact,WORLD_BOSS_SIZING_DEFAULTS_V112.onBandImpact);assert.equal(measured.underBandImpact,WORLD_BOSS_SIZING_DEFAULTS_V112.underBandImpact);
 assert.equal(measured.killShare,WORLD_BOSS_SIZING_DEFAULTS_V112.killShare);
 // Players hit harder than predicted: both Impact assumptions rise together, never past the cap or a factor of two.
 const stronger=worldBossAssumptionsFromPreviousV112({...previous,impact:810},{eligibleAccounts:1_000,averageImpact:.7});
 assert.ok(stronger.onBandImpact>measured.onBandImpact&&stronger.onBandImpact<=1.4&&stronger.underBandImpact>measured.underBandImpact);
 assert.equal(worldBossAssumptionsFromPreviousV112({...previous,impact:1_134},{eligibleAccounts:1_000,averageImpact:.1}).underBandImpact,.6);
 assert.equal(worldBossAssumptionsFromPreviousV112({...previous,impact:8},{eligibleAccounts:1_000,averageImpact:.7}).onBandImpact,.45);
 // The days before the previous event are no longer stored: today's eligible count stands in.
 assert.equal(worldBossAssumptionsFromPreviousV112({...previous,eligibleBefore:null},{eligibleAccounts:1_000,averageImpact:.7}).participationRate,.3);
 throwsCode(()=>worldBossAssumptionsFromPreviousV112({...previous,participants:0,attempts:0},{eligibleAccounts:1_000,averageImpact:.7}),'invalid_previous_event');
 throwsCode(()=>worldBossAssumptionsFromPreviousV112({...previous,attempts:901},{eligibleAccounts:1_000,averageImpact:.7}),'invalid_previous_event');
}

const first=()=>proposeWorldBossEventSizeV112({bossId:'hollowroot',activity});
// 6. The command: query results in any saved shape, a readable proposal, flags over measurements.
{
 const first=proposeWorldBossEventSizeV112({bossId:'hollowroot',activity:JSON.stringify([{sizing:activity}])});
 assert.equal(first.basis,'first_event_assumptions');assert.equal(first.previousEventId,null);assert.equal(first.eligibleAccounts,1_000);
 assert.deepEqual(proposeWorldBossEventSizeV112({bossId:'hollowroot',activity}).proposal,first.proposal);
 assert.deepEqual(proposeWorldBossEventSizeV112({bossId:'hollowroot',activity:{sizing:JSON.stringify(activity)}}).proposal,first.proposal);
 const text=formatWorldBossEventSizeV112(first);
 assert.match(text,/Proposed worldMaxHp: [\d,]+/);assert.match(text,/These are assumptions/);assert.doesNotMatch(text,/WARNING/);
 assert.match(formatWorldBossEventSizeV112(proposeWorldBossEventSizeV112({bossId:'hollowroot',activity:{...activity,weeklyEligible:[1_000,400,400,400]}})),/WARNING/);

 const second=proposeWorldBossEventSizeV112({bossId:'sunscar',activity,previous:{previous}});
 assert.equal(second.basis,'previous_event');assert.equal(second.previousEventId,'EVT_HOLLOW_1');
 assert.equal(second.proposal.assumptions.participationRate,.25);assert.equal(second.proposal.assumptions.attemptsPerParticipant,2.7);
 assert.match(formatWorldBossEventSizeV112(second),/real turnout of EVT_HOLLOW_1/);
 // A value given by hand wins over the measured one.
 assert.equal(proposeWorldBossEventSizeV112({bossId:'sunscar',activity,previous,assumptions:{participationRate:.4,killShare:undefined}})
  .proposal.assumptions.participationRate,.4);
 assert.throws(()=>proposeWorldBossEventSizeV112({bossId:'hollowroot',activity:'[]'}),/unreadable_sizing/);
 // An unknown class id never stops the proposal.
 assert.ok(proposeWorldBossEventSizeV112({bossId:'hollowroot',activity:{...activity,classes:{FUTURE_CLASS:10}}}).proposal.worldMaxHp>0);
}

// 7. Strength is MEASURED: sample saves are compiled and fought exactly as a live attempt.
{
 const reference=wbAccountState('hollowroot',[{classId:'IRONWARDEN'},{classId:'WAYFINDER'},{classId:'STONECALLER'}]);
 const pair=wbAccountState('hollowroot',[{classId:'WAYFINDER'},{classId:'STONECALLER'}]);
 const weak=wbAccountState('hollowroot',[{classId:'RAVAGER',level:8,bare:true},{classId:'DAWNKEEPER',level:6,bare:true}]);
 const alone=wbAccountState('hollowroot',[{classId:'RAVAGER'}]);
 // Older accounts hold more than three characters: only the first three fight.
 const five=wbAccountState('hollowroot',[{classId:'IRONWARDEN'},{classId:'WAYFINDER'},{classId:'STONECALLER'},{classId:'RAVAGER'},{classId:'DAWNKEEPER'}]);
 const strong=measureWorldBossStrengthV112({bossIds:['hollowroot'],saves:[reference,pair]});
 assert.equal(strong.measuredParties,2);assert.equal(strong.skippedSaves,0);assert.equal(strong.averagePartySize,2.5);assert.equal(strong.averageLevel,25);
 // Reference characters at the boss's level are what Impact 1.0 means.
 const h=strong.bosses.hollowroot!;
 assert.ok(h.averageImpact>.85&&h.averageImpact<1.15,'reference parties measure near Impact 1.0, got '+h.averageImpact);
 for(const phase of ['armored','exposed','enraged'] as const)
  assert.ok(h.damagePerAttempt[phase].p10<=h.damagePerAttempt[phase].median&&h.damagePerAttempt[phase].median<=h.damagePerAttempt[phase].p90&&h.damagePerAttempt[phase].mean>0);
 // The same run again gives the same numbers: fixed seeds, no clock.
 assert.deepEqual(measureWorldBossStrengthV112({bossIds:['hollowroot'],saves:[reference,pair]}),strong);

 // Low-level characters without gear hit far below the reference, and the measurement shows it.
 const low=measureWorldBossStrengthV112({bossIds:['hollowroot'],saves:[weak]});
 assert.ok(low.bosses.hollowroot!.averageImpact<h.averageImpact*.5,'under-level bare party: '+low.bosses.hollowroot!.averageImpact);
 assert.ok(low.averageCombatPower<strong.averageCombatPower&&low.averageLevel===7);

 // A single-character save is outside the audience; an unreadable save is skipped; neither stops the run.
 const seen:number[]=[];
 const mixed=measureWorldBossStrengthV112({bossIds:['hollowroot','sunscar'],saves:[reference,alone,{} as never,null as never,five],onSave:done=>seen.push(done)});
 assert.equal(mixed.measuredParties,2);assert.equal(mixed.singleCharacterSaves,1);assert.equal(mixed.skippedSaves,2);
 assert.equal(mixed.averagePartySize,3);assert.deepEqual(Object.keys(mixed.bosses),['hollowroot','sunscar']);
 assert.deepEqual(seen,[1,2,3,4,5]);
 const broken=structuredClone(reference);(broken.character as {classId:string}).classId='NO_SUCH_CLASS';
 assert.equal(measureWorldBossStrengthV112({bossIds:['hollowroot'],saves:[broken]}).skippedSaves,1);
 // Level-25 characters against the level-45 boss: measured, not assumed.
 assert.ok(mixed.bosses.sunscar!.averageImpact<mixed.bosses.hollowroot!.averageImpact);
 assert.equal(JSON.stringify(mixed).includes(reference.character!.id),false,'no character is named');
 assert.throws(()=>measureWorldBossStrengthV112({bossIds:[],saves:[]}),/invalid_measure/);

 // The sample in the shapes the query result is saved in.
 assert.equal(readWorldBossSaveSampleV112(JSON.stringify([{state:reference},{state:JSON.stringify(pair)},weak])).length,3);
 assert.throws(()=>readWorldBossSaveSampleV112('{}'),/unreadable_saves/);

 // 8. Sizing on the measurement: the level estimate and its Impact assumptions no longer matter.
 const measured=worldBossMeasuredStrengthV112(strong,'hollowroot');
 const sized=sizeWorldBossEventV112({bossId:'hollowroot',...base,measured});
 assert.equal(sized.strengthBasis,'measured');assert.equal(sized.damagePerAttempt.exposed,h.damagePerAttempt.exposed.mean);
 assert.equal(sizeWorldBossEventV112({bossId:'hollowroot',...base,onBandShare:0,partyOfThreeShare:0,measured,assumptions:{onBandImpact:.2}}).worldMaxHp,sized.worldMaxHp);
 assert.equal(sizeWorldBossEventV112({bossId:'hollowroot',...base}).strengthBasis,'level_estimate');
 // Weaker players, smaller pool.
 assert.ok(sizeWorldBossEventV112({bossId:'hollowroot',...base,measured:worldBossMeasuredStrengthV112(low,'hollowroot')}).worldMaxHp<sized.worldMaxHp*.5);
 throwsCode(()=>worldBossMeasuredStrengthV112(strong,'sunscar'),'invalid_strength');
 throwsCode(()=>sizeWorldBossEventV112({bossId:'hollowroot',...base,measured:{...measured,scale:3}}),'invalid_strength');

 // 9. After an event: its real damage against the measurement of the same boss scales the next pool.
 const perAttempt=sized.expectedDamage/sized.expectedAttempts;
 const real=(factor:number):WorldBossSizingPreviousEventV112=>({...previous,creditedDamage:Math.round(810*perAttempt*factor)});
 assert.equal(worldBossStrengthScaleFromPreviousV112(real(1),measured),1);
 assert.equal(worldBossStrengthScaleFromPreviousV112(real(1.2),measured),1.2);
 assert.equal(worldBossStrengthScaleFromPreviousV112(real(9),measured),2);assert.equal(worldBossStrengthScaleFromPreviousV112(real(.1),measured),.5);
 throwsCode(()=>worldBossStrengthScaleFromPreviousV112(previous,measured),'invalid_previous_event');

 const both=measureWorldBossStrengthV112({bossIds:['sunscar','hollowroot'],saves:[reference,pair]});
 const next=proposeWorldBossEventSizeV112({bossId:'sunscar',activity,strength:JSON.stringify(both),previous:real(1.2)});
 assert.equal(next.strength!.scale,1.2);assert.equal(next.strength!.smallSample,true);assert.equal(next.proposal.strengthBasis,'measured');
 assert.equal(next.proposal.damagePerAttempt.armored,Math.round(both.bosses.sunscar!.damagePerAttempt.armored.mean*1.2));
 const text=formatWorldBossEventSizeV112(next);
 assert.match(text,/MEASURED by fighting 2 sampled parties/);assert.match(text,/adjusted by: +x1\.2/);assert.match(text,/fewer than 30 parties/);
 // Without the previous boss in the measurement there is nothing to compare: no adjustment.
 assert.equal(proposeWorldBossEventSizeV112({bossId:'hollowroot',activity,strength:strong,previous:{...real(1.2),bossId:'frostmarch'}}).strength!.scale,1);
 assert.match(formatWorldBossEventSizeV112(first()),/ESTIMATED from party level only/);
 assert.throws(()=>proposeWorldBossEventSizeV112({bossId:'frostmarch',activity,strength:strong}),/invalid_strength/);
}
console.log('world-boss-sizing-v112: ok');
