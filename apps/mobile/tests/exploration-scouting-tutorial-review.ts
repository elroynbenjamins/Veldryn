import assert from 'node:assert/strict';
import {accountExplorationLevelFromXp} from '../src/core/progression';
import {reserveScout,scoutClaimPreview,SCOUT_ROUTES,type ScoutAuthority,type ScoutState,type ScoutReceipt} from '../src/core/exploration-scouting-review';
import {earlyScoutingGuidance,starterStoryZoneSuggestion,firstSessionScoutingReview,scoutingGuide,scoutingContextualGuide,scoutingStoryRecovery,scoutingStarterChoiceReview,normalizeScoutingGuideAcknowledgements,SCOUT_TUTORIAL_RELEASED,SCOUTING_COMPANION_TOUR} from '../src/core/exploration-scouting-tutorial-review';
import {firstSessionTutorialStep,type FirstSessionTutorialHost} from '../src/core/first-session-tutorial';
import {tutorialActionV2} from '../src/core/contextual-guidance-v2';
const authority:ScoutAuthority={owned:{},legacyAssignments:[],equipped:new Set(),trialLocked:new Set(),unavailable:new Set()};
let state:ScoutState={accountId:'a',characterId:'c',explorationLevel:1,explorationXp:0,discoveredRouteIds:[],visitedZoneIds:['GREENFIELDS']};
let receipts:ScoutReceipt[]=[],now=1000,seq=0;
const guide=()=>scoutingGuide({state,receipts,now,ownedCompanionCount:0,acknowledged:['scouting2_intro']});
assert.equal(SCOUT_TUTORIAL_RELEASED,false);
assert.equal(scoutingGuide({state,receipts,now,ownedCompanionCount:0})?.id,'scouting2_intro');
const dispatch=guide()!;assert.equal(dispatch.id,'scouting2_dispatch');assert.equal(dispatch.routeId,'scout2:SCOUT_GREENFIELDS');
assert.match(dispatch.title,/Greenfields/,'first dispatch title names the zone');
assert.match(dispatch.body,/Greenfields/,'first dispatch body names the zone');
// Simulate an entire no-companion, no-combat-level starter chain using actual XP thresholds.
for(let i=0;i<30&&!state.discoveredRouteIds.includes('SCOUT_IRONWOOD');i++){
 const next=guide()!;assert.ok(next.routeId);
 const r=reserveScout({state,authority,receipts,routeId:next.routeId!,kind:next.id==='scouting2_practice'?'practice':'route',companionIds:[],requestId:'starter_'+String(++seq),now});
 receipts.push(r);const waitStep=guide()!;assert.equal(waitStep.id,'scouting2_wait');assert.match(waitStep.title,/Scouting /,'wait step names the zone');now=r.endsAt;
 const claimStep=guide()!;assert.equal(claimStep.id,'scouting2_claim');assert.match(claimStep.title,/scout has returned/,'claim step names the zone');
 const result=scoutClaimPreview(r,state,now);
 receipts=receipts.map(x=>x===r?result.receipt:x);
 const xp=state.explorationXp+result.explorationXp;
 state={...state,explorationXp:xp,explorationLevel:accountExplorationLevelFromXp(xp),discoveredRouteIds:result.discoveredRouteIds};
 now++;
}
assert.ok(state.discoveredRouteIds.includes('SCOUT_IRONWOOD'));
assert.ok(state.explorationLevel>=3);
assert.ok(receipts.some(r=>r.kind==='practice'));
assert.ok(receipts.every(r=>r.loanedGuide&&r.status==='claimed'));
const returning=scoutingGuide({state,receipts,now,ownedCompanionCount:0,returningPlayer:true});
assert.equal(returning?.id,'scouting2_returning');
assert.deepEqual(normalizeScoutingGuideAcknowledgements(['ironwood_scout','scouting2_intro','scouting2_intro','unknown']),['scouting2_intro']);
const host:FirstSessionTutorialHost={character:{level:7},quests:[{questId:'QST_001',status:'claimed',progress:5},{questId:'QST_002',status:'claimed',progress:2},{questId:'QST_003',status:'active',progress:0}]};
const initial={...state,explorationXp:0,explorationLevel:1,discoveredRouteIds:[]};
const view=firstSessionScoutingReview(host,{state:initial,receipts:[],now,ownedCompanionCount:0},['ironwood_scout']);
assert.equal(view?.destination,'Skills');assert.equal(view?.highlightPrimary,'Skills');assert.equal(view?.highlightBeacon,'scouting-overview');
assert.equal(tutorialActionV2(view!).target,'scouting');
assert.match(view!.hint,/Skills → Exploration/);
const first=reserveScout({state:initial,authority,receipts:[],routeId:'scout2:SCOUT_GREENFIELDS',kind:'route',companionIds:[],requestId:'tutorial_route_1',now});
const waiting=firstSessionScoutingReview(host,{state:initial,receipts:[first],now,ownedCompanionCount:0})!;
assert.equal(waiting.highlightBeacon,'scouting-active');
assert.equal(tutorialActionV2(waiting).target,'scouting');
assert.equal(tutorialActionV2(waiting).label,'View scouting');
const ready=firstSessionScoutingReview(host,{state:initial,receipts:[first],now:first.endsAt,ownedCompanionCount:0})!;
assert.equal(ready.highlightBeacon,'scouting-claim');
assert.equal(tutorialActionV2(ready).target,'scouting');
assert.equal(tutorialActionV2(ready).label,'Collect report');
assert.equal(firstSessionScoutingReview(host,{state:initial,receipts:[{...first,characterId:'other'}],now:first.endsAt,ownedCompanionCount:0}),undefined);
assert.equal(firstSessionScoutingReview({...host,quests:host.quests.filter(q=>q.questId!=='QST_002')},{state:initial,receipts:[],now,ownedCompanionCount:0}),undefined);
const legacy=firstSessionTutorialStep({...host,currentRegionId:'IRONWOOD',activity:{kind:'exploration',targetId:'SCOUT_IRONWOOD'}})!;
assert.equal(legacy.id,'ironwood_scout_collect');
assert.equal(tutorialActionV2(legacy).target,'activity');
assert.equal(host.quests.find(q=>q.questId==='QST_003')?.status,'active');
assert.equal(firstSessionScoutingReview(host,{state,receipts,now,ownedCompanionCount:0}),undefined);
assert.equal(firstSessionScoutingReview({...host,quests:host.quests.map(q=>q.questId==='QST_003'?{...q,status:'complete'}:q)},{state,receipts,now,ownedCompanionCount:0})?.id,'claim_qst003');
assert.ok(SCOUTING_COMPANION_TOUR.some(s=>s.section==='Scouting'));
assert.ok(!SCOUTING_COMPANION_TOUR.some(s=>String(s.section)==='Expeditions'));
console.log('PASS scouting tutorial: complete guide-only starter route chain, versioned acknowledgment, returning players, existing quest claims');

