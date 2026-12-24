import {gameErrorText} from '../i18n/game-error-text';
import {useMemo,useRef,useState} from 'react';
import {companionMission} from '../../../../backend/src/server/companions/content';
import {SCOUT_ACTION_COPY} from '../i18n/scouting-actions-review';
import {ScoutingActionsReview} from './ScoutingActionsReview';
import {SCOUTING_2_ACTIONS_RELEASED} from '../core/scouting-action-queue-review';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {ScoutingSnapshotProjection} from '../../../../backend/src/server/exploration/scouting-types';
import type {GameState} from '../core/types';
import {useScoutingStoryRecoveryReview} from '../online/use-scouting-story-recovery-review';
import {StarterCompanionTutorialHostReview} from './StarterCompanionTutorialHostReview';
import {starterHandoffReview} from '../core/starter-companion-handoff-review';
import type {GameCommand} from '../core/game-commands';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {scoutingReviewText} from '../i18n/exploration-scouting-review';
import {scoutingOnlineView} from '../core/exploration-scouting-online-review';
import {useGameTheme} from '../theme/ThemeContext';
import {accountExplorationProgressWithinLevel} from '../core/progression';
import {WORLD_ZONES} from '../content/world-map';
import {explorationGatheringSpeedBonus,explorationScoutingSpeedMultiplier} from '../content/exploration';
import {progressionText} from '../i18n/progression';
import {rolloutNotice} from '../core/rollout-notice';
import {RolloutSettlementNotice} from './RolloutSettlementNotice';
import {textB} from '../i18n/screen-copy-b';

/** Account identity supplied by the authenticated shell when mounted in the Exploration skill screen.
 * Existing gated Skills entry also requires a matching persisted account scope. */
