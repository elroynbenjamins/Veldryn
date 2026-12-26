/** Hidden review copy and read-only guidance; never registered in live navigation.
 * The tutorial is a projection of authoritative evidence, not a progression command. */
import {firstSessionTutorialStep,type FirstSessionTutorialHost,type FirstSessionTutorialStep} from './first-session-tutorial';
import {COMPANION_TOUR_STEPS} from './companion-tutorial';
import {SCOUT_ROUTES,scoutingAvailability,scoutingPrerequisiteMet,scoutingReservedCompanionIds,type ScoutState,type ScoutReceipt,type ScoutAuthority} from './exploration-scouting-review';
import {WORLD_ZONES} from '../content/world-map';

import {companionServerDefinition} from '../../../../backend/src/server/companions/content';
import {SCOUTING_ELITES,scoutingEliteAccessReview,type EliteDiscoveryEvidence,type EliteCharacterAccess} from '../../../../backend/src/server/exploration/scouting-elite-review';

import type {ScoutingSnapshotProjection} from '../../../../backend/src/server/exploration/scouting-types';

export const SCOUT_TUTORIAL_RELEASED=false as const;
export const SCOUT_TUTORIAL_VERSION=2;
/** Proposed earlier account-wide starter choice for 2.0. This is eligibility
 * presentation only: the existing authoritative companion_starter command
 * still requires QST_005 until the coordinated server cutover. */
export const SCOUTING_STARTER_CHOICE_REVIEW_QUEST='QST_002' as const;
export function scoutingStarterChoiceReview(host:FirstSessionTutorialHost,account:{starterCombatCompanionId?:string;unlockedCombatCompanionIds:readonly string[]}|undefined){
 if(!host.character||!account)return 'unverified' as const;
 if(account.starterCombatCompanionId||account.unlockedCombatCompanionIds.some(id=>['UNIT_001','UNIT_002','UNIT_003'].includes(id)))return 'already_owned' as const;
 if(host.quests.some(q=>q.questId==='QST_005'&&q.status==='claimed'))return 'legacy_eligible' as const;
 return ['QST_001',SCOUTING_STARTER_CHOICE_REVIEW_QUEST].every(id=>host.quests.some(q=>q.questId===id&&q.status==='claimed'))?'early_choice_candidate' as const:'locked' as const;
}
export const SCOUT_GUIDE_IDS=['scouting2_intro','scouting2_dispatch','scouting2_wait','scouting2_claim','scouting2_practice','scouting2_next','scouting2_owned','scouting2_returning','scouting2_survey','scouting2_elite_discovered'] as const;
export type ScoutGuideId=typeof SCOUT_GUIDE_IDS[number];
export type ScoutGuideStep={id:ScoutGuideId;title:string;body:string;hint:string;actionLabel:string;destination:'Skills';beacon:string;routeId?:string};
const step=(id:ScoutGuideId,title:string,body:string,hint:string,actionLabel:string,beacon:string,routeId?:string):ScoutGuideStep=>({id,title,body,hint,actionLabel,destination:'Skills',beacon,routeId});
function zoneName(zoneId:string){return WORLD_ZONES.find(z=>z.id===zoneId)?.name??zoneId;}
function routeUnlockSummary(route:{targetRegion?:string;monsterId?:string}){
 if(route.targetRegion&&route.monsterId)return 'a new encounter and access to '+zoneName(route.targetRegion);
 if(route.targetRegion)return 'access to '+zoneName(route.targetRegion);
 if(route.monsterId)return 'a new encounter';
 return 'new discoveries';
}
export function normalizeScoutingGuideAcknowledgements(value:unknown):ScoutGuideId[]{
 return Array.isArray(value)?[...new Set(value.filter((id):id is ScoutGuideId=>typeof id==='string'&&(SCOUT_GUIDE_IDS as readonly string[]).includes(id)))]:[];
}
/** Optional contextual learning only after the starter story is settled.
 * Trusted review caller supplies current account custody and settled survey evidence.
 * This never dispatches, claims, unlocks combat or exposes an undiscovered elite. */
