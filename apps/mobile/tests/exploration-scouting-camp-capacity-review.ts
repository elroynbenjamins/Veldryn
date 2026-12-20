import assert from 'node:assert/strict';
import {
 SCOUTING_CAMP_CAPACITY_MAX,SCOUTING_CAMP_FACILITY_MAX,SCOUTING_CAMP_MILESTONE_LEVELS,
 companionExpeditionPenCapacity,nextScoutingCampMilestone,scoutingCampCapacity,
 scoutingCampCapacitySources,scoutingCampMilestoneSlots,
} from '../../../backend/src/server/exploration/scouting-camp-capacity';
import {scoutingCampOverview} from '../src/core/exploration-scouting-economy-review';
import {scoutingMissionQuote} from '../src/core/exploration-scouting-missions-review';
import {scoutingOnlineView} from '../src/core/exploration-scouting-online-review';
import {accountExplorationTotalXpAtLevel} from '../src/core/progression';
import type {ScoutAuthority,ScoutCampAssignment,ScoutState} from '../src/core/exploration-scouting-review';
import type {ScoutingSnapshotProjection} from '../../../backend/src/server/exploration/scouting-types';

// The facility clamp is unchanged: no camp means no parallel missions at all.
assert.equal(companionExpeditionPenCapacity(0),0);
assert.equal(companionExpeditionPenCapacity(1),1);
assert.equal(companionExpeditionPenCapacity(3),3);
assert.equal(companionExpeditionPenCapacity(9),SCOUTING_CAMP_FACILITY_MAX);

// Milestones are whole slots, awarded at the authored Exploration levels only.
assert.equal(SCOUTING_CAMP_MILESTONE_LEVELS.length,2);
const [first,second]=SCOUTING_CAMP_MILESTONE_LEVELS;
assert.ok(first<second,'milestones must be ordered');
assert.equal(scoutingCampMilestoneSlots(first-1),0);
assert.equal(scoutingCampMilestoneSlots(first),1);
assert.equal(scoutingCampMilestoneSlots(second-1),1);
assert.equal(scoutingCampMilestoneSlots(second),2);
assert.equal(scoutingCampMilestoneSlots(second+40),2);
assert.equal(scoutingCampMilestoneSlots(first-0.1),0,'a part-level short of the milestone grants nothing');
assert.equal(scoutingCampMilestoneSlots(first+0.9),1,'progress past a milestone does not earn the next one early');
assert.equal(scoutingCampMilestoneSlots(Number.NaN),0);
assert.equal(scoutingCampMilestoneSlots(-5),0);

assert.equal(nextScoutingCampMilestone(0),first);
assert.equal(nextScoutingCampMilestone(first),second);
assert.equal(nextScoutingCampMilestone(second),undefined);

// A maxed account never exceeds the authored ceiling.
assert.equal(SCOUTING_CAMP_CAPACITY_MAX,SCOUTING_CAMP_FACILITY_MAX+SCOUTING_CAMP_MILESTONE_LEVELS.length);
assert.equal(scoutingCampCapacity(3,second),SCOUTING_CAMP_CAPACITY_MAX);
assert.equal(scoutingCampCapacity(9,999),SCOUTING_CAMP_CAPACITY_MAX);

// Milestones add on top of the tier, and never substitute for a camp.
assert.equal(scoutingCampCapacity(1,first),2);
assert.equal(scoutingCampCapacity(2,second),4);
assert.equal(scoutingCampCapacity(0,second),0,'no camp earns no slots');
assert.deepEqual(scoutingCampCapacitySources(0,second),{facility:0,milestones:0,total:0,nextMilestoneLevel:undefined});
assert.deepEqual(scoutingCampCapacitySources(2,first),{facility:2,milestones:1,total:3,nextMilestoneLevel:second});

// The quote path refuses a dispatch on the same numbers the overview reports.
const owned={UNIT_001:{companionId:'UNIT_001',level:10,xp:0,ascensionTier:0 as const,bondLevel:1,bondXp:0,bondTraitUnlocked:false},UNIT_002:{companionId:'UNIT_002',level:10,xp:0,ascensionTier:0 as const,bondLevel:1,bondXp:0,bondTraitUnlocked:false}};
const state:ScoutState={accountId:'a',characterId:'c',explorationLevel:5,explorationXp:1000,discoveredRouteIds:['SCOUT_GREENFIELDS'],visitedZoneIds:['GREENFIELDS']};
const camp=(id:string,companionId:string):ScoutCampAssignment=>({accountId:'a',characterId:'c',assignmentId:id,missionId:'MISSION_SCOUT_2H',companionIds:[companionId],endsAt:50000,status:'active',explorationXp:0});
const authority:ScoutAuthority={owned,legacyAssignments:[],equipped:new Set(),trialLocked:new Set(),unavailable:new Set(),campAssignments:[camp('camp1','UNIT_002')]};
const quote={state,authority,receipts:[],missionId:'MISSION_SCOUT_2H',companionIds:['UNIT_001'],pensLevel:1,now:1000,earnExplorationXp:false};

// Tier 1, Exploration 5: one slot, already taken.
assert.equal(scoutingCampOverview(state,authority,[],1,1000).free,0);
assert.equal(scoutingMissionQuote(quote).ok,false);

// Same camp, same companions, but the account has crossed the first milestone.
const earned:ScoutState={...state,explorationLevel:first,explorationXp:accountExplorationTotalXpAtLevel(first)};
const overview=scoutingCampOverview(earned,authority,[],1,1000);
assert.equal(overview.capacity,2);
assert.equal(overview.free,1);
assert.equal(overview.facilitySlots,1);
assert.equal(overview.milestoneSlots,1);
assert.equal(overview.nextMilestoneLevel,second);
assert.equal(scoutingMissionQuote({...quote,state:earned}).ok,true);

// Capacity is the only thing that moved: the tier still gates the mission list.
assert.equal(scoutingMissionQuote({...quote,state:earned,pensLevel:0}).ok,false);

// The online view recomputes the same breakdown from the server's own numbers.
const snapshot=(level:number,explorationLevel:number,capacity:number):ScoutingSnapshotProjection=>({
 account:{accountId:'a',xp:accountExplorationTotalXpAtLevel(explorationLevel),level:explorationLevel,creditedDiscoveryIds:[],retainedSlots:1},
 character:{characterId:'c',retainedRegionIds:[],retainedAreaIds:[],discoveredRouteIds:[]},
 assignments:[],camp:{level,capacity,active:0},legacyReports:0,
});
const view=scoutingOnlineView(snapshot(2,second,4),'c');
assert.equal(view.camp.capacity,4);
assert.equal(view.camp.facilitySlots,2);
assert.equal(view.camp.milestoneSlots,2);
assert.equal(view.camp.nextMilestoneLevel,undefined);
const young=scoutingOnlineView(snapshot(1,1,1),'c');
assert.equal(young.camp.milestoneSlots,0);
assert.equal(young.camp.nextMilestoneLevel,first);

console.log('exploration scouting camp capacity review: ok');