// Contextual optional learning must not interrupt the starter story or promise rare discoveries.
const owned={UNIT_001:{companionId:'UNIT_001',level:10,xp:0,ascensionTier:0 as const,bondLevel:1,bondXp:0,bondTraitUnlocked:false}};
const surveyAuthority:ScoutAuthority={...authority,owned};
const mapped:ScoutState={...state,explorationLevel:8,discoveredRouteIds:['SCOUT_GREENFIELDS','SCOUT_IRONWOOD']};
const context={starterStoryClaimed:true,authority:surveyAuthority};
const optional={state:mapped,receipts:[] as ScoutReceipt[],context};
const survey=scoutingContextualGuide(optional)!;
assert.equal(survey.id,'scouting2_survey');
assert.match(survey.body,/not guaranteed/);
assert.equal(survey.routeId,'scout2:SCOUT_GREENFIELDS');
assert.equal(scoutingContextualGuide({...optional,context:{...context,starterStoryClaimed:false}}),undefined);
assert.equal(scoutingContextualGuide({...optional,context:{...context,authority}}),undefined);
assert.equal(scoutingContextualGuide({...optional,context:{...context,authority:{...surveyAuthority,equipped:new Set(['UNIT_001'])}}}),undefined);
assert.equal(scoutingContextualGuide({...optional,state:{...mapped,discoveredRouteIds:[],retainedPrerequisiteRouteIds:['SCOUT_GREENFIELDS']}}),undefined);
assert.equal(scoutingContextualGuide({...optional,acknowledged:['scouting2_survey']}),undefined);
assert.equal(scoutingContextualGuide({...optional,receipts:[{...first,characterId:'other'}]}),undefined);
const camp={accountId:'a',characterId:'other',assignmentId:'camp_01',missionId:'MISSION_SCOUT_2H',companionIds:['UNIT_001'],endsAt:now-1,status:'active' as const,explorationXp:100};
assert.equal(scoutingContextualGuide({...optional,context:{...context,authority:{...surveyAuthority,campAssignments:[camp]}}}),undefined);
const elite={accountId:'a',characterId:'c',eliteId:'SCOUT_ELITE_IRONWOOD',routeId:'SCOUT_IRONWOOD',completionId:'survey_01',settled:true,discovered:true,kind:'survey' as const,explorationLevelAtDispatch:8,companionCount:1};
const eliteGuide=scoutingContextualGuide({...optional,context:{...context,eliteEvidence:[elite]}})!;
assert.equal(eliteGuide.id,'scouting2_elite_discovered');
assert.equal(eliteGuide.beacon,'scouting-collection');
assert.doesNotMatch(JSON.stringify(eliteGuide),/Thornfang Alpha|Hidden wolf den/);
assert.equal(scoutingContextualGuide({...optional,context:{...context,eliteEvidence:[{...elite,settled:false}]}})?.id,'scouting2_survey');
assert.equal(scoutingContextualGuide({...optional,context:{...context,eliteEvidence:[{...elite,accountId:'foreign'}]}})?.id,'scouting2_survey');
assert.equal(scoutingContextualGuide({...optional,context:{...context,eliteEvidence:[{...elite,explorationLevelAtDispatch:7}]}})?.id,'scouting2_survey');
assert.equal(scoutingGuide({...optional,now,ownedCompanionCount:1})?.id,'scouting2_survey');
assert.deepEqual(normalizeScoutingGuideAcknowledgements(['scouting2_survey','scouting2_elite_discovered','scouting2_survey']),['scouting2_survey','scouting2_elite_discovered']);
console.log('PASS contextual survey guidance and settled elite introduction');

