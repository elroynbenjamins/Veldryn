// Rollout guard: expeditions started before the requirement change must still complete and claim.
import assert from 'node:assert/strict';
import {claimCompanionAssignment,companionMissionForRoster,rolloverCompanionAssignmentStatuses,validateCompanionMissionTeam} from '../assignments';
import {COMPANION_SERVER_DEFINITIONS,companionMission} from '../content';
import type {CompanionAssignment,OwnedCompanionSnapshot} from '../domain';

const p=(id:string,level=20,bondLevel=8,ascensionTier:0|1|2|3=2):OwnedCompanionSnapshot=>({companionId:id,level,xp:0,ascensionTier,bondLevel,bondXp:0,bondTraitUnlocked:bondLevel>=10});
const owned:Record<string,OwnedCompanionSnapshot>=Object.fromEntries(COMPANION_SERVER_DEFINITIONS.filter(d=>d.id==='UNIT_001'||d.id==='UNIT_004'||d.role==='support').map(d=>[d.id,p(d.id)]));
const mission=companionMission('MISSION_APPRENTICE_3H');
assert.ok(mission,'Mission missing');
// The rolled requirement for this mission is a support companion; the legacy team has none.
assert.ok(mission.generatedRequirements?.some(r=>r.type==='role_count'&&r.role==='support'),'Expected a rolled support requirement');
const team=['UNIT_001','UNIT_004'];
assert.equal(validateCompanionMissionTeam({missionId:mission.id,companionIds:team,owned,assignments:[],equippedCompanionIds:new Set(),expeditionPensLevel:1}).ok,false,'Legacy team should not satisfy the new rule for new starts');

assert.equal(validateCompanionMissionTeam({missionId:mission.id,companionIds:['UNIT_001',Object.keys(owned).find(id=>id!=='UNIT_001'&&id!=='UNIT_004')!],owned,assignments:[],equippedCompanionIds:new Set(),expeditionPensLevel:1}).ok,true,'A support companion fills the slot');
// A player with no, or only one, support companion keeps playing by the authored rules.
const small={UNIT_001:owned.UNIT_001,UNIT_004:owned.UNIT_004};
assert.deepEqual(companionMissionForRoster(mission,small).requirements,mission.requirements??[]);
assert.equal(validateCompanionMissionTeam({missionId:mission.id,companionIds:team,owned:small,assignments:[],equippedCompanionIds:new Set(),expeditionPensLevel:1}).ok,true,'A roster without the rolled role is not shut out');

// Started under the previous rules: same missionVersion, team valid for the authored requirements only.
const startedMs=Date.parse('2026-12-01T00:00:00Z');
const endsAt=new Date(startedMs+mission.durationMs).toISOString();
const legacy:CompanionAssignment={assignmentId:'CA_legacy',missionId:mission.id,companionIds:team,startedAt:new Date(startedMs).toISOString(),endsAt,missionVersion:mission.missionVersion,seed:'legacy-seed',status:'active'};
const nowMs=Date.parse(endsAt)+1;
const [rolled]=rolloverCompanionAssignmentStatuses([legacy],nowMs);
assert.equal(rolled.status,'completed','Legacy assignment did not complete on time');
const claimed=claimCompanionAssignment({assignment:rolled,owned,serverNowMs:nowMs,bondstonesClaimedThisWeek:0});
assert.equal(claimed.assignment.status,'claimed','Legacy assignment did not claim');
console.log('companion-mission-requirement-rollout: PASS');
