// Rollout guard: expeditions started before the requirement change must still complete and claim.
import assert from 'node:assert/strict';
import {claimCompanionAssignment,rolloverCompanionAssignmentStatuses,validateCompanionMissionTeam} from '../assignments';
import {companionMission} from '../content';
import type {CompanionAssignment,OwnedCompanionSnapshot} from '../domain';

const p=(id:string,level=20,bondLevel=8,ascensionTier:0|1|2|3=2):OwnedCompanionSnapshot=>({companionId:id,level,xp:0,ascensionTier,bondLevel,bondXp:0,bondTraitUnlocked:bondLevel>=10});
const owned:Record<string,OwnedCompanionSnapshot>={UNIT_001:p('UNIT_001'),UNIT_004:p('UNIT_004')};
const mission=companionMission('MISSION_APPRENTICE_3H');
assert.ok(mission,'Mission missing');
// The rolled requirement for this mission is a support companion; the legacy team has none.
assert.ok(mission.requirements?.some(r=>r.type==='role_count'&&r.role==='support'),'Expected a rolled support requirement');
const team=['UNIT_001','UNIT_004'];
assert.equal(validateCompanionMissionTeam({missionId:mission.id,companionIds:team,owned,assignments:[],equippedCompanionIds:new Set(),expeditionPensLevel:1}).ok,false,'Legacy team should not satisfy the new rule for new starts');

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