// Simulate restoring tutorial state after process restart using a server snapshot.
import type {ScoutingSnapshotProjection} from '../../../backend/src/server/exploration/scouting-types';
const snapshot:ScoutingSnapshotProjection={account:{accountId:'a',xp:0,level:1,creditedDiscoveryIds:[],retainedSlots:1},character:{characterId:'c',retainedRegionIds:['GREENFIELDS'],retainedAreaIds:[],discoveredRouteIds:[]},assignments:[],camp:{level:0,capacity:0,active:0},legacyReports:0};
const recovery={accountId:'a',characterId:'c',host,snapshot,nowMs:1000};
assert.equal(scoutingStoryRecovery(recovery).status,'choose_route');
assert.equal(scoutingStoryRecovery({...recovery,snapshot:undefined}).status,'unverified');
assert.equal(scoutingStoryRecovery({...recovery,accountId:'foreign'}).status,'unverified');
assert.equal(scoutingStoryRecovery({...recovery,characterId:'other'}).status,'unverified');
const assignment:ScoutingSnapshotProjection['assignments'][number]={assignmentId:'saved_report',characterId:'c',kind:'route',status:'active',endsAt:new Date(2000).toISOString(),companionIds:[],explorationXp:100};
const withAssignment={...snapshot,assignments:[assignment]};
assert.deepEqual(scoutingStoryRecovery({...recovery,snapshot:withAssignment}),{status:'report_waiting',assignmentId:'saved_report'});
assert.deepEqual(scoutingStoryRecovery({...recovery,snapshot:withAssignment,nowMs:2000}),{status:'report_refresh_required',assignmentId:'saved_report'});
assert.deepEqual(scoutingStoryRecovery({...recovery,snapshot:{...snapshot,assignments:[{...assignment,status:'completed'}]},nowMs:2000}),{status:'report_ready',assignmentId:'saved_report'});
assert.equal(scoutingStoryRecovery({...recovery,snapshot:{...snapshot,assignments:[{...assignment,characterId:'other',status:'completed'}]}}).status,'assignment_elsewhere');
assert.equal(scoutingStoryRecovery({...recovery,snapshot:{...snapshot,assignments:[assignment,{...assignment,assignmentId:'duplicate'}]}}).status,'unverified');
assert.equal(scoutingStoryRecovery({...recovery,snapshot:{...snapshot,assignments:[{...assignment,status:'claimed'}]}}).status,'choose_route');
assert.equal(scoutingStoryRecovery({...recovery,snapshot:{...snapshot,account:{...snapshot.account,creditedDiscoveryIds:['SCOUT_IRONWOOD']}}}).status,'choose_route');
const discoveredSnapshot={...snapshot,character:{...snapshot.character,discoveredRouteIds:['SCOUT_IRONWOOD']}};
assert.equal(scoutingStoryRecovery({...recovery,snapshot:discoveredSnapshot}).status,'story_sync_required');
assert.equal(scoutingStoryRecovery({...recovery,snapshot:{...snapshot,character:{...snapshot.character,discoveredRouteIds:['SCOUT_GREENFIELDS']}}}).status,'story_sync_required');
const storyHost=(status:'complete'|'claimed'|'locked'):FirstSessionTutorialHost=>({...host,quests:host.quests.map(q=>q.questId==='QST_003'?{...q,status}:q)});
assert.equal(scoutingStoryRecovery({...recovery,snapshot:discoveredSnapshot,host:storyHost('complete')}).status,'story_claim_ready');
assert.equal(scoutingStoryRecovery({...recovery,snapshot:discoveredSnapshot,host:storyHost('claimed')}).status,'story_claimed');
assert.equal(scoutingStoryRecovery({...recovery,snapshot:discoveredSnapshot,host:storyHost('locked')}).status,'story_locked');
assert.equal(scoutingStoryRecovery({...recovery,host:{...host,quests:host.quests.filter(q=>q.questId!=='QST_002')}}).status,'not_applicable');
assert.equal(host.quests.find(q=>q.questId==='QST_003')?.status,'active');
console.log('PASS snapshot-based Scouting tutorial restart recovery and authoritative story boundaries');