export function ExplorationScoutingOnlineReview({state,accountId=state.account.longTermAccountScopeId??'',nowMs=Date.now(),onGameplayRefresh,starterTutorial,productionReady=false,onInventory}:{state:GameState;onInventory?:()=>void;productionReady?:boolean;accountId?:string;nowMs?:number;onGameplayRefresh?:()=>void;starterTutorial?:{onCommand:(command:GameCommand)=>Promise<void>;onOpenCombat:()=>boolean}}){
 const C=useGameTheme(),language=useGameLanguage(),characterId=state.character?.id??'',s=useMemo(()=>styles(),[]);
 const scopeMatches=!!accountId&&state.account.longTermAccountScopeId===accountId&&!!characterId;
 const {snapshot:confirmedSnapshot,displaySnapshot,loadStatus,recovery,canRefresh,refresh,acceptSnapshot}=useScoutingStoryRecoveryReview({enabled:scopeMatches,accountId,characterId,quest:scopeMatches?{accountId,characterId,host:state}:undefined,nowMs,onGameplayRevisionChanged:onGameplayRefresh});
 const snapshot=confirmedSnapshot??displaySnapshot;
 const refreshing=loadStatus==='loading';
 const reload=()=>{if(canRefresh)refresh();};
 const reloadGameplay=()=>{onGameplayRefresh?.();refresh();};
 const acceptMutation=(next:ScoutingSnapshotProjection)=>{if(acceptSnapshot(next))onGameplayRefresh?.();};
 const [showAccess,setShowAccess]=useState(false);
 const [legacyBusy,setLegacyBusy]=useState(false),[legacyError,setLegacyError]=useState(false),legacyFlight=useRef(false);
 const claimLegacy=async(id:string)=>{
  if(!scopeMatches||!confirmedSnapshot||!starterTutorial||legacyFlight.current)return;
  legacyFlight.current=true;setLegacyBusy(true);setLegacyError(false);
  try{await starterTutorial.onCommand({type:'companion_assignment_claim',args:{id}});reloadGameplay();}
  catch{setLegacyError(true);}
  finally{legacyFlight.current=false;setLegacyBusy(false);}
 };
 if(loadStatus==='loading'&&!snapshot)return <View style={s.root}><Text style={{color:C.muted}}>{SCOUT_ACTION_COPY[language].loadingExploration}</Text></View>;
 if(!snapshot)return <View style={s.root}><View style={[s.card,{borderColor:C.line,backgroundColor:C.panel}]}><Text style={[s.title,{color:C.text}]}>{scoutingReviewText(language,'Exploration')}</Text><Text style={{color:C.warning}}>{SCOUT_ACTION_COPY[language].unavailableExploration}</Text>{canRefresh?<Pressable accessibilityRole="button" onPress={reload} style={[s.button,{borderColor:C.line}]}><Text style={{color:C.text}}>{SCOUT_ACTION_COPY[language].refresh}</Text></Pressable>:null}</View></View>;
 let view;try{view=scoutingOnlineView(snapshot,characterId)}catch(e){return <View style={s.root}><Text style={{color:C.warning}}>{gameErrorText(language,e,'Invalid Exploration snapshot.')}</Text></View>;}
 const settled=scopeMatches&&confirmedSnapshot?rolloutNotice(state,confirmedSnapshot.rolloutSettlement,nowMs):undefined;
 const xpProgress=accountExplorationProgressWithinLevel(view.account.xp,view.account.level);
 const xpPercent=view.account.level>=100?100:Math.max(0,Math.min(100,xpProgress.need>0?xpProgress.current/xpProgress.need*100:0));
 const gatherBonus=Math.round(explorationGatheringSpeedBonus(view.account.level)*100);
 const scoutBonus=Math.round((explorationScoutingSpeedMultiplier(view.account.level)-1)*100);
 const scoutingStarted=view.character.routes.length>0||view.assignments.some(a=>!a.otherCharacter&&(a.kind==='route'||a.kind==='practice'||a.kind==='survey'));
 const mustChooseStarter=!!starterTutorial&&starterHandoffReview({enabled:scopeMatches,scope:{accountId,characterId},state,introAcknowledged:true,scoutingStarted}).kind==='choose';
 return <View style={s.root}>
  {starterTutorial&&confirmedSnapshot?<StarterCompanionTutorialHostReview enabled={scopeMatches} scope={{accountId,characterId}} state={state} scoutingStarted={scoutingStarted} onCommand={starterTutorial.onCommand} navigate={destination=>destination==='combat'?starterTutorial.onOpenCombat():true}/>:null}
  <View style={[s.card,{borderColor:C.line,backgroundColor:C.panel}]}>
   <View style={s.summaryRow}><View style={{flex:1,minWidth:0,gap:2}}><View style={{flexDirection:'row',alignItems:'baseline',gap:6}}><Text accessibilityRole="header" style={[s.title,{color:C.text,fontSize:16}]}>{scoutingReviewText(language,'Exploration')} · Lv. {view.account.level}</Text><Text style={{color:C.muted,fontSize:11}}>{view.account.level>=100?view.account.xp.toLocaleString(language)+' XP':xpProgress.current.toLocaleString(language)+'/'+xpProgress.need.toLocaleString(language)+' XP'}</Text></View><View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:Math.floor(xpPercent)}} style={[s.progress,{backgroundColor:C.line}]}><View style={{height:4,width:`${xpPercent}%`,backgroundColor:C.accent,borderRadius:2}}/></View></View><Pressable accessibilityRole="button" accessibilityLabel={SCOUT_ACTION_COPY[language].refresh} accessibilityState={{disabled:!canRefresh,busy:refreshing}} disabled={!canRefresh} onPress={reload} style={s.refresh}><Text style={{color:C.info,fontSize:20}}>↻</Text></Pressable></View>
   <View style={{flexDirection:'row',gap:4}}><Text style={{fontSize:11,color:C.text,fontWeight:'700'}}>{view.account.discoveries} {SCOUT_ACTION_COPY[language].mapped}</Text><Text style={{fontSize:11,color:C.good,fontWeight:'700'}}>+{gatherBonus}% {progressionText(language,'Gather')}</Text><Text style={{fontSize:11,color:C.info,fontWeight:'700'}}>+{scoutBonus}% {progressionText(language,'Scout')}</Text></View>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:showAccess}} onPress={()=>setShowAccess(v=>!v)} style={[s.accessToggle,{borderTopWidth:1,borderTopColor:C.line}]}><View style={s.summaryTitle}><Text style={[s.heading,{color:C.text}]}>{scoutingReviewText(language,'Scouting Camp')} · {view.camp.active}/{view.camp.capacity}</Text><Text style={[s.statLabel,{color:C.muted}]}>{textB(language,'{count} free',{count:view.camp.free})}{view.camp.milestoneSlots?' · '+view.camp.facilitySlots+' + '+view.camp.milestoneSlots+' '+scoutingReviewText(language,'Earned slots').toLowerCase():''} · {textB(language,'{count} mapped routes',{count:view.character.routes.length})}</Text></View><Text style={{color:C.info}}>{showAccess?'⌃':'⌄'}</Text></Pressable>
   {showAccess?<View style={{gap:4}}>{view.camp.nextMilestoneLevel?<Text style={{color:C.info,fontSize:12}}>{scoutingReviewText(language,'Next slot at Exploration Lv.')} {view.camp.nextMilestoneLevel}</Text>:null}<Text style={[s.heading,{color:C.text}]}>{textB(language,'Character access retained')}</Text><Text style={{color:C.muted}}>{textB(language,'{areas} retained regional areas · {reports} previous expedition reports retained',{areas:view.character.areas.length,reports:view.legacyReports})}</Text><Text style={{color:C.text}}>{view.character.regions.length?view.character.regions.map(id=>WORLD_ZONES.find(z=>z.id===id)?.name??id).join(' · '):textB(language,'No retained regions')}</Text></View>:null}
   {recovery.status==='report_ready'||recovery.status==='assignment_elsewhere'?<Text style={{color:C.good,fontSize:12}}>{scoutingReviewText(language,recovery.status==='report_ready'?'Report ready':'Assigned by another character')}</Text>:null}
  </View>
  {settled?<RolloutSettlementNotice accountId={accountId} notice={settled}/>:null}
  {refreshing?<Text accessibilityLiveRegion="polite" style={{color:C.muted,fontSize:12}}>{SCOUT_ACTION_COPY[language].loadingExploration}</Text>:null}
  {confirmedSnapshot&&!(SCOUTING_2_ACTIONS_RELEASED||productionReady)?<View style={[s.card,{borderColor:C.line,backgroundColor:C.panel}]}><Text style={[s.heading,{color:C.text}]}>{scoutingReviewText(language,'Reports')}</Text>{view.assignments.length?view.assignments.map(a=><Text key={a.assignmentId} style={{color:C.muted}}>{textB(language,a.kind)} · {textB(language,a.status)}{a.otherCharacter?' · '+textB(language,'another character'):''}</Text>):<Text style={{color:C.muted}}>{textB(language,'No new Scouting assignments.')}</Text>}{(SCOUTING_2_ACTIONS_RELEASED||productionReady)?null:<Text style={{color:C.muted}}>{textB(language,'Dispatch and claim remain disabled until settlement passes the 2.0 release gate.')}</Text>}</View>:null}
  {confirmedSnapshot&&starterTutorial&&scopeMatches&&(state.account.companionAssignments??[]).some(a=>a.status==='active'||a.status==='completed')?<View style={[s.card,{borderColor:C.line,backgroundColor:C.panel}]}>
   <Text style={[s.heading,{color:C.text}]}>{scoutingReviewText(language,'Previous expedition')}</Text>
   <Text style={{color:C.muted}}>{scoutingReviewText(language,'Original rewards preserved')}</Text>
   {(state.account.companionAssignments??[]).filter(a=>a.status==='active'||a.status==='completed').map(a=>{
    const ready=Number.isFinite(Date.parse(a.endsAt))&&Date.parse(a.endsAt)<=nowMs;
    return <View key={a.assignmentId} style={{gap:4}}><Text style={{color:C.text}}>{companionMission(a.missionId)?.name??a.missionId}</Text>{ready?<Pressable accessibilityRole="button" accessibilityState={{disabled:legacyBusy}} disabled={legacyBusy} style={[s.button,{borderColor:C.line,opacity:legacyBusy?.5:1}]} onPress={()=>void claimLegacy(a.assignmentId)}><Text style={{color:C.text}}>{SCOUT_ACTION_COPY[language].claim}</Text></Pressable>:<Text style={{color:C.muted}}>{SCOUT_ACTION_COPY[language].waiting}</Text>}</View>;
   })}
   {legacyError?<Text accessibilityLiveRegion="polite" style={{color:C.warning}}>{SCOUT_ACTION_COPY[language].failed}</Text>:null}
  </View>:null}
  {(SCOUTING_2_ACTIONS_RELEASED||productionReady)&&scopeMatches?<ScoutingActionsReview snapshotFresh={!!confirmedSnapshot} recruitmentRequired={mustChooseStarter} state={state} scope={{accountId,characterId}} snapshot={snapshot} nowMs={nowMs} onRefresh={reloadGameplay} onReportsRefresh={reload} onSnapshot={acceptMutation} onCommand={starterTutorial?.onCommand} onInventory={onInventory}/>:null}
 </View>;
}
const styles=()=>StyleSheet.create({root:{gap:8},summaryRow:{flexDirection:'row',alignItems:'center',gap:8},summaryTitle:{flex:1,minWidth:0},summaryStats:{flexDirection:'row',gap:6},refresh:{width:44,minHeight:44,alignItems:'center',justifyContent:'center'},stat:{flex:1,minWidth:0,paddingVertical:5,alignItems:'center',gap:2},statValue:{fontSize:14,fontWeight:'800'},statLabel:{fontSize:11,lineHeight:15,textAlign:'center'},accessToggle:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8},progress:{height:6,borderRadius:3,overflow:'hidden'},card:{borderWidth:1,borderRadius:10,padding:12,gap:5},title:{fontSize:18,fontWeight:'800'},heading:{fontSize:14,fontWeight:'800'},button:{minHeight:44,borderWidth:1,borderRadius:8,justifyContent:'center',alignItems:'center',paddingHorizontal:12}});