export type ScoutContextualEvidence={starterStoryClaimed:boolean;authority:ScoutAuthority;eliteEvidence?:readonly EliteDiscoveryEvidence[];eliteAccess?:EliteCharacterAccess};
export function scoutingContextualGuide(input:{state:ScoutState;receipts:readonly ScoutReceipt[];acknowledged?:readonly ScoutGuideId[];context:ScoutContextualEvidence}):ScoutGuideStep|undefined{
 const {state,receipts,context}=input,seen=new Set(input.acknowledged??[]);
 if(!state.accountId||!state.characterId||!context.starterStoryClaimed)return;
 if(receipts.some(r=>r.accountId===state.accountId&&r.status==='active')||(context.authority.campAssignments??[]).some(a=>a.accountId===state.accountId&&a.status==='active'&&a.explorationXp>0))return;
 if(!seen.has('scouting2_elite_discovered')){
  const discovered=SCOUTING_ELITES.some(e=>{const status=scoutingEliteAccessReview(e.id,state.accountId,state.characterId,context.eliteEvidence??[],context.eliteAccess).status;return status!=='undiscovered'&&status!=='unknown';});
  if(discovered)return step('scouting2_elite_discovered','A hidden encounter was discovered','Your survey revealed an unusual encounter. Check the discovery in Exploration; combat level and travel requirements still apply.','Review the discovery before attempting combat.','View discoveries','scouting-collection');
 }
 if(seen.has('scouting2_survey'))return;
 const reserved=scoutingReservedCompanionIds(state.accountId,context.authority,receipts);
 const hasAvailable=Object.entries(context.authority.owned).some(([id,owned])=>owned.companionId===id&&!!companionServerDefinition(id)&&!reserved.has(id));
 if(!hasAvailable)return;
 const route=SCOUT_ROUTES.find(r=>r.released&&scoutingAvailability(state,r,'survey')==='available');
 if(!route)return;
 return step('scouting2_survey','Look beyond the mapped trail','One idle companion is enough for a survey. Earn Exploration XP and, in eligible locations, a chance of rare discoveries. Results are not guaranteed.','Choose a mapped route and review the survey duration before dispatch.','Review surveys','scouting-survey',route.id);
}
export function scoutingGuide(input:{state:ScoutState;receipts:readonly ScoutReceipt[];now:number;ownedCompanionCount:number;acknowledged?:readonly ScoutGuideId[];returningPlayer?:boolean;context?:ScoutContextualEvidence}):ScoutGuideStep|undefined{
 const {state,receipts,now,ownedCompanionCount}=input,seen=new Set(input.acknowledged??[]);
 if(!state.accountId||!state.characterId)return;
 const active=receipts.find(r=>r.accountId===state.accountId&&r.characterId===state.characterId&&r.status==='active');
 const ownKnown=state.discoveredRouteIds;
 if(active){
  const activeRoute=SCOUT_ROUTES.find(r=>r.id===active.routeId);
  const activeZone=activeRoute?zoneName(activeRoute.zoneId):'the region';
  if(now>=active.endsAt)return step('scouting2_claim','Your '+activeZone+' scout has returned','Collect the scouting report from '+activeZone+' to earn Exploration experience and record any discovery.','Open the completed assignment.','Collect report','scouting-claim',active.routeId);
  return step('scouting2_wait','Scouting '+activeZone,'Your companion is exploring '+activeZone+'. Scouting continues while you gather, craft, fight or leave the screen.','Come back when the timer finishes.','View scouting','scouting-active',active.routeId);
 }
 if(receipts.some(r=>r.accountId===state.accountId&&r.status==='active'))return; // Another character owns the account slot; no duplicate dispatch hint.
 if(input.returningPlayer&&(ownKnown.length>0||(state.retainedPrerequisiteRouteIds?.length??0)>0)&&!seen.has('scouting2_returning'))return step('scouting2_returning','Exploration has changed','Your mapped routes and Exploration XP are preserved. Companion Expeditions are moving into Scouting.','Review existing discoveries; old assignments retain their original claims.','Open Exploration','scouting-overview');
 if(ownKnown.length===0&&!(state.retainedPrerequisiteRouteIds?.length)&&!seen.has('scouting2_intro'))return step('scouting2_intro','Meet your first scout','Scouting finds routes while your character continues other activities. Recruit your first companion before dispatching.','Open Skills → Exploration.','Open Exploration','scouting-overview');
 if(input.context){
  if((input.context.authority.campAssignments??[]).some(a=>a.accountId===state.accountId&&a.status==='active'&&a.explorationXp>0))return;
  const contextual=scoutingContextualGuide({...input,context:input.context});
  if(contextual)return contextual;
 }
 const next=SCOUT_ROUTES.find(r=>r.released&&!scoutingPrerequisiteMet(state,r.legacyId)&&scoutingAvailability(state,r,'route')==='available');
 if(next){
  const nextZone=zoneName(next.zoneId);
  const unlocks=routeUnlockSummary(next);
  if(ownKnown.length===0)return step('scouting2_dispatch','Scout '+nextZone,'Send your first companion to '+nextZone+'. '+next.name+' discovers '+unlocks+'. Route discoveries are guaranteed.','Open Skills → Exploration and dispatch your scout.','Choose scout','scouting-dispatch',next.id);
  return step('scouting2_next','Discover '+nextZone,''+next.name+' is now available. Completing it discovers '+unlocks+'. One available companion is enough; if equipped, stop combat assistance first.','Requires Exploration level '+next.requiredExplorationLevel+'. Your character’s travel and combat requirements are separate.','Scout '+nextZone,'scouting-dispatch',next.id);
 }
 const practice=SCOUT_ROUTES.filter(r=>r.released&&scoutingAvailability(state,r,'practice')==='available').sort((a,b)=>b.xp/b.seconds-a.xp/a.seconds)[0];
 const future=SCOUT_ROUTES.find(r=>r.released&&!scoutingPrerequisiteMet(state,r.legacyId));
 if(future&&practice){
  const targetZone=zoneName(future.zoneId);
  return step('scouting2_practice','Train toward '+targetZone,'Repeat a mapped route to earn Exploration XP. '+future.name+' requires Exploration level '+future.requiredExplorationLevel+'.','Choose Training (under More activities when Survey is available) for quick XP toward '+targetZone+'.','Start training','scouting-practice',practice.id);
 }
 if(ownedCompanionCount>0&&!seen.has('scouting2_owned'))return step('scouting2_owned','Send your own companions','Idle companions can scout faster and later take longer surveys. Equipped or busy companions cannot be assigned.','Compare team bonuses before dispatch.','Choose companions','scouting-team');
 return;
}
/** Preserve existing quest status and claims. Only replace obsolete presentation
 * for A Hound's Trail; do not make the tutorial itself complete QST_003. */
