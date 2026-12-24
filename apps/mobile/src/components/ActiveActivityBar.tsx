import {localizedCompactDuration} from '../i18n/duration-format';
import {firstHuntObjectiveCount} from '../core/first-session-tutorial';
import {QUESTS} from '../content/quests';
import {creationText} from '../i18n/creation';
import {useGameplayText} from '../i18n/gameplay';
import {useEffect,useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {MONSTERS} from '../content/monsters';
import {GATHERING,RECIPES} from '../content/skills';
import {HERB_NODES} from '../content/herbalism';
import type {GameState,RewardBundle} from '../core/types';
import {typography,equipmentTheme,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {ActivityArtwork} from './ActivityArtwork';
import {MonsterPortraitFrame} from './MonsterPortraitFrame';
import {activeGatheringRuntimeProjection,activityProgressFeedback} from '../core/balance-projection';
import {previewActivityReward} from '../core/game';
import {battleText} from '../i18n/battle';
import {useLiveHuntProjection} from './useLiveHuntProjection';
import {bucketedMs} from '../core/use-delayed-busy';
import {activityStopPresentation} from '../core/activity-stop-presentation';
import {unclaimedCombatKillCount} from '../core/activity-rewards';
import {explorationRoute} from '../content/exploration';
import {FAITH_TIERS} from '../content/faith';
import {normalizeFaith} from '../core/faith';
import {mealSpeedFactor} from '../core/meal-buffs';
import {activityTargetLabel} from '../core/activity-target-label';
import {activityIconId} from '../core/activity-icon';
import {textC} from '../i18n/screen-copy-c';

const labels:Record<string,string>={combat:'HUNTING',mining:'MINING',woodcutting:'WOODCUTTING',fishing:'FISHING',herbalism:'HERBALISM',alchemy:'ALCHEMY',processing:'PROCESSING',faith:'FAITH',training:'TRAINING',hunting:'HUNTING',exploration:'EXPLORATION'};
function elapsed(startedAtMs:number,nowMs:number){const total=Math.max(0,Math.floor((nowMs-startedAtMs)/1000)),hours=Math.floor(total/3600),minutes=Math.floor(total%3600/60),seconds=total%60;return hours?`${hours}h ${minutes}m`:minutes?`${minutes}m ${seconds}s`:`${seconds}s`;}

type ActiveActivityBarProps={state:GameState;nowMs:number;reward?:RewardBundle;onOpen:()=>void;onRecoverCombat?:()=>void;compact?:boolean};
export function ActiveActivityBar(props:ActiveActivityBarProps){
 const {gt,gl,language}=useGameplayText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 // Bucket time to cut the expensive offline-combat sim down to one recompute per 5s window.
 const previewMs=bucketedMs(props.nowMs,5_000);
 const reward=useMemo(()=>props.reward??(props.state.activity?.kind==='combat'?previewActivityReward(props.state,previewMs):undefined),[props.reward,props.state,previewMs]);
 const {fight,failure}=useLiveHuntProjection(props.state,props.state.activity?.kind==='combat'&&!reward?.stoppedReason);
 if(failure)return <Pressable accessibilityRole="button" onPress={props.onOpen} style={s.root}><View style={s.copy}><Text style={s.combatName}>{textC(language,'Combat preview unavailable')}</Text><Text style={s.combatMeta}>{textC(language,'Refresh or settle activity')}</Text></View><Text style={s.chevron}>›</Text></Pressable>;
 const stoppedReason=reward?.stoppedReason||fight?.stoppedReason;
 if(stoppedReason){
  const stop=activityStopPresentation(stoppedReason);
  const monster=MONSTERS.find(entry=>entry.id===props.state.activity?.targetId);
  const isCombat=props.state.activity?.kind==='combat';
  return <Pressable accessibilityRole="button" accessibilityLabel={gl(stop.title)+'. '+gl(stoppedReason)+'. '+gt('Open Home to collect rewards.')} onPress={props.onOpen} style={({pressed})=>[s.root,isCombat?s.combat:s.skilling,pressed&&s.pressed]}>
   <View style={[s.art,isCombat&&s.combatArt]}>{isCombat&&monster?<MonsterPortraitFrame monster={monster} size={28} framed={false} reduceMotion/>:<ActivityArtwork id={props.state.activity?activityIconId(props.state.activity):'combat'} size={28}/>}</View>
   <View style={s.copy}><Text style={s.combatName}>{gl(stop.title)}</Text><Text style={s.combatMeta} numberOfLines={1}>{gl(stoppedReason)} · {gt('Collect rewards on Home')}</Text></View>{stop.category==='recovery'&&props.onRecoverCombat?<Pressable accessibilityRole="button" accessibilityLabel={gt('Open food and gear')} onPress={props.onRecoverCombat} style={s.recoverButton}><Text style={s.recover}>{gt('Food')}</Text></Pressable>:null}<Text style={s.chevron}>›</Text>
  </Pressable>;
 }
 if(props.state.activity?.kind==='combat')return <CombatActivityBar {...props} fight={fight} combatKills={reward?.kills}/>;
 return props.state.activity?<RunningActivityBar {...props}/>:null;
}
function CombatActivityBar({state,onOpen,compact=false,fight,combatKills}:ActiveActivityBarProps&{fight:ReturnType<typeof useLiveHuntProjection>['fight'];combatKills?:number}){
 const {gt,gl}=useGameplayText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {fontScale}=useWindowDimensions(),largeText=Math.max(fontScale,state.settings.textScale??1)>=1.25;
 const activity=state.activity;
 if(!activity||activity.kind!=='combat')return null;
 const monster=MONSTERS.find(entry=>entry.id===activity.targetId),name=gl(activityTargetLabel(activity));
 // The exact replay cursor counts completed defeats since the last claim.
 const projectedKills=fight?Math.max(0,(fight.cursor.projected.activity?.sessionKills??0)-(activity.sessionKills??0)):undefined;
 const kills=unclaimedCombatKillCount(projectedKills??combatKills,0);
 const status=battleText(state.settings.language,fight?.searching?'Searching for an encounter...':'Live combat');
 // During the first objective the bar counts toward it, so every counter on screen agrees.
 const objective=firstHuntObjectiveCount(state,QUESTS.find(row=>row.id==='QST_001')?.required??5,kills);
 const killsText=objective?creationText(state.settings.language,'Objective progress')+' '+objective.current+' / '+objective.target:gt(kills===1?'{count} kill':'{count} kills',{count:kills});
 const meta=status+' · '+killsText;
 // A new enemy is not present while searching. Do not show an imaginary full HP bar.
 const hpPct=fight&&!fight.searching?Math.max(0,Math.min(100,fight.enemyHp/Math.max(1,fight.enemyMaxHp)*100)):0;
 const progress=`${hpPct}%` as `${number}%`;
 const track=<View pointerEvents="none" style={s.combatTrack}><View style={[s.fill,s.combatFill,{width:progress}]}/></View>;
 const accessibilityLabel=name+' · '+meta;
 if(compact)return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityHint={gt("Opens the active activity")} onPress={onOpen} style={({pressed})=>[s.compactRoot,s.compactCombat,largeText&&s.compactAccessible,pressed&&s.pressed]}>
  <Text style={s.compactSymbol}>⚔</Text><Text numberOfLines={largeText?undefined:1} style={s.compactLabel}>{name}</Text><Text numberOfLines={largeText?undefined:1} style={s.compactMeta}>{killsText}</Text><Text style={s.compactArrow}>›</Text>{track}
 </Pressable>;
 return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityHint={gt("Opens the active activity")} onPress={onOpen} style={({pressed})=>[s.root,s.combat,pressed&&s.pressed]}>
  <View style={[s.art,s.combatArt]}>{monster?<MonsterPortraitFrame monster={monster} size={28} framed={false} reduceMotion={state.settings.reduceMotion}/>:<ActivityArtwork id="combat" size={28}/>}</View>
  <View style={s.copy}><Text numberOfLines={1} style={s.combatName}>{name}</Text><Text numberOfLines={1} style={s.combatMeta}>{meta}</Text></View>
  <Text style={s.chevron}>›</Text>{track}
 </Pressable>;
}
function RunningActivityBar({state,nowMs,onOpen,compact=false}:ActiveActivityBarProps){
 const {gt,gl,language}=useGameplayText();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [localNowMs,setLocalNowMs]=useState(()=>Date.now());
 useEffect(()=>{const id=setInterval(()=>setLocalNowMs(Date.now()),1_000);return()=>clearInterval(id)},[]);
 const {fontScale}=useWindowDimensions(),largeText=Math.max(fontScale,state.settings.textScale??1)>=1.25;
 const displayNowMs=Math.max(nowMs,localNowMs);
 const activity=state.activity;
 const gathering=activity?[...GATHERING,...HERB_NODES].find(entry=>entry.id===activity.targetId):undefined,crafting=activity&&(activity.kind==='processing'||activity.kind==='alchemy')?RECIPES.find(entry=>entry.id===activity.targetId):undefined;
 const route=activity?.kind==='exploration'?explorationRoute(activity.targetId):undefined;
 const faithTier=activity?.kind==='faith'?FAITH_TIERS.find(tier=>tier.id===activity.targetId):undefined;
 // Runtime projections are cycle-time derivations, not time-dependent — only recompute when state changes.
 const gatherRuntime=useMemo(()=>activeGatheringRuntimeProjection(state),[state]);
 if(!activity||activity.kind==='combat')return null;
 const name=gl(activityTargetLabel(activity));
 const cycleSeconds=Math.max(1,route?.seconds??faithTier?.seconds??gatherRuntime?.cycleSeconds??activity.processing?.cycleSeconds??activity.brew?.cycleSeconds??gathering?.seconds??crafting?.seconds??(activity.kind==='training'?60:1));
 // Faith progress is settled in character.faith.practice; the activity reservation is a fallback for older saves.
 const faithPractice=activity.kind==='faith'?normalizeFaith(state.character?.faith).practice:undefined;
 const progressAnchorMs=activity.kind==='faith'?(faithPractice?.lastClaimAtMs??activity.faithPractice?.lastClaimAtMs??activity.lastClaimAtMs):activity.lastClaimAtMs;
 const cycleElapsedSeconds=Math.max(0,(displayNowMs-progressAnchorMs)/1000)*(activity.kind==='faith'?mealSpeedFactor(state.character,'noncombat'):1);
 const bankedProgressSeconds=activity.kind==='faith'?(faithPractice?faithPractice.progressMs/1000:(activity.faithPractice?.progressFraction??0)*cycleSeconds):(activity.progressFraction??0)*cycleSeconds;
 const cycleProgressSeconds=bankedProgressSeconds+cycleElapsedSeconds;
 const faithRemaining=faithPractice?.remaining??activity.faithPractice?.remainingPractices??0;
 const faithFinishing=activity.kind==='faith'&&faithRemaining>0&&cycleProgressSeconds>=cycleSeconds*faithRemaining;
 const progressPct=faithFinishing?100:Math.round((cycleProgressSeconds%cycleSeconds)/cycleSeconds*100),progress=`${progressPct}%` as `${number}%`;
 const progressKind=activity.kind==='alchemy'||activity.kind==='processing'?'crafting':activity.kind==='faith'?'faith':activity.kind==='training'?'training':activity.kind==='exploration'?'exploration':'gathering',phase=activityProgressFeedback(progressKind,progressPct/100),cycleRemaining=Math.max(1,Math.ceil(cycleSeconds-(cycleProgressSeconds%cycleSeconds)));
 const cycleCopy=faithFinishing?gl(phase).replace('…',''):`${gl(phase).replace('…','')} · ${localizedCompactDuration(language,`${cycleRemaining}s`)}`;
 if(compact)return <Pressable accessibilityRole="button" accessibilityLabel={gt('{kind} {name}, active for {duration}',{kind:gl(labels[activity.kind]),name,duration:localizedCompactDuration(language,elapsed(activity.startedAtMs,displayNowMs))})} accessibilityHint={gt("Opens the active activity")} onPress={onOpen} style={({pressed})=>[s.compactRoot,largeText&&s.compactAccessible,pressed&&s.pressed]}>
   <Text style={s.compactSymbol}>◈</Text><Text numberOfLines={largeText?undefined:1} style={s.compactLabel}>{name}</Text><Text numberOfLines={largeText?undefined:1} style={[s.compactMeta,{flexShrink:1,maxWidth:'45%'}]}>{faithFinishing?cycleCopy:localizedCompactDuration(language,`${cycleRemaining}s`)}</Text><Text style={s.compactArrow}>›</Text>
 </Pressable>;
 return <Pressable accessibilityRole="button" accessibilityLabel={gt('{kind} {name}, active for {duration}',{kind:gl(labels[activity.kind]),name,duration:localizedCompactDuration(language,elapsed(activity.startedAtMs,displayNowMs))})} accessibilityHint={gt("Opens the active activity")} onPress={onOpen} style={({pressed})=>[s.root,s.skilling,pressed&&s.pressed]}>
  <View style={s.art}><ActivityArtwork id={activityIconId(activity)} size={30}/></View>
  <View style={s.copy}><View style={s.line}><Text numberOfLines={1} style={s.name}>{name}</Text><Text style={s.time}>{localizedCompactDuration(language,elapsed(activity.startedAtMs,displayNowMs))}</Text></View><Text numberOfLines={1} style={s.cycle}>{cycleCopy}</Text><View style={s.track}><View style={[s.fill,s.skillFill,{width:progress}]}/></View></View>
  <Text style={s.chevron}>›</Text>
 </Pressable>;
}
function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({
 compactRoot:{minHeight:44,flexDirection:'row',alignItems:'center',gap:7,paddingHorizontal:14,paddingVertical:4,backgroundColor:C.panel,borderBottomWidth:1,borderBottomColor:C.line},
 compactAccessible:{minHeight:44,maxHeight:undefined,paddingVertical:6},
 compactCombat:{position:'relative',borderBottomColor:C.bad,paddingBottom:6},
 compactSymbol:{fontSize:13,color:C.info,fontWeight:'900'},
 compactLabel:{fontSize:12,lineHeight:17,fontWeight:'800',color:C.text,flex:1,minWidth:0},
 compactMeta:{fontSize:10,lineHeight:14,color:C.muted,fontWeight:'700'},
 compactArrow:{fontSize:16,lineHeight:19,color:C.muted},
 recoverButton:{minHeight:44,minWidth:48,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.warning,borderRadius:8,backgroundColor:C.warningSurface},
 root:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:10,paddingVertical:4,backgroundColor:C.panel,borderBottomWidth:1},
 combat:{minHeight:44,borderBottomColor:C.bad,position:'relative',paddingBottom:6},skilling:{borderBottomColor:C.info},pressed:{opacity:.78},
 art:{width:36,height:36,alignItems:'center',justifyContent:'center',borderRadius:9,backgroundColor:C.stage},combatArt:{width:28,height:28,borderRadius:7},
 copy:{flex:1,minWidth:0,gap:2},line:{flexDirection:'row',alignItems:'baseline',gap:8},name:{...typography.bodyStrong,color:C.text,flex:1},
 combatName:{fontSize:12,lineHeight:16,fontWeight:'800',color:C.text},combatMeta:{fontSize:11,lineHeight:14,color:C.muted},recover:{fontSize:12,fontWeight:'800',color:C.bad},
 time:{...typography.caption,color:C.muted,fontVariant:['tabular-nums']},cycle:{fontSize:11,lineHeight:14,color:C.muted,fontWeight:'600'},
 track:{height:4,overflow:'hidden',borderRadius:2,backgroundColor:C.panel2,position:'relative'},combatTrack:{position:'absolute',left:0,right:0,bottom:0,height:2,backgroundColor:C.panel2,overflow:'hidden'},fill:{height:'100%',borderRadius:3},combatFill:{backgroundColor:C.bad},skillFill:{backgroundColor:C.info},chevron:{color:equipmentColors.goldSoft,fontSize:24,lineHeight:28}
 });}
