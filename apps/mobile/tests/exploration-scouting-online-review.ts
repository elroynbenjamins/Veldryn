import {accountExplorationProgressWithinLevel} from '../src/core/progression';
import {explorationGatheringSpeedBonus,explorationScoutingSpeedMultiplier} from '../src/content/exploration';
import assert from 'node:assert/strict';
import {scoutingOnlineView,scoutingOnlineTutorial,SCOUTING_ONLINE_VIEW_RELEASED} from '../src/core/exploration-scouting-online-review';
import type {ScoutingSnapshotProjection} from '../../../backend/src/server/exploration/scouting-types';
const snapshot:ScoutingSnapshotProjection={
 account:{accountId:'a',xp:238834,level:30,creditedDiscoveryIds:['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK'],retainedSlots:3},
 character:{characterId:'c',retainedRegionIds:['GREENFIELDS','SILVERBROOK','IRONWOOD'],retainedAreaIds:[],discoveredRouteIds:['SCOUT_GREENFIELDS']},
 assignments:[{assignmentId:'x',characterId:'alt',kind:'practice',status:'active',endsAt:'2026-11-24T13:00:00.000Z',companionIds:[],explorationXp:100}],
 camp:{level:2,capacity:2,active:1},legacyReports:2
};
const view=scoutingOnlineView(snapshot,'c');
assert.equal(SCOUTING_ONLINE_VIEW_RELEASED,false);assert.equal(view.source,'server');assert.equal(view.account.level,18);assert.equal(view.account.xp,238834);assert.equal(view.characterSlotContribution,0);
assert.equal(view.camp.free,1);assert.equal(view.assignments[0].otherCharacter,true);assert.deepEqual(view.character.regions,['GREENFIELDS','SILVERBROOK','IRONWOOD']);
assert.throws(()=>scoutingOnlineView(snapshot,'wrong'),/owner_mismatch/);
const rebased=scoutingOnlineView({...snapshot,account:{...snapshot.account,level:47,xp:730612}},'c');
assert.equal(rebased.account.level,27);
assert.equal(rebased.account.xp,730612);
assert.deepEqual(accountExplorationProgressWithinLevel(rebased.account.xp,rebased.account.level),{current:24909,need:80050});
assert.equal(explorationGatheringSpeedBonus(rebased.account.level),.02);
assert.equal(explorationScoutingSpeedMultiplier(rebased.account.level),1.04);
assert.equal(rebased.account.retainedSlots,snapshot.account.retainedSlots);
assert.deepEqual(rebased.assignments,view.assignments);
console.log('PASS authoritative online Exploration view, retained access and zero slot contribution');

import {firstSessionTutorialForScoutingCutover,normalizeFirstSessionTutorialCompleted} from '../src/core/first-session-tutorial';
const host={character:{level:1},quests:[{questId:'QST_001',status:'claimed' as const,progress:5},{questId:'QST_002',status:'claimed' as const,progress:2},{questId:'QST_003',status:'active' as const,progress:0}]};
assert.equal(firstSessionTutorialForScoutingCutover(host,[],false)?.id,'ironwood_prepare');
assert.equal(firstSessionTutorialForScoutingCutover(host,['ironwood_scout','ironwood_scout_collect'],true)?.id,'scouting2_open');
assert.equal(firstSessionTutorialForScoutingCutover(host,['scouting2_open'],true),undefined);
assert.equal(firstSessionTutorialForScoutingCutover(host,['scouting2_open'],true,true)?.id,'scouting2_open');
assert.deepEqual(normalizeFirstSessionTutorialCompleted(['scouting2_open']),['scouting2_open']);
const empty={...snapshot,account:{...snapshot.account,level:1,xp:0,creditedDiscoveryIds:[]},character:{...snapshot.character,discoveredRouteIds:[],prerequisiteRouteIds:[]},assignments:[]};
const now=Date.parse('2026-11-24T12:00:00Z');
const next=(s:ScoutingSnapshotProjection,t=now,starter=true)=>scoutingOnlineTutorial(s,'a','c',t,starter);
assert.equal(next(empty)?.phase,'route');assert.equal(next(empty)?.label,'Scout the Greenfields');
const mapped={...empty,character:{...empty.character,discoveredRouteIds:['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK']}};
assert.equal(next(mapped)?.phase,'story');
assert.equal(next({...mapped,account:{...mapped.account,level:3}})?.phase,'story');
assert.equal(next(snapshot)?.phase,'other_character');
const own={...snapshot,assignments:[{...snapshot.assignments[0],characterId:'c',routeId:'scout2:SCOUT_GREENFIELDS'}]};
assert.equal(next(own)?.phase,'wait');assert.equal(next(own,Date.parse(own.assignments[0].endsAt))?.phase,'claim');
assert.equal(next({...own,assignments:[{...own.assignments[0],status:'completed'}]})?.phase,'claim');
assert.equal(next({...mapped,character:{...mapped.character,discoveredRouteIds:['SCOUT_IRONWOOD']}})?.phase,'story');
assert.equal(next(empty,now,false),undefined);
assert.throws(()=>scoutingOnlineTutorial(empty,'foreign','c',now,true),/owner_mismatch/);
console.log('PASS cutover tutorial entry, old acknowledgements, free-guide practice, other-character slot and report guidance');

import {questDestination,scoutingJournalCopy} from '../src/core/quest-journal';
import {QUESTS} from '../src/content/quests';
import {companionSectionGuideForScouting} from '../src/core/companion-tutorial';
const trail=QUESTS.find(q=>q.id==='QST_003')!;
assert.equal(questDestination(trail,false).tab,'World');
assert.equal(questDestination(trail,true).skillId,'exploration');
const copy=scoutingJournalCopy(trail,true);
assert.equal(copy.id,trail.id);assert.equal(copy.targetId,'SCOUT_GREENFIELDS');assert.equal(copy.rewardGold,trail.rewardGold);assert.equal(copy.requiredCharacterLevel,undefined);
assert.ok(!copy.description.includes('Travel to'));
assert.ok(companionSectionGuideForScouting('Sanctuary',true).body.includes('Scouting Camp'));
assert.ok(companionSectionGuideForScouting('Expeditions',true).body.includes('Reports'));
// The standard guide now points to Exploration even before the full
// authoritative Scouting cutover. The cutover copy additionally documents
// the previous-assignment report and retains its original rewards.
const legacyGuide=companionSectionGuideForScouting('Expeditions',false);
assert.equal(legacyGuide.section,'Expeditions');
assert.equal(legacyGuide.action,'Open Exploration');
assert.ok(legacyGuide.body.includes('Exploration'));
const cutoverGuide=companionSectionGuideForScouting('Expeditions',true);
assert.equal(cutoverGuide.action,'Open Exploration');
assert.ok(cutoverGuide.body.includes('original rewards'));
