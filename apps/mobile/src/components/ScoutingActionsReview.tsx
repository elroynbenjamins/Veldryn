import {useEffect,useMemo,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {randomUUID} from 'expo-crypto';
import type {GameState} from '../core/types';
import type {ScoutingSnapshotProjection,ScoutingTrainingMinutes} from '../../../../backend/src/server/exploration/scouting-types';
import {SCOUT_ROUTES,SCOUT_TRAINING_MINUTES,scoutingAvailability,type ScoutState} from '../core/exploration-scouting-review';
import {companionServerDefinition} from '../../../../backend/src/server/companions/content';
import {createScoutActionQueue,scoutSnapshotMatches,type ScoutAction,type PendingScoutAction,type ScoutActionScope} from '../core/scouting-action-queue-review';
import {scoutingClient} from '../online/scouting-client';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {SCOUT_ACTION_COPY} from '../i18n/scouting-actions-review';
import {useGameTheme} from '../theme/ThemeContext';

// Never discard an uncertain nonce without an authoritative response.
const queue=createScoutActionQueue(AsyncStorage,scoutingClient,randomUUID);
type Props={state:GameState;scope:ScoutActionScope;snapshot:ScoutingSnapshotProjection;onRefresh:()=>void};
export function ScoutingActionsReview(props:Props){
 return <ScopedActions key={JSON.stringify([props.scope.accountId,props.scope.characterId])} {...props}/>;
}
function ScopedActions({state,scope,snapshot,onRefresh}:Props){
 const C=useGameTheme(),copy=SCOUT_ACTION_COPY[useGameLanguage()],s=useMemo(()=>StyleSheet.create({
 root:{gap:10},row:{flexDirection:'row',flexWrap:'wrap',gap:6},button:{minHeight:44,borderWidth:1,borderRadius:8,padding:10,justifyContent:'center',alignItems:'center'},heading:{fontSize:14,fontWeight:'800'},body:{fontSize:12,lineHeight:17},selected:{borderWidth:2},disabled:{opacity:.5},
 }),[]);
 const [ready,setReady]=useState(false),[pending,setPending]=useState<PendingScoutAction>(),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const [selected,setSelected]=useState<string>(),[team,setTeam]=useState<string[]>([]),[minutes,setMinutes]=useState<ScoutingTrainingMinutes>(5);
 const active=useRef(false),flight=useRef(false);
 useEffect(()=>{
  active.current=true;
  void queue.load(scope.accountId).then(p=>{if(active.current){setPending(p);setReady(true);}}).catch(()=>{if(active.current)setError(true)});
  return()=>{active.current=false};
 },[scope.accountId]);
 const owns=scoutSnapshotMatches(scope,snapshot)&&state.account.longTermAccountScopeId===scope.accountId&&state.character?.id===scope.characterId;
 const running=snapshot.assignments.filter(a=>a.status==='active'||a.status==='completed');
 const trainingBusy=running.some(a=>a.kind!=='camp'||a.explorationXp>0);
 const busyIds=new Set(running.flatMap(a=>a.companionIds));
 for(const c of [state.character,...(state.otherCharacters??[]).map(r=>r.character)])if(c?.equippedCombatCompanionId)busyIds.add(c.equippedCombatCompanionId);
 for(const id of state.account.companionTrialProgress?.season.activeRun?.teamCompanionIds??[])busyIds.add(id);
 if(state.account.companionTrialProjection?.activeRunId)for(const id of state.account.companionTrialProjection.teamCompanionIds??[])busyIds.add(id);
 for(const a of state.account.companionAssignments??[])if(a.status!=='claimed'&&a.status!=='cancelled')for(const id of a.companionIds)busyIds.add(id);
 const available=(state.account.unlockedCombatCompanionIds??[]).filter(id=>!busyIds.has(id)&&!!state.account.combatCompanionProgress?.[id]&&!!companionServerDefinition(id));
 const validTeam=team.every(id=>available.includes(id));
 const scout:ScoutState={accountId:scope.accountId,characterId:scope.characterId,explorationLevel:snapshot.account.level,explorationXp:snapshot.account.xp,discoveredRouteIds:snapshot.character.discoveredRouteIds,visitedZoneIds:snapshot.character.retainedRegionIds};
 const routes=SCOUT_ROUTES.filter(r=>r.released);
 const route=routes.find(r=>r.id===selected)??routes.find(r=>scoutingAvailability(scout,r,'route')==='available')??routes.find(r=>scoutingAvailability(scout,r,'practice')==='available');
 const run=async(action?:ScoutAction)=>{
  if(!owns||!ready||flight.current)return;
  flight.current=true;setBusy(true);setError(false);
  try{await queue.run(scope,action);if(active.current)onRefresh();}
  catch{if(active.current)setError(true);}
  finally{
   try{const p=await queue.load(scope.accountId);if(active.current)setPending(p);}
   catch{if(active.current){setReady(false);setError(true);}}
   flight.current=false;if(active.current)setBusy(false);
  }
 };
 const button=(label:string,action:()=>void,disabled=false,selected=false,key=label)=><Pressable key={key} accessibilityRole="button" accessibilityState={{disabled,selected}} disabled={disabled} onPress={action} style={[s.button,{borderColor:selected?C.accent:C.line},selected&&s.selected,disabled&&s.disabled]}><Text style={{color:C.text,fontWeight:'700',textAlign:'center'}}>{label}</Text></Pressable>;
 if(!owns)return null;
 if(!ready)return <Text accessibilityLiveRegion="polite" style={[s.body,{color:C.muted}]}>{error?copy.storage:copy.loading}</Text>;
 if(pending)return <View style={s.root}><Text accessibilityLiveRegion="polite" style={[s.body,{color:C.warning}]}>{pending.characterId!==scope.characterId?copy.other:busy?copy.busy:copy.failed}</Text>{pending.characterId===scope.characterId?button(copy.retry,()=>void run(),busy):null}</View>;
 const disabled=busy||trainingBusy||!validTeam;
 return <View style={s.root}>
  {running.length>0?<View style={s.root}>
   {running.map(a=><View key={a.assignmentId} style={s.root}>
    <Text style={{color:C.muted}}>{a.characterId!==scope.characterId?copy.other:a.status==='completed'?copy.claim:copy.waiting}</Text>
    {a.characterId===scope.characterId&&a.status==='completed'?button(copy.claim,()=>void run({kind:'claim',assignmentId:a.assignmentId}),busy,false,a.assignmentId):null}
   </View>)}
   {button(copy.refresh,onRefresh,busy)}
  </View>:null}
  {!trainingBusy&&route?<View style={s.root}>
   <Text accessibilityRole="header" style={[s.heading,{color:C.text}]}>{copy.route}</Text>
   <View style={s.row}>{routes.filter(r=>r.id===route.id||scoutingAvailability(scout,r,'route')==='available'||scoutingAvailability(scout,r,'practice')==='available').map(r=>button(r.name+(scout.discoveredRouteIds.includes(r.legacyId)?' · '+copy.mapped:''),()=>setSelected(r.id),busy,r.id===route.id,r.id))}</View>
   <Text accessibilityRole="header" style={[s.heading,{color:C.text}]}>{copy.team}</Text>
   <View style={s.row}>{button(copy.guide,()=>setTeam([]),busy,team.length===0)}
   {available.map(id=>button(companionServerDefinition(id)?.name??id,()=>setTeam(current=>current.includes(id)?current.filter(x=>x!==id):current.length<3?[...current,id]:current),busy||team.length===3&&!team.includes(id),team.includes(id),id))}</View>
   {!available.length?<Text style={[s.body,{color:C.muted}]}>{copy.none}</Text>:null}
   {scoutingAvailability(scout,route,'route')==='available'?button(copy.dispatch,()=>void run({kind:'dispatch',command:{kind:'route',routeId:route.id,companionIds:team}}),disabled):null}
   {scoutingAvailability(scout,route,'practice')==='available'?<View style={s.root}>
    <View style={s.row}>{SCOUT_TRAINING_MINUTES.map(m=>button(m<60?m+'m':m/60+'h',()=>setMinutes(m),busy,minutes===m,String(m)))}</View>
    {button(copy.practice,()=>void run({kind:'dispatch',command:{kind:'practice',routeId:route.id,companionIds:team,trainingMinutes:minutes}}),disabled)}
    {scoutingAvailability(scout,route,'survey')==='available'?button(copy.survey,()=>void run({kind:'dispatch',command:{kind:'survey',routeId:route.id,companionIds:team,trainingMinutes:minutes}}),disabled||team.length===0):null}
   </View>:null}
  </View>:null}
  {error?<Text accessibilityLiveRegion="polite" style={[s.body,{color:C.warning}]}>{copy.failed}</Text>:null}
 </View>;
}