// All three starter roles are equally eligible for basic discovery and surveys;
// the only companion can remain equipped while the free guide runs the story.
const noStarter={unlockedCombatCompanionIds:[] as string[]};
assert.equal(scoutingStarterChoiceReview(host,noStarter),'early_choice_candidate');
assert.equal(scoutingStarterChoiceReview({...host,quests:host.quests.filter(q=>q.questId!=='QST_002')},noStarter),'locked');
assert.equal(scoutingStarterChoiceReview(host,undefined),'unverified');
assert.equal(scoutingStarterChoiceReview({...host,quests:[...host.quests,{questId:'QST_005',status:'claimed',progress:1}]},noStarter),'legacy_eligible');
for(const id of ['UNIT_001','UNIT_002','UNIT_003']){
 assert.equal(scoutingStarterChoiceReview(host,{...noStarter,starterCombatCompanionId:id}),'already_owned');
 assert.equal(scoutingStarterChoiceReview(host,{unlockedCombatCompanionIds:[id]}),'already_owned');
 const solo:ScoutAuthority={...authority,owned:{[id]:{...owned.UNIT_001,companionId:id}}};
 const dispatchInput={state:initial,authority:solo,receipts:[],routeId:'scout2:SCOUT_GREENFIELDS',kind:'route' as const,companionIds:[id],requestId:'solo_'+id,now};
 const discovery=reserveScout(dispatchInput);
 assert.equal(discovery.loanedGuide,false);assert.deepEqual(discovery.companionIds,[id]);
 const surveyInput={...dispatchInput,state:mapped,kind:'survey' as const,requestId:'survey_'+id,trainingMinutes:5 as const};
 assert.equal(reserveScout(surveyInput).companionIds.length,1);
 assert.throws(()=>reserveScout({...surveyInput,companionIds:[]}),/companion_required/);
 const equipped={...solo,equipped:new Set([id])};
 assert.throws(()=>reserveScout({...dispatchInput,authority:equipped}),/companion_unavailable/);
 assert.equal(reserveScout({...dispatchInput,authority:equipped,companionIds:[]}).loanedGuide,true);
}
console.log('PASS candidate early starter choice and one-companion role-neutral scouting');

