import {timeUnits} from '../i18n/duration-format';
import {contentText} from '../i18n/content-text';
import {accountExplorationLevelFromXp} from '../core/progression';
import {scoutingRepeatXp} from '../../../../backend/src/server/exploration/scouting-xp-policy';
import {companionOwned} from '../core/companion-runtime';
import {individualCompanionPower,companionTeamPower} from '../../../../backend/src/server/companions/team';
import {adventureDurationMs,adventureDurationLabel,recommendAdventureTeam,recommendSingleCompanion} from '../core/scouting-adventure-setup';
import {scoutingCompanionAvailability} from '../core/scouting-reservations';
import {scoutingAdventureText} from '../i18n/scouting-adventure-copy';
import {companionArtSource} from '../theme/companion-art';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {LineworkIcon} from './LineworkIcon';
import {ResourceIcon} from './ResourceIcon';
import {ScoutingLootModal} from './ScoutingLootModal';
import {scoutingClaimLoot,type ScoutingClaimLoot} from '../core/scouting-claim-loot';
import {SCOUTING_LOOT_COPY} from '../i18n/scouting-loot-copy';
import {ITEMS} from '../content/items';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {randomUUID} from 'expo-crypto';
import type {GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import type {ScoutingClaimResult,ScoutingSnapshotProjection,ScoutingTrainingMinutes} from '../../../../backend/src/server/exploration/scouting-types';
import {SCOUT_ROUTES,scoutingAvailability,type ScoutState} from '../core/exploration-scouting-review';
import {companionServerDefinition} from '../../../../backend/src/server/companions/content';
import {createScoutActionQueue,scoutSnapshotMatches,scoutSnapshotHasPendingEvidence,type ScoutAction,type PendingScoutAction,type ScoutActionScope} from '../core/scouting-action-queue-review';
import {scoutingClient} from '../online/scouting-client';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {SCOUT_ACTION_COPY} from '../i18n/scouting-actions-review';
import {SCOUT_MISSION_COPY} from '../i18n/scouting-missions-review';
import {scoutingReviewText,explorationNavigationText} from '../i18n/exploration-scouting-review';
import {ScoutingCampActionsReview,availableScoutingMissions} from './ScoutingCampActionsReview';
import {RotatingExpeditionBoardReview} from './RotatingExpeditionBoardReview';
import {SCOUTING_ELITES} from '../../../../backend/src/server/exploration/scouting-elite-review';
import {SCOUT_OPTIONAL_MISSIONS} from '../core/exploration-scouting-missions-review';
import {SPECIAL_SCOUTING_MISSIONS} from '../../../../backend/src/server/exploration/scouting-special-missions-review';
import {useGameTheme} from '../theme/ThemeContext';
import {ZoneSceneArtwork} from './ZoneSceneArtwork';
import {WORLD_ZONES} from '../content/world-map';
import {WORLD_CHAPTER_GROUPS} from '../content/world-chapters';
import {currentRegionId} from '../core/combat-region';
import {regionTravelLockReason} from '../core/world-navigation';
import {progressionTravelReason} from '../i18n/progression';
import {earlyScoutingCopy} from '../i18n/early-scouting-guide';
import {starterStoryZoneSuggestion,scoutingStoryRecovery,earlyScoutingGuidance} from '../core/exploration-scouting-tutorial-review';

// Never discard an uncertain nonce without an authoritative response.
const queue=createScoutActionQueue(AsyncStorage,scoutingClient,randomUUID);
type Props={state:GameState;scope:ScoutActionScope;snapshot:ScoutingSnapshotProjection;snapshotFresh?:boolean;nowMs:number;onRefresh:()=>void;onReportsRefresh?:()=>void;onSnapshot?:(snapshot:ScoutingSnapshotProjection)=>void;recruitmentRequired?:boolean;onCommand?:(command:GameCommand)=>Promise<void>;onInventory?:()=>void};
type ShownLoot={owner:string;loot:ScoutingClaimLoot;title:string;discovery?:string};
export function ScoutingActionsReview(props:Props){
 // Held above the list: a claim refreshes the snapshot, which can blank it for a moment.
 const owner=JSON.stringify([props.scope.accountId,props.scope.characterId]);
 const [shown,setShown]=useState<ShownLoot>();
 return <>
  <ScopedActions key={owner} {...props} onLoot={(loot,title,discovery)=>setShown({owner,loot,title,discovery})}/>
  {shown?.owner===owner?<ScoutingLootModal loot={shown.loot} title={shown.title} discovery={shown.discovery} reduceMotion={props.state.settings.reduceMotion} onClose={()=>setShown(undefined)} onInventory={props.onInventory?()=>{setShown(undefined);props.onInventory?.();}:undefined}/>:null}
 </>;
}
function ScopedActions({state,scope,snapshot,snapshotFresh=true,nowMs,onRefresh,onReportsRefresh,onSnapshot,onCommand,recruitmentRequired=false,onLoot}:Props&{onLoot:(loot:ScoutingClaimLoot,title:string,discovery?:string)=>void}){
 const C=useGameTheme(),language=useGameLanguage(),copy=SCOUT_ACTION_COPY[language],missionCopy=SCOUT_MISSION_COPY[language],s=useMemo(()=>StyleSheet.create({
 root:{gap:10},row:{flexDirection:'row',flexWrap:'wrap',gap:6},button:{minHeight:44,borderWidth:1,borderRadius:8,padding:10,justifyContent:'center',alignItems:'center'},heading:{fontSize:14,fontWeight:'800'},body:{fontSize:12,lineHeight:17},report:{borderWidth:1,borderRadius:10,padding:10,gap:6},disabled:{opacity:.5},
 tabRow:{flexDirection:'row',borderBottomWidth:1},tabButton:{flex:1,minWidth:0,minHeight:44,borderBottomWidth:2,paddingHorizontal:4,paddingVertical:8,alignItems:'center',justifyContent:'center'},
 gridRow:{flexDirection:'row',gap:8,alignItems:'stretch'},zoneCard:{flex:1,minWidth:0,borderWidth:1,borderRadius:10,overflow:'hidden'},zoneArt:{aspectRatio:16/9,overflow:'hidden'},zoneInfo:{padding:9,gap:4,flex:1},zoneTitle:{fontSize:14,fontWeight:'800',flexShrink:1},zoneStatus:{fontSize:11,lineHeight:16,flexShrink:1},zoneMark:{position:'absolute',right:6,top:6,width:25,height:25,borderRadius:6,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(14,22,28,.82)'},zoneStatusRow:{flexDirection:'row',alignItems:'center',gap:4},tabLabel:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5},reportMeta:{flexDirection:'row',alignItems:'center',gap:6,flexWrap:'wrap'},reportTimer:{fontSize:18,fontWeight:'800',fontVariant:['tabular-nums']},reportFooter:{borderTopWidth:1,paddingTop:8,gap:5},reportArt:{width:78,height:54,borderRadius:7,overflow:'hidden'},reportHeading:{fontSize:15,fontWeight:'800'},chapterRow:{flexDirection:'row',alignItems:'center',gap:8},chapterArrow:{width:44,minHeight:44,justifyContent:'center',alignItems:'center',borderRadius:8,borderWidth:1},back:{minHeight:44,justifyContent:'center',alignSelf:'flex-start'}, selector:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:10,paddingVertical:6},selectorText:{flex:1,minWidth:0,gap:2},selectorGroup:{borderWidth:1,borderRadius:10,overflow:'hidden'},choiceRow:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,borderTopWidth:1},primary:{minHeight:48,borderRadius:8,alignItems:'center',justifyContent:'center',paddingHorizontal:12},
 reportCompanions:{flexDirection:'row',flexWrap:'wrap',gap:4},reportCompanion:{width:32,height:32,borderWidth:1,borderRadius:6,overflow:'hidden',alignItems:'center',justifyContent:'center'},reportCompanionImage:{width:'100%',height:'100%'},journalRow:{flexDirection:'row',alignItems:'flex-start',gap:8},collectionTrack:{height:6,borderRadius:3,overflow:'hidden'},collectionEntry:{borderTopWidth:1,paddingTop:6,flexDirection:'row',alignItems:'center',gap:6},
 routeHero:{borderWidth:1,borderRadius:10,padding:8,gap:6,overflow:'hidden'},panorama:{height:110,borderRadius:8,overflow:'hidden'},routeHeading:{flexDirection:'row',alignItems:'flex-start',gap:6},routeTitle:{flex:1,minWidth:0,fontSize:15,fontWeight:'800'},routeStatus:{maxWidth:'45%',fontSize:11,fontWeight:'800',textAlign:'right'},routeOptions:{gap:6},routeOption:{minHeight:58,borderWidth:1,borderRadius:8,padding:6,flexDirection:'row',alignItems:'center',gap:8},routeThumb:{width:66,height:48,borderRadius:6,overflow:'hidden'},routeOptionText:{flex:1,minWidth:0,gap:2},routeMetrics:{flexDirection:'row',flexWrap:'wrap',gap:6},routeMetric:{fontSize:12,fontWeight:'700'},
 }),[]);
 const {fontScale}=useWindowDimensions();
 const [contentWidth,setContentWidth]=useState(0);
 const singleColumn=contentWidth>0&&(contentWidth<250||contentWidth/Math.max(1,fontScale,state.settings.textScale??1)<230);
 const columnCount=singleColumn?1:2;
 const [loadAttempt,setLoadAttempt]=useState(0);
 const [ready,setReady]=useState(false),[pending,setPending]=useState<PendingScoutAction>(),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const storyRecovery=scoutingStoryRecovery({accountId:scope.accountId,characterId:scope.characterId,host:state,snapshot:snapshotFresh?snapshot:undefined,nowMs});
 const [tab,setTab]=useState<'Explore'|'Missions'|'Assignments'>(()=>storyRecovery.status==='choose_route'?'Explore':snapshot.assignments.some(a=>a.status==='active'||a.status==='completed')?'Assignments':'Explore');
 const [page,setPage]=useState<'zones'|'detail'|'journal'>('zones');
 const [chapterId,setChapterId]=useState(()=>storyRecovery.status==='choose_route'?'ASTERFALL_HEARTLANDS':WORLD_CHAPTER_GROUPS.find(g=>g.regionIds.includes(currentRegionId(state))&&SCOUT_ROUTES.some(r=>r.released&&g.regionIds.includes(r.zoneId)))?.id??'ASTERFALL_HEARTLANDS');
 const [selected,setSelected]=useState<string>(),[teamOverride,setTeamOverride]=useState<string[]>(),[selectedMission,setSelectedMission]=useState<string>();
 const [showTeam,setShowTeam]=useState(false),[showSetup,setShowSetup]=useState(false),[showAdvanced,setShowAdvanced]=useState(false),[trainingKind,setTrainingKind]=useState<'route'|'practice'|'survey'|'mission'>('route');
 const active=useRef(false),flight=useRef(false),deadlineChecked=useRef(new Set<string>()),autoRecoveryChecked=useRef(new Set<string>()),boardRefreshChecked=useRef<number|undefined>(undefined);
 useEffect(()=>{
  active.current=true;
  let current=true;
  setReady(false);setError(false);
  void queue.load(scope.accountId).then(p=>{if(current){setPending(p);setReady(true);}}).catch(()=>{if(current)setError(true)});
  return()=>{current=false;active.current=false};
 },[scope.accountId,loadAttempt]);
 const owns=scoutSnapshotMatches(scope,snapshot)&&state.account.longTermAccountScopeId===scope.accountId&&state.character?.id===scope.characterId;
 const running=snapshot.assignments.filter(a=>a.status==='active'||a.status==='completed');
 const recentClaimed=recruitmentRequired?[]:snapshot.assignments.filter(a=>a.status==='claimed'&&(a.companionMasteryXpAwarded!==undefined||a.rareDiscovery!==undefined)).sort((a,b)=>Date.parse(b.endsAt)-Date.parse(a.endsAt)||a.assignmentId.localeCompare(b.assignmentId)).slice(0,5);
 const reports=[...running].sort((a,b)=>Number(b.status==='completed')-Number(a.status==='completed')||Date.parse(a.endsAt)-Date.parse(b.endsAt)||a.assignmentId.localeCompare(b.assignmentId)).concat(recentClaimed);
 const trainingBusy=running.some(a=>a.kind!=='camp'||a.explorationXp>0);
 useEffect(()=>{
  if(!owns||!snapshotFresh||!ready||busy||pending||flight.current||!onReportsRefresh)return;
  const due=running.filter(a=>a.status==='active'&&Number.isFinite(Date.parse(a.endsAt))&&Date.parse(a.endsAt)<=nowMs&&!deadlineChecked.current.has(a.assignmentId));
  const board=snapshot.expeditionBoard;
  const refreshBoard=!!board&&board.expiresAt<=nowMs&&boardRefreshChecked.current!==board.rotation;
  if(!due.length&&!refreshBoard)return;
  if(refreshBoard)boardRefreshChecked.current=board!.rotation;
  due.forEach(a=>deadlineChecked.current.add(a.assignmentId));onReportsRefresh();
 },[owns,snapshotFresh,ready,busy,pending,running,nowMs,onReportsRefresh,snapshot.expeditionBoard]);
 const {busy:busyIds,releasable:equippedHere}=scoutingCompanionAvailability(state,running);
 const available=(state.account.unlockedCombatCompanionIds??[]).filter(id=>!busyIds.has(id)&&!!state.account.combatCompanionProgress?.[id]&&!!companionServerDefinition(id));
 const owned=useMemo(()=>companionOwned(state),[state.account.unlockedCombatCompanionIds,state.account.combatCompanionProgress,state.account.companionMasteryXp,state.account.companionHousingTiers]);
 const recommendedTeam=recommendSingleCompanion(SCOUT_ROUTES.find(r=>r.id===selected)?.zoneId,available,owned);
 const selectedTeam=teamOverride??recommendedTeam;
 const validTeam=selectedTeam.every(id=>available.includes(id));
 const selectedPower=selectedTeam.length&&selectedTeam.every(id=>!!owned[id]&&!!companionServerDefinition(id))?companionTeamPower(selectedTeam,owned):0;
 const releaseCompanion=async()=>{
  if(!owns||!snapshotFresh||!onCommand||!equippedHere||flight.current)return;
  flight.current=true;setBusy(true);setError(false);
  try{await onCommand({type:'companion_unequip'});if(active.current)onRefresh();}
  catch{if(active.current)setError(true);}
  finally{flight.current=false;if(active.current)setBusy(false);}
 };
 const scout:ScoutState={accountId:scope.accountId,characterId:scope.characterId,explorationLevel:accountExplorationLevelFromXp(snapshot.account.xp),explorationXp:snapshot.account.xp,discoveredRouteIds:snapshot.character.discoveredRouteIds,visitedZoneIds:snapshot.character.retainedRegionIds,retainedPrerequisiteRouteIds:snapshot.character.retainedPrerequisiteRouteIds};
 const routes=SCOUT_ROUTES.filter(r=>r.released);
 const storySuggestion=storyRecovery.status==='choose_route'?starterStoryZoneSuggestion(scout,state):undefined;
 const nextGuide=owns&&snapshotFresh&&!recruitmentRequired&&!trainingBusy?earlyScoutingGuidance(scout,state):undefined;
 const guideCopy=earlyScoutingCopy[language];
 const guideZone=WORLD_ZONES.find(z=>z.id===nextGuide?.next.zoneId);
 const guideTravelLock=guideZone?regionTravelLockReason(state,guideZone):undefined;
 const mappedCount=routes.filter(r=>snapshot.account.creditedDiscoveryIds.includes(r.legacyId)).length;
 const route=routes.find(r=>r.id===selected);
 const here=currentRegionId(state);
 const chapters=WORLD_CHAPTER_GROUPS.filter(g=>routes.some(r=>g.regionIds.includes(r.zoneId)));
 const chapterIndex=Math.max(0,chapters.findIndex(g=>g.id===chapterId));
 const chapter=chapters[chapterIndex];
 const chapterRoutes=routes.filter(r=>chapter?.regionIds.includes(r.zoneId));
 const nav=(key:Parameters<typeof explorationNavigationText>[1])=>explorationNavigationText(language,key);
 const eligibleMissions=useMemo(()=>availableScoutingMissions(snapshot),[snapshot]);
 const availableMissionTeamKey=available.join('|');
 const readyMissionIds=useMemo(()=>new Set(eligibleMissions.filter(m=>recommendAdventureTeam(m.missionId,m.special,availableMissionTeamKey.split('|').filter(Boolean),owned,snapshot.camp.level).length>0).map(m=>m.missionId)),[eligibleMissions,availableMissionTeamKey,owned,snapshot.camp.level]);
 // The Missions tab is the repeatable companion expedition board. Landmark
 // discoveries stay in their zone; unavailable expeditions remain visible there.
 const expeditionMissions=eligibleMissions.filter(m=>!m.special&&readyMissionIds.has(m.missionId));
 const missionCount=snapshot.expeditionBoard?snapshot.expeditionBoard.offers.filter(o=>!o.startedAssignmentId).length:expeditionMissions.length;
 const routeState=(r:typeof routes[number])=>{
  const mapped=scout.discoveredRouteIds.includes(r.legacyId);
  const canMap=scoutingAvailability(scout,r,'route')==='available';
  const canTrain=scoutingAvailability(scout,r,'practice')==='available'||scoutingAvailability(scout,r,'survey')==='available';
  const canMission=eligibleMissions.some(m=>m.routeId===r.id);
  const locked=!canMap&&!canTrain&&!canMission;
  const prerequisite=routes.find(p=>p.legacyId===r.prerequisite);
  const status=locked?(scout.explorationLevel<r.requiredExplorationLevel?nav('level')+' '+r.requiredExplorationLevel:nav('prerequisite')+(prerequisite?' · '+prerequisite.name:'')):mapped?copy.mapped:nav('available');
  return {mapped,locked,status};
 };
 const openRoute=(id:string)=>{setSelected(id);setPage('detail');setTrainingKind(storySuggestion?.routeId===id?storySuggestion.kind:'route');setShowSetup(storySuggestion?.routeId===id);setSelectedMission(undefined);setTeamOverride(undefined);setShowTeam(false);setShowAdvanced(false);};
 // A mission row jumps straight to that mission's team setup on its own route.
 const openMission=(routeId:string,missionId:string)=>{setTab('Explore');setSelected(routeId);setPage('detail');setTrainingKind('mission');setSelectedMission(missionId);setShowSetup(true);setTeamOverride(undefined);setShowTeam(false);setShowAdvanced(false);};
 const zoneName=(id:string)=>WORLD_ZONES.find(z=>z.id===id)?.name??id;
 const routeFor=(id?:string|null)=>id?routes.find(r=>r.id===id||r.legacyId===id):undefined;
 const collectionZones=[...new Set(routes.map(r=>r.zoneId))];
 const baseDuration=(seconds:number)=>seconds<60?seconds+'s':Math.floor(seconds/60)+'m '+seconds%60+'s';
 const reportTitle=(a:ScoutingSnapshotProjection['assignments'][number])=>contentText(language,a.missionName??(a.missionId?SCOUT_OPTIONAL_MISSIONS.find(m=>m.missionId===a.missionId)?.name??SPECIAL_SCOUTING_MISSIONS.find(m=>m.id===a.missionId)?.name??a.missionId:a.routeId?routes.find(r=>r.id===a.routeId||r.legacyId===a.routeId)?.name??a.routeId:a.kind));
 // Only a claim reply carries the payout; a recovered (resolved) claim has none to show.
 const announceLoot=(result:object)=>{
  if(!('assignmentId' in result)||!('reward' in result))return;
  const claim=result as ScoutingClaimResult,report=snapshot.assignments.find(a=>a.assignmentId===claim.assignmentId);
  const loot=scoutingClaimLoot(claim,report?.companionIds);
  if(!loot)return;
  const words=SCOUTING_LOOT_COPY[language];
  const found=loot.discoveredRouteId?words.route+': '+contentText(language,routeFor(loot.discoveredRouteId)?.name??loot.discoveredRouteId)
   :loot.landmarkMissionId?words.landmark+': '+contentText(language,SPECIAL_SCOUTING_MISSIONS.find(m=>m.id===loot.landmarkMissionId)?.landmark.name??loot.landmarkMissionId)
   :loot.eliteId?words.elite+': '+contentText(language,SCOUTING_ELITES.find(e=>e.id===loot.eliteId)?.name??loot.eliteId):undefined;
  onLoot(loot,report?reportTitle(report):words.title,found);
 };
 const run=async(action?:ScoutAction,resolve=false)=>{
  if(!owns||!snapshotFresh||!ready||flight.current||(recruitmentRequired&&action?.kind==='dispatch'))return;
  flight.current=true;setBusy(true);setError(false);
  try{const result=resolve?await queue.resolve(scope):await queue.run(scope,action);if(active.current){if((action??pending?.action)?.kind==='dispatch'&&(!('outcome' in result)||result.outcome==='committed')){setTab('Assignments');setPage('zones');}if(onSnapshot)onSnapshot(result.snapshot);else onRefresh();announceLoot(result);}}
  catch{if(active.current)setError(true);}
  finally{
   try{const p=await queue.load(scope.accountId);if(active.current)setPending(p);}
   catch{if(active.current){setReady(false);setError(true);}}
   flight.current=false;if(active.current)setBusy(false);
  }
 };
 // Auto-reconcile only when the current server snapshot already corroborates
 // the action. An uncertain uncommitted request remains an explicit choice.
 useEffect(()=>{
  if(!owns||!snapshotFresh||!ready||!pending||busy||flight.current||autoRecoveryChecked.current.has(pending.requestId))return;
  if(!scoutSnapshotHasPendingEvidence(scope,pending,snapshot))return;
  autoRecoveryChecked.current.add(pending.requestId);
  void run(undefined,true);
 },[owns,snapshotFresh,ready,pending,busy,snapshot,scope]);
 const button=(label:string,action:()=>void,disabled=false,selected=false,key=label)=><Pressable key={key} accessibilityRole="button" accessibilityState={{disabled,selected}} disabled={disabled} onPress={action} style={[s.button,{borderColor:selected?C.selectionLine:C.secondaryButtonBorder,backgroundColor:selected?C.selection:C.secondaryButton},disabled&&s.disabled]}><Text style={{color:selected?C.text:C.secondaryButtonText,fontWeight:'700',textAlign:'center'}}>{label}</Text></Pressable>;
 if(!owns||!snapshotFresh)return null;
 if(!ready)return <View style={s.root}><Text accessibilityLiveRegion="polite" style={[s.body,{color:error?C.warning:C.muted}]}>{error?copy.storage:copy.loading}</Text>{error?button(copy.retry,()=>setLoadAttempt(n=>n+1),busy):null}</View>;
 if(pending)return <View style={s.root}><Text accessibilityLiveRegion="polite" style={[s.body,{color:C.warning}]}>{busy?copy.busy:pending.characterId===scope.characterId?copy.failed:missionCopy.resolve}</Text>{pending.characterId===scope.characterId?button(copy.retry,()=>void run(),busy):null}<Text style={[s.body,{color:C.muted}]}>{missionCopy.resolveHint}</Text>{button(missionCopy.resolve,()=>void run(undefined,true),busy)}{error?<Text accessibilityLiveRegion="polite" style={[s.body,{color:C.warning}]}>{copy.failed}</Text>:null}</View>;
 if(recruitmentRequired&&!running.length)return null;
 const visibleTab=recruitmentRequired?'Assignments':tab;
 const disabled=busy||trainingBusy||!validTeam||selectedTeam.length===0||recruitmentRequired;
 const canDiscover=!!route&&scoutingAvailability(scout,route,'route')==='available';
 const canPractice=!!route&&scoutingAvailability(scout,route,'practice')==='available';
 const canSurvey=!!route&&scoutingAvailability(scout,route,'survey')==='available';
 const canMission=!!route&&eligibleMissions.some(m=>m.routeId===route.id);
 const modes=(['route','practice','survey','mission'] as const).filter(k=>k==='route'?canDiscover:k==='practice'?canPractice:k==='survey'?canSurvey:canMission);
 const mode=trainingKind;
 const setupAvailable=modes.includes(trainingKind);
 const adventure=(key:Parameters<typeof scoutingAdventureText>[1])=>scoutingAdventureText(language,key);
 const minutes:ScoutingTrainingMinutes=mode==='practice'?5:480;
 const zoneMissions=eligibleMissions.filter(m=>m.routeId===route?.id);
 // Survey is the primary repeat activity; short Training stays available for quick XP.
 const trainingSecondary=canPractice&&canSurvey&&available.length>0;
 const showPractice=canPractice&&(!trainingSecondary||showAdvanced);
 const rare=route?SCOUTING_ELITES.find(e=>e.routeId===route.legacyId&&!snapshot.eliteDiscoveries?.some(d=>d.eliteId===e.id)):undefined;
 const rareHint=rare?(accountExplorationLevelFromXp(snapshot.account.xp)>=rare.explorationLevel?adventure('rareFinds'):adventure('rareLevel')+' '+rare.explorationLevel):undefined;
 const estimate=route&&validTeam&&selectedTeam.length&&selectedTeam.every(id=>!!owned[id])?timeUnits(language,adventureDurationLabel(adventureDurationMs(mode==='route'?route.seconds*1000:minutes*60000,route.zoneId,selectedTeam,owned,accountExplorationLevelFromXp(snapshot.account.xp)))):undefined;
 const xpLabel=(xp:number)=>'+'+xp.toLocaleString(language)+' '+adventure('explorationXp');
 const activityLabel=(kind:string)=>kind==='route'?adventure('discover'):kind==='practice'?adventure('train'):kind==='survey'?adventure('survey'):adventure('expedition');
 const selectAdventure=(kind:typeof trainingKind,missionId?:string)=>{setTrainingKind(kind);setSelectedMission(missionId);setTeamOverride(undefined);setShowSetup(true);setShowTeam(false);};
 const activityCard=(key:string,label:string,detail:string,action:()=>void,blocked=false)=><Pressable key={key} accessibilityRole="button" accessibilityState={{disabled:busy||blocked}} disabled={busy||blocked} onPress={action} style={[s.routeOption,{backgroundColor:C.panel,borderColor:C.line},(busy||blocked)&&s.disabled]}><View style={s.routeOptionText}><Text style={[s.heading,{color:C.text}]}>{label}</Text><Text style={[s.body,{color:C.muted}]}>{detail}</Text></View><Text style={{color:C.info}}>›</Text></Pressable>;
 const teamLabel=selectedTeam.map(id=>contentText(language,companionServerDefinition(id)?.name??id)).join(' · ')||(available.length?copy.team:copy.none);
 const remaining=(endsAt:string)=>{const end=Date.parse(endsAt);if(!Number.isFinite(end)||!Number.isFinite(nowMs))return '—';const seconds=Math.max(0,Math.ceil((end-nowMs)/1000));return seconds>=3600?Math.floor(seconds/3600)+'h '+Math.floor(seconds%3600/60)+'m':Math.floor(seconds/60)+'m '+seconds%60+'s';};
 return <View style={s.root} onLayout={e=>{const width=e.nativeEvent.layout.width;setContentWidth(old=>Math.abs(old-width)>1?width:old);}}>
  <View accessibilityRole="tablist" style={[s.tabRow,{borderBottomColor:C.line}]}>{(['Explore','Missions','Assignments'] as const).filter(t=>!recruitmentRequired||t==='Assignments').map(t=><Pressable key={t} accessibilityRole="tab" accessibilityState={{selected:t===visibleTab,disabled:busy}} disabled={busy} onPress={()=>{if(t==='Explore'&&tab==='Explore')setPage('zones');setTab(t);}} style={[s.tabButton,{borderBottomColor:t===visibleTab?C.info:C.line},busy&&s.disabled]}><View style={s.tabLabel}>{!singleColumn&&fontScale<1.3?<LineworkIcon name={t==='Explore'?'expedition':t==='Missions'?'quests':'journal'} size={18} tint={t===visibleTab?C.info:C.muted}/>:null}<Text style={{fontSize:13,flexShrink:1,textAlign:'center',fontWeight:t===visibleTab?'800':'600',color:t===visibleTab?C.info:C.muted}}>{nav(t==='Explore'?'explore':t==='Missions'?'missions':'assignments')+(t==='Missions'&&missionCount?' ('+missionCount+')':'')+(t==='Assignments'&&running.length?' ('+running.length+')':'')}</Text></View></Pressable>)}</View>
  {visibleTab==='Missions'&&snapshot.expeditionBoard?<RotatingExpeditionBoardReview board={snapshot.expeditionBoard} snapshot={snapshot} state={state} owned={owned} available={available} nowMs={nowMs} busy={busy} trainingBusy={trainingBusy} onSend={command=>void run({kind:'dispatch',command})} onRefresh={onReportsRefresh??onRefresh} onReleaseCompanion={equippedHere&&onCommand?()=>void releaseCompanion():undefined}/>:null}
  {visibleTab==='Missions'&&!snapshot.expeditionBoard?<View style={s.root}>
   {!expeditionMissions.length?<><Text style={[s.body,{color:C.muted}]}>{eligibleMissions.some(m=>!m.special)?adventure('noTeam'):missionCopy.none}</Text>{button(nav('explore'),()=>{setTab('Explore');setPage('zones');},busy)}</>
   :expeditionMissions.map(m=>{
    const r=routeFor(m.routeId);
    const hours=Math.round(m.durationMs/360000)/10;
    return <Pressable key={m.missionId} accessibilityRole="button" accessibilityLabel={m.name} accessibilityState={{disabled:busy}} disabled={busy} onPress={()=>openMission(m.routeId,m.missionId)} style={[s.report,{borderColor:C.line,backgroundColor:C.panel},busy&&s.disabled]}>
     <View style={s.journalRow}>
      {r?<View style={[s.routeThumb,{backgroundColor:C.panel2}]}><ZoneSceneArtwork regionId={r.zoneId}/></View>:null}
      <View style={s.routeOptionText}>
       <Text style={[s.reportHeading,{color:C.text}]}>{m.name}</Text>
       {r?<Text style={[s.body,{color:C.muted}]}>{zoneName(r.zoneId)} · {contentText(language,r.name)}</Text>:null}
       <Text style={[s.body,{color:C.info}]}>{hours}h · {m.special?adventure('landmark')+' · '+adventure('materials'):adventure('essence')+' · '+adventure('companionXp')}</Text>
       {m.bonusExplorationXp>0?<Text style={{color:C.accent,fontSize:12,fontWeight:'700'}}>+{m.bonusExplorationXp.toLocaleString(language)} XP</Text>:null}
      </View>
      <Text style={{color:C.info,fontSize:20}}>›</Text>
     </View>
    </Pressable>;
   })}
   {trainingBusy&&expeditionMissions.length?<Text style={[s.body,{color:C.warning}]}>{adventure('trainingBusy')}</Text>:null}
  </View>:null}
  {visibleTab==='Assignments'?<View style={s.root}>
   {!reports.length?<><Text style={[s.body,{color:C.muted}]}>{copy.noReports}</Text>{!recruitmentRequired?button(nav('explore'),()=>{setTab('Explore');setPage('zones');},busy):null}</>:null}
   {reports.map(a=>{
    const missionRoute=a.missionId?(SCOUT_OPTIONAL_MISSIONS.find(m=>m.missionId===a.missionId)?.routeId??SPECIAL_SCOUTING_MISSIONS.find(m=>m.id===a.missionId)?.routeId):undefined;
    const region=routeFor(a.routeId??missionRoute)?.zoneId;
    const claimed=a.status==='claimed',completed=a.status==='completed',elapsed=a.status==='active'&&Number.isFinite(Date.parse(a.endsAt))&&Date.parse(a.endsAt)<=nowMs;
    const owner=a.characterId===scope.characterId;
    return <View key={a.assignmentId} style={[s.report,{borderColor:a.status==='completed'?C.selectionLine:C.line,backgroundColor:a.status==='completed'?C.goodSurface:C.panel}]}>
    <View style={s.journalRow}>{region?<View style={[s.reportArt,{backgroundColor:C.panel2}]}><ZoneSceneArtwork regionId={region}/></View>:null}<View style={s.routeOptionText}>
    <Text style={[s.reportHeading,{color:C.text}]}>{reportTitle(a)}</Text>
    {!claimed&&a.explorationXp+(a.bonusExplorationXp??0)>0?<Text style={{color:C.accent,fontSize:12,fontWeight:'700'}}>+{(a.explorationXp+(a.bonusExplorationXp??0)).toLocaleString(language)} XP</Text>:null}
    {claimed&&a.companionMasteryXpAwarded!==undefined?<Text style={{color:C.accent,fontSize:12,fontWeight:'700'}}>+{a.companionMasteryXpAwarded.toLocaleString(language)} {adventure('masteryXp')}</Text>:null}
    {claimed&&a.rareDiscovery?<View style={s.reportMeta}><ResourceIcon resourceId={a.rareDiscovery.itemId} size={22}/><Text style={{flex:1,color:C.accent,fontSize:12,fontWeight:'700'}}>{adventure('rareDiscovery')}: {contentText(language,ITEMS.find(i=>i.id===a.rareDiscovery?.itemId)?.name??a.rareDiscovery.itemId)} ×{a.rareDiscovery.quantity}</Text></View>:null}
    {a.companionIds.length?<View style={s.reportCompanions}>{a.companionIds.map(id=>{const art=companionArtSource(id),name=contentText(language,companionServerDefinition(id)?.name??id);return <View key={id} accessible accessibilityRole="image" accessibilityLabel={name} style={[s.reportCompanion,{backgroundColor:C.panel2,borderColor:C.line}]}>{art?<Image source={art} resizeMode="contain" style={s.reportCompanionImage}/>:<Text style={{color:C.muted,fontSize:10}}>{name.slice(0,2)}</Text>}</View>;})}</View>:<Text style={[s.body,{color:C.muted}]}>{copy.guide}</Text>}
    <Text style={[s.body,{color:C.muted}]}>{activityLabel(a.kind)}{region?' · '+zoneName(region):''}</Text></View></View>
    <View style={[s.reportFooter,{borderTopColor:C.line}]}>
     <View style={s.reportMeta}><LineworkIcon name={completed||claimed?'journal':'calendar'} size={17} tint={completed?C.good:C.muted}/><Text style={[s.body,{flex:1,color:completed?C.good:C.muted}]}>{claimed?adventure('done'):completed?scoutingReviewText(language,'Report ready'):elapsed?copy.refresh:copy.waiting}</Text>{!claimed&&!completed&&!elapsed?<Text style={[s.reportTimer,{color:C.text}]}>{timeUnits(language,remaining(a.endsAt))}</Text>:null}</View>
     {!owner?<Text style={[s.body,{color:C.muted}]}>{scoutingReviewText(language,'Assigned by another character')}</Text>:null}
     {completed?<View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:100}} style={[s.collectionTrack,{backgroundColor:C.panel2}]}><View style={{height:'100%',width:'100%',backgroundColor:C.good}}/></View>:null}
    </View>
    {(a.kind==='camp'||owner)&&a.status==='completed'?button(copy.claim,()=>void run({kind:'claim',assignmentId:a.assignmentId}),busy,false,a.assignmentId):null}
   </View>})}
  </View>:null}
  {visibleTab==='Explore'&&page==='journal'?<View style={s.root}>
   <Pressable accessibilityRole="button" onPress={()=>setPage('zones')} style={s.back}><Text style={{color:C.info}}>‹ {nav('zones')}</Text></Pressable>
   <Text accessibilityRole="header" style={[s.heading,{color:C.text}]}>{scoutingReviewText(language,'Account discoveries')} · {mappedCount}/{routes.length}</Text>
   <View accessibilityRole="progressbar" accessibilityLabel={scoutingReviewText(language,'Account discoveries')} accessibilityValue={{min:0,max:Math.max(1,routes.length),now:mappedCount}} style={[s.collectionTrack,{backgroundColor:C.panel2}]}><View style={{height:'100%',width:(routes.length?Math.min(100,mappedCount/routes.length*100):0)+'%' as `${number}%`,backgroundColor:C.good}}/></View>
   {collectionZones.map(id=>{
    const rows=routes.filter(r=>r.zoneId===id),count=rows.filter(r=>snapshot.account.creditedDiscoveryIds.includes(r.legacyId)).length;
    return <View key={id} style={[s.report,{borderColor:C.line,backgroundColor:C.panel}]}>
     <View style={s.journalRow}><View style={[s.routeThumb,{backgroundColor:C.panel2}]}><ZoneSceneArtwork regionId={id} muted={count===0}/></View><View style={s.routeOptionText}><Text style={[s.heading,{color:C.text}]}>{zoneName(id)}</Text><Text style={[s.body,{color:count===rows.length?C.good:C.muted}]}>{count}/{rows.length} · {copy.mapped}</Text></View></View>
     {rows.map(r=>{const discovered=snapshot.account.creditedDiscoveryIds.includes(r.legacyId);return <View key={r.id} style={[s.collectionEntry,{borderTopColor:C.line}]}><Text style={[s.body,{flex:1,color:discovered?C.text:C.muted}]}>{contentText(language,r.name)}</Text><Text style={[s.routeStatus,{color:discovered?C.good:C.muted}]}>{discovered?missionCopy.discovered:missionCopy.hidden}</Text></View>})}
    </View>;
   })}
   {SCOUTING_ELITES.filter(e=>snapshot.eliteDiscoveries?.some(d=>d.eliteId===e.id&&d.routeId===e.routeId)).map(e=><View key={e.id} style={[s.report,{borderColor:C.line,backgroundColor:C.panel}]}><Text style={[s.heading,{color:C.good}]}>{contentText(language,e.name)}</Text><Text style={{color:C.muted}}>{contentText(language,e.location)}</Text></View>)}
   {snapshot.landmarks?.map(m=><View key={m.id} style={[s.report,{borderColor:C.line,backgroundColor:C.panel}]}><Text style={[s.heading,{color:C.good}]}>{contentText(language,m.name)}</Text><Text style={{color:C.muted}}>{contentText(language,m.description)}</Text></View>)}
  </View>:null}
  {visibleTab==='Explore'&&page==='zones'?<View style={s.root}>
   {nextGuide?<View style={[s.report,{borderColor:C.selectionLine,backgroundColor:C.panel}]}>
    <Text style={[s.heading,{color:C.accent}]}>{storySuggestion?nav('storyNext'):guideCopy.next} · {contentText(language,nextGuide.next.name)}</Text>
    <Text style={[s.body,{color:C.muted}]}>{guideCopy.remote} · {nav('level')} {nextGuide.next.requiredExplorationLevel}</Text>
    {guideTravelLock?<Text style={[s.body,{color:C.muted}]}>{guideCopy.travel}: {progressionTravelReason(language,guideTravelLock)}</Text>:null}
    <Pressable accessibilityRole="button" disabled={busy} onPress={()=>{const target=nextGuide.practice??nextGuide.next;const group=WORLD_CHAPTER_GROUPS.find(g=>g.regionIds.includes(target.zoneId));if(group)setChapterId(group.id);openRoute(target.id);if(nextGuide.practice){setTrainingKind('practice');setShowSetup(true);}}} style={[s.selector,{borderWidth:1,borderRadius:8,borderColor:C.line}]}>
     <View style={s.selectorText}><Text style={[s.heading,{color:C.info}]}>{nextGuide.practice?guideCopy.practice:nextGuide.availability==='available'?copy.dispatch:guideCopy.details}</Text>{nextGuide.practice?<Text style={[s.body,{color:C.muted}]}>{contentText(language,nextGuide.practice.name)}</Text>:null}</View><LineworkIcon name="next" size={18} tint={C.info}/>
    </Pressable>
   </View>:null}
   <View style={s.chapterRow}>
    <View style={s.selectorText}><Text accessibilityRole="header" style={[s.routeTitle,{color:C.text}]}>{contentText(language,chapter?.name)}</Text><Text style={[s.body,{color:C.muted}]}>{chapterRoutes.filter(r=>snapshot.account.creditedDiscoveryIds.includes(r.legacyId)).length}/{chapterRoutes.length} · {copy.mapped}</Text></View>
    {[-1,1].map(delta=>{const next=chapters[chapterIndex+delta];return <Pressable key={delta} accessibilityRole="button" accessibilityLabel={contentText(language,next?.name??(delta<0?'‹':'›'))} accessibilityState={{disabled:!next||busy}} disabled={!next||busy} onPress={()=>{if(next)setChapterId(next.id);}} style={[s.chapterArrow,{borderColor:C.line},(!next||busy)&&s.disabled]}><Text style={{fontSize:23,color:C.info}}>{delta<0?'‹':'›'}</Text></Pressable>})}
   </View>
   {Array.from({length:Math.ceil(chapterRoutes.length/columnCount)},(_,i)=>chapterRoutes.slice(i*columnCount,i*columnCount+columnCount)).map((row,i)=><View key={row[0]?.id??i} style={s.gridRow}>
    {row.map(r=>{const status=routeState(r),z=WORLD_ZONES.find(z=>z.id===r.zoneId);return <Pressable key={r.id} accessibilityRole="button" accessibilityLabel={zoneName(r.zoneId)+' · '+status.status} accessibilityState={{disabled:busy}} disabled={busy} onPress={()=>openRoute(r.id)} style={[s.zoneCard,{backgroundColor:C.panel,borderColor:r.id===storySuggestion?.routeId||r.zoneId===here?C.selectionLine:C.line},busy&&s.disabled]}>
      <View style={[s.zoneArt,{backgroundColor:C.panel2}]}><ZoneSceneArtwork regionId={r.zoneId} muted={status.locked}/>{status.locked||status.mapped?<View accessible={false} style={s.zoneMark}>{status.locked?<LineworkIcon name="unlocks" size={17} tint="#e3e7e8"/>:<Text style={{fontSize:17,fontWeight:'800',color:'#b8e4ba'}}>✓</Text>}</View>:null}</View>
      <View style={s.zoneInfo}><Text style={[s.zoneTitle,{color:C.text}]}>{zoneName(r.zoneId)}</Text>{z?.subtitle?<Text style={[s.body,{color:C.muted}]} numberOfLines={2}>{contentText(language,z.subtitle)}</Text>:null}<Text style={[s.zoneStatus,{color:status.locked?C.muted:status.mapped?C.good:C.info}]}>{status.locked&&scout.explorationLevel>=r.requiredExplorationLevel?nav('prerequisite'):status.status}</Text>{r.zoneId===here?<Text style={[s.zoneStatus,{color:C.accent}]}>{nav('current')}</Text>:null}</View>
    </Pressable>})}
    {columnCount===2&&row.length===1?<View style={{flex:1,minWidth:0}}/>:null}
   </View>)}
   <Pressable accessibilityRole="button" onPress={()=>setPage('journal')} style={[s.selector,{borderTopWidth:1,borderTopColor:C.line}]}><LineworkIcon name="journal" size={22} tint={C.info}/><View style={s.selectorText}><Text style={[s.heading,{color:C.text}]}>{nav('journal')}</Text><Text style={[s.body,{color:C.muted}]}>{mappedCount}/{routes.length} · {copy.mapped}</Text></View><Text style={{color:C.info,fontSize:20}}>›</Text></Pressable>
  </View>:null}
  {visibleTab==='Explore'&&page==='detail'&&route?<View style={s.root}>
   <Pressable accessibilityRole="button" disabled={busy} onPress={()=>showSetup?setShowSetup(false):setPage('zones')} style={s.back}><Text style={{color:C.info}}>‹ {showSetup?adventure('back'):nav('zones')}</Text></Pressable>
   <View style={[s.routeHero,{borderColor:C.selectionLine,backgroundColor:C.panel}]}>
    {!showSetup?<View style={[s.panorama,{backgroundColor:C.panel2}]}><ZoneSceneArtwork regionId={route.zoneId}/></View>:null}
    <Text accessibilityRole="header" style={[s.routeTitle,{color:C.text}]}>{zoneName(route.zoneId)}</Text>
    {!showSetup?<><Text style={[s.body,{color:C.muted}]}>{contentText(language,WORLD_ZONES.find(z=>z.id===route.zoneId)?.subtitle)}</Text><Text style={[s.heading,{color:C.text}]}>{contentText(language,route.name)}</Text><Text style={[s.body,{color:routeState(route).mapped?C.good:C.muted}]}>{routeState(route).status}</Text></>:null}
    {showSetup&&mode==='route'&&canDiscover?<View style={s.routeMetrics}><Text style={[s.routeMetric,{color:C.text}]}>{adventure('estimatedTime')}: {estimate??timeUnits(language,baseDuration(route.seconds))}</Text><Text style={[s.routeMetric,{color:C.accent}]}>+{route.xp.toLocaleString(language)} XP</Text></View>:null}
   </View>
   {!showSetup?<View style={s.root}>
    <Text accessibilityRole="header" style={[s.heading,{color:C.text}]}>{adventure('adventures')}</Text>
    {canDiscover?activityCard('route',adventure('discover'),adventure('unlockLocation')+' · '+timeUnits(language,baseDuration(route.seconds))+' · '+xpLabel(route.xp),()=>selectAdventure('route'),trainingBusy):null}
    {canSurvey?activityCard('survey',adventure('survey'),'8h · '+xpLabel(scoutingRepeatXp(route.legacyId,480,'survey'))+(rareHint?' · '+rareHint:''),()=>selectAdventure('survey'),trainingBusy):null}
    {zoneMissions.map(m=>{
     const xp=m.special?m.bonusExplorationXp:trainingBusy?0:scoutingRepeatXp(m.routeId,m.durationMs/60000,'camp');
     const rewards=m.special?[adventure('landmark'),adventure('materials')]:[adventure('companionXp'),adventure('bondXp'),adventure('essence'),adventure('gold'),adventure('materials')];
     const teamReady=readyMissionIds.has(m.missionId);
     // Keep the existing release-companion recovery available from the zone.
     const canRelease=!!equippedHere&&!!onCommand&&!teamReady&&recommendAdventureTeam(m.missionId,m.special,[...available,equippedHere],owned,snapshot.camp.level).length>0;
     return activityCard(m.missionId,(m.special?adventure('landmark'):adventure('expedition'))+' · '+m.name,teamReady?[timeUnits(language,m.durationMs/3600000+'h'),...(xp>0?[xpLabel(xp)]:[]),...rewards].join(' · '):adventure('noTeam')+(canRelease?' · '+adventure('release'):''),()=>selectAdventure('mission',m.missionId),!teamReady&&!canRelease);
    })}
    {trainingSecondary?<Pressable accessibilityRole="button" accessibilityState={{expanded:showAdvanced,disabled:busy}} disabled={busy} onPress={()=>setShowAdvanced(v=>!v)} style={[s.selector,{borderTopWidth:1,borderTopColor:C.line}]}><Text style={[s.heading,{flex:1,color:C.info}]}>{adventure('more')} · {adventure('train')}</Text><Text style={{color:C.info}}>{showAdvanced?'⌃':'⌄'}</Text></Pressable>:null}
    {showPractice?activityCard('practice',adventure('train'),'5m · '+xpLabel(scoutingRepeatXp(route.legacyId,5,'practice')),()=>selectAdventure('practice'),trainingBusy):null}
    {!canDiscover&&!canSurvey&&!canPractice&&!zoneMissions.length?<Text style={[s.body,{color:C.muted}]}>{adventure('noAdventures')} · {routeState(route).status}</Text>:null}
    {trainingBusy&&(canDiscover||canSurvey||canPractice)?<Text style={[s.body,{color:C.warning}]}>{adventure('trainingBusy')}</Text>:null}
   </View>:null}
   {showSetup&&!setupAvailable?<Text style={[s.body,{color:C.warning}]}>{copy.unavailable}</Text>:null}
   {showSetup&&setupAvailable&&mode==='mission'&&canMission?<ScoutingCampActionsReview key={route.id+':'+selectedMission} routeId={route.id} missionId={selectedMission} embedded onReleaseCompanion={equippedHere&&onCommand?()=>void releaseCompanion():undefined} state={state} snapshot={snapshot} available={available} trainingBusy={trainingBusy} busy={busy} onSend={command=>void run({kind:'dispatch',command})}/>:null}
   {showSetup&&setupAvailable&&mode!=='mission'?<View style={s.root}>
   <Text accessibilityRole="header" style={[s.heading,{color:C.text}]}>{mode==='route'?adventure('discover'):mode==='practice'?adventure('train'):adventure('survey')}</Text>
   {mode==='route'?<Text style={[s.body,{color:C.muted}]}>{adventure('unlockLocation')}</Text>:null}
   {mode==='survey'&&rareHint?<Text style={[s.body,{color:C.muted}]}>{rareHint}</Text>:null}
   {trainingBusy?<Text style={[s.body,{color:C.muted}]}>{copy.waiting}</Text>:null}
   <View style={[s.selectorGroup,{borderColor:C.line,backgroundColor:C.panel}]}>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:showTeam,disabled:busy}} disabled={busy} onPress={()=>setShowTeam(v=>!v)} style={s.selector}>
     <View style={s.selectorText}><Text style={[s.heading,{color:C.text}]}>{teamOverride===undefined?adventure('recommended'):copy.team} · {selectedTeam.length}/3</Text><Text style={[s.body,{color:C.muted}]}>{selectedPower>0?selectedPower.toLocaleString(language)+' CP':teamLabel}</Text><View style={s.reportCompanions}>{selectedTeam.map(id=>{const art=companionArtSource(id),name=contentText(language,companionServerDefinition(id)?.name??id);return <View key={id} accessible accessibilityRole="image" accessibilityLabel={name} style={[s.reportCompanion,{backgroundColor:C.panel2,borderColor:C.line}]}>{art?<Image source={art} resizeMode="contain" style={s.reportCompanionImage}/>:<Text style={{color:C.text}}>{name.slice(0,2)}</Text>}</View>})}</View></View><Text style={{color:C.info}}>{showTeam?'⌃':'⌄'}</Text>
    </Pressable>
    {showTeam?available.map(id=>{const checked=selectedTeam.includes(id),locked=busy||selectedTeam.length===3&&!checked,art=companionArtSource(id);return <Pressable key={id} accessibilityRole="checkbox" accessibilityState={{checked,disabled:locked}} disabled={locked} onPress={()=>setTeamOverride(checked?selectedTeam.filter(x=>x!==id):[...selectedTeam,id])} style={[s.choiceRow,{borderTopColor:C.line},locked&&s.disabled]}>{art?<View style={[s.reportCompanion,{backgroundColor:C.panel2,borderColor:checked?C.good:C.line}]}><Image source={art} resizeMode="contain" style={s.reportCompanionImage}/></View>:<LineworkIcon name="companions" size={18} tint={checked?C.good:C.muted}/>}<Text style={{flex:1,color:C.text}}>{contentText(language,companionServerDefinition(id)?.name)||id}</Text><Text style={{color:checked?C.good:C.muted}}>{checked?'✓':'○'}</Text></Pressable>}):null}
    {equippedHere&&onCommand&&!available.length?button(copy.releaseCompanion,()=>void releaseCompanion(),busy):null}
    {!validTeam?<><Text accessibilityLiveRegion="polite" style={[s.body,{color:C.warning,paddingHorizontal:10}]}>{copy.unavailable}</Text>{button(copy.clearTeam,()=>setTeamOverride(undefined),busy)}</>:null}
    {mode!=='route'?<View style={[s.selector,{borderTopWidth:1,borderTopColor:C.line}]}><Text style={[s.heading,{flex:1,color:C.text}]}>{adventure('estimatedTime')}</Text><Text style={{color:C.info}}>{estimate??timeUnits(language,minutes<60?minutes+'m':minutes/60+'h')} · +{scoutingRepeatXp(route.legacyId,minutes,mode==='practice'?'practice':'survey').toLocaleString(language)} {adventure('explorationXp')}</Text></View>:null}
   </View>
   {modes.length>0?<Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={()=>{if(mode==='route')void run({kind:'dispatch',command:{kind:'route',routeId:route.id,companionIds:selectedTeam}});else if(mode==='practice'||mode==='survey')void run({kind:'dispatch',command:{kind:mode,routeId:route.id,companionIds:selectedTeam,trainingMinutes:minutes}})}} style={[s.primary,{backgroundColor:C.selection,borderColor:C.selectionLine,borderWidth:1},disabled&&s.disabled]}><Text style={{color:C.text,fontWeight:'800'}}>{adventure('start')}</Text></Pressable>:null}
   <Text style={[s.body,{color:C.muted,textAlign:'center'}]}>{scoutingReviewText(language,'Scouting continues while you do other activities.')}</Text>
   </View>:null}
  </View>:null}
  {error?<Text accessibilityLiveRegion="polite" style={[s.body,{color:C.warning}]}>{copy.failed}</Text>:null}
 </View>;
}