export function firstSessionScoutingReview(host:FirstSessionTutorialHost,scout:{state:ScoutState;receipts:readonly ScoutReceipt[];now:number;ownedCompanionCount:number;acknowledged?:readonly ScoutGuideId[]},legacyCompleted:readonly string[]=[]):FirstSessionTutorialStep|undefined{
 const original=firstSessionTutorialStep(host,legacyCompleted);
 const q=host.quests.find(r=>r.questId==='QST_003');
 // Other early quests, claims, and combat progression retain their existing path.
 if(!host.character||q?.status!=='active'||!['QST_001','QST_002'].every(id=>host.quests.some(r=>r.questId===id&&r.status==='claimed')))return original;
 // A settled starter discovery is not a quest grant: let authoritative quest
 // refresh resolve eligibility. Never force a returning player to scout again.
 if(scout.state.discoveredRouteIds.some(id=>id==='SCOUT_GREENFIELDS'||id==='SCOUT_IRONWOOD'))return undefined;
 const guide=scoutingGuide(scout);
 if(!guide)return undefined;
 return {id:guide.id==='scouting2_claim'||guide.id==='scouting2_wait'?'ironwood_scout_collect':'ironwood_scout',questId:'QST_003',eyebrow:'COMPANION SCOUTING',title:guide.title,body:guide.body,hint:guide.hint,actionLabel:guide.actionLabel,destination:'Skills',highlightPrimary:'Skills',highlightBeacon:guide.beacon};
}
/** Restore the active story handoff from a freshly fetched authenticated snapshot.
 * This is display-only, not an RPC or a quest settlement. The caller must bind the
 * quest host and snapshot to the same current account/character and discard stale requests.
 * Elapsed time is a cue to refresh, not proof of settlement. */