assert.deepEqual(starterStoryZoneSuggestion(initial,host),{routeId:'scout2:SCOUT_GREENFIELDS',kind:'route'});
assert.equal(starterStoryZoneSuggestion({...initial,discoveredRouteIds:['SCOUT_GREENFIELDS']},host),undefined);
assert.equal(starterStoryZoneSuggestion({...initial,discoveredRouteIds:['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK']},host),undefined);
assert.equal(starterStoryZoneSuggestion({...initial,explorationLevel:3,discoveredRouteIds:['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK']},host),undefined);
assert.deepEqual(starterStoryZoneSuggestion({...initial,explorationLevel:3,retainedPrerequisiteRouteIds:['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK']},host),{routeId:'scout2:SCOUT_GREENFIELDS',kind:'route'});
assert.equal(starterStoryZoneSuggestion({...initial,discoveredRouteIds:['SCOUT_IRONWOOD']},host),undefined);
assert.equal(starterStoryZoneSuggestion(initial,storyHost('claimed')),undefined);
assert.equal(starterStoryZoneSuggestion(initial,{...host,quests:host.quests.filter(q=>q.questId!=='QST_002')}),undefined);
console.log('PASS recommended illustrated zone follows the confirmed starter story chain');

// Zone-aware guide text names the specific zone, route and requirements.
const midgame:ScoutState={accountId:'a',characterId:'c',explorationLevel:5,explorationXp:600,discoveredRouteIds:['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK','SCOUT_IRONWOOD','SCOUT_OLD_MINES'],visitedZoneIds:['GREENFIELDS','IRONWOOD','OLD_MINES']};
const nextGuide=scoutingGuide({state:midgame,receipts:[],now,ownedCompanionCount:1,acknowledged:['scouting2_intro']})!;
assert.equal(nextGuide.id,'scouting2_next');
assert.match(nextGuide.title,/King's Road/,'scouting2_next title names the target zone');
assert.match(nextGuide.body,/King's Road/,'scouting2_next body names the route');
assert.match(nextGuide.hint,/Exploration level 5/,'scouting2_next hint includes exploration level requirement');
assert.match(nextGuide.actionLabel,/King's Road/,'scouting2_next actionLabel names the zone');

const lowExploration:ScoutState={...midgame,explorationLevel:3,discoveredRouteIds:['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK','SCOUT_IRONWOOD']};
const practiceGuide=scoutingGuide({state:lowExploration,receipts:[],now,ownedCompanionCount:1,acknowledged:['scouting2_intro']})!;
assert.equal(practiceGuide.id,'scouting2_practice');
assert.match(practiceGuide.title,/Old Mines/,'scouting2_practice title names the target zone');
assert.match(practiceGuide.hint,/Old Mines/,'scouting2_practice hint names the target zone');
console.log('PASS zone-aware guide text names specific zones, routes and requirements');

const routeChain=['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK','SCOUT_IRONWOOD','SCOUT_OLD_MINES','SCOUT_KINGS_ROAD'];
for(let i=0;i<routeChain.length;i++){
 const known=routeChain.slice(0,i);
 const next=earlyScoutingGuidance({...initial,explorationLevel:10,discoveredRouteIds:known},host);
 assert.equal(next?.next.legacyId,routeChain[i]);assert.equal(next?.availability,'available','remote mapping uses exploration, not host level');
}
const low=earlyScoutingGuidance({...initial,discoveredRouteIds:routeChain.slice(0,2)},host);
assert.equal(low?.next.legacyId,'SCOUT_IRONWOOD');assert.equal(low?.availability,'exploration_level');assert.equal(low?.practice?.legacyId,'SCOUT_GREENFIELDS');
assert.equal(earlyScoutingGuidance({...initial,explorationLevel:10,discoveredRouteIds:[],retainedPrerequisiteRouteIds:routeChain},{...host,quests:host.quests.map(q=>q.questId==='QST_003'?{...q,status:'claimed' as const}:q)}),undefined,'returning retained chain is not forced to remap');
assert.equal(earlyScoutingGuidance({...initial,discoveredRouteIds:routeChain},host),undefined,'complete chain has no prompt');
