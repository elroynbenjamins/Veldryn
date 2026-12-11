import {scoutingRepeatXp} from '../../../../backend/src/server/exploration/scouting-xp-policy';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {randomUUID} from 'expo-crypto';
import type {GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import type {ScoutingSnapshotProjection,ScoutingTrainingMinutes} from '../../../../backend/src/server/exploration/scouting-types';
import {SCOUT_ROUTES,SCOUT_TRAINING_MINUTES,scoutingAvailability,type ScoutState} from '../core/exploration-scouting-review';
import {companionServerDefinition} from '../../../../backend/src/server/companions/content';
import {createScoutActionQueue,scoutSnapshotMatches,type ScoutAction,type PendingScoutAction,type ScoutActionScope} from '../core/scouting-action-queue-review';
import {scoutingClient} from '../online/scouting-client';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {SCOUT_ACTION_COPY} from '../i18n/scouting-actions-review';
import {SCOUT_MISSION_COPY} from '../i18n/scouting-missions-review';
import {scoutingReviewText} from '../i18n/exploration-scouting-review';
import {ScoutingCampActionsReview} from './ScoutingCampActionsReview';
import {SCOUTING_ELITES} from '../../../../backend/src/server/exploration/scouting-elite-review';
import {SCOUT_OPTIONAL_MISSIONS} from '../core/exploration-scouting-missions-review';
import {SPECIAL_SCOUTING_MISSIONS} from '../../../../backend/src/server/exploration/scouting-special-missions-review';
import {useGameTheme} from '../theme/ThemeContext';
import {companionOwned} from '../core/companion-runtime';
import {companionTeamPower} from '../../../../backend/src/server/companions/team';
import {companionArtSource} from '../theme/companion-art';
import {ZoneSceneArtwork} from './ZoneSceneArtwork';
import {WORLD_ZONES} from '../content/world-map';
import {currentRegionId} from '../core/combat-region';

// Never discard an uncertain nonce without an authoritative response.
const queue=createScoutActionQueue(AsyncStorage,scoutingClient,randomUUID);
type Props={state:GameState;scope:ScoutActionScope;snapshot:ScoutingSnapshotProjection;nowMs:number;onRefresh:()=>void;recruitmentRequired?:boolean;onCommand?:(command:GameCommand)=>Promise<void>};
export function ScoutingActionsReview(props:Props){
 return <ScopedActions key={JSON.stringify([props.scope.accountId,props.scope.characterId])} {...props}/>;
}
function ScopedActions({state,scope,snapshot,nowMs,onRefresh,onCommand,recruitmentRequired=false}:Props){
 const C=useGameTheme(),language=useGameLanguage(),copy=SCOUT_ACTION_COPY[language],missionCopy=SCOUT_MISSION_COPY[language],s=useMemo(()=>StyleSheet.create({
 root:{gap:10},row:{flexDirection:'row',flexWrap:'wrap',gap:6},button:{minHeight:44,borderWidth:1,borderRadius:8,padding:10,justifyContent:'center',alignItems:'center'},heading:{fontSize:14,fontWeight:'800'},body:{fontSize:12,lineHeight:17},report:{borderWidth:1,borderRadius:10,padding:10,gap:6},disabled:{opacity:.5},
 tabRow:{flexDirection:'row',flexWrap:'wrap',gap:4},tabButton:{flexGrow:1,flexBasis:65,minHeight:44,borderBottomWidth:2,borderRadius:6,paddingHorizontal:4,paddingVertical:8,alignItems:'center',justifyContent:'center'},
 reportCompanions:{flexDirection:'row',flexWrap:'wrap',gap:4},reportCompanion:{width:32,height:32,borderWidth:1,borderRadius:6,overflow:'hidden',alignItems:'center',justifyContent:'center'},reportCompanionImage:{width:'100%',height:'100%'},journalRow:{flexDirection:'row',alignItems:'flex-start',gap:8},collectionTrack:{height:6,borderRadius:3,overflow:'hidden'},collectionEntry:{borderTopWidth:1,paddingTop:6,flexDirection:'row',alignItems:'center',gap:6},
 routeHero:{borderWidth:1,borderRadius:10,padding:8,gap:6,overflow:'hidden'},panorama:{height:110,borderRadius:8,overflow:'hidden'},routeHeading:{flexDirection:'row',alignItems:'flex-start',gap:6},routeTitle:{flex:1,minWidth:0,fontSize:15,fontWeight:'800'},routeStatus:{maxWidth:'45%',fontSize:11,fontWeight:'800',textAlign:'right'},routeOptions:{gap:6},routeOption:{minHeight:58,borderWidth:1,borderRadius:8,padding:6,flexDirection:'row',alignItems:'center',gap:8},routeThumb:{width:66,height:48,borderRadius:6,overflow:'hidden'},routeOptionText:{flex:1,minWidth:0,gap:2},routeMetrics:{flexDirection:'row',flexWrap:'wrap',gap:6},routeMetric:{fontSize:12,fontWeight:'700',borderRadius:6,paddingHorizontal:7,paddingVertical:4},
 }),[]);
 const [loadAttempt,setLoadAttempt]=useState(0);
 const [ready,setReady]=useState(false),[pending,setPending]=useState<PendingScoutAction>(),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const [tab,setTab]=useState<'Routes'|'Missions'|'Reports'|'Collection'>(()=>snapshot.assignments.some(a=>a.status==='active'||a.status==='completed')?'Reports':SCOUT_OPTIONAL_MISSIONS.some(m=>m.requiredExplorationLevel<=snapshot.account.level&&m.minimumPenLevel<=snapshot.camp.level&&snapshot.character.discoveredRouteIds.includes(m.routeId.replace(/^scout2:/,''))&&SCOUT_ROUTES.some(r=>r.id===m.routeId&&r.released))?'Missions':'Routes');
 const [showOtherRoutes,setShowOtherRoutes]=useState(false);
 const [selected,setSelected]=useState<string>(),[team,setTeam]=useState<string[]>([]),[minutes,setMinutes]=useState<ScoutingTrainingMinutes>(5);
 const active=useRef(false),flight=useRef(false);
 useEffect(()=>{
  active.current=true;
  let current=true;
  setReady(false);setError(false);
  void queue.load(scope.accountId).then(p=>{if(current){setPending(p);setReady(true);}}).catch(()=>{if(current)setError(true)});
  return()=>{current=false;active.current=false};
 },[scope.accountId,loadAttempt]);
 const owns=scoutSnapshotMatches(scope,snapshot)&&state.account.longTermAccountScopeId===scope.accountId&&state.character?.id===scope.characterId;
 const running=snapshot.assignments.filter(a=>a.status==='active'||a.status==='completed');
 const reports=[...running].sort((a,b)=>Number(b.status==='completed')-Number(a.status==='completed')||Date.parse(a.endsAt)-Date.parse(b.endsAt)||a.assignmentId.localeCompare(b.assignmentId));
 const trainingBusy=running.some(a=>a.kind!=='camp'||a.explorationXp>0);
 const busyIds=new Set(running.flatMap(a=>a.companionIds));
 for(const c of [state.character,...(state.otherCharacters??[]).map(r=>r.character)])if(c?.equippedCombatCompanionId)busyIds.add(c.equippedCombatCompanionId);
 for(const id of state.account.companionTrialProgress?.season.activeRun?.teamCompanionIds??[])busyIds.add(id);
 if(state.account.companionTrialProjection?.activeRunId)for(const id of state.account.companionTrialProjection.teamCompanionIds??[])busyIds.add(id);
 for(const a of state.account.companionAssignments??[])if(a.status!=='claimed'&&a.status!=='cancelled')for(const id of a.companionIds)busyIds.add(id);
 const available=(state.account.unlockedCombatCompanionIds??[]).filter(id=>!busyIds.has(id)&&!!state.account.combatCompanionProgress?.[id]&&!!companionServerDefinition(id));
 const validTeam=team.every(id=>available.includes(id));
 // A sole available starter is selected by default; an explicit team still wins.
 const selectedTeam=team.length===0&&available.length===1?[available[0]!]:team;
 const owned=companionOwned(state);
 const selectedPower=selectedTeam.length&&selectedTeam.every(id=>!!owned[id]&&!!companionServerDefinition(id))?companionTeamPower(selectedTeam,owned):0;
 const equippedHere=state.character?.equippedCombatCompanionId;
 const releaseCompanion=async()=>{
  if(!onCommand||!equippedHere||flight.current)return;
  flight.current=true;setBusy(true);setError(false);
  try{await onCommand({type:'companion_unequip'});if(active.current)onRefresh();}
  catch{if(active.current)setError(true);}
  finally{flight.current=false;if(active.current)setBusy(false);}
 };
 const scout:ScoutState={accountId:scope.accountId,characterId:scope.characterId,explorationLevel:snapshot.account.level,explorationXp:snapshot.account.xp,discoveredRouteIds:snapshot.character.discoveredRouteIds,visitedZoneIds:snapshot.character.retainedRegionIds,retainedPrerequisiteRouteIds:snapshot.character.retainedPrerequisiteRouteIds};
 const routes=SCOUT_ROUTES.filter(r=>r.released);
 const mappedCount=routes.filter(r=>snapshot.account.creditedDiscoveryIds.includes(r.legacyId)).length;
 const eligibleRoutes=routes.filter(r=>scoutingAvailability(scout,r,'route')==='available'||scoutingAvailability(scout,r,'practice')==='available');
 const route=eligibleRoutes.find(r=>r.id===selected)??eligibleRoutes.find(r=>scoutingAvailability(scout,r,'route')==='available')??eligibleRoutes[0];
 const here=currentRegionId(state);
 const alternateRoutes=eligibleRoutes.filter(r=>r.id!==route?.id).sort((a,b)=>Number(b.zoneId===here)-Number(a.zoneId===here));
 const zoneName=(id:string)=>WORLD_ZONES.find(z=>z.id===id)?.name??id;
 const routeFor=(id?:string|null)=>id?routes.find(r=>r.id===id||r.legacyId===id):undefined;
 const collectionZones=[...new Set(routes.map(r=>r.zoneId))];
 const baseDuration=(seconds:number)=>seconds<60?seconds+'s':Math.floor(seconds/60)+'m '+seconds%60+'s';
 const run=async(action?:ScoutAction,resolve=false)=>{
  if(!owns||!ready||flight.current||(recruitmentRequired&&action?.kind==='dispatch'))return;
  flight.current=true;setBusy(true);setError(false);
  try{if(resolve)await queue.resolve(scope);else await queue.run(scope,action);if(active.current){if(action?.kind==='dispatch')setTab('Reports');onRefresh();}}
  catch{if(active.current)setError(true);}
  finally{
   try{const p=await queue.load(scope.accountId);if(active.current)setPending(p);}
   catch{if(active.current){setReady(false);setError(true);}}
   flight.current=false;if(active.current)setBusy(false);
  }
 };
 const button=(label:string,action:()=>void,disabled=false,selected=false,key=label)=><Pressable key={key} accessibilityRole="button" accessibilityState={{disabled,selected}} disabled={disabled} onPress={action} style={[s.button,{borderColor:selected?C.selectionLine:C.secondaryButtonBorder,backgroundColor:selected?C.selection:C.secondaryButton},disabled&&s.disabled]}><Text style={{color:selected?C.text:C.secondaryButtonText,fontWeight:'700',textAlign:'center'}}>{label}</Text></Pressable>;
 if(!owns)return null;
 if(!ready)return <View style={s.root}><Text accessibilityLiveRegion="polite" style={[s.body,{color:error?C.warning:C.muted}]}>{error?copy.storage:copy.loading}</Text>{error?button(copy.retry,()=>setLoadAttempt(n=>n+1),busy):null}</View>;
 if(pending)return <View style={s.root}><Text accessibilityLiveRegion="polite" style={[s.body,{color:C.warning}]}>{pending.characterId!==scope.characterId?copy.other:busy?copy.busy:copy.failed}</Text>{pending.characterId===scope.characterId?<>{button(copy.retry,()=>void run(),busy)}<Text style={[s.body,{color:C.muted}]}>{missionCopy.resolveHint}</Text>{button(missionCopy.resolve,()=>void run(undefined,true),busy)}</>:null}</View>;
 if(recruitmentRequired&&!running.length)return null;
 const visibleTab=recruitmentRequired?'Reports':tab;
 const disabled=busy||trainingBusy||!validTeam||selectedTeam.length===0||recruitmentRequired;
 const remaining=(endsAt:string)=>{const end=Date.parse(endsAt);if(!Number.isFinite(end)||!Number.isFinite(nowMs))return '—';const seconds=Math.max(0,Math.ceil((end-nowMs)/1000));return seconds>=3600?Math.floor(seconds/3600)+'h '+Math.floor(seconds%3600/60)+'m':Math.floor(seconds/60)+'m '+seconds%60+'s';};
 return <View style={s.root}>
  <View accessibilityRole="tablist" style={s.tabRow}>{(['Routes','Missions','Reports','Collection'] as const).filter(t=>!recruitmentRequired||t==='Reports').map(t=><Pressable key={t} accessibilityRole="tab" accessibilityState={{selected:t===visibleTab,disabled:busy}} disabled={busy} onPress={()=>setTab(t)} style={[s.tabButton,{borderBottomColor:t===visibleTab?C.info:C.line,backgroundColor:t===visibleTab?C.selection:C.panel2},busy&&s.disabled]}><Text style={{fontSize:12,textAlign:'center',fontWeight:t===visibleTab?'800':'600',color:t===visibleTab?C.info:C.muted}}>{scoutingReviewText(language,t)+(t==='Reports'&&running.length?' ('+running.length+')':'')}</Text></Pressable>)}</View>
  {visibleTab==='Reports'?<View style={s.root}>
   {!running.length?<Text style={[s.body,{color:C.muted}]}>{copy.noReports}</Text>:null}
   {reports.map(a=>{
    const missionRoute=a.missionId?(SCOUT_OPTIONAL_MISSIONS.find(m=>m.missionId===a.missionId)?.routeId??SPECIAL_SCOUTING_MISSIONS.find(m=>m.id===a.missionId)?.routeId):undefined;
    const region=routeFor(a.routeId??missionRoute)?.zoneId;
    return <View key={a.assignmentId} style={[s.report,{borderColor:a.status==='completed'?C.selectionLine:C.line,backgroundColor:a.status==='completed'?C.goodSurface:C.panel}]}>
    <View style={s.journalRow}>{region?<View style={[s.routeThumb,{backgroundColor:C.panel2}]}><ZoneSceneArtwork regionId={region}/></View>:null}<View style={s.routeOptionText}>
    <Text style={[s.heading,{color:C.text}]}>{a.routeId?routes.find(r=>r.id===a.routeId||r.legacyId===a.routeId)?.name??a.routeId:a.missionId?SCOUT_OPTIONAL_MISSIONS.find(m=>m.missionId===a.missionId)?.name??SPECIAL_SCOUTING_MISSIONS.find(m=>m.id===a.missionId)?.name??a.missionId:a.kind}</Text>
    {a.explorationXp+(a.bonusExplorationXp??0)>0?<Text style={{color:C.accent,fontSize:12,fontWeight:'700'}}>+{(a.explorationXp+(a.bonusExplorationXp??0)).toLocaleString(language)} XP</Text>:null}
    {a.companionIds.length?<View style={s.reportCompanions}>{a.companionIds.map(id=>{const art=companionArtSource(id),name=companionServerDefinition(id)?.name??id;return <View key={id} accessible accessibilityRole="image" accessibilityLabel={name} style={[s.reportCompanion,{backgroundColor:C.panel2,borderColor:C.line}]}>{art?<Image source={art} resizeMode="contain" style={s.reportCompanionImage}/>:<Text style={{color:C.muted,fontSize:10}}>{name.slice(0,2)}</Text>}</View>;})}</View>:<Text style={[s.body,{color:C.muted}]}>{copy.guide}</Text>}
    <Text style={{color:C.muted}}>{a.characterId!==scope.characterId?scoutingReviewText(language,'Assigned by another character'):a.status==='completed'?scoutingReviewText(language,'Report ready'):copy.waiting}{a.status==='active'?' · '+remaining(a.endsAt):''}</Text>
    {region?<Text style={[s.body,{color:C.muted}]}>{zoneName(region)}</Text>:null}</View></View>
    {a.status==='active'&&Date.parse(a.endsAt)<=nowMs?button(copy.refresh,onRefresh,busy,false,'refresh-'+a.assignmentId):null}
    {a.characterId===scope.characterId&&a.status==='completed'?button(copy.claim,()=>void run({kind:'claim',assignmentId:a.assignmentId}),busy,false,a.assignmentId):null}
   </View>})}
   {button(copy.refresh,onRefresh,busy)}
  </View>:null}
  {visibleTab==='Missions'?<ScoutingCampActionsReview state={state} snapshot={snapshot} available={available} trainingBusy={trainingBusy} busy={busy} onSend={command=>void run({kind:'dispatch',command})}/>:null}
  {visibleTab==='Collection'?<View style={s.root}>
   <Text accessibilityRole="header" style={[s.heading,{color:C.text}]}>{scoutingReviewText(language,'Account discoveries')} · {mappedCount}/{routes.length}</Text>
   <View accessibilityRole="progressbar" accessibilityLabel={scoutingReviewText(language,'Account discoveries')} accessibilityValue={{min:0,max:Math.max(1,routes.length),now:mappedCount}} style={[s.collectionTrack,{backgroundColor:C.panel2}]}><View style={{height:'100%',width:(routes.length?Math.min(100,mappedCount/routes.length*100):0)+'%' as `${number}%`,backgroundColor:C.good}}/></View>
   {collectionZones.map(id=>{
    const rows=routes.filter(r=>r.zoneId===id),count=rows.filter(r=>snapshot.account.creditedDiscoveryIds.includes(r.legacyId)).length;
    return <View key={id} style={[s.report,{borderColor:C.line,backgroundColor:C.panel}]}>
     <View style={s.journalRow}><View style={[s.routeThumb,{backgroundColor:C.panel2}]}><ZoneSceneArtwork regionId={id} muted={count===0}/></View><View style={s.routeOptionText}><Text style={[s.heading,{color:C.text}]}>{zoneName(id)}</Text><Text style={[s.body,{color:count===rows.length?C.good:C.muted}]}>{count}/{rows.length} · {copy.mapped}</Text></View></View>
     {rows.map(r=>{const discovered=snapshot.account.creditedDiscoveryIds.includes(r.legacyId);return <View key={r.id} style={[s.collectionEntry,{borderTopColor:C.line}]}><Text style={[s.body,{flex:1,color:discovered?C.text:C.muted}]}>{r.name}</Text><Text style={[s.routeStatus,{color:discovered?C.good:C.muted}]}>{discovered?missionCopy.discovered:missionCopy.hidden}</Text></View>})}
    </View>;
   })}
   {SCOUTING_ELITES.filter(e=>snapshot.eliteDiscoveries?.some(d=>d.eliteId===e.id&&d.routeId===e.routeId)).map(e=><View key={e.id} style={[s.report,{borderColor:C.line,backgroundColor:C.panel}]}><Text style={[s.heading,{color:C.good}]}>{e.name}</Text><Text style={{color:C.muted}}>{e.location}</Text></View>)}
   {snapshot.landmarks?.map(m=><View key={m.id} style={[s.report,{borderColor:C.line,backgroundColor:C.panel}]}><Text style={[s.heading,{color:C.good}]}>{m.name}</Text><Text style={{color:C.muted}}>{m.description}</Text></View>)}
  </View>:null}
  {visibleTab==='Routes'&&trainingBusy?<Text style={{color:C.muted}}>{copy.waiting}</Text>:null}
  {visibleTab==='Routes'&&!trainingBusy&&!route?<Text style={[s.body,{color:C.muted}]}>{copy.unavailable}</Text>:null}
  {visibleTab==='Routes'&&!trainingBusy&&route?<View style={s.root}>
   <Text accessibilityRole="header" style={[s.heading,{color:C.text}]}>{copy.route}</Text>
   <View style={[s.routeHero,{borderColor:C.selectionLine,backgroundColor:C.panel}]}>
    <View style={[s.panorama,{backgroundColor:C.panel2}]}><ZoneSceneArtwork regionId={route.zoneId}/></View>
    <View style={s.routeHeading}><Text style={[s.routeTitle,{color:C.text}]}>{route.name}</Text>{scout.discoveredRouteIds.includes(route.legacyId)?<Text style={[s.routeStatus,{color:C.good}]}>{copy.mapped}</Text>:null}</View>
    <Text style={[s.body,{color:C.muted}]}>{zoneName(route.zoneId)} · Lv {route.requiredExplorationLevel}</Text>
    {scoutingAvailability(scout,route,'route')==='available'?<View style={s.routeMetrics}><Text style={[s.routeMetric,{backgroundColor:C.panel2,color:C.text}]}>{copy.baseDuration}: {baseDuration(route.seconds)}</Text><Text style={[s.routeMetric,{backgroundColor:C.panel2,color:C.accent}]}>+{route.xp.toLocaleString(language)} XP</Text></View>:null}
   </View>
   {eligibleRoutes.length>1?<Pressable accessibilityRole="button" accessibilityState={{expanded:showOtherRoutes,disabled:busy}} disabled={busy} onPress={()=>setShowOtherRoutes(v=>!v)} style={[s.button,{borderColor:C.line,backgroundColor:C.panel}]}><Text style={{color:C.info,fontWeight:'700'}}>{copy.route} ({eligibleRoutes.length}) {showOtherRoutes?'▴':'▾'}</Text></Pressable>:null}
   {showOtherRoutes?<View style={s.routeOptions}>{alternateRoutes.map(r=><Pressable key={r.id} accessibilityRole="button" accessibilityLabel={r.name+(scout.discoveredRouteIds.includes(r.legacyId)?' · '+copy.mapped:'')} accessibilityState={{disabled:busy}} disabled={busy} onPress={()=>{setSelected(r.id);setShowOtherRoutes(false);}} style={[s.routeOption,{borderColor:C.line,backgroundColor:C.panel},busy&&s.disabled]}><View style={[s.routeThumb,{backgroundColor:C.panel2}]}><ZoneSceneArtwork regionId={r.zoneId}/></View><View style={s.routeOptionText}><Text style={[s.heading,{color:C.text}]}>{r.name}</Text><Text style={[s.body,{color:C.muted}]}>{zoneName(r.zoneId)} · Lv {r.requiredExplorationLevel}</Text></View>{scout.discoveredRouteIds.includes(r.legacyId)?<Text style={[s.routeStatus,{color:C.good}]}>{copy.mapped}</Text>:<Text style={{color:C.info}}>›</Text>}</Pressable>)}</View>:null}
   <Text accessibilityRole="header" style={[s.heading,{color:C.text}]}>{copy.team}</Text>
   <View style={s.row}>{available.map(id=>button(companionServerDefinition(id)?.name??id,()=>setTeam(current=>current.includes(id)?current.filter(x=>x!==id):current.length<3?[...current,id]:current),busy||team.length===3&&!team.includes(id),selectedTeam.includes(id),id))}</View>
   {selectedPower>0?<Text style={{color:C.accent,fontSize:12,fontWeight:'700'}}>{selectedPower.toLocaleString(language)} CP</Text>:null}
   {equippedHere&&onCommand&&!available.length?button(copy.releaseCompanion,()=>void releaseCompanion(),busy):null}
   {!available.length?<Text style={[s.body,{color:C.muted}]}>{copy.none}</Text>:null}
   {!validTeam?<>{<Text accessibilityLiveRegion="polite" style={[s.body,{color:C.warning}]}>{copy.unavailable}</Text>}{button(copy.clearTeam,()=>setTeam([]),busy)}</>:null}
   {scoutingAvailability(scout,route,'route')==='available'?button(copy.dispatch,()=>void run({kind:'dispatch',command:{kind:'route',routeId:route.id,companionIds:selectedTeam}}),disabled):null}
   {scoutingAvailability(scout,route,'practice')==='available'?<View style={s.root}>
    <View style={s.row}>{SCOUT_TRAINING_MINUTES.map(m=>button(m<60?m+'m':m/60+'h',()=>setMinutes(m),busy,minutes===m,String(m)))}</View>
    <Text style={{color:C.accent,fontSize:12,fontWeight:'700'}}>+{scoutingRepeatXp(route.legacyId,minutes,'practice').toLocaleString(language)} XP</Text>
    {button(copy.practice,()=>void run({kind:'dispatch',command:{kind:'practice',routeId:route.id,companionIds:selectedTeam,trainingMinutes:minutes}}),disabled)}
    {scoutingAvailability(scout,route,'survey')==='available'?button(copy.survey,()=>void run({kind:'dispatch',command:{kind:'survey',routeId:route.id,companionIds:selectedTeam,trainingMinutes:minutes}}),disabled):null}
   </View>:null}
  </View>:null}
  {error?<Text accessibilityLiveRegion="polite" style={[s.body,{color:C.warning}]}>{copy.failed}</Text>:null}
 </View>;
}