export type ScoutStoryRecovery={status:'unverified'|'not_applicable'|'story_claim_ready'|'story_claimed'|'story_locked'|'story_sync_required'|'report_ready'|'report_waiting'|'report_refresh_required'|'assignment_elsewhere'|'choose_route';assignmentId?:string};
export function scoutingStoryRecovery(input:{accountId:string;characterId:string;host:FirstSessionTutorialHost;snapshot?:ScoutingSnapshotProjection;nowMs:number}):ScoutStoryRecovery{
 const {accountId,characterId,host,snapshot,nowMs}=input;
 if(!accountId||!characterId||!host.character||!snapshot||snapshot.account.accountId!==accountId||snapshot.character.characterId!==characterId||!Number.isSafeInteger(nowMs)||nowMs<0)return {status:'unverified'};
 const prior=['QST_001','QST_002'].every(id=>host.quests.some(q=>q.questId===id&&q.status==='claimed'));
 const q=host.quests.find(q=>q.questId==='QST_003');
 if(!prior||!q)return {status:'not_applicable'};
 if(q.status==='claimed')return {status:'story_claimed'};
 if(q.status==='complete')return {status:'story_claim_ready'};
 if(q.status==='locked')return {status:'story_locked'};
 if(snapshot.character.discoveredRouteIds.some(id=>id==='SCOUT_GREENFIELDS'||id==='SCOUT_IRONWOOD'))return {status:'story_sync_required'};
 // The account-wide XP slot remains occupied until claim, including completed assignments.
 const pending=snapshot.assignments.filter(a=>(a.status==='active'||a.status==='completed')&&a.explorationXp>0);
 if(pending.length>1)return {status:'unverified'};
 const a=pending[0];
 if(!a)return {status:'choose_route'};
 if(a.characterId!==characterId)return {status:'assignment_elsewhere'};
 const ends=Date.parse(a.endsAt);
 if(!a.assignmentId||!Number.isFinite(ends))return {status:'unverified'};
 if(a.status==='completed')return {status:'report_ready',assignmentId:a.assignmentId};
 // If an active server assignment is overdue, ask for a refresh instead of inferring completion.
 return {status:ends<=nowMs?'report_refresh_required':'report_waiting',assignmentId:a.assignmentId};
}
/** Suggest the first discovery only; retained access is not a settled discovery. */
export function starterStoryZoneSuggestion(state:ScoutState,host:FirstSessionTutorialHost){
 if(!state.accountId||!state.characterId||!host.character||!['QST_001','QST_002'].every(id=>host.quests.some(q=>q.questId===id&&q.status==='claimed'))||!host.quests.some(q=>q.questId==='QST_003'&&q.status==='active')||state.discoveredRouteIds.some(id=>id==='SCOUT_GREENFIELDS'||id==='SCOUT_IRONWOOD'))return undefined;
 const target=SCOUT_ROUTES.find(r=>r.released&&r.legacyId==='SCOUT_GREENFIELDS');
 if(target&&scoutingAvailability(state,target,'route')==='available')return {routeId:target.id,kind:'route' as const};
 return undefined;
}
export const SCOUTING_STORY_COPY={questId:'QST_003',description:'Send a companion to Greenfields and collect their report.',story:'Discover new routes and encounters while your character keeps training. Collect the first report to finish this quest; later discoveries remain separate.',objectiveRouteId:'SCOUT_GREENFIELDS'} as const;
export const SCOUTING_COMPANION_TOUR=COMPANION_TOUR_STEPS.map(s=>s.section==='Expeditions'?{...s,section:'Scouting' as const,title:'Send companions scouting',body:'Exploration and Expeditions now share a scouting board. Assign idle companions to routes and surveys while your character trains.',hint:'Open Skills → Exploration. Review availability, duration and rewards before dispatching; collect reports there.',action:'Open Exploration'}:s.section==='Sanctuary'?{...s,body:'Build facilities for daily XP, weekly Essence and scouting capacity. Housing improves individual companions.'}:s);
export const SCOUTING_GAME_GUIDE={title:'Exploration & Companion Scouting',destination:'Skills',steps:['Open Skills → Exploration → Explore and choose an illustrated zone.','Send an idle companion; your character may continue other activities.','Open Assignments and collect the report to earn Exploration XP and record discoveries.','Train for quick Exploration XP, survey mapped routes for potential rare discoveries, or send Expeditions for companion rewards.','Discoveries do not bypass separate travel, profession or combat access requirements.']} as const;

/** An inspectable early route or reachable practice, not a dispatch or quest grant. */
export function earlyScoutingGuidance(state:ScoutState,host:FirstSessionTutorialHost){
 if(!host.character||!['QST_001','QST_002'].every(id=>host.quests.some(q=>q.questId===id&&q.status==='claimed')))return;
 const early=['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK','SCOUT_IRONWOOD','SCOUT_OLD_MINES','SCOUT_KINGS_ROAD'];
 const story=starterStoryZoneSuggestion(state,host);
 const next=(story?SCOUT_ROUTES.find(r=>r.id===story.routeId):undefined)??early.map(id=>SCOUT_ROUTES.find(r=>r.legacyId===id&&r.released)).find(r=>r&&!scoutingPrerequisiteMet(state,r.legacyId));
 if(!next)return;
 const availability=scoutingAvailability(state,next,'route');
 const practice=availability==='exploration_level'?SCOUT_ROUTES.filter(r=>r.released&&early.includes(r.legacyId)&&scoutingAvailability(state,r,'practice')==='available').sort((a,b)=>b.requiredExplorationLevel-a.requiredExplorationLevel)[0]:undefined;
 return {next,availability,practice};
}
